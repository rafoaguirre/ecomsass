import type { OrderStatus, OrderModel } from '@ecomsaas/domain';

export interface FindStaleOrdersInput {
  readonly placedBefore: Date;
}

export type StaleOrderCancellationOutcome = 'cancelled' | 'conflict';

/**
 * Focused port for the worker-driven stale-order cleanup flow.
 *
 * The application layer decides which orders are eligible for cancellation.
 * The adapter owns the atomic persistence side effects required to persist the
 * cancellation and restore inventory together.
 */
export interface StaleOrderCleanupStore {
  findStaleOrders(input: FindStaleOrdersInput): Promise<OrderModel[]>;
  cancelOrder(
    order: OrderModel,
    expectedStatus: OrderStatus
  ): Promise<StaleOrderCancellationOutcome>;
}
