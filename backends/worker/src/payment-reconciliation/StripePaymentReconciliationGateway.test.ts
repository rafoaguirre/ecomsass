import { describe, expect, it, vi } from 'vitest';
import {
  StripePaymentReconciliationGateway,
  mapStripePaymentState,
} from './StripePaymentReconciliationGateway.js';

describe('mapStripePaymentState', () => {
  it('maps succeeded intents to paid', () => {
    expect(mapStripePaymentState('succeeded')).toBe('paid');
  });

  it('maps requires_payment_method to failed', () => {
    expect(mapStripePaymentState('requires_payment_method')).toBe('failed');
  });

  it('maps requires_action to processing', () => {
    expect(mapStripePaymentState('requires_action')).toBe('processing');
  });
});

describe('StripePaymentReconciliationGateway', () => {
  it('returns normalized provider status details', async () => {
    const stripe = {
      paymentIntents: {
        retrieve: vi.fn().mockResolvedValue({
          id: 'pi_123',
          status: 'succeeded',
          amount: 2000,
          currency: 'cad',
          last_payment_error: null,
        }),
      },
    };

    const gateway = new StripePaymentReconciliationGateway(stripe);

    await expect(gateway.lookupPaymentStatus('pi_123')).resolves.toEqual({
      providerPaymentId: 'pi_123',
      state: 'paid',
      rawStatus: 'succeeded',
      amount: 2000,
      currency: 'cad',
      failureReason: undefined,
    });
  });
});
