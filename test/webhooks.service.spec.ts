import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { WebhooksService } from '../src/modules/webhooks/webhooks.service';
import { Contract } from '../src/modules/contracts/entities/contract.entity';
import { Lead } from '../src/modules/leads/entities/lead.entity';
import {
  ContractStatus,
  SignatureStatus,
  InvoiceStatus,
  PaymentStatus,
  LeadStage,
} from '../src/common/enums';
import {
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';

const mockContractRepo = () => ({
  findOne: jest.fn(),
  save: jest.fn(),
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

describe('WebhooksService', () => {
  let service: WebhooksService;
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
        WebhooksService,
        { provide: getRepositoryToken(Contract), useFactory: mockContractRepo },
        { provide: getRepositoryToken(Lead), useFactory: mockLeadRepo },
        { provide: DataSource, useValue: dataSource },
      ],
    }).compile();

    service = module.get<WebhooksService>(WebhooksService);
    contractRepo = module.get(getRepositoryToken(Contract));
    leadRepo = module.get(getRepositoryToken(Lead));
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('T-7: Payment webhook updates payment_status, does NOT create invoice', () => {
    it('should update payment_status to PAID without creating invoice', async () => {
      const contract = {
        id: 'contract-uuid',
        lead_id: 'lead-uuid',
        invoice_status: InvoiceStatus.CREATED,
        payment_status: PaymentStatus.UNPAID,
        payment_provider_event_id: null,
      };
      const lead = { id: 'lead-uuid', stage: LeadStage.INVOICED };

      contractRepo.findOne.mockResolvedValue(contract);
      contractRepo.save.mockImplementation(async (entity: any) => entity);
      leadRepo.findOne.mockResolvedValue(lead);
      leadRepo.save.mockImplementation(async (entity: any) => entity);

      const result = await service.handlePaymentWebhook({
        contract_id: 'contract-uuid',
        payment_status: 'PAID' as any,
        amount: 50000,
        currency: 'MYR',
        provider_event_id: 'payment_event_001',
      });

      expect(result.message).toContain('PAID');
      expect(contractRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({ payment_status: PaymentStatus.PAID }),
      );
    });

    it('should throw BadRequestException if invoice not created yet', async () => {
      const contract = {
        id: 'contract-uuid',
        invoice_status: InvoiceStatus.NONE,
        payment_status: PaymentStatus.UNPAID,
        payment_provider_event_id: null,
      };
      contractRepo.findOne.mockResolvedValue(contract);

      await expect(
        service.handlePaymentWebhook({
          contract_id: 'contract-uuid',
          payment_status: 'PAID' as any,
          amount: 50000,
          currency: 'MYR',
          provider_event_id: 'payment_event_001',
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('T-8: Duplicate webhook (same provider_event_id) → 409', () => {
    it('should throw ConflictException for duplicate payment provider_event_id', async () => {
      const contract = {
        id: 'contract-uuid',
        invoice_status: InvoiceStatus.CREATED,
        payment_status: PaymentStatus.UNPAID,
        payment_provider_event_id: 'payment_event_001',
      };
      contractRepo.findOne.mockResolvedValue(contract);

      await expect(
        service.handlePaymentWebhook({
          contract_id: 'contract-uuid',
          payment_status: 'PAID' as any,
          amount: 50000,
          currency: 'MYR',
          provider_event_id: 'payment_event_001',
        }),
      ).rejects.toThrow(ConflictException);
    });

    it('should throw ConflictException for duplicate esignature provider_event_id', async () => {
      const contract = {
        id: 'contract-uuid',
        signature_status: SignatureStatus.SIGNED,
        signature_provider_event_id: 'esign_event_001',
      };
      queryRunner.manager.findOne.mockResolvedValue(contract);

      await expect(
        service.handleEsignatureWebhook({
          contract_id: 'contract-uuid',
          signature_status: 'SIGNED' as any,
          provider_event_id: 'esign_event_001',
        }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('Contract not found in webhooks', () => {
    it('should throw NotFoundException for payment webhook with non-existent contract', async () => {
      contractRepo.findOne.mockResolvedValue(null);

      await expect(
        service.handlePaymentWebhook({
          contract_id: 'non-existent',
          payment_status: 'PAID' as any,
          amount: 50000,
          currency: 'MYR',
          provider_event_id: 'payment_event_001',
        }),
      ).rejects.toThrow(NotFoundException);
    });
  });
});
