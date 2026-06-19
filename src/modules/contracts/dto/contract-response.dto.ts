import { ApiProperty } from '@nestjs/swagger';
import { Contract } from '../entities/contract.entity';

export class ContractResponseDto {
  @ApiProperty({ example: true })
  success: boolean;

  @ApiProperty({ example: 'Contract created successfully' })
  message: string;

  @ApiProperty({ type: Contract })
  data: Contract;
}

export class ContractListResponseDto {
  @ApiProperty({ example: true })
  success: boolean;

  @ApiProperty({ example: 'Data retrieved successfully' })
  message: string;

  @ApiProperty({ type: [Contract] })
  data: Contract[];
}

export class ContractPaginatedResponseDto {
  @ApiProperty({ example: true })
  success: boolean;

  @ApiProperty({ example: 'Data retrieved successfully' })
  message: string;

  @ApiProperty({ type: [Contract] })
  data: Contract[];

  @ApiProperty({
    type: 'object',
    properties: {
      total: { type: 'number', example: 100 },
      page: { type: 'number', example: 1 },
      limit: { type: 'number', example: 10 },
      totalPages: { type: 'number', example: 10 },
      sortBy: {
        type: 'string',
        example: 'created_at',
        enum: [
          'customer_name',
          'contract_title',
          'amount',
          'currency',
          'status',
          'payment_status',
          'invoice_status',
          'created_at',
          'updated_at',
        ],
      },
      sortDir: { type: 'string', example: 'DESC', enum: ['ASC', 'DESC'] },
      search: { type: 'string', example: 'service', nullable: true },
    },
  })
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    sortBy: string;
    sortDir: string;
    search: string | null;
  };
}
