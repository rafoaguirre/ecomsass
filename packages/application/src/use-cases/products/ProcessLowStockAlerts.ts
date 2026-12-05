import type {
  LowStockAlertNotifier,
  LowStockAlertSource,
  NotificationDeliveryStore,
  SendLowStockAlertInput,
} from '../../ports';
import { NotificationDeliveryBusyError } from '../../ports';

export interface ProcessLowStockAlertsInput {
  readonly triggeredAt: string;
  readonly threshold: number;
}

export interface ProcessLowStockAlertsResult {
  readonly storesEvaluated: number;
  readonly alertsSent: number;
  readonly storesSkipped: number;
  readonly productsFlagged: number;
}

/**
 * Coordinates daily low-stock alerts without exposing worker transport details
 * to the application layer.
 */
export class ProcessLowStockAlerts {
  constructor(
    private readonly alertSource: LowStockAlertSource,
    private readonly alertNotifier: LowStockAlertNotifier,
    private readonly deliveryStore: NotificationDeliveryStore
  ) {}

  async execute(input: ProcessLowStockAlertsInput): Promise<ProcessLowStockAlertsResult> {
    const stores = await this.alertSource.findStoresNeedingAlerts({ threshold: input.threshold });

    let alertsSent = 0;
    let storesSkipped = 0;
    let productsFlagged = 0;

    for (const store of stores) {
      productsFlagged += store.products.length;

      if (!store.alertsEnabled || !store.recipientEmail) {
        storesSkipped += 1;
        continue;
      }

      const idempotencyKey = buildLowStockAlertIdempotencyKey(
        store.storeId,
        input.triggeredAt,
        input.threshold
      );
      const channel = 'email.low-stock-alert';
      const claimed = await this.deliveryStore.claim({
        channel,
        idempotencyKey,
        leaseSeconds: 900,
        metadata: {
          storeId: store.storeId,
          threshold: input.threshold,
          triggeredAt: input.triggeredAt,
        },
      });

      if (claimed.status === 'busy') {
        throw new NotificationDeliveryBusyError(claimed.retryAfterSeconds);
      }
      if (claimed.status === 'already_sent') {
        storesSkipped += 1;
        continue;
      }

      const notification: SendLowStockAlertInput = {
        triggeredAt: input.triggeredAt,
        threshold: input.threshold,
        storeId: store.storeId,
        storeName: store.storeName,
        storeSlug: store.storeSlug,
        recipientEmail: store.recipientEmail,
        recipientName: store.recipientName ?? store.vendorName ?? store.storeName,
        vendorName: store.vendorName,
        products: store.products,
      };

      try {
        await this.alertNotifier.sendLowStockAlert(notification);
        await this.deliveryStore.markDelivered({
          channel,
          idempotencyKey,
          leaseToken: claimed.leaseToken,
        });
      } catch (error) {
        await this.deliveryStore.markFailed({
          leaseToken: claimed.leaseToken,
          channel,
          idempotencyKey,
          errorMessage: toErrorMessage(error),
        });
        throw error;
      }

      alertsSent += 1;
    }

    return {
      storesEvaluated: stores.length,
      alertsSent,
      storesSkipped,
      productsFlagged,
    };
  }
}

function buildLowStockAlertIdempotencyKey(
  storeId: string,
  triggeredAt: string,
  threshold: number
): string {
  const parsed = new Date(triggeredAt);
  const dayBucket = Number.isNaN(parsed.valueOf())
    ? triggeredAt.slice(0, 10)
    : parsed.toISOString().slice(0, 10);
  return `low-stock:${storeId}:${dayBucket}:${threshold}`;
}

function toErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
