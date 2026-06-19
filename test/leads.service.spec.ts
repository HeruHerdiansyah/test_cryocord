import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { LeadsService } from '../src/modules/leads/leads.service';
import { Lead } from '../src/modules/leads/entities/lead.entity';
import { LeadStage } from '../src/common/enums';
import {
  ConflictException,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';

const mockLeadRepository = () => ({
  create: jest.fn(),
  save: jest.fn(),
  findOne: jest.fn(),
  find: jest.fn(),
});

describe('LeadsService', () => {
  let service: LeadsService;
  let repo: Record<string, jest.Mock>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        LeadsService,
        { provide: getRepositoryToken(Lead), useFactory: mockLeadRepository },
      ],
    }).compile();

    service = module.get<LeadsService>(LeadsService);
    repo = module.get(getRepositoryToken(Lead));
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('T-1: Lead moves NEW → CONTACTED successfully', () => {
    it('should update lead stage from NEW to CONTACTED', async () => {
      const lead = {
        id: 'uuid-1',
        stage: LeadStage.NEW,
        name: 'John Tan',
        email: 'john@example.com',
      };
      repo.findOne.mockResolvedValue(lead);
      repo.save.mockImplementation(async (entity: any) => entity);

      const result = await service.updateStage('uuid-1', LeadStage.CONTACTED);

      expect(result.stage).toBe(LeadStage.CONTACTED);
      expect(repo.save).toHaveBeenCalledWith(
        expect.objectContaining({ stage: LeadStage.CONTACTED }),
      );
    });
  });

  describe('T-2: Invalid stage transition (NEW → SIGNED) rejected', () => {
    it('should throw BadRequestException for skip transition', async () => {
      const lead = {
        id: 'uuid-1',
        stage: LeadStage.NEW,
        name: 'John Tan',
        email: 'john@example.com',
      };
      repo.findOne.mockResolvedValue(lead);

      await expect(
        service.updateStage('uuid-1', LeadStage.SIGNED),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('T-9: Duplicate email → 409 ConflictException', () => {
    it('should throw ConflictException for duplicate email', async () => {
      repo.findOne.mockResolvedValue({
        id: 'existing',
        email: 'john@example.com',
      });

      await expect(
        service.create({
          name: 'John Tan',
          email: 'john@example.com',
          phone: '+60123456789',
          source: 'website',
          assigned_to: 'salesperson_1',
        }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('Lead creation with valid data', () => {
    it('should create a lead with stage NEW', async () => {
      repo.findOne.mockResolvedValue(null);
      repo.create.mockImplementation((entity: any) => entity);
      repo.save.mockImplementation(async (entity: any) => ({
        ...entity,
        id: 'new-uuid',
        created_at: new Date(),
        updated_at: new Date(),
      }));

      const result = await service.create({
        name: 'John Tan',
        email: 'john@example.com',
        phone: '+60123456789',
        source: 'website',
        assigned_to: 'salesperson_1',
      });

      expect(result.stage).toBe(LeadStage.NEW);
      expect(result.email).toBe('john@example.com');
    });
  });

  describe('Lead not found', () => {
    it('should throw NotFoundException for non-existent lead', async () => {
      repo.findOne.mockResolvedValue(null);

      await expect(
        service.updateStage('non-existent', LeadStage.CONTACTED),
      ).rejects.toThrow(NotFoundException);
    });
  });
});
