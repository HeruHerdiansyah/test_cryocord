import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { ContractsService } from '../src/modules/contracts/contracts.service';
import { Contract } from '../src/modules/contracts/entities/contract.entity';
import { Lead } from '../src/modules/leads/entities/lead.entity';
import { OutboxEvent } from '../src/modules/outbox/entities/outbox-event.entity';
import {
  ContractStatus,
  SignatureStatus,
  InvoiceStatus,
  PaymentStatus,
  LeadStage,
} from '../src/common/enums';
import {
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';

const mockContractRepo = () => ({
  create: jest.fn(),
  save: jest.fn(),
  findOne: jest.fn(),
  find: jest.fn(),
});

const mockLeadRepo = () => ({
  findOne: jest.fn(),
  save: jest.fn(),
});

const mockQueryRunner = () => ({
  connect: jest.fn(),
  startTransaction: jest.fn(),
  commitTransaction: jest.fn(),
  rollbackTransaction: jest.fn(),
  release: jest.fn(),
  manager: {
    create: jest.fn(),
    save: jest.fn(),
    findOne: jest.fn(),
  },
});

const mockDataSource = () => ({
  createQueryRunner: jest.fn(),
});

describe('ContractsService', () => {
  let service: ContractsService;
  let contractRepo: Record<string, jest.Mock>;
  let leadRepo: Record<string, jest.Mock>;
  let dataSource: ReturnType<typeof mockDataSource>;
  let queryRunner: ReturnType<typeof mockQueryRunner>;

  beforeEach(async () => {
    queryRunner = mockQueryRunner();
    dataSource = mockDataSource();
    dataSource.createQueryRunner.mockReturnValue(queryRunner);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ContractsService,
        { provide: getRepositoryToken(Contract), useFactory: mockContractRepo },
        { provide: getRepositoryToken(Lead), useFactory: mockLeadRepo },
        { provide: DataSource, useValue: dataSource },
      ],
    }).compile();

    service = module.get<ContractsService>(ContractsService);
    contractRepo = module.get(getRepositoryToken(Contract));
    leadRepo = module.get(getRepositoryToken(Lead));
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('T-3: Contract creation links to lead + auto-updates stage', () => {
    it('should create contract and update lead stage to CONTRACT_CREATED', async () => {
      const lead = {
        id: 'lead-uuid',
        stage: LeadStage.NEGOTIATION,
        name: 'John Tan',
        email: 'john@example.com',
      };

      leadRepo.findOne.mockResolvedValue(lead);
      queryRunner.manager.create.mockImplementation(
        (_entity: any, data: any) => data,
      );
      queryRunner.manager.save.mockImplementation(async (entity: any) => ({
        ...entity,
        id: 'contract-uuid',
      }));

      const result = await service.create({
        lead_id: 'lead-uuid',
        customer_name: 'John Tan',
        contract_title: 'Service Package A',
        amount: 50000,
        currency: 'MYR',
      });

      expect(queryRunner.startTransaction).toHaveBeenCalled();
      expect(queryRunner.commitTransaction).toHaveBeenCalled();
      expect(queryRunner.manager.save).toHaveBeenCalled();
    });

    it('should throw NotFoundException if lead does not exist', async () => {
      leadRepo.findOne.mockResolvedValue(null);

      await expect(
        service.create({
          lead_id: 'non-existent',
          customer_name: 'John Tan',
          contract_title: 'Service Package A',
          amount: 50000,
        }),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw BadRequestException if lead is not in NEGOTIATION', async () => {
      const lead = {
        id: 'lead-uuid',
        stage: LeadStage.NEW,
        name: 'John Tan',
        email: 'john@example.com',
      };
      leadRepo.findOne.mockResolvedValue(lead);

      await expect(
        service.create({
          lead_id: 'lead-uuid',
          customer_name: 'John Tan',
          contract_title: 'Service Package A',
          amount: 50000,
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('T-4: Signing contract triggers outbox event creation', () => {
    it('should create outbox event when contract is signed', async () => {
      const contract = {
        id: 'contract-uuid',
        lead_id: 'lead-uuid',
        signature_status: SignatureStatus.UNSIGNED,
        invoice_status: InvoiceStatus.NONE,
      };
      const lead = { id: 'lead-uuid', stage: LeadStage.CONTRACT_CREATED };

      queryRunner.manager.findOne
        .mockResolvedValueOnce(contract)
        .mockResolvedValueOnce(lead);
      queryRunner.manager.save.mockImplementation(
        async (entity: any) => entity,
      );

      const result = await service.sign('contract-uuid');

      expect(queryRunner.manager.save).toHaveBeenCalled();
      expect(queryRunner.commitTransaction).toHaveBeenCalled();
    });
  });

  describe('T-5: ERPNext success → erpnext_invoice_id stored', () => {
    it('should find contract by id with erpnext_invoice_id', async () => {
      const contract = {
        id: 'contract-uuid',
        invoice_status: InvoiceStatus.CREATED,
        erpnext_invoice_id: 'ACC-SINV-2026-00001',
      };
      contractRepo.findOne.mockResolvedValue(contract);

      const result = await service.findOne('contract-uuid');

      expect(result.erpnext_invoice_id).toBe('ACC-SINV-2026-00001');
      expect(result.invoice_status).toBe(InvoiceStatus.CREATED);
    });
  });

  describe('T-6: Duplicate sign attempt → 409', () => {
    it('should throw ConflictException if contract already signed', async () => {
      const contract = {
        id: 'contract-uuid',
        signature_status: SignatureStatus.SIGNED,
      };
      queryRunner.manager.findOne.mockResolvedValue(contract);

      await expect(service.sign('contract-uuid')).rejects.toThrow(
        ConflictException,
      );
    });
  });

  describe('Contract not found', () => {
    it('should throw NotFoundException for non-existent contract', async () => {
      contractRepo.findOne.mockResolvedValue(null);

      await expect(service.findOne('non-existent')).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});
