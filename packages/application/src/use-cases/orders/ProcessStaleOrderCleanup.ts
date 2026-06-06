import type { StaleOrderCleanupStore } from '../../ports';

export interface ProcessStaleOrderCleanupInput {
  readonly triggeredAt: string;
  readonly maxAgeHours: number;
}

export interface ProcessStaleOrderCleanupResult {
  readonly ordersEvaluated: number;
  readonly ordersCancelled: number;
  readonly ordersSkipped: number;
  readonly unitsReleased: number;
}

/**
 * Cancels orders that stayed in the placed state beyond the configured age.
 */
export class ProcessStaleOrderCleanup {
  constructor(private readonly orderStore: StaleOrderCleanupStore) {}

  async execute(input: ProcessStaleOrderCleanupInput): Promise<ProcessStaleOrderCleanupResult> {
    const triggeredAt = new Date(input.triggeredAt);
    if (Number.isNaN(triggeredAt.valueOf())) {
      throw new Error('Invalid triggeredAt value for stale-order cleanup');
    }

    if (input.maxAgeHours <= 0) {
      throw new Error('maxAgeHours must be greater than zero');
    }

    const placedBefore = new Date(triggeredAt.getTime() - input.maxAgeHours * 60 * 60 * 1000);
    const orders = await this.orderStore.findStaleOrders({ placedBefore });

    let ordersCancelled = 0;
    let ordersSkipped = 0;
    let unitsReleased = 0;

    for (const order of orders) {
      if (!order.canCancel()) {
        ordersSkipped += 1;
        continue;
      }

      const cancelledOrder = order.cancel();
      const outcome = await this.orderStore.cancelOrder(cancelledOrder, order.status);

      if (outcome === 'conflict') {
        ordersSkipped += 1;
        continue;
      }

      ordersCancelled += 1;
      unitsReleased += order.items.reduce((sum, item) => sum + item.quantity, 0);
    }

    return {
      ordersEvaluated: orders.length,
      ordersCancelled,
      ordersSkipped,
      unitsReleased,
    };
  }
}
