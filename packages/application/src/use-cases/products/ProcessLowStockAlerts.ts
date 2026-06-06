import type {
  LowStockAlertNotifier,
  LowStockAlertSource,
  SendLowStockAlertInput,
} from '../../ports';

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
    private readonly alertNotifier: LowStockAlertNotifier
  ) {}

  async execute(input: ProcessLowStockAlertsInput): Promise<ProcessLowStockAlertsResult> {
    const stores = await this.alertSource.findStoresNeedingAlerts({ threshold: input.threshold });

    let alertsSent = 0;
    let storesSkipped = 0;
    let productsFlagged = 0;

    for (const store of stores) {
      productsFlagged += store.products.length;

      if (!store.recipientEmail) {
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

      await this.alertNotifier.sendLowStockAlert(notification);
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
