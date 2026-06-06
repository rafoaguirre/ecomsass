import { describe, expect, it, vi } from 'vitest';
import {
  FulfillmentType,
  OrderModel,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
} from '@ecomsaas/domain';
import type { PersistedOrderRow } from '@ecomsaas/infrastructure/database';
import { SupabasePaymentReconciliationStore } from './SupabasePaymentReconciliationStore.js';

function createOrderRow(overrides: Partial<PersistedOrderRow> = {}): PersistedOrderRow {
  return {
    id: 'order-1',
    store_id: 'store-1',
    user_id: 'user-1',
    reference_id: 'ORD-0001',
    status: OrderStatus.Placed,
    subtotal_amount: '2000',
    subtotal_currency: 'CAD',
    tax_amount: null,
    tax_currency: null,
    discount_amount: null,
    discount_currency: null,
    delivery_fee_amount: null,
    delivery_fee_currency: null,
    total_amount: '2000',
    total_currency: 'CAD',
    payment: {
      method: 'STRIPE',
      status: 'INITIATED',
      amount_value: '2000',
      amount_currency: 'CAD',
      provider: 'stripe',
      providerPaymentId: 'pi_123',
    },
    fulfillment: { type: 'DELIVERY' },
    notes: [],
    metadata: {},
    created_at: '2026-05-09T00:00:00.000Z',
    updated_at: '2026-05-09T00:00:00.000Z',
    order_items: [
      {
        id: 'item-1',
        order_id: 'order-1',
        product_id: 'product-1',
        product_name: 'Coffee Beans',
        variant_id: null,
        variant_name: null,
        quantity: 2,
        unit_price_amount: '1000',
        unit_price_currency: 'CAD',
        subtotal_amount: '2000',
        subtotal_currency: 'CAD',
        discount_amount: null,
        discount_currency: null,
        total_amount: '2000',
        total_currency: 'CAD',
        metadata: {},
      },
    ],
    ...overrides,
  };
}

function createOrderModel(): OrderModel {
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
    createdAt: new Date('2026-05-09T00:00:00.000Z'),
    updatedAt: new Date('2026-05-09T00:00:00.000Z'),
  });
}

describe('SupabasePaymentReconciliationStore', () => {
  it('returns only stripe orders with an in-flight payment status', async () => {
    const query = {
      select: vi.fn().mockReturnThis(),
      in: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
      returns: vi.fn().mockResolvedValue({
        data: [
          createOrderRow(),
          createOrderRow({
            id: 'order-2',
            reference_id: 'ORD-0002',
            payment: {
              method: 'STRIPE',
              status: 'PAID',
              amount_value: '2000',
              amount_currency: 'CAD',
              provider: 'stripe',
              providerPaymentId: 'pi_456',
            },
          }),
        ],
        error: null,
      }),
    };
    const supabase = {
      from: vi.fn().mockReturnValue(query),
      rpc: vi.fn(),
    };

    const store = new SupabasePaymentReconciliationStore(supabase as never);

    await expect(store.findOrdersNeedingReconciliation()).resolves.toHaveLength(1);
    expect(query.in).toHaveBeenCalledWith('status', [
      OrderStatus.Placed,
      OrderStatus.Confirmed,
      OrderStatus.Processing,
      OrderStatus.Packed,
      OrderStatus.InTransit,
    ]);
  });

  it('returns conflict when optimistic concurrency rejects the save', async () => {
    const supabase = {
      from: vi.fn(),
      rpc: vi.fn().mockResolvedValue({
        error: { code: '40001', message: 'Optimistic concurrency conflict' },
      }),
    };
    const store = new SupabasePaymentReconciliationStore(supabase as never);

    await expect(store.saveOrder(createOrderModel(), OrderStatus.Placed)).resolves.toBe('conflict');
  });
});
