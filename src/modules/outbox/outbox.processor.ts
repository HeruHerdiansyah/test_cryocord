import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { SchedulerRegistry } from '@nestjs/schedule';
import { ConfigService } from '@nestjs/config';
import { CronJob } from 'cron';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { OutboxService } from './outbox.service';
import { ErpNextService } from '../erpnext/erpnext.service';
import { Contract } from '../contracts/entities/contract.entity';
import { Lead } from '../leads/entities/lead.entity';
import { OutboxEvent } from './entities/outbox-event.entity';
import { InvoiceStatus, LeadStage, OutboxStatus } from '../../common/enums';

@Injectable()
export class OutboxProcessor implements OnModuleInit {
  private readonly logger = new Logger(OutboxProcessor.name);

  constructor(
    private readonly outboxService: OutboxService,
    private readonly erpNextService: ErpNextService,
    private readonly schedulerRegistry: SchedulerRegistry,
    private readonly configService: ConfigService,
    @InjectRepository(Contract)
    private readonly contractRepository: Repository<Contract>,
    @InjectRepository(Lead)
    private readonly leadRepository: Repository<Lead>,
  ) {}

  onModuleInit() {
    const pollIntervalMs = this.configService.get<number>(
      'config.outbox.pollIntervalMs',
      5000,
    );
    const seconds = Math.max(1, Math.floor(pollIntervalMs / 1000));
    const cronExpression = `*/${seconds} * * * * *`;

    const job = new CronJob(cronExpression, () => this.processOutbox());
    this.schedulerRegistry.addCronJob('outbox-processor', job);
    job.start();

    this.logger.log(
      `Outbox processor started with cron: ${cronExpression} (every ${seconds}s)`,
    );
  }

  async processOutbox(): Promise<void> {
    let events: OutboxEvent[] = [];
    try {
      events = await this.outboxService.findPendingEvents(5);
    } catch (error: any) {
      this.logger.error(
        `Failed to fetch pending outbox events: ${error?.message || error}`,
      );
      return;
    }

    for (const event of events) {
      await this.processEvent(event);
    }
  }

  private async processEvent(event: OutboxEvent): Promise<void> {
    try {
      await this.outboxService.markProcessing(event.id);

      if (event.event_type === 'CREATE_INVOICE') {
        await this.handleCreateInvoice(event);
      }

      await this.outboxService.markCompleted(event.id);
      this.logger.log(`Outbox event ${event.id} processed successfully`);
    } catch (error: any) {
      const errorMessage = error?.message || String(error);
      this.logger.error(`Outbox event ${event.id} failed: ${errorMessage}`);
      await this.outboxService.markFailed(
        event.id,
        errorMessage,
        event.retry_count,
      );
    }
  }

  private async handleCreateInvoice(event: OutboxEvent): Promise<void> {
    const { contract_id, customer_name, contract_title, amount, currency } =
      event.payload;

    const contract = await this.contractRepository.findOne({
      where: { id: contract_id },
    });
    if (!contract) {
      throw new Error(`Contract ${contract_id} not found`);
    }

    if (contract.invoice_status === InvoiceStatus.CREATED) {
      this.logger.warn(
        `Contract ${contract_id} already has invoice ${contract.erpnext_invoice_id}, skipping`,
      );
      return;
    }

    await this.erpNextService.ensureCustomer(customer_name);

    const invoiceId = await this.erpNextService.createSalesInvoice({
      customer_name,
      contract_title,
      amount,
      currency,
      contract_id,
    });

    contract.erpnext_invoice_id = invoiceId;
    contract.invoice_status = InvoiceStatus.CREATED;
    await this.contractRepository.save(contract);

    const lead = await this.leadRepository.findOne({
      where: { id: contract.lead_id },
    });
    if (lead) {
      lead.stage = LeadStage.INVOICED;
      await this.leadRepository.save(lead);
    }
  }
}
