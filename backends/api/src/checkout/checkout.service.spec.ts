import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PaymentMethod, PaymentStatus, ok } from '@ecomsaas/domain';
import type {
  OrderRepository,
  PaymentGateway,
  PaymentRepository,
  WebhookEventLog,
} from '@ecomsaas/application/ports';
import type { PlaceOrder, ConfirmOrder } from '@ecomsaas/application/use-cases';
import { CheckoutService } from './checkout.service';

describe('CheckoutService', () => {
  let placeOrder: PlaceOrder;
  let confirmOrder: ConfirmOrder;
  let orderRepository: OrderRepository;
  let paymentGateway: PaymentGateway;
  let webhookEventLog: WebhookEventLog;
  let paymentRepository: PaymentRepository;
  let service: CheckoutService;

  beforeEach(() => {
    placeOrder = { execute: vi.fn() } as unknown as PlaceOrder;
    confirmOrder = { execute: vi.fn() } as unknown as ConfirmOrder;
    orderRepository = {
      findById: vi.fn(),
      findByReferenceId: vi.fn(),
      findByStoreId: vi.fn(),
      findByUserId: vi.fn(),
      save: vi.fn(),
      delete: vi.fn(),
    } as unknown as OrderRepository;
    paymentGateway = {
      provider: 'stripe',
      createPaymentIntent: vi.fn(),
      confirmPaymentIntent: vi.fn(),
      cancelPaymentIntent: vi.fn(),
      constructWebhookEvent: vi.fn(),
      parseWebhookEvent: vi.fn(),
    };
    webhookEventLog = {
      isDuplicate: vi.fn(),
      record: vi.fn(),
    };
    paymentRepository = {
      record: vi.fn(),
      findByOrderId: vi.fn(),
      updateStatus: vi.fn(),
    };

    service = new CheckoutService(
      placeOrder,
      confirmOrder,
      orderRepository,
      paymentGateway,
      webhookEventLog,
      paymentRepository
    );
  });

  it('returns success immediately for a duplicate webhook replay', async () => {
    vi.mocked(paymentGateway.parseWebhookEvent).mockReturnValue({
      kind: 'PaymentConfirmed',
      provider: 'stripe',
      providerEventId: 'evt_duplicate',
      providerPaymentId: 'pi_duplicate',
      orderId: 'order-1',
      amount: 1500,
      currency: 'usd',
    });
    vi.mocked(webhookEventLog.isDuplicate).mockResolvedValue(true);

    await expect(
      service.handleWebhookEvent(new Uint8Array([1, 2, 3]), 'signature')
    ).resolves.toBeUndefined();

    expect(webhookEventLog.isDuplicate).toHaveBeenCalledWith('stripe', 'evt_duplicate');
    expect(confirmOrder.execute).not.toHaveBeenCalled();
    expect(paymentRepository.record).not.toHaveBeenCalled();
    expect(webhookEventLog.record).not.toHaveBeenCalled();
  });

  it('records a confirmed payment and webhook event for a fresh webhook', async () => {
    vi.mocked(paymentGateway.parseWebhookEvent).mockReturnValue({
      kind: 'PaymentConfirmed',
      provider: 'stripe',
      providerEventId: 'evt_fresh',
      providerPaymentId: 'pi_fresh',
      orderId: 'order-2',
      amount: 2599,
      currency: 'usd',
    });
    vi.mocked(webhookEventLog.isDuplicate).mockResolvedValue(false);
    vi.mocked(confirmOrder.execute).mockResolvedValue(
      ok({
        id: 'order-2',
        storeId: 'store-1',
        payment: { method: PaymentMethod.Stripe, status: PaymentStatus.Paid },
      } as any)
    );
    vi.mocked(paymentRepository.record).mockResolvedValue(
      ok({
        id: 'payment-1',
        orderId: 'order-2',
        storeId: 'store-1',
      } as any)
    );

    await service.handleWebhookEvent(new Uint8Array([4, 5, 6]), 'signature');

    expect(confirmOrder.execute).toHaveBeenCalledWith({
      orderId: 'order-2',
      paymentIntentId: 'pi_fresh',
      amount: 2599,
      currency: 'usd',
    });
    expect(paymentRepository.record).toHaveBeenCalledWith(
      expect.objectContaining({
        orderId: 'order-2',
        storeId: 'store-1',
        provider: 'stripe',
        providerPaymentId: 'pi_fresh',
        providerEventId: 'evt_fresh',
        method: PaymentMethod.Stripe,
        status: PaymentStatus.Paid,
        amount: { amount: BigInt(2599), currency: 'USD' },
      })
    );
    expect(webhookEventLog.record).toHaveBeenCalledWith('stripe', 'evt_fresh', 'PaymentConfirmed');
  });
});
