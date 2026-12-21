import crypto from 'node:crypto';
import type { Express, Request, Response } from 'express';

type PlanKey = 'monthly' | 'annual';
type PaymentType = 'CARD' | 'NEQUI';

const PLAN_AMOUNTS_CENTS: Record<PlanKey, number> = {
  monthly: 500000,   // $5.000 COP
  annual: 5000000,   // $50.000 COP
};

function getWompiConfig() {
  const env = (process.env.WOMPI_ENV || 'sandbox').toLowerCase() === 'production' ? 'production' : 'sandbox';
  const baseUrl = env === 'production' ? 'https://production.wompi.co/v1' : 'https://sandbox.wompi.co/v1';
  return {
    env,
    baseUrl,
    publicKey: (process.env.WOMPI_PUBLIC_KEY || '').trim(),
    privateKey: (process.env.WOMPI_PRIVATE_KEY || '').trim(),
    integritySecret: (process.env.WOMPI_INTEGRITY_SECRET || '').trim(),
    eventsSecret: (process.env.WOMPI_EVENTS_SECRET || '').trim(),
    cronSecret: (process.env.CRON_SECRET || '').trim(),
  };
}

function buildIntegritySignature(reference: string, amountInCents: number, currency: string, secret: string): string {
  return crypto.createHash('sha256').update(`${reference}${amountInCents}${currency}${secret}`).digest('hex');
}

function verifyWompiEventChecksum(body: Record<string, unknown>, eventsSecret: string): boolean {
  if (!eventsSecret) return false;
  const sig = body?.signature as { properties?: string[]; checksum?: string } | undefined;
  const data = body?.data as Record<string, unknown> | undefined;
  const timestamp = body?.timestamp;
  if (!sig?.properties || !sig?.checksum || !data || timestamp === undefined) return false;

  let concat = '';
  for (const prop of sig.properties) {
    const parts = prop.split('.');
    let curr: unknown = data;
    for (const part of parts) {
      if (curr && typeof curr === 'object') {
        curr = (curr as Record<string, unknown>)[part];
      } else {
        curr = '';
        break;
      }
    }
    concat += String(curr ?? '');
  }
  concat += String(timestamp) + eventsSecret;

  const expected = crypto.createHash('sha256').update(concat).digest('hex');
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(String(sig.checksum), 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function registerWompiRecurringRoutes(app: Express): void {
  // 1) Tokens legales de aceptacion (necesarios para tokenizar Tarjeta / Nequi)
  app.get('/api/wompi/acceptance-tokens', async (_req: Request, res: Response) => {
    const cfg = getWompiConfig();
    if (!cfg.publicKey) {
      return res.status(503).json({ ok: false, error: 'Falta WOMPI_PUBLIC_KEY en el servidor.' });
    }
    try {
      const resp = await fetch(`${cfg.baseUrl}/merchants/${encodeURIComponent(cfg.publicKey)}`);
      const json = (await resp.json()) as {
        data?: {
          presigned_acceptance?: { acceptance_token?: string; permalink?: string };
          presigned_personal_data_auth?: { acceptance_token?: string; permalink?: string };
        };
      };
      if (!resp.ok) return res.status(resp.status).json({ ok: false, error: 'Error consultando Wompi.', details: json });
      return res.json({
        ok: true,
        env: cfg.env,
        acceptanceToken: json.data?.presigned_acceptance?.acceptance_token || '',
        acceptancePermalink: json.data?.presigned_acceptance?.permalink || '',
        personalAuthToken: json.data?.presigned_personal_data_auth?.acceptance_token || '',
        personalAuthPermalink: json.data?.presigned_personal_data_auth?.permalink || '',
      });
    } catch {
      return res.status(502).json({ ok: false, error: 'No se pudo conectar con Wompi.' });
    }
  });

  // 2) Crear fuente de pago recurrente (solo usando llave privada en servidor)
  app.post('/api/wompi/payment-source', async (req: Request, res: Response) => {
    const cfg = getWompiConfig();
    if (!cfg.privateKey) {
      return res.status(503).json({ ok: false, error: 'Falta WOMPI_PRIVATE_KEY en el servidor.' });
    }
    const { email, type, token, acceptanceToken, personalAuthToken, plan } = req.body as {
      email?: string;
      type?: PaymentType;
      token?: string;
      acceptanceToken?: string;
      personalAuthToken?: string;
      plan?: PlanKey;
    };
    if (!email || !token || !acceptanceToken || (type !== 'CARD' && type !== 'NEQUI')) {
      return res.status(400).json({ ok: false, error: 'Datos incompletos para crear la fuente de pago.' });
    }
    const selectedPlan: PlanKey = plan === 'annual' ? 'annual' : 'monthly';
    try {
      const resp = await fetch(`${cfg.baseUrl}/payment_sources`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${cfg.privateKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          type,
          token,
          customer_email: email.trim().toLowerCase(),
          acceptance_token: acceptanceToken,
          ...(personalAuthToken ? { accept_personal_auth: personalAuthToken } : {}),
        }),
      });
      const json = (await resp.json()) as { data?: { id?: number; status?: string; type?: string } };
      if (!resp.ok || !json.data?.id) {
        return res.status(resp.status || 400).json({ ok: false, error: 'Wompi rechazó la fuente de pago.', details: json });
      }
      return res.json({
        ok: true,
        env: cfg.env,
        paymentSourceId: json.data.id,
        status: json.data.status || 'PENDING',
        type: json.data.type || type,
        plan: selectedPlan,
        amountInCents: PLAN_AMOUNTS_CENTS[selectedPlan],
      });
    } catch {
      return res.status(502).json({ ok: false, error: 'Error creando fuente de pago en Wompi.' });
    }
  });

  // 3) Ejecutar cobro recurrente (protegido por CRON_SECRET)
  app.post('/api/wompi/charge-recurring', async (req: Request, res: Response) => {
    const cfg = getWompiConfig();
    if (!cfg.cronSecret || req.header('x-cron-secret') !== cfg.cronSecret) {
      return res.status(401).json({ ok: false, error: 'No autorizado.' });
    }
    if (!cfg.privateKey || !cfg.integritySecret) {
      return res.status(503).json({ ok: false, error: 'Faltan llaves privadas/integridad de Wompi.' });
    }
    const { uid, email, paymentSourceId, plan } = req.body as {
      uid?: string;
      email?: string;
      paymentSourceId?: number;
      plan?: PlanKey;
    };
    if (!uid || !email || !paymentSourceId) {
      return res.status(400).json({ ok: false, error: 'Faltan uid, email o paymentSourceId.' });
    }
    const selectedPlan: PlanKey = plan === 'annual' ? 'annual' : 'monthly';
    const amountInCents = PLAN_AMOUNTS_CENTS[selectedPlan];
    const reference = `TC-${selectedPlan.toUpperCase()}-${uid.slice(0, 8)}-${Date.now()}`;
    const signature = buildIntegritySignature(reference, amountInCents, 'COP', cfg.integritySecret);

    try {
      const resp = await fetch(`${cfg.baseUrl}/transactions`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${cfg.privateKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount_in_cents: amountInCents,
          currency: 'COP',
          signature,
          customer_email: email.trim().toLowerCase(),
          reference,
          payment_source_id: paymentSourceId,
          payment_method: { installments: 1 },
        }),
      });
      const json = (await resp.json()) as { data?: { id?: string; status?: string; reference?: string } };
      return res.status(resp.ok ? 200 : resp.status).json({
        ok: resp.ok,
        transactionId: json.data?.id,
        status: json.data?.status,
        reference: json.data?.reference || reference,
        amountInCents,
      });
    } catch {
      return res.status(502).json({ ok: false, error: 'Error ejecutando cobro recurrente.' });
    }
  });

  // 4) Webhook oficial Wompi (verifica firma criptografica SHA-256)
  app.post('/api/wompi/webhook', (req: Request, res: Response) => {
    const cfg = getWompiConfig();
    const body = req.body as Record<string, unknown>;
    if (!verifyWompiEventChecksum(body, cfg.eventsSecret)) {
      return res.status(401).json({ ok: false, error: 'Firma de webhook inválida.' });
    }
    const event = String(body?.event || '');
    const data = (body?.data as { transaction?: { id?: string; status?: string; reference?: string; amount_in_cents?: number } })?.transaction;
    console.log('[WOMPI WEBHOOK OK]', { event, id: data?.id, status: data?.status, reference: data?.reference });
    // Siguiente paso: actualizar plan en Firestore cuando status === 'APPROVED'
    return res.status(200).json({ ok: true, received: true });
  });
}