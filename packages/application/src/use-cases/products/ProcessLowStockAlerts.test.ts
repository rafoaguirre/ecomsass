import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ProcessLowStockAlerts } from './ProcessLowStockAlerts';
import type { LowStockAlertNotifier, LowStockAlertSource } from '../../ports';

describe('ProcessLowStockAlerts', () => {
  let alertSource: LowStockAlertSource;
  let alertNotifier: LowStockAlertNotifier;
  let useCase: ProcessLowStockAlerts;

  beforeEach(() => {
    alertSource = {
      findStoresNeedingAlerts: vi.fn(),
    };

    alertNotifier = {
      sendLowStockAlert: vi.fn(),
    };

    useCase = new ProcessLowStockAlerts(alertSource, alertNotifier);
  });

  it('sends one alert per store with a recipient email', async () => {
    vi.mocked(alertSource.findStoresNeedingAlerts).mockResolvedValue([
      {
        storeId: 'store-1',
        storeName: 'Northwind',
        storeSlug: 'northwind',
        recipientEmail: 'owner@northwind.test',
        vendorName: 'Northwind Vendor',
        products: [
          {
            productId: 'prod-1',
            productName: 'Coffee Beans',
            productSlug: 'coffee-beans',
            quantity: 3,
            threshold: 5,
          },
        ],
      },
      {
        storeId: 'store-2',
        storeName: 'Southwind',
        storeSlug: 'southwind',
        recipientEmail: 'owner@southwind.test',
        recipientName: 'Jamie',
        vendorName: 'Southwind Vendor',
        products: [
          {
            productId: 'prod-2',
            productName: 'Green Tea',
            productSlug: 'green-tea',
            quantity: 1,
            threshold: 5,
          },
          {
            productId: 'prod-3',
            productName: 'Black Tea',
            productSlug: 'black-tea',
            quantity: 2,
            threshold: 5,
          },
        ],
      },
    ]);

    const result = await useCase.execute({
      triggeredAt: '2026-05-09T00:00:00.000Z',
      threshold: 5,
    });

    expect(result).toEqual({
      storesEvaluated: 2,
      alertsSent: 2,
      storesSkipped: 0,
      productsFlagged: 3,
    });
    expect(alertNotifier.sendLowStockAlert).toHaveBeenCalledTimes(2);
    expect(alertNotifier.sendLowStockAlert).toHaveBeenCalledWith(
      expect.objectContaining({
        storeId: 'store-1',
        recipientName: 'Northwind Vendor',
      })
    );
  });

  it('skips stores without a recipient email', async () => {
    vi.mocked(alertSource.findStoresNeedingAlerts).mockResolvedValue([
      {
        storeId: 'store-1',
        storeName: 'Northwind',
        storeSlug: 'northwind',
        products: [
          {
            productId: 'prod-1',
            productName: 'Coffee Beans',
            productSlug: 'coffee-beans',
            quantity: 3,
            threshold: 5,
          },
        ],
      },
    ]);

    const result = await useCase.execute({
      triggeredAt: '2026-05-09T00:00:00.000Z',
      threshold: 5,
    });

    expect(result).toEqual({
      storesEvaluated: 1,
      alertsSent: 0,
      storesSkipped: 1,
      productsFlagged: 1,
    });
    expect(alertNotifier.sendLowStockAlert).not.toHaveBeenCalled();
  });
});
