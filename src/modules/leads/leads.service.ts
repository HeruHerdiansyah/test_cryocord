import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Lead } from './entities/lead.entity';
import { CreateLeadDto } from './dto/create-lead.dto';
import { LeadQueryDto, LeadSortBy } from './dto/lead-query.dto';
import { SortDirection } from '../../common/enums';
import { LeadStage, isValidTransition } from '../../common/enums';

@Injectable()
export class LeadsService {
  constructor(
    @InjectRepository(Lead)
    private readonly leadRepository: Repository<Lead>,
  ) {}

  async create(dto: CreateLeadDto): Promise<Lead> {
    const existing = await this.leadRepository.findOne({
      where: { email: dto.email },
    });
    if (existing) {
      throw new ConflictException(
        `Lead with email ${dto.email} already exists`,
      );
    }

    const lead = this.leadRepository.create({
      ...dto,
      stage: LeadStage.NEW,
    });
    return this.leadRepository.save(lead);
  }

  async findAll(query: LeadQueryDto) {
    const page = query.page || 1;
    const limit = query.limit || 10;
    const sortBy = query.sortBy || LeadSortBy.CREATED_AT;
    const sortDir = query.sortDir || SortDirection.DESC;
    const search = query.search?.trim();

    const qb = this.leadRepository
      .createQueryBuilder('lead')
      .leftJoinAndSelect('lead.contracts', 'contracts');

    if (search) {
      qb.where(
        'lead.name ILIKE :search OR lead.email ILIKE :search OR lead.phone ILIKE :search',
        { search: `%${search}%` },
      );
    }

    qb.orderBy(`lead.${sortBy}`, sortDir)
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

  async findOne(id: string): Promise<Lead> {
    const lead = await this.leadRepository.findOne({
      where: { id },
      relations: ['contracts'],
    });
    if (!lead) {
      throw new NotFoundException(`Lead with id ${id} not found`);
    }
    return lead;
  }

  async updateStage(id: string, stage: LeadStage): Promise<Lead> {
    const lead = await this.findOne(id);

    if (!isValidTransition(lead.stage, stage)) {
      throw new BadRequestException(
        `Invalid stage transition from ${lead.stage} to ${stage}. ` +
          `Allowed next stage: ${this.getAllowedNextStage(lead.stage)}`,
      );
    }

    lead.stage = stage;
    return this.leadRepository.save(lead);
  }

  async updateStageDirect(id: string, stage: LeadStage): Promise<Lead> {
    const lead = await this.findOne(id);
    lead.stage = stage;
    return this.leadRepository.save(lead);
  }

  private getAllowedNextStage(current: LeadStage): string {
    const stages = Object.values(LeadStage);
    const idx = stages.indexOf(current);
    if (idx === -1 || idx >= stages.length - 1) return 'none';
    return stages[idx + 1];
  }
}
