import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  FulfillmentType,
  OrderModel,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  type Order,
} from '@ecomsaas/domain';
import type { StaleOrderCleanupStore } from '../../ports';
import { ProcessStaleOrderCleanup } from './ProcessStaleOrderCleanup';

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
      status: PaymentStatus.Pending,
      amount: { amount: 2000n, currency: 'CAD' },
    },
    fulfillment: {
      type: FulfillmentType.Delivery,
    },
    notes: [],
    metadata: {},
    createdAt: new Date('2026-04-10T00:00:00.000Z'),
    updatedAt: new Date('2026-04-10T00:00:00.000Z'),
    ...overrides,
  });
}

describe('ProcessStaleOrderCleanup', () => {
  let orderStore: StaleOrderCleanupStore;
  let useCase: ProcessStaleOrderCleanup;

  beforeEach(() => {
    orderStore = {
      findStaleOrders: vi.fn(),
      cancelOrder: vi.fn(),
    };

    useCase = new ProcessStaleOrderCleanup(orderStore);
  });

  it('cancels stale placed orders and counts released units', async () => {
    vi.mocked(orderStore.findStaleOrders).mockResolvedValue([
      createOrder(),
      createOrder({
        id: 'order-2',
        referenceId: 'ORD-0002',
        items: [
          {
            id: 'item-2',
            productId: 'product-2',
            productName: 'Green Tea',
            quantity: 3,
            unitPrice: { amount: 500n, currency: 'CAD' },
            subtotal: { amount: 1500n, currency: 'CAD' },
            total: { amount: 1500n, currency: 'CAD' },
            metadata: {},
          },
        ],
      }),
    ]);
    vi.mocked(orderStore.cancelOrder).mockResolvedValue('cancelled');

    const result = await useCase.execute({
      triggeredAt: '2026-04-15T03:00:00.000Z',
      maxAgeHours: 72,
    });

    expect(orderStore.findStaleOrders).toHaveBeenCalledWith({
      placedBefore: new Date('2026-04-12T03:00:00.000Z'),
    });
    expect(orderStore.cancelOrder).toHaveBeenCalledTimes(2);
    expect(result).toEqual({
      ordersEvaluated: 2,
      ordersCancelled: 2,
      ordersSkipped: 0,
      unitsReleased: 5,
    });
  });

  it('skips orders that can no longer be cancelled', async () => {
    vi.mocked(orderStore.findStaleOrders).mockResolvedValue([
      createOrder({
        id: 'order-2',
        referenceId: 'ORD-0002',
        status: OrderStatus.Completed,
      }),
    ]);

    const result = await useCase.execute({
      triggeredAt: '2026-04-15T03:00:00.000Z',
      maxAgeHours: 24,
    });

    expect(orderStore.cancelOrder).not.toHaveBeenCalled();
    expect(result).toEqual({
      ordersEvaluated: 1,
      ordersCancelled: 0,
      ordersSkipped: 1,
      unitsReleased: 0,
    });
  });

  it('treats optimistic concurrency conflicts as skipped orders', async () => {
    vi.mocked(orderStore.findStaleOrders).mockResolvedValue([createOrder()]);
    vi.mocked(orderStore.cancelOrder).mockResolvedValue('conflict');

    const result = await useCase.execute({
      triggeredAt: '2026-04-15T03:00:00.000Z',
      maxAgeHours: 24,
    });

    expect(result).toEqual({
      ordersEvaluated: 1,
      ordersCancelled: 0,
      ordersSkipped: 1,
      unitsReleased: 0,
    });
  });
});
