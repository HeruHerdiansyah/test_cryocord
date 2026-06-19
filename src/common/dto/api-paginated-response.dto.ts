import { ApiProperty } from '@nestjs/swagger';

export class PaginationMetaDto {
  @ApiProperty({ example: 100, description: 'Total number of records' })
  total: number;

  @ApiProperty({ example: 1, description: 'Current page number' })
  page: number;

  @ApiProperty({ example: 10, description: 'Records per page' })
  limit: number;

  @ApiProperty({ example: 10, description: 'Total number of pages' })
  totalPages: number;
}

export class ApiPaginatedResponseDto<T> {
  @ApiProperty({
    example: true,
    description: 'Indicates if the request was successful',
  })
  success: boolean;

  @ApiProperty({
    example: 'Data retrieved successfully',
    description: 'Human-readable message',
  })
  message: string;

  data: T[];

  @ApiProperty({ type: PaginationMetaDto, description: 'Pagination metadata' })
  meta: PaginationMetaDto;

  constructor(
    data: T[],
    meta: { total: number; page: number; limit: number; totalPages: number },
    message: string = 'Data retrieved successfully',
  ) {
    this.success = true;
    this.message = message;
    this.data = data;
    this.meta = meta;
  }
}
