import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  FulfillmentType,
  OrderModel,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  type Order,
  type Payment,
} from '@ecomsaas/domain';
import type {
  IdGenerator,
  PaymentReconciliationGateway,
  PaymentReconciliationStore,
} from '../../ports';
import { ProcessPaymentReconciliation } from './ProcessPaymentReconciliation';

function createOrder(overrides: Partial<Order> = {}): OrderModel {
  return OrderModel.fromData({
    id: 'order-1',
    storeId: 'store-1',
    userId: 'user-1',
    referenceId: 'ORD-0001',
    status: OrderStatus.Placed,
    items: [
      {
        id: 'item-1',
        productId: 'product-1',
        productName: 'Coffee Beans',
        quantity: 2,
        unitPrice: { amount: 1000n, currency: 'CAD' },
        subtotal: { amount: 2000n, currency: 'CAD' },
        total: { amount: 2000n, currency: 'CAD' },
        metadata: {},
      },
    ],
    subtotal: { amount: 2000n, currency: 'CAD' },
    total: { amount: 2000n, currency: 'CAD' },
    payment: {
      method: PaymentMethod.Stripe,
      status: PaymentStatus.Initiated,
      amount: { amount: 2000n, currency: 'CAD' },
      provider: 'stripe',
      providerPaymentId: 'pi_123',
    },
    fulfillment: { type: FulfillmentType.Delivery },
    notes: [],
    metadata: {},
    createdAt: new Date('2026-04-10T00:00:00.000Z'),
    updatedAt: new Date('2026-04-10T00:00:00.000Z'),
    ...overrides,
  });
}

describe('ProcessPaymentReconciliation', () => {
  let store: PaymentReconciliationStore;
  let gateway: PaymentReconciliationGateway;
  let idGenerator: IdGenerator;
  let useCase: ProcessPaymentReconciliation;

  beforeEach(() => {
    store = {
      findOrdersNeedingReconciliation: vi.fn(),
      saveOrder: vi.fn(),
      recordPayment: vi.fn(),
    };

    gateway = {
      lookupPaymentStatus: vi.fn(),
    };

    idGenerator = {
      generate: vi.fn().mockReturnValue('generated-id'),
      generateBatch: vi.fn(),
    };

    useCase = new ProcessPaymentReconciliation(store, gateway, idGenerator);
  });

  it('confirms placed orders when the provider reports payment success', async () => {
    vi.mocked(store.findOrdersNeedingReconciliation).mockResolvedValue([createOrder()]);
    vi.mocked(gateway.lookupPaymentStatus).mockResolvedValue({
      providerPaymentId: 'pi_123',
      state: 'paid',
      rawStatus: 'succeeded',
      amount: 2000,
      currency: 'cad',
    });
    vi.mocked(store.saveOrder).mockResolvedValue('saved');

    const result = await useCase.execute({
      triggeredAt: '2026-05-09T10:00:00.000Z',
    });

    expect(store.saveOrder).toHaveBeenCalledWith(
      expect.objectContaining({
        status: OrderStatus.Confirmed,
        payment: expect.objectContaining({ status: PaymentStatus.Paid }),
      }),
      OrderStatus.Placed
    );
    expect(store.recordPayment).toHaveBeenCalledWith(
      expect.objectContaining<Partial<Payment>>({
        orderId: 'order-1',
        status: PaymentStatus.Paid,
        providerPaymentId: 'pi_123',
      })
    );
    expect(result).toEqual({
      ordersEvaluated: 1,
      ordersConfirmed: 1,
      ordersFlagged: 0,
      paymentStatusesUpdated: 0,
      ordersSkipped: 0,
    });
  });

  it('flags failed remote payments for manual review', async () => {
    vi.mocked(store.findOrdersNeedingReconciliation).mockResolvedValue([createOrder()]);
    vi.mocked(gateway.lookupPaymentStatus).mockResolvedValue({
      providerPaymentId: 'pi_123',
      state: 'failed',
      rawStatus: 'requires_payment_method',
      failureReason: 'Card declined',
    });
    vi.mocked(store.saveOrder).mockResolvedValue('saved');

    const result = await useCase.execute({
      triggeredAt: '2026-05-09T10:00:00.000Z',
    });

    expect(idGenerator.generate).toHaveBeenCalledWith('note');
    expect(store.saveOrder).toHaveBeenCalledWith(
      expect.objectContaining({
        payment: expect.objectContaining({ status: PaymentStatus.Failed }),
        notes: [
          expect.objectContaining({
            target: 'notification',
            note: expect.stringContaining('Manual review required'),
          }),
        ],
      }),
      OrderStatus.Placed
    );
    expect(store.recordPayment).toHaveBeenCalledWith(
      expect.objectContaining<Partial<Payment>>({
        status: PaymentStatus.Failed,
      })
    );
    expect(result).toEqual({
      ordersEvaluated: 1,
      ordersConfirmed: 0,
      ordersFlagged: 1,
      paymentStatusesUpdated: 0,
      ordersSkipped: 0,
    });
  });

  it('flags paid statuses for manual review when the provider amount does not match the order', async () => {
    vi.mocked(store.findOrdersNeedingReconciliation).mockResolvedValue([createOrder()]);
    vi.mocked(gateway.lookupPaymentStatus).mockResolvedValue({
      providerPaymentId: 'pi_123',
      state: 'paid',
      rawStatus: 'succeeded',
      amount: 1500,
      currency: 'usd',
    });
    vi.mocked(store.saveOrder).mockResolvedValue('saved');

    const result = await useCase.execute({
      triggeredAt: '2026-05-09T10:00:00.000Z',
    });

    expect(store.saveOrder).toHaveBeenCalledWith(
      expect.objectContaining({
        status: OrderStatus.Placed,
        payment: expect.objectContaining({ status: PaymentStatus.Paid }),
        notes: [
          expect.objectContaining({
            target: 'notification',
            note: expect.stringContaining('did not match the order total'),
          }),
        ],
      }),
      OrderStatus.Placed
    );
    expect(store.recordPayment).toHaveBeenCalledWith(
      expect.objectContaining<Partial<Payment>>({
        status: PaymentStatus.Paid,
      })
    );
    expect(result).toEqual({
      ordersEvaluated: 1,
      ordersConfirmed: 0,
      ordersFlagged: 1,
      paymentStatusesUpdated: 0,
      ordersSkipped: 0,
    });
  });

  it('updates in-flight payments to processing when the provider requires more time', async () => {
    vi.mocked(store.findOrdersNeedingReconciliation).mockResolvedValue([
      createOrder({
        status: OrderStatus.Confirmed,
        payment: {
          method: PaymentMethod.Stripe,
          status: PaymentStatus.Initiated,
          amount: { amount: 2000n, currency: 'CAD' },
          provider: 'stripe',
          providerPaymentId: 'pi_123',
        },
      }),
    ]);
    vi.mocked(gateway.lookupPaymentStatus).mockResolvedValue({
      providerPaymentId: 'pi_123',
      state: 'processing',
      rawStatus: 'processing',
      amount: 2000,
      currency: 'cad',
    });
    vi.mocked(store.saveOrder).mockResolvedValue('saved');

    const result = await useCase.execute({ triggeredAt: '2026-05-09T10:00:00.000Z' });

    expect(store.saveOrder).toHaveBeenCalledWith(
      expect.objectContaining({
        status: OrderStatus.Confirmed,
        payment: expect.objectContaining({ status: PaymentStatus.Processing }),
      }),
      OrderStatus.Confirmed
    );
    expect(result).toEqual({
      ordersEvaluated: 1,
      ordersConfirmed: 0,
      ordersFlagged: 0,
      paymentStatusesUpdated: 1,
      ordersSkipped: 0,
    });
  });

  it('skips orders when persistence hits an optimistic concurrency conflict', async () => {
    vi.mocked(store.findOrdersNeedingReconciliation).mockResolvedValue([createOrder()]);
    vi.mocked(gateway.lookupPaymentStatus).mockResolvedValue({
      providerPaymentId: 'pi_123',
      state: 'paid',
      rawStatus: 'succeeded',
      amount: 2000,
      currency: 'cad',
    });
    vi.mocked(store.saveOrder).mockResolvedValue('conflict');

    const result = await useCase.execute({ triggeredAt: '2026-05-09T10:00:00.000Z' });

    expect(store.recordPayment).not.toHaveBeenCalled();
    expect(result).toEqual({
      ordersEvaluated: 1,
      ordersConfirmed: 0,
      ordersFlagged: 0,
      paymentStatusesUpdated: 0,
      ordersSkipped: 1,
    });
  });
});
