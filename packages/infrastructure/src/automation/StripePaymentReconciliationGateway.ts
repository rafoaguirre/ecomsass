import type {
  PaymentReconciliationGateway,
  ReconciledPaymentStatus,
} from '@ecomsaas/application/ports';

interface StripePaymentIntent {
  id: string;
  status: string;
  amount: number;
  currency: string;
  last_payment_error?: {
    message?: string | null;
  } | null;
}

interface StripePaymentClient {
  paymentIntents: {
    retrieve(paymentIntentId: string): Promise<StripePaymentIntent>;
  };
}

export class StripePaymentReconciliationGateway implements PaymentReconciliationGateway {
  constructor(private readonly stripe: StripePaymentClient) {}

  async lookupPaymentStatus(providerPaymentId: string): Promise<ReconciledPaymentStatus> {
    const paymentIntent = await this.stripe.paymentIntents.retrieve(providerPaymentId);

    return {
      providerPaymentId: paymentIntent.id,
      rawStatus: paymentIntent.status,
      amount: paymentIntent.amount,
      currency: paymentIntent.currency,
      failureReason: paymentIntent.last_payment_error?.message ?? undefined,
      state: mapStripePaymentState(paymentIntent.status),
    };
  }
}

export function mapStripePaymentState(status: string): ReconciledPaymentStatus['state'] {
  switch (status) {
    case 'succeeded':
      return 'paid';
    case 'processing':
    case 'requires_action':
    case 'requires_capture':
    case 'requires_confirmation':
      return 'processing';
    case 'requires_payment_method':
      return 'failed';
    case 'canceled':
      return 'cancelled';
    default:
      return 'unknown';
  }
}
