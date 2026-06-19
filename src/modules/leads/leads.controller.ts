import {
  Controller,
  Post,
  Get,
  Patch,
  Param,
  Body,
  Query,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiParam } from '@nestjs/swagger';
import { LeadsService } from './leads.service';
import { CreateLeadDto } from './dto/create-lead.dto';
import { UpdateStageDto } from './dto/update-stage.dto';
import { LeadQueryDto } from './dto/lead-query.dto';
import { Lead } from './entities/lead.entity';
import {
  LeadResponseDto,
  LeadPaginatedResponseDto,
} from './dto/lead-response.dto';
import {
  LeadNotFoundResponseDto,
  LeadInvalidStageResponseDto,
  LeadEmailConflictResponseDto,
  LeadCreateValidationResponseDto,
  LeadStageValidationResponseDto,
  InternalServerErrorResponseDto,
} from '../../common/dto';

@ApiTags('leads')
@Controller('leads')
export class LeadsController {
  constructor(private readonly leadsService: LeadsService) {}

  @Post()
  @ApiOperation({ summary: 'Create a new lead' })
  @ApiResponse({
    status: 201,
    description: 'Lead created successfully',
    type: LeadResponseDto,
  })
  @ApiResponse({
    status: 409,
    description: 'Email already exists',
    type: LeadEmailConflictResponseDto,
  })
  @ApiResponse({
    status: 422,
    description: 'Validation error',
    type: LeadCreateValidationResponseDto,
  })
  @ApiResponse({
    status: 500,
    description: 'Internal server error',
    type: InternalServerErrorResponseDto,
  })
  async create(@Body() dto: CreateLeadDto): Promise<Lead> {
    return this.leadsService.create(dto);
  }

  @Get()
  @ApiOperation({
    summary: 'List all leads (paginated, sortable, searchable)',
    description:
      'Search across `name`, `email`, `phone`. Sort by any listed field. Use `sortDir` ASC or DESC.',
  })
  @ApiResponse({
    status: 200,
    description: 'Leads retrieved successfully',
    type: LeadPaginatedResponseDto,
  })
  @ApiResponse({
    status: 500,
    description: 'Internal server error',
    type: InternalServerErrorResponseDto,
  })
  async findAll(@Query() query: LeadQueryDto) {
    return this.leadsService.findAll(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get lead by ID' })
  @ApiParam({ name: 'id', description: 'Lead UUID' })
  @ApiResponse({
    status: 200,
    description: 'Lead found',
    type: LeadResponseDto,
  })
  @ApiResponse({
    status: 404,
    description: 'Lead not found',
    type: LeadNotFoundResponseDto,
  })
  @ApiResponse({
    status: 500,
    description: 'Internal server error',
    type: InternalServerErrorResponseDto,
  })
  async findOne(@Param('id') id: string): Promise<Lead> {
    return this.leadsService.findOne(id);
  }

  @Patch(':id/stage')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Update lead pipeline stage' })
  @ApiParam({ name: 'id', description: 'Lead UUID' })
  @ApiResponse({
    status: 200,
    description: 'Stage updated successfully',
    type: LeadResponseDto,
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid stage transition',
    type: LeadInvalidStageResponseDto,
  })
  @ApiResponse({
    status: 404,
    description: 'Lead not found',
    type: LeadNotFoundResponseDto,
  })
  @ApiResponse({
    status: 422,
    description: 'Validation error',
    type: LeadStageValidationResponseDto,
  })
  @ApiResponse({
    status: 500,
    description: 'Internal server error',
    type: InternalServerErrorResponseDto,
  })
  async updateStage(
    @Param('id') id: string,
    @Body() dto: UpdateStageDto,
  ): Promise<Lead> {
    return this.leadsService.updateStage(id, dto.stage);
  }
}
