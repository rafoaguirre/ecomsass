import type { OrderModel, OrderStatus, Payment } from '@ecomsaas/domain';

export type PaymentReconciliationSaveOutcome = 'saved' | 'conflict';

/**
 * Focused persistence port for payment reconciliation.
 *
 * The application layer decides how provider state maps back to domain updates.
 * The adapter owns querying candidate orders and persisting the resulting order
 * and payment-record changes.
 */
export interface PaymentReconciliationStore {
  findOrdersNeedingReconciliation(): Promise<OrderModel[]>;
  saveOrder(
    order: OrderModel,
    expectedStatus: OrderStatus
  ): Promise<PaymentReconciliationSaveOutcome>;
  recordPayment(payment: Payment): Promise<void>;
}
