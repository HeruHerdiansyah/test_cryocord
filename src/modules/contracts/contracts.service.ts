import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Contract } from './entities/contract.entity';
import { CreateContractDto } from './dto/create-contract.dto';
import { ContractQueryDto, ContractSortBy } from './dto/contract-query.dto';
import { SortDirection } from '../../common/enums';
import { Lead } from '../leads/entities/lead.entity';
import { OutboxEvent } from '../outbox/entities/outbox-event.entity';
import {
  ContractStatus,
  SignatureStatus,
  InvoiceStatus,
  PaymentStatus,
  LeadStage,
} from '../../common/enums';

@Injectable()
export class ContractsService {
  constructor(
    @InjectRepository(Contract)
    private readonly contractRepository: Repository<Contract>,
    @InjectRepository(Lead)
    private readonly leadRepository: Repository<Lead>,
    private readonly dataSource: DataSource,
  ) {}

  async create(dto: CreateContractDto): Promise<Contract> {
    const lead = await this.leadRepository.findOne({
      where: { id: dto.lead_id },
    });
    if (!lead) {
      throw new NotFoundException(`Lead with id ${dto.lead_id} not found`);
    }
    if (lead.stage !== LeadStage.NEGOTIATION) {
      throw new BadRequestException(
        `Lead must be in NEGOTIATION stage to create a contract. Current stage: ${lead.stage}`,
      );
    }

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const contract = queryRunner.manager.create(Contract, {
        ...dto,
        status: ContractStatus.DRAFT,
        signature_status: SignatureStatus.UNSIGNED,
        invoice_status: InvoiceStatus.NONE,
        payment_status: PaymentStatus.UNPAID,
      });
      const savedContract = await queryRunner.manager.save(contract);

      lead.stage = LeadStage.CONTRACT_CREATED;
      await queryRunner.manager.save(lead);

      await queryRunner.commitTransaction();
      return savedContract;
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  async findAll(query: ContractQueryDto) {
    const page = query.page || 1;
    const limit = query.limit || 10;
    const sortBy = query.sortBy || ContractSortBy.CREATED_AT;
    const sortDir = query.sortDir || SortDirection.DESC;
    const search = query.search?.trim();

    const qb = this.contractRepository
      .createQueryBuilder('contract')
      .leftJoinAndSelect('contract.lead', 'lead');

    if (search) {
      qb.where(
        'contract.customer_name ILIKE :search OR contract.contract_title ILIKE :search',
        { search: `%${search}%` },
      );
    }

    qb.orderBy(`contract.${sortBy}`, sortDir)
      .skip((page - 1) * limit)
      .take(limit);

    const [data, total] = await qb.getManyAndCount();

    return {
      success: true,
      message: 'Data retrieved successfully',
      data,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
        sortBy,
        sortDir,
        search: search || null,
      },
    };
  }

  async findOne(id: string): Promise<Contract> {
    const contract = await this.contractRepository.findOne({
      where: { id },
      relations: ['lead'],
    });
    if (!contract) {
      throw new NotFoundException(`Contract with id ${id} not found`);
    }
    return contract;
  }

  async sign(id: string, providerEventId?: string): Promise<Contract> {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const contract = await queryRunner.manager.findOne(Contract, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!contract) {
        throw new NotFoundException(`Contract with id ${id} not found`);
      }

      if (contract.signature_status === SignatureStatus.SIGNED) {
        throw new ConflictException('Contract is already signed');
      }

      if (
        providerEventId &&
        contract.signature_provider_event_id === providerEventId
      ) {
        throw new ConflictException('Duplicate provider_event_id');
      }

      contract.signature_status = SignatureStatus.SIGNED;
      contract.status = ContractStatus.SIGNED;
      contract.invoice_status = InvoiceStatus.PENDING;
      if (providerEventId) {
        contract.signature_provider_event_id = providerEventId;
      }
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
      return contract;
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }
}
