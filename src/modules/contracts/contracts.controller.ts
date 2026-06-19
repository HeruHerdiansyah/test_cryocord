import {
  Controller,
  Post,
  Get,
  Param,
  Body,
  Query,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiParam } from '@nestjs/swagger';
import { ContractsService } from './contracts.service';
import { CreateContractDto } from './dto/create-contract.dto';
import { SignContractDto } from './dto/sign-contract.dto';
import { ContractQueryDto } from './dto/contract-query.dto';
import { Contract } from './entities/contract.entity';
import {
  ContractResponseDto,
  ContractPaginatedResponseDto,
} from './dto/contract-response.dto';
import {
  LeadNotFoundResponseDto,
  ContractNotFoundResponseDto,
  ContractLeadNotReadyResponseDto,
  ContractAlreadySignedResponseDto,
  ContractDuplicateProviderResponseDto,
  ContractCreateValidationResponseDto,
  InternalServerErrorResponseDto,
} from '../../common/dto';

@ApiTags('contracts')
@Controller('contracts')
export class ContractsController {
  constructor(private readonly contractsService: ContractsService) {}

  @Post()
  @ApiOperation({ summary: 'Create a new contract' })
  @ApiResponse({
    status: 201,
    description: 'Contract created successfully',
    type: ContractResponseDto,
  })
  @ApiResponse({
    status: 400,
    description: 'Lead not in NEGOTIATION stage',
    type: ContractLeadNotReadyResponseDto,
  })
  @ApiResponse({
    status: 404,
    description: 'Lead not found',
    type: LeadNotFoundResponseDto,
  })
  @ApiResponse({
    status: 422,
    description: 'Validation error',
    type: ContractCreateValidationResponseDto,
  })
  @ApiResponse({
    status: 500,
    description: 'Internal server error',
    type: InternalServerErrorResponseDto,
  })
  async create(@Body() dto: CreateContractDto): Promise<Contract> {
    return this.contractsService.create(dto);
  }

  @Get()
  @ApiOperation({
    summary: 'List all contracts (paginated, sortable, searchable)',
    description:
      'Search across `customer_name`, `contract_title`. Sort by any listed field. Use `sortDir` ASC or DESC.',
  })
  @ApiResponse({
    status: 200,
    description: 'Contracts retrieved successfully',
    type: ContractPaginatedResponseDto,
  })
  @ApiResponse({
    status: 500,
    description: 'Internal server error',
    type: InternalServerErrorResponseDto,
  })
  async findAll(@Query() query: ContractQueryDto) {
    return this.contractsService.findAll(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get contract by ID' })
  @ApiParam({ name: 'id', description: 'Contract UUID' })
  @ApiResponse({
    status: 200,
    description: 'Contract found',
    type: ContractResponseDto,
  })
  @ApiResponse({
    status: 404,
    description: 'Contract not found',
    type: ContractNotFoundResponseDto,
  })
  @ApiResponse({
    status: 500,
    description: 'Internal server error',
    type: InternalServerErrorResponseDto,
  })
  async findOne(@Param('id') id: string): Promise<Contract> {
    return this.contractsService.findOne(id);
  }

  @Post(':id/sign')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Sign a contract (manual)' })
  @ApiParam({ name: 'id', description: 'Contract UUID' })
  @ApiResponse({
    status: 200,
    description: 'Contract signed, outbox event created',
    type: ContractResponseDto,
  })
  @ApiResponse({
    status: 400,
    description: 'Duplicate provider_event_id',
    type: ContractDuplicateProviderResponseDto,
  })
  @ApiResponse({
    status: 404,
    description: 'Contract not found',
    type: ContractNotFoundResponseDto,
  })
  @ApiResponse({
    status: 409,
    description: 'Contract already signed',
    type: ContractAlreadySignedResponseDto,
  })
  @ApiResponse({
    status: 500,
    description: 'Internal server error',
    type: InternalServerErrorResponseDto,
  })
  async sign(
    @Param('id') id: string,
    @Body() dto: SignContractDto,
  ): Promise<Contract> {
    return this.contractsService.sign(id, dto.provider_event_id);
  }
}
