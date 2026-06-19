import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { SchedulerRegistry } from '@nestjs/schedule';
import { ConfigService } from '@nestjs/config';
import { CronJob } from 'cron';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Contract } from '../modules/contracts/entities/contract.entity';
import { OutboxEvent } from '../modules/outbox/entities/outbox-event.entity';
import { ErpNextService } from '../modules/erpnext/erpnext.service';
import { InvoiceStatus, OutboxStatus } from '../common/enums';

@Injectable()
export class ReconciliationService implements OnModuleInit {
  private readonly logger = new Logger(ReconciliationService.name);

  constructor(
    @InjectRepository(Contract)
    private readonly contractRepository: Repository<Contract>,
    @InjectRepository(OutboxEvent)
    private readonly outboxRepository: Repository<OutboxEvent>,
    private readonly erpNextService: ErpNextService,
    private readonly schedulerRegistry: SchedulerRegistry,
    private readonly configService: ConfigService,
  ) {}

  onModuleInit() {
    const cronExpression = this.configService.get<string>(
      'config.reconciliation.cron',
      '0 */15 * * * *',
    );

    const job = new CronJob(cronExpression, () => this.reconcile());
    this.schedulerRegistry.addCronJob('reconciliation', job);
    job.start();

    this.logger.log(`Reconciliation job started with cron: ${cronExpression}`);
  }

  async reconcile(): Promise<void> {
    this.logger.log('Starting reconciliation job...');

    const processingEvents = await this.outboxRepository.find({
      where: { status: OutboxStatus.PROCESSING },
    });

    for (const event of processingEvents) {
      try {
        const contract = await this.contractRepository.findOne({
          where: { id: event.contract_id },
        });
        if (!contract) continue;

        if (contract.invoice_status === InvoiceStatus.CREATED) {
          event.status = OutboxStatus.COMPLETED;
          event.processed_at = new Date();
          await this.outboxRepository.save(event);
          this.logger.log(
            `Reconciled outbox event ${event.id} — invoice already exists`,
          );
          continue;
        }

        const invoiceId = await this.erpNextService.findInvoiceByContractId(
          contract.id,
        );
        if (invoiceId) {
          contract.erpnext_invoice_id = invoiceId;
          contract.invoice_status = InvoiceStatus.CREATED;
          await this.contractRepository.save(contract);

          event.status = OutboxStatus.COMPLETED;
          event.processed_at = new Date();
          await this.outboxRepository.save(event);
          this.logger.log(
            `Reconciled contract ${contract.id} with ERPNext invoice ${invoiceId}`,
          );
        }
      } catch (error: any) {
        this.logger.warn(
          `Reconciliation failed for event ${event.id}: ${error.message}`,
        );
      }
    }

    this.logger.log('Reconciliation job completed');
  }
}
