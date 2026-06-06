import { Controller, Logger, Post, UseGuards } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import {
  ProcessLowStockAlerts,
  ProcessPaymentReconciliation,
  ProcessStaleOrderCleanup,
} from '@ecomsaas/application/use-cases';
import { AutomationInvokerGuard } from './automation-invoker.guard';

const DEFAULT_LOW_STOCK_THRESHOLD = 10;
const DEFAULT_STALE_ORDER_MAX_AGE_HOURS = 72;

@ApiExcludeController()
@SkipThrottle()
@UseGuards(AutomationInvokerGuard)
@Controller('internal/jobs')
export class InternalJobsController {
  private readonly logger = new Logger(InternalJobsController.name);

  constructor(
    private readonly paymentReconciliation: ProcessPaymentReconciliation,
    private readonly lowStockAlerts: ProcessLowStockAlerts,
    private readonly staleOrderCleanup: ProcessStaleOrderCleanup
  ) {}

  @Post('payment-reconciliation')
  async runPaymentReconciliation() {
    const triggeredAt = new Date().toISOString();
    this.logger.log(`Internal job triggered: payment-reconciliation at ${triggeredAt}`);

    const result = await this.paymentReconciliation.execute({ triggeredAt });
    return {
      job: 'payment-reconciliation',
      triggeredAt,
      result,
    };
  }

  @Post('low-stock')
  async runLowStockAlerts() {
    const triggeredAt = new Date().toISOString();
    this.logger.log(`Internal job triggered: low-stock at ${triggeredAt}`);

    const result = await this.lowStockAlerts.execute({
      triggeredAt,
      threshold: DEFAULT_LOW_STOCK_THRESHOLD,
    });

    return {
      job: 'low-stock',
      triggeredAt,
      result,
    };
  }

  @Post('stale-orders')
  async runStaleOrderCleanup() {
    const triggeredAt = new Date().toISOString();
    this.logger.log(`Internal job triggered: stale-orders at ${triggeredAt}`);

    const result = await this.staleOrderCleanup.execute({
      triggeredAt,
      maxAgeHours: DEFAULT_STALE_ORDER_MAX_AGE_HOURS,
    });

    return {
      job: 'stale-orders',
      triggeredAt,
      result,
    };
  }
}
