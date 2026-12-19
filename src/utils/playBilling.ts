import { doc, getDoc } from 'firebase/firestore';
import { db } from '../config/firebase';

export const PLAY_BILLING_PRODUCTS = {
  monthly: {
    sku: 'tributcalend_premium_monthly',
    tier: 'premium_monthly' as const,
    label: 'Plan Premium Mensual',
    periodLabel: 'Renovación mensual automática vía Google Play',
    defaultPriceCop: 5000,
  },
  annual: {
    sku: 'tributcalend_premium_annual',
    tier: 'premium_annual' as const,
    label: 'Plan Premium Anual',
    periodLabel: 'Renovación anual automática vía Google Play',
    defaultPriceCop: 50000,
  },
} as const;

export const GOOGLE_PLAY_SUBSCRIPTIONS_URL =
  'https://play.google.com/store/account/subscriptions';

export const PLAY_PACKAGE_ID = 'com.tributcalend.app';

export interface PlayBillingProductDetails {
  itemId: string;
  title: string;
  price?: { currency: string; value: string };
  description?: string;
  subscriptionPeriod?: string;
}

interface DigitalGoodsService {
  getDetails: (itemIds: string[]) => Promise<PlayBillingProductDetails[]>;
  listPurchases: () => Promise<Array<{ itemId: string; purchaseToken: string }>>;
  consume?: (purchaseToken: string) => Promise<void>;
}

declare global {
  interface Window {
    getDigitalGoodsService?: (serviceProvider: string) => Promise<DigitalGoodsService>;
  }
}

export interface PlayBillingPurchaseResult {
  ok: boolean;
  mode: 'digital_goods_api' | 'play_store_pending';
  sku: string;
  purchaseToken?: string;
  message: string;
}

export function isGooglePlayTwaOrAndroidApp(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const isCapacitor = Boolean(
    (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.()
  );
  const isAndroidTwa =
    document.referrer.startsWith('android-app://') ||
    typeof window.getDigitalGoodsService === 'function';
  return isCapacitor || isAndroidTwa;
}

export async function isDigitalGoodsBillingAvailable(): Promise<boolean> {
  if (typeof window === 'undefined' || typeof window.getDigitalGoodsService !== 'function') {
    return false;
  }
  try {
    const service = await window.getDigitalGoodsService('https://play.google.com/billing');
    return Boolean(service);
  } catch {
    return false;
  }
}

export async function fetchPlayStoreProductDetails(): Promise<PlayBillingProductDetails[]> {
  if (typeof window === 'undefined' || typeof window.getDigitalGoodsService !== 'function') {
    return [];
  }
  try {
    const service = await window.getDigitalGoodsService('https://play.google.com/billing');
    if (!service) return [];
    return await service.getDetails([
      PLAY_BILLING_PRODUCTS.monthly.sku,
      PLAY_BILLING_PRODUCTS.annual.sku,
    ]);
  } catch {
    return [];
  }
}

/**
 * Initiates a Google Play Billing / Digital Goods API recurring subscription flow.
 * Complies 100% with Google Play Payments Policy (no external Wompi checkout links inside the app).
 */
export async function startGooglePlaySubscription(
  planKey: 'monthly' | 'annual'
): Promise<PlayBillingPurchaseResult> {
  const product = PLAY_BILLING_PRODUCTS[planKey];

  // 1. Try Digital Goods API + Payment Request API (native Chrome TWA / Google Play Store)
  if (
    typeof window !== 'undefined' &&
    typeof window.getDigitalGoodsService === 'function' &&
    typeof window.PaymentRequest === 'function'
  ) {
    try {
      const service = await window.getDigitalGoodsService('https://play.google.com/billing');
      if (service) {
        const paymentMethods: PaymentMethodData[] = [
          {
            supportedMethods: 'https://play.google.com/billing',
            data: { sku: product.sku },
          },
        ];
        const paymentDetails: PaymentDetailsInit = {
          total: {
            label: `${product.label} · TRIBUTCALEND`,
            amount: {
              currency: 'COP',
              value: String(product.defaultPriceCop),
            },
          },
        };
        const request = new PaymentRequest(paymentMethods, paymentDetails);
        const paymentResponse = await request.show();
        const details = (paymentResponse.details || {}) as { purchaseToken?: string };
        await paymentResponse.complete('success');

        return {
          ok: true,
          mode: 'digital_goods_api',
          sku: product.sku,
          purchaseToken: details.purchaseToken || `GP-${Date.now()}`,
          message: `Suscripción ${product.label} autorizada con Google Play Billing. Verificando estado en Firestore...`,
        };
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.toLowerCase().includes('abort') || msg.toLowerCase().includes('cancel')) {
        return {
          ok: false,
          mode: 'digital_goods_api',
          sku: product.sku,
          message: 'Compra cancelada en Google Play. Puedes intentarlo nuevamente cuando gustes.',
        };
      }
    }
  }

  // 2. Clean non-external-gateway guidance when running in standard desktop/mobile web browser
  return {
    ok: false,
    mode: 'play_store_pending',
    sku: product.sku,
    message: `Suscripción lista para Google Play Billing (${product.sku}). Cuando abras TRIBUTCALEND instalada desde Google Play Store, el cobro recurrente nativo de Google Play se completará en 1 toque sin salir de la app.`,
  };
}

/**
 * Verifies active subscription status directly in Firestore users/{uid}.
 */
export async function verifyFirestoreSubscriptionStatus(uid: string): Promise<{
  active: boolean;
  tier: string;
  expiresAt?: string;
  autoRenewing: boolean;
}> {
  if (!uid) {
    return { active: false, tier: 'free', autoRenewing: false };
  }
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) {
      return { active: false, tier: 'free', autoRenewing: false };
    }
    const data = snap.data() as {
      plan?: string;
      isPremium?: boolean;
      subscriptionTier?: string;
      subscriptionExpiresAt?: string;
      autoDebitEnabled?: boolean;
    };
    const tier = data.subscriptionTier || (data.isPremium ? 'premium_monthly' : 'free');
    const expiresAt = data.subscriptionExpiresAt;
    const notExpired = !expiresAt || new Date(expiresAt).getTime() > Date.now();
    const active = Boolean((data.plan === 'premium' || data.isPremium) && notExpired);
    return {
      active,
      tier,
      expiresAt,
      autoRenewing: Boolean(data.autoDebitEnabled ?? active),
    };
  } catch {
    return { active: false, tier: 'free', autoRenewing: false };
  }
}

export function getGooglePlayManageSubscriptionUrl(sku?: string): string {
  if (sku) {
    return `${GOOGLE_PLAY_SUBSCRIPTIONS_URL}?sku=${encodeURIComponent(sku)}&package=${encodeURIComponent(PLAY_PACKAGE_ID)}`;
  }
  return `${GOOGLE_PLAY_SUBSCRIPTIONS_URL}?package=${encodeURIComponent(PLAY_PACKAGE_ID)}`;
}
