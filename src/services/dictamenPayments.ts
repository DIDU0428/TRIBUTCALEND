import { Capacitor } from '@capacitor/core';

export const DICTAMEN_PRICE_COP = 5000;
export const DICTAMEN_PLAY_SKU = 'dictamen_fiscal_5k';

export interface DictamenPaymentResult {
  ok: boolean;
  channel: 'google_play' | 'wompi';
  message: string;
  checkoutUrl?: string;
}

export function isAndroidNativeApp(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export async function startDictamenPayment(params: {
  taxYear: number;
  identification: string;
  userName: string;
}): Promise<DictamenPaymentResult> {
  if (isAndroidNativeApp()) {
    try {
      const bridge = (window as unknown as {
        GooglePlayBilling?: { purchaseConsumable?: (sku: string) => Promise<{ ok?: boolean; message?: string }> };
      }).GooglePlayBilling;

      if (bridge?.purchaseConsumable) {
        const res = await bridge.purchaseConsumable(DICTAMEN_PLAY_SKU);
        if (res?.ok) {
          return { ok: true, channel: 'google_play', message: 'Pago confirmado vía Google Play Billing.' };
        }
        return { ok: false, channel: 'google_play', message: res?.message || 'Pago cancelado en Google Play.' };
      }
    } catch (err) {
      return {
        ok: false,
        channel: 'google_play',
        message: err instanceof Error ? err.message : 'Error iniciando Google Play Billing.',
      };
    }

    return {
      ok: false,
      channel: 'google_play',
      message: `Android usa Google Play Billing (${DICTAMEN_PLAY_SKU} · $5.000 COP). Activa este producto consumible en Google Play Console para habilitar el cobro real.`,
    };
  }

  try {
    const resp = await fetch('/api/wompi/dictamen-checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        amountInCents: DICTAMEN_PRICE_COP * 100,
        currency: 'COP',
        taxYear: params.taxYear,
        identification: params.identification,
        userName: params.userName,
        reference: `TC-DICT-${params.taxYear}-${Date.now()}`,
      }),
    });

    const data = (await resp.json().catch(() => ({}))) as { checkoutUrl?: string; error?: string };
    if (resp.ok && data.checkoutUrl) {
      window.open(data.checkoutUrl, '_blank', 'noopener,noreferrer');
      return { ok: true, channel: 'wompi', checkoutUrl: data.checkoutUrl, message: 'Se abrió la pasarela segura Wompi ($5.000 COP).' };
    }

    return {
      ok: false,
      channel: 'wompi',
      message: data.error || 'Configura WOMPI_PUBLIC_KEY, WOMPI_INTEGRITY_SECRET y WOMPI_ENV en los secretos del servidor.',
    };
  } catch {
    return {
      ok: false,
      channel: 'wompi',
      message: 'No se pudo conectar con Wompi. Verifica los secretos del servidor.',
    };
  }
}