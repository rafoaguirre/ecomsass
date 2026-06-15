import type {
  NotificationDeliveryFailure,
  NotificationDeliveryStore,
} from '@ecomsaas/application/ports';
import type { SupabaseClient } from '../database';

export class SupabaseNotificationDeliveryStore implements NotificationDeliveryStore {
  constructor(private readonly supabase: SupabaseClient) {}

  async claim(input: {
    channel: string;
    idempotencyKey: string;
    leaseSeconds?: number;
    metadata?: Record<string, unknown>;
  }): Promise<boolean> {
    const { data, error } = await this.supabase.rpc('claim_notification_delivery', {
      p_channel: input.channel,
      p_idempotency_key: input.idempotencyKey,
      p_lease_seconds: input.leaseSeconds ?? 300,
      p_metadata: input.metadata ?? {},
    });

    if (error) {
      throw new Error(`Failed to claim notification delivery: ${error.message}`);
    }

    return Boolean(data);
  }

  async markDelivered(input: { channel: string; idempotencyKey: string }): Promise<void> {
    const { error } = await this.supabase
      .from('notification_deliveries')
      .update({
        status: 'sent',
        delivered_at: new Date().toISOString(),
        last_error: null,
      })
      .eq('channel', input.channel)
      .eq('idempotency_key', input.idempotencyKey);

    if (error) {
      throw new Error(`Failed to mark notification delivery as sent: ${error.message}`);
    }
  }

  async markFailed(input: NotificationDeliveryFailure): Promise<void> {
    const { error } = await this.supabase
      .from('notification_deliveries')
      .update({
        status: 'failed',
        last_error: input.errorMessage,
      })
      .eq('channel', input.channel)
      .eq('idempotency_key', input.idempotencyKey);

    if (error) {
      throw new Error(`Failed to mark notification delivery as failed: ${error.message}`);
    }
  }
}
