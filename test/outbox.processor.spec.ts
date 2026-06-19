import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { SchedulerRegistry } from '@nestjs/schedule';
import { ConfigService } from '@nestjs/config';
import { OutboxProcessor } from '../src/modules/outbox/outbox.processor';
import { OutboxService } from '../src/modules/outbox/outbox.service';
import { ErpNextService } from '../src/modules/erpnext/erpnext.service';
import { Contract } from '../src/modules/contracts/entities/contract.entity';
import { Lead } from '../src/modules/leads/entities/lead.entity';
import { OutboxEvent } from '../src/modules/outbox/entities/outbox-event.entity';
import { InvoiceStatus, LeadStage } from '../src/common/enums';

const mockOutboxService = () => ({
  findPendingEvents: jest.fn(),
  markProcessing: jest.fn(),
  markCompleted: jest.fn(),
  markFailed: jest.fn(),
});

const mockErpNextService = () => ({
  ensureCustomer: jest.fn(),
  createSalesInvoice: jest.fn(),
});

const mockContractRepo = () => ({
  findOne: jest.fn(),
  save: jest.fn(),
});

const mockLeadRepo = () => ({
  findOne: jest.fn(),
  save: jest.fn(),
});

const mockSchedulerRegistry = () => ({
  addCronJob: jest.fn(),
});

const mockConfigService = () => ({
  get: jest.fn().mockReturnValue(5000),
});

describe('OutboxProcessor', () => {
  let processor: OutboxProcessor;
  let outboxService: ReturnType<typeof mockOutboxService>;
  let erpNextService: ReturnType<typeof mockErpNextService>;
  let contractRepo: Record<string, jest.Mock>;
  let leadRepo: Record<string, jest.Mock>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OutboxProcessor,
        { provide: OutboxService, useFactory: mockOutboxService },
        { provide: ErpNextService, useFactory: mockErpNextService },
        { provide: getRepositoryToken(Contract), useFactory: mockContractRepo },
        { provide: getRepositoryToken(Lead), useFactory: mockLeadRepo },
        { provide: SchedulerRegistry, useFactory: mockSchedulerRegistry },
        { provide: ConfigService, useFactory: mockConfigService },
      ],
    }).compile();

    processor = module.get<OutboxProcessor>(OutboxProcessor);
    outboxService = module.get(OutboxService);
    erpNextService = module.get(ErpNextService);
    contractRepo = module.get(getRepositoryToken(Contract));
    leadRepo = module.get(getRepositoryToken(Lead));
  });

  it('should be defined', () => {
    expect(processor).toBeDefined();
  });

  describe('T-4/T-5: Outbox processor creates invoice and stores ID', () => {
    it('should process CREATE_INVOICE event, store erpnext_invoice_id', async () => {
      const event: Partial<OutboxEvent> = {
        id: 'event-uuid',
        event_type: 'CREATE_INVOICE',
        contract_id: 'contract-uuid',
        retry_count: 0,
        payload: {
          contract_id: 'contract-uuid',
          customer_name: 'John Tan',
          contract_title: 'Service Package A',
          amount: 50000,
          currency: 'MYR',
        },
      };

      outboxService.findPendingEvents.mockResolvedValue([event]);
      outboxService.markProcessing.mockResolvedValue(undefined);
      outboxService.markCompleted.mockResolvedValue(undefined);

      const contract = {
        id: 'contract-uuid',
        lead_id: 'lead-uuid',
        invoice_status: InvoiceStatus.PENDING,
        erpnext_invoice_id: null,
      };
      contractRepo.findOne.mockResolvedValue(contract);
      contractRepo.save.mockImplementation(async (entity: any) => entity);

      const lead = { id: 'lead-uuid', stage: LeadStage.SIGNED };
      leadRepo.findOne.mockResolvedValue(lead);
      leadRepo.save.mockImplementation(async (entity: any) => entity);

      erpNextService.ensureCustomer.mockResolvedValue(undefined);
      erpNextService.createSalesInvoice.mockResolvedValue(
        'ACC-SINV-2026-00001',
      );

      await processor.processOutbox();

      expect(erpNextService.ensureCustomer).toHaveBeenCalledWith('John Tan');
      expect(erpNextService.createSalesInvoice).toHaveBeenCalled();
      expect(contractRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          erpnext_invoice_id: 'ACC-SINV-2026-00001',
          invoice_status: InvoiceStatus.CREATED,
        }),
      );
      expect(outboxService.markCompleted).toHaveBeenCalledWith('event-uuid');
    });

    it('should mark event as failed when ERPNext call fails', async () => {
      const event: Partial<OutboxEvent> = {
        id: 'event-uuid',
        event_type: 'CREATE_INVOICE',
        contract_id: 'contract-uuid',
        retry_count: 0,
        payload: {
          contract_id: 'contract-uuid',
          customer_name: 'John Tan',
          contract_title: 'Service Package A',
          amount: 50000,
          currency: 'MYR',
        },
      };

      outboxService.findPendingEvents.mockResolvedValue([event]);
      outboxService.markProcessing.mockResolvedValue(undefined);
      outboxService.markFailed.mockResolvedValue(undefined);

      const contract = {
        id: 'contract-uuid',
        lead_id: 'lead-uuid',
        invoice_status: InvoiceStatus.PENDING,
        erpnext_invoice_id: null,
      };
      contractRepo.findOne.mockResolvedValue(contract);

      erpNextService.ensureCustomer.mockRejectedValue(
        new Error('ERPNext unavailable'),
      );

      await processor.processOutbox();

      expect(outboxService.markFailed).toHaveBeenCalledWith(
        'event-uuid',
        'ERPNext unavailable',
        0,
      );
    });
  });
});
