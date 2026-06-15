import { Global, Module, Logger, Inject, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type {
  EmailSender,
  EmailMessage,
  NotificationDeliveryStore,
} from '@ecomsaas/application/ports';
import { SupabaseNotificationDeliveryStore } from '@ecomsaas/infrastructure/automation';
import type { SupabaseClient } from '@ecomsaas/infrastructure/database';
import { createEmailSender, emailTemplates } from '@ecomsaas/infrastructure/email';
import type { Queue } from '@ecomsaas/infrastructure/queue';
import { SUPABASE_CLIENT } from '../database';
import { JOB_QUEUE } from '../redis';

export const EMAIL_SENDER = Symbol('EMAIL_SENDER');
export const NOTIFICATION_DELIVERY_STORE = Symbol('NOTIFICATION_DELIVERY_STORE');

/** Job names for email-related background work. */
export const EMAIL_JOBS = {
  SEND: 'email.send',
  ORDER_CONFIRMATION: 'email.order-confirmation',
  ORDER_STATUS_UPDATE: 'email.order-status-update',
} as const;

export { emailTemplates };

export interface OrderConfirmationJobData {
  customerEmail: string;
  customerName: string;
  orderRef: string;
  totalFormatted: string;
  items: Array<{ name: string; quantity: number; priceFormatted: string }>;
  orderUrl?: string;
  /** Idempotency key — skip if already processed. */
  idempotencyKey: string;
}

export interface OrderStatusUpdateJobData {
  customerEmail: string;
  customerName: string;
  orderRef: string;
  previousStatus: string;
  newStatus: string;
  message?: string;
  orderUrl?: string;
  idempotencyKey: string;
}

const logger = new Logger('EmailModule');

@Global()
@Module({
  providers: [
    {
      provide: EMAIL_SENDER,
      useFactory: (config: ConfigService): EmailSender => {
        const { sender, mode } = createEmailSender({
          apiKey: config.get<string>('RESEND_API_KEY'),
          fromEmail: config.get<string>('EMAIL_FROM') ?? 'noreply@ecomsaas.dev',
          fromName: config.get<string>('EMAIL_FROM_NAME') ?? 'EcomSaaS',
        });

        if (mode === 'console') {
          logger.warn(
            'RESEND_API_KEY not configured — using console email sender (emails printed to stdout)'
          );
          return sender;
        }

        logger.log('Resend email sender initialized');
        return sender;
      },
      inject: [ConfigService],
    },
    {
      provide: NOTIFICATION_DELIVERY_STORE,
      useFactory: (supabase: SupabaseClient): NotificationDeliveryStore =>
        new SupabaseNotificationDeliveryStore(supabase),
      inject: [SUPABASE_CLIENT],
    },
  ],
  exports: [EMAIL_SENDER, NOTIFICATION_DELIVERY_STORE],
})
export class EmailModule implements OnModuleInit {
  constructor(
    @Inject(EMAIL_SENDER) private readonly emailSender: EmailSender,
    @Inject(JOB_QUEUE) private readonly queue: Queue,
    @Inject(NOTIFICATION_DELIVERY_STORE)
    private readonly deliveryStore: NotificationDeliveryStore
  ) {}

  async onModuleInit(): Promise<void> {
    this.registerJobHandlers();
  }

  private registerJobHandlers(): void {
    // Generic send handler
    this.queue.process<EmailMessage>(EMAIL_JOBS.SEND, async (job) => {
      await this.emailSender.send(job.data);
      logger.log(`Email sent: ${job.data.subject} → ${formatTo(job.data)}`);
    });

    // Order confirmation handler
    this.queue.process<OrderConfirmationJobData>(EMAIL_JOBS.ORDER_CONFIRMATION, async (job) => {
      await this.sendIdempotentEmail({
        channel: 'email.order-confirmation',
        idempotencyKey: job.data.idempotencyKey,
        metadata: {
          orderRef: job.data.orderRef,
          recipientEmail: job.data.customerEmail,
        },
        onDuplicate: () =>
          logger.log(`Skipping duplicate order confirmation: ${job.data.idempotencyKey}`),
        onSuccess: () =>
          logger.log(`Order confirmation sent: ${job.data.orderRef} → ${job.data.customerEmail}`),
        send: async () => {
          const html = emailTemplates.orderConfirmation({
            customerName: job.data.customerName,
            orderRef: job.data.orderRef,
            totalFormatted: job.data.totalFormatted,
            items: job.data.items,
            orderUrl: job.data.orderUrl,
          });

          await this.emailSender.send({
            to: { email: job.data.customerEmail, name: job.data.customerName },
            subject: `Order Confirmed — ${job.data.orderRef}`,
            html,
            tags: ['order-confirmation', 'transactional'],
          });
        },
      });
    });

    // Order status update handler
    this.queue.process<OrderStatusUpdateJobData>(EMAIL_JOBS.ORDER_STATUS_UPDATE, async (job) => {
      await this.sendIdempotentEmail({
        channel: 'email.order-status-update',
        idempotencyKey: job.data.idempotencyKey,
        metadata: {
          orderRef: job.data.orderRef,
          recipientEmail: job.data.customerEmail,
          nextStatus: job.data.newStatus,
        },
        onDuplicate: () =>
          logger.log(`Skipping duplicate status update: ${job.data.idempotencyKey}`),
        onSuccess: () =>
          logger.log(
            `Order status email sent: ${job.data.orderRef} (${job.data.newStatus}) → ${job.data.customerEmail}`
          ),
        send: async () => {
          const html = emailTemplates.orderStatusUpdate({
            customerName: job.data.customerName,
            orderRef: job.data.orderRef,
            previousStatus: job.data.previousStatus,
            newStatus: job.data.newStatus,
            message: job.data.message,
            orderUrl: job.data.orderUrl,
          });

          await this.emailSender.send({
            to: { email: job.data.customerEmail, name: job.data.customerName },
            subject: `Order ${job.data.orderRef} — ${job.data.newStatus}`,
            html,
            tags: ['order-status-update', 'transactional'],
          });
        },
      });
    });

    logger.log('Email job handlers registered');
  }

  private async sendIdempotentEmail(input: {
    channel: string;
    idempotencyKey: string;
    metadata?: Record<string, unknown>;
    onDuplicate: () => void;
    onSuccess: () => void;
    send: () => Promise<void>;
  }): Promise<void> {
    const claimed = await this.deliveryStore.claim({
      channel: input.channel,
      idempotencyKey: input.idempotencyKey,
      leaseSeconds: 300,
      metadata: input.metadata,
    });

    if (!claimed) {
      input.onDuplicate();
      return;
    }

    try {
      await input.send();
      await this.deliveryStore.markDelivered({
        channel: input.channel,
        idempotencyKey: input.idempotencyKey,
      });
      input.onSuccess();
    } catch (error) {
      await this.deliveryStore.markFailed({
        channel: input.channel,
        idempotencyKey: input.idempotencyKey,
        errorMessage: toErrorMessage(error),
        metadata: input.metadata,
      });
      throw error;
    }
  }
}

function formatTo(msg: EmailMessage): string {
  const to = Array.isArray(msg.to) ? msg.to : [msg.to];
  return to.map((r) => r.email).join(', ');
}

function toErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
