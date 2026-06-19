import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { LeadsService } from '../src/modules/leads/leads.service';
import { ContractsService } from '../src/modules/contracts/contracts.service';
import { Lead } from '../src/modules/leads/entities/lead.entity';
import { Contract } from '../src/modules/contracts/entities/contract.entity';
import { OutboxEvent } from '../src/modules/outbox/entities/outbox-event.entity';
import {
  LeadStage,
  SignatureStatus,
  ContractStatus,
  InvoiceStatus,
} from '../src/common/enums';

const mockLeadRepo = () => ({
  create: jest.fn(),
  save: jest.fn(),
  findOne: jest.fn(),
  find: jest.fn(),
});

const mockContractRepo = () => ({
  create: jest.fn(),
  save: jest.fn(),
  findOne: jest.fn(),
  find: jest.fn(),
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

describe('Pipeline Flow Integration', () => {
  let leadsService: LeadsService;
  let contractsService: ContractsService;
  let leadRepo: ReturnType<typeof mockLeadRepo>;
  let queryRunner: ReturnType<typeof mockQueryRunner>;

  beforeEach(async () => {
    queryRunner = mockQueryRunner();
    const ds = mockDataSource();
    ds.createQueryRunner.mockReturnValue(queryRunner);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        LeadsService,
        ContractsService,
        { provide: getRepositoryToken(Lead), useFactory: mockLeadRepo },
        { provide: getRepositoryToken(Contract), useFactory: mockContractRepo },
        { provide: DataSource, useValue: ds },
      ],
    }).compile();

    leadsService = module.get<LeadsService>(LeadsService);
    contractsService = module.get<ContractsService>(ContractsService);
    leadRepo = module.get(getRepositoryToken(Lead));
  });

  describe('Full pipeline: NEW → CONTACTED → QUALIFIED → NEGOTIATION', () => {
    it('should progress a lead through manual stages', async () => {
      const lead = {
        id: 'lead-uuid',
        stage: LeadStage.NEW,
        name: 'John Tan',
        email: 'john@example.com',
      };

      leadRepo.findOne.mockResolvedValue(lead);
      leadRepo.save.mockImplementation(async (entity: any) => entity);

      const contacted = await leadsService.updateStage(
        'lead-uuid',
        LeadStage.CONTACTED,
      );
      expect(contacted.stage).toBe(LeadStage.CONTACTED);

      lead.stage = LeadStage.CONTACTED;
      const qualified = await leadsService.updateStage(
        'lead-uuid',
        LeadStage.QUALIFIED,
      );
      expect(qualified.stage).toBe(LeadStage.QUALIFIED);

      lead.stage = LeadStage.QUALIFIED;
      const negotiation = await leadsService.updateStage(
        'lead-uuid',
        LeadStage.NEGOTIATION,
      );
      expect(negotiation.stage).toBe(LeadStage.NEGOTIATION);
    });
  });
});
