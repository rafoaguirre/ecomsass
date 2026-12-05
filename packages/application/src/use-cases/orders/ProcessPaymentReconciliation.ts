import {
  OrderStatus,
  PaymentStatus,
  type CurrencyCode,
  type OrderModel,
  type Payment,
} from '@ecomsaas/domain';
import type {
  IdGenerator,
  PaymentReconciliationGateway,
  PaymentReconciliationStore,
  ReconciledPaymentStatus,
} from '../../ports';

export interface ProcessPaymentReconciliationInput {
  readonly triggeredAt: string;
}

export interface ProcessPaymentReconciliationResult {
  readonly ordersEvaluated: number;
  readonly ordersConfirmed: number;
  readonly ordersFlagged: number;
  readonly paymentStatusesUpdated: number;
  readonly ordersSkipped: number;
}

/**
 * Reconciles in-flight provider payments back into internal order summaries.
 */
export class ProcessPaymentReconciliation {
  constructor(
    private readonly store: PaymentReconciliationStore,
    private readonly gateway: PaymentReconciliationGateway,
    private readonly idGenerator: IdGenerator
  ) {}

  async execute(
    input: ProcessPaymentReconciliationInput
  ): Promise<ProcessPaymentReconciliationResult> {
    const triggeredAt = new Date(input.triggeredAt);
    if (Number.isNaN(triggeredAt.valueOf())) {
      throw new Error('Invalid triggeredAt value for payment reconciliation');
    }

    let orders = await this.store.findOrdersNeedingReconciliation();
    let ordersEvaluated = 0;

    let ordersConfirmed = 0;
    let ordersFlagged = 0;
    let paymentStatusesUpdated = 0;
    let ordersSkipped = 0;
    const failures: Error[] = [];

    while (orders.length > 0) {
      ordersEvaluated += orders.length;
      for (const order of orders) {
        try {
          const providerPaymentId = order.payment.providerPaymentId;
          if (!providerPaymentId) {
            ordersSkipped += 1;
            continue;
          }

          const payment = await this.gateway.lookupPaymentStatus(providerPaymentId);

          switch (payment.state) {
            case 'paid': {
              if (!hasMatchingPaymentAmount(order, payment)) {
                const flaggedOrder = order
                  .updatePayment({
                    status: PaymentStatus.Paid,
                    providerPaymentId: payment.providerPaymentId,
                  })
                  .addNote({
                    id: this.idGenerator.generate('note'),
                    targetId: order.id,
                    target: 'notification',
                    note: buildAmountMismatchNote(order, payment, input.triggeredAt),
                    createdAt: triggeredAt,
                  });

                const outcome = await this.store.savePaymentOutcome(
                  flaggedOrder,
                  order,
                  this.createPaymentRecord(order, payment, triggeredAt, PaymentStatus.Paid)
                );
                if (outcome === 'conflict') {
                  ordersSkipped += 1;
                  continue;
                }

                ordersFlagged += 1;
                break;
              }

              const updatedOrder =
                order.status === OrderStatus.Placed
                  ? order
                      .updatePayment({
                        status: PaymentStatus.Paid,
                        providerPaymentId: payment.providerPaymentId,
                      })
                      .confirm()
                  : order.updatePayment({
                      status: PaymentStatus.Paid,
                      providerPaymentId: payment.providerPaymentId,
                    });

              const outcome = await this.store.savePaymentOutcome(
                updatedOrder,
                order,
                this.createPaymentRecord(order, payment, triggeredAt, PaymentStatus.Paid)
              );
              if (outcome === 'conflict') {
                ordersSkipped += 1;
                continue;
              }

              if (order.status === OrderStatus.Placed) {
                ordersConfirmed += 1;
              } else {
                paymentStatusesUpdated += 1;
              }
              break;
            }

            case 'processing': {
              if (order.payment.status === PaymentStatus.Processing) {
                ordersSkipped += 1;
                continue;
              }

              const updatedOrder = order.updatePayment({
                status: PaymentStatus.Processing,
                providerPaymentId: payment.providerPaymentId,
              });

              const outcome = await this.store.savePaymentOutcome(
                updatedOrder,
                order,
                this.createPaymentRecord(order, payment, triggeredAt, PaymentStatus.Processing)
              );
              if (outcome === 'conflict') {
                ordersSkipped += 1;
                continue;
              }

              paymentStatusesUpdated += 1;
              break;
            }

            case 'failed':
            case 'cancelled': {
              const targetStatus =
                payment.state === 'cancelled' ? PaymentStatus.Cancelled : PaymentStatus.Failed;

              if (order.payment.status === targetStatus) {
                ordersSkipped += 1;
                continue;
              }

              const updatedOrder = order
                .updatePayment({
                  status: targetStatus,
                  providerPaymentId: payment.providerPaymentId,
                })
                .addNote({
                  id: this.idGenerator.generate('note'),
                  targetId: order.id,
                  target: 'notification',
                  note: buildManualReviewNote(payment, input.triggeredAt),
                  createdAt: triggeredAt,
                });

              const outcome = await this.store.savePaymentOutcome(
                updatedOrder,
                order,
                this.createPaymentRecord(order, payment, triggeredAt, targetStatus)
              );
              if (outcome === 'conflict') {
                ordersSkipped += 1;
                continue;
              }

              ordersFlagged += 1;
              break;
            }

            case 'pending': {
              if (order.payment.status === PaymentStatus.Pending) {
                ordersSkipped += 1;
                continue;
              }
              const outcome = await this.store.savePaymentOutcome(
                order.updatePayment({ status: PaymentStatus.Pending }),
                order,
                this.createPaymentRecord(order, payment, triggeredAt, PaymentStatus.Pending)
              );
              if (outcome === 'conflict') {
                ordersSkipped += 1;
                continue;
              }
              paymentStatusesUpdated += 1;
              break;
            }
            case 'unknown':
            default:
              ordersSkipped += 1;
              break;
          }
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          failures.push(new Error(`Order ${order.id}: ${message}`, { cause: error }));
        }
      }

      if (orders.length < 100) break;
      const last = orders[orders.length - 1];
      if (!last) break;
      orders = await this.store.findOrdersNeedingReconciliation({
        createdAt: last.createdAt,
        id: last.id,
      });
    }

    if (failures.length > 0) {
      // Finish independent orders before asking the scheduler to retry failures.
      throw new AggregateError(failures, failures.map((error) => error.message).join('\n'));
    }
    return {
      ordersEvaluated,
      ordersConfirmed,
      ordersFlagged,
      paymentStatusesUpdated,
      ordersSkipped,
    };
  }

  private createPaymentRecord(
    order: Awaited<
      ReturnType<PaymentReconciliationStore['findOrdersNeedingReconciliation']>
    >[number],
    payment: ReconciledPaymentStatus,
    now: Date,
    status: PaymentStatus
  ): Payment {
    const amount =
      payment.amount !== undefined && payment.currency
        ? {
            amount: BigInt(payment.amount),
            currency: payment.currency.toUpperCase() as CurrencyCode,
          }
        : order.total;

    return {
      id: this.idGenerator.generate('payment'),
      orderId: order.id,
      storeId: order.storeId,
      provider: order.payment.provider ?? 'stripe',
      providerPaymentId: payment.providerPaymentId,
      // One observation per provider intent/status, stable across job retries.
      providerEventId: `reconciliation:${payment.providerPaymentId}:${status}`,
      method: order.payment.method,
      status,
      amount,
      metadata: {
        source: 'payment-reconciliation',
        rawStatus: payment.rawStatus,
        ...(payment.failureReason ? { failureReason: payment.failureReason } : {}),
      },
      createdAt: now,
      updatedAt: now,
    };
  }
}

function hasMatchingPaymentAmount(order: OrderModel, payment: ReconciledPaymentStatus): boolean {
  if (payment.amount === undefined || !payment.currency) {
    return false;
  }

  return (
    BigInt(payment.amount) === order.total.amount &&
    payment.currency.toUpperCase() === order.total.currency
  );
}

function buildAmountMismatchNote(
  order: OrderModel,
  payment: ReconciledPaymentStatus,
  triggeredAt: string
): string {
  const receivedAmount = payment.amount !== undefined ? payment.amount.toString() : 'unknown';
  const receivedCurrency = payment.currency?.toUpperCase() ?? 'unknown';

  return (
    `Payment reconciliation detected provider status ${payment.rawStatus} ` +
    `for ${payment.providerPaymentId} at ${triggeredAt}, but the paid amount did not match the order total. ` +
    `Expected ${order.total.amount} ${order.total.currency}, received ${receivedAmount} ${receivedCurrency}. ` +
    'Manual review required.'
  );
}

function buildManualReviewNote(payment: ReconciledPaymentStatus, triggeredAt: string): string {
  const base =
    `Payment reconciliation detected provider status ${payment.rawStatus} ` +
    `for ${payment.providerPaymentId} at ${triggeredAt}. Manual review required.`;

  return payment.failureReason ? `${base} Reason: ${payment.failureReason}` : base;
}
