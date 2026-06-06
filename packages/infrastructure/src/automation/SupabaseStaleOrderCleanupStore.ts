import type {
  StaleOrderCancellationOutcome,
  StaleOrderCleanupStore,
} from '@ecomsaas/application/ports';
import { OrderStatus, type OrderModel } from '@ecomsaas/domain';
import {
  type PersistedOrderRow,
  serializeOrderForSave,
  type SupabaseClient,
  toOrderModel,
} from '../database';

export class SupabaseStaleOrderCleanupStore implements StaleOrderCleanupStore {
  constructor(private readonly supabase: SupabaseClient) {}

  async findStaleOrders(input: { placedBefore: Date }): Promise<OrderModel[]> {
    const { data, error } = await this.supabase
      .from('orders')
      .select('*, order_items(*)')
      .eq('status', OrderStatus.Placed)
      .lt('created_at', input.placedBefore.toISOString())
      .order('created_at', { ascending: true })
      .returns<PersistedOrderRow[]>();

    if (error) {
      throw new Error(`Failed to query stale orders: ${error.message}`);
    }

    return (data ?? []).map((row) => toOrderModel(row));
  }

  async cancelOrder(
    order: OrderModel,
    expectedStatus: OrderStatus
  ): Promise<StaleOrderCancellationOutcome> {
    const { orderPayload, itemPayloads } = serializeOrderForSave(order);
    const { error } = await this.supabase.rpc('cancel_order_and_release_inventory', {
      p_order: orderPayload,
      p_items: itemPayloads,
      p_expected_status: expectedStatus,
    });

    if (error) {
      if (error.code === '40001') {
        return 'conflict';
      }

      throw new Error(`Failed to cancel stale order ${order.id}: ${error.message}`);
    }

    return 'cancelled';
  }
}
