import type { LowStockAlertSource, LowStockAlertStore } from '@ecomsaas/application/ports';
import type { SupabaseClient } from '../database';

type VendorProfileJoin =
  | { business_name: string | null }
  | { business_name: string | null }[]
  | null;

type StoreJoin =
  | {
      id: string;
      name: string;
      slug: string;
      email: string | null;
      is_active: boolean;
      vendor_profiles?: VendorProfileJoin;
    }
  | {
      id: string;
      name: string;
      slug: string;
      email: string | null;
      is_active: boolean;
      vendor_profiles?: VendorProfileJoin;
    }[]
  | null;

type ProductRow = {
  id: string;
  name: string;
  slug: string;
  inventory: unknown;
  stores: StoreJoin;
};

type MutableLowStockAlertStore = {
  storeId: string;
  storeName: string;
  storeSlug: string;
  recipientEmail?: string;
  recipientName?: string;
  vendorName?: string;
  products: Array<LowStockAlertStore['products'][number]>;
};

export class SupabaseLowStockAlertSource implements LowStockAlertSource {
  constructor(private readonly supabase: SupabaseClient) {}

  async findStoresNeedingAlerts(input: { threshold: number }): Promise<LowStockAlertStore[]> {
    const { data, error } = await this.supabase
      .from('products')
      .select(
        'id, name, slug, inventory, stores!inner(id, name, slug, email, is_active, vendor_profiles!inner(business_name))'
      )
      .eq('is_active', true)
      .not('inventory', 'is', null)
      .returns<ProductRow[]>();

    if (error) {
      throw new Error(`Failed to query low-stock products: ${error.message}`);
    }

    const byStore = new Map<string, MutableLowStockAlertStore>();

    for (const row of data ?? []) {
      const store = getStore(row.stores);
      if (!store || !store.is_active) {
        continue;
      }

      const inventory = getLowStockInventory(row.inventory, input.threshold);
      if (!inventory) {
        continue;
      }

      const vendorName = getVendorName(store.vendor_profiles);
      const recipientEmail = store.email?.trim() || undefined;
      const entry = byStore.get(store.id) ?? {
        storeId: store.id,
        storeName: store.name,
        storeSlug: store.slug,
        recipientEmail,
        recipientName: vendorName ?? store.name,
        vendorName,
        products: [],
      };

      entry.products.push({
        productId: row.id,
        productName: row.name,
        productSlug: row.slug,
        quantity: inventory.quantity,
        threshold: inventory.threshold,
      });

      byStore.set(store.id, entry);
    }

    return [...byStore.values()]
      .map((store) => ({
        ...store,
        products: [...store.products].sort((left, right) => left.quantity - right.quantity),
      }))
      .sort((left, right) => left.storeName.localeCompare(right.storeName));
  }
}

function getStore(value: StoreJoin) {
  if (!value) {
    return null;
  }

  return Array.isArray(value) ? (value[0] ?? null) : value;
}

function getVendorName(value: VendorProfileJoin | undefined): string | undefined {
  if (!value) {
    return undefined;
  }

  if (Array.isArray(value)) {
    return value[0]?.business_name ?? undefined;
  }

  return value.business_name ?? undefined;
}

function getLowStockInventory(
  value: unknown,
  defaultThreshold: number
): { quantity: number; threshold: number } | null {
  if (!value || typeof value !== 'object') {
    return null;
  }

  const record = value as Record<string, unknown>;
  if (record['trackQuantity'] !== true) {
    return null;
  }

  const quantity = asNumber(record['quantity']);
  if (quantity === null || quantity < 0) {
    return null;
  }

  const configuredThreshold = asNumber(record['lowStockThreshold']);
  const threshold =
    configuredThreshold && configuredThreshold > 0 ? configuredThreshold : defaultThreshold;

  if (quantity > threshold) {
    return null;
  }

  return { quantity, threshold };
}

function asNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }

  return null;
}
