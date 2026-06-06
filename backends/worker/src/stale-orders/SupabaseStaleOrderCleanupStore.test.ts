import { describe, expect, it, vi } from 'vitest';
import {
  FulfillmentType,
  OrderModel,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
} from '@ecomsaas/domain';
import { SupabaseStaleOrderCleanupStore } from './SupabaseStaleOrderCleanupStore.js';

function createOrder(): OrderModel {
  return OrderModel.fromData({
    id: 'order-1',
    storeId: 'store-1',
    userId: 'user-1',
    referenceId: 'ORD-0001',
    status: OrderStatus.Cancelled,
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
    fulfillment: { type: FulfillmentType.Delivery },
    notes: [],
    metadata: {},
    createdAt: new Date('2026-04-10T00:00:00.000Z'),
    updatedAt: new Date('2026-04-15T00:00:00.000Z'),
  });
}

function createSupabaseMock(rpcResult: { error: { code?: string; message: string } | null }) {
  return {
    rpc: vi.fn().mockResolvedValue(rpcResult),
  };
}

describe('SupabaseStaleOrderCleanupStore', () => {
  it('returns conflict when optimistic concurrency rejects the cancellation', async () => {
    const supabase = createSupabaseMock({
      error: { code: '40001', message: 'Optimistic concurrency conflict' },
    });
    const store = new SupabaseStaleOrderCleanupStore(supabase as never);

    await expect(store.cancelOrder(createOrder(), OrderStatus.Placed)).resolves.toBe('conflict');
  });

  it('throws when cancellation fails for another reason', async () => {
    const supabase = createSupabaseMock({
      error: { code: 'P0001', message: 'Inventory restore failed' },
    });
    const store = new SupabaseStaleOrderCleanupStore(supabase as never);

    await expect(store.cancelOrder(createOrder(), OrderStatus.Placed)).rejects.toThrow(
      'Failed to cancel stale order order-1: Inventory restore failed'
    );
  });
});
