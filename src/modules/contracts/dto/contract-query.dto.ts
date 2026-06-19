import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsOptional,
  IsEnum,
  IsString,
  MaxLength,
  IsInt,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto';
import { SortDirection } from '../../../common/enums/sort-direction.enum';

export enum ContractSortBy {
  CUSTOMER_NAME = 'customer_name',
  CONTRACT_TITLE = 'contract_title',
  AMOUNT = 'amount',
  CURRENCY = 'currency',
  STATUS = 'status',
  PAYMENT_STATUS = 'payment_status',
  INVOICE_STATUS = 'invoice_status',
  CREATED_AT = 'created_at',
  UPDATED_AT = 'updated_at',
}

export class ContractQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    description:
      'Search keyword — searches across customer_name, contract_title',
    maxLength: 100,
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  declare search?: string;

  @ApiPropertyOptional({
    enum: ContractSortBy,
    default: ContractSortBy.CREATED_AT,
    description: 'Field to sort by',
  })
  @IsOptional()
  @IsEnum(ContractSortBy)
  sortBy?: ContractSortBy = ContractSortBy.CREATED_AT;

  @ApiPropertyOptional({
    enum: SortDirection,
    default: SortDirection.DESC,
    description: 'Sort direction',
  })
  @IsOptional()
  @IsEnum(SortDirection)
  declare sortDir?: SortDirection;

  @ApiPropertyOptional({ example: 1, default: 1, description: 'Page number' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  declare page?: number;

  @ApiPropertyOptional({
    example: 10,
    default: 10,
    description: 'Records per page (max 100)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  declare limit?: number;
}
