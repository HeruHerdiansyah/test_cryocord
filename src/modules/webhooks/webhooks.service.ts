import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Contract } from '../contracts/entities/contract.entity';
import { Lead } from '../leads/entities/lead.entity';
import { OutboxEvent } from '../outbox/entities/outbox-event.entity';
import { EsignatureWebhookDto } from './dto/esignature-webhook.dto';
import { PaymentWebhookDto } from './dto/payment-webhook.dto';
import {
  ContractStatus,
  SignatureStatus,
  InvoiceStatus,
  PaymentStatus,
  LeadStage,
} from '../../common/enums';

@Injectable()
export class WebhooksService {
  private readonly logger = new Logger(WebhooksService.name);

  constructor(
    @InjectRepository(Contract)
    private readonly contractRepository: Repository<Contract>,
    @InjectRepository(Lead)
    private readonly leadRepository: Repository<Lead>,
    private readonly dataSource: DataSource,
  ) {}

  async handleEsignatureWebhook(
    dto: EsignatureWebhookDto,
  ): Promise<{ message: string }> {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const contract = await queryRunner.manager.findOne(Contract, {
        where: { id: dto.contract_id },
        lock: { mode: 'pessimistic_write' },
      });

      if (!contract) {
        throw new NotFoundException(
          `Contract with id ${dto.contract_id} not found`,
        );
      }

      if (contract.signature_provider_event_id === dto.provider_event_id) {
        throw new ConflictException(
          'Duplicate provider_event_id — webhook already processed',
        );
      }

      if (contract.signature_status === SignatureStatus.SIGNED) {
        throw new ConflictException('Contract is already signed');
      }

      contract.signature_status = SignatureStatus.SIGNED;
      contract.status = ContractStatus.SIGNED;
      contract.invoice_status = InvoiceStatus.PENDING;
      contract.signature_provider_event_id = dto.provider_event_id;
      await queryRunner.manager.save(contract);

      const lead = await queryRunner.manager.findOne(Lead, {
        where: { id: contract.lead_id },
      });
      if (lead) {
        lead.stage = LeadStage.SIGNED;
        await queryRunner.manager.save(lead);
      }

      const outboxEvent = queryRunner.manager.create(OutboxEvent, {
        event_type: 'CREATE_INVOICE',
        contract_id: contract.id,
        idempotency_key: contract.id,
        payload: {
          contract_id: contract.id,
          customer_name: contract.customer_name,
          contract_title: contract.contract_title,
          amount: contract.amount,
          currency: contract.currency,
        },
      });
      await queryRunner.manager.save(outboxEvent);

      await queryRunner.commitTransaction();
      this.logger.log(
        `E-signature webhook processed for contract ${dto.contract_id}`,
      );
      return { message: 'Contract signed and invoice creation queued' };
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  async handlePaymentWebhook(
    dto: PaymentWebhookDto,
  ): Promise<{ message: string }> {
    const contract = await this.contractRepository.findOne({
      where: { id: dto.contract_id },
    });

    if (!contract) {
      throw new NotFoundException(
        `Contract with id ${dto.contract_id} not found`,
      );
    }

    if (contract.payment_provider_event_id === dto.provider_event_id) {
      throw new ConflictException(
        'Duplicate provider_event_id — webhook already processed',
      );
    }

    if (contract.payment_status === PaymentStatus.PAID) {
      throw new ConflictException('Contract is already paid');
    }

    if (contract.invoice_status !== InvoiceStatus.CREATED) {
      throw new BadRequestException(
        `Contract must have invoice_status=CREATED before payment. Current: ${contract.invoice_status}`,
      );
    }

    contract.payment_status = PaymentStatus.PAID;
    contract.payment_provider_event_id = dto.provider_event_id;
    await this.contractRepository.save(contract);

    const lead = await this.leadRepository.findOne({
      where: { id: contract.lead_id },
    });
    if (lead) {
      lead.stage = LeadStage.PAID;
      await this.leadRepository.save(lead);
    }

    this.logger.log(
      `Payment webhook processed for contract ${dto.contract_id}`,
    );
    return { message: 'Payment status updated to PAID' };
  }
}
