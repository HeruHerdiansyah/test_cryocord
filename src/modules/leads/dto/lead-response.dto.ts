import { ApiProperty } from '@nestjs/swagger';
import { Lead } from '../entities/lead.entity';

export class LeadResponseDto {
  @ApiProperty({ example: true })
  success: boolean;

  @ApiProperty({ example: 'Lead created successfully' })
  message: string;

  @ApiProperty({ type: Lead })
  data: Lead;
}

export class LeadListResponseDto {
  @ApiProperty({ example: true })
  success: boolean;

  @ApiProperty({ example: 'Data retrieved successfully' })
  message: string;

  @ApiProperty({ type: [Lead] })
  data: Lead[];
}

export class LeadPaginatedResponseDto {
  @ApiProperty({ example: true })
  success: boolean;

  @ApiProperty({ example: 'Data retrieved successfully' })
  message: string;

  @ApiProperty({ type: [Lead] })
  data: Lead[];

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
          'name',
          'email',
          'source',
          'assigned_to',
          'stage',
          'created_at',
          'updated_at',
        ],
      },
      sortDir: { type: 'string', example: 'DESC', enum: ['ASC', 'DESC'] },
      search: { type: 'string', example: 'john', nullable: true },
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
