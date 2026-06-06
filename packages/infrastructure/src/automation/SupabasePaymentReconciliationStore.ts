import type {
  PaymentReconciliationSaveOutcome,
  PaymentReconciliationStore,
} from '@ecomsaas/application/ports';
import { OrderStatus, PaymentStatus, type OrderModel, type Payment } from '@ecomsaas/domain';
import {
  type PersistedOrderRow,
  serializeOrderForSave,
  type SupabaseClient,
  toOrderModel,
} from '../database';

const RECONCILABLE_ORDER_STATUSES = [
  OrderStatus.Placed,
  OrderStatus.Confirmed,
  OrderStatus.Processing,
  OrderStatus.Packed,
  OrderStatus.InTransit,
] as const;

const RECONCILABLE_PAYMENT_STATUSES = new Set<PaymentStatus>([
  PaymentStatus.Pending,
  PaymentStatus.Initiated,
  PaymentStatus.Processing,
]);

export class SupabasePaymentReconciliationStore implements PaymentReconciliationStore {
  constructor(private readonly supabase: SupabaseClient) {}

  async findOrdersNeedingReconciliation(): Promise<OrderModel[]> {
    const { data, error } = await this.supabase
      .from('orders')
      .select('*, order_items(*)')
      .in('status', [...RECONCILABLE_ORDER_STATUSES])
      .order('created_at', { ascending: true })
      .returns<PersistedOrderRow[]>();

    if (error) {
      throw new Error(`Failed to query orders for payment reconciliation: ${error.message}`);
    }

    return (data ?? [])
      .map((row) => toOrderModel(row))
      .filter(
        (order) =>
          order.payment.provider === 'stripe' &&
          Boolean(order.payment.providerPaymentId) &&
          RECONCILABLE_PAYMENT_STATUSES.has(order.payment.status)
      );
  }

  async saveOrder(
    order: OrderModel,
    expectedStatus: OrderStatus
  ): Promise<PaymentReconciliationSaveOutcome> {
    const { orderPayload, itemPayloads } = serializeOrderForSave(order);
    const { error } = await this.supabase.rpc('save_order_atomic', {
      p_order: orderPayload,
      p_items: itemPayloads,
      p_expected_status: expectedStatus,
    });

    if (error) {
      if (error.code === '40001') {
        return 'conflict';
      }

      throw new Error(`Failed to save reconciled order ${order.id}: ${error.message}`);
    }

    return 'saved';
  }

  async recordPayment(payment: Payment): Promise<void> {
    const { error } = await this.supabase.from('payments').insert({
      id: payment.id,
      order_id: payment.orderId,
      store_id: payment.storeId,
      provider: payment.provider,
      provider_payment_id: payment.providerPaymentId ?? null,
      provider_event_id: payment.providerEventId ?? null,
      method: payment.method,
      status: payment.status,
      amount: payment.amount.amount.toString(),
      currency: payment.amount.currency,
      metadata: payment.metadata,
    });

    if (error) {
      throw new Error(`Failed to record reconciled payment: ${error.message}`);
    }
  }
}
