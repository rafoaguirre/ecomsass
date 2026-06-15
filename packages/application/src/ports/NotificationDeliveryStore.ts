export interface NotificationDeliveryClaim {
  readonly channel: string;
  readonly idempotencyKey: string;
  readonly leaseSeconds?: number;
  readonly metadata?: Record<string, unknown>;
}

export interface NotificationDeliveryFailure extends NotificationDeliveryClaim {
  readonly errorMessage: string;
}

/**
 * Port for durable cross-instance delivery idempotency.
 *
 * Used for notification-style side effects where duplicate sends are worse
 * than skipped retries, but failed attempts still need to be recoverable.
 */
export interface NotificationDeliveryStore {
  claim(input: NotificationDeliveryClaim): Promise<boolean>;
  markDelivered(input: NotificationDeliveryClaim): Promise<void>;
  markFailed(input: NotificationDeliveryFailure): Promise<void>;
}
