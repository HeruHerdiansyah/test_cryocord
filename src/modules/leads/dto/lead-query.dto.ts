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

export enum LeadSortBy {
  NAME = 'name',
  EMAIL = 'email',
  SOURCE = 'source',
  ASSIGNED_TO = 'assigned_to',
  STAGE = 'stage',
  CREATED_AT = 'created_at',
  UPDATED_AT = 'updated_at',
}

export class LeadQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    description: 'Search keyword — searches across name, email, phone',
    maxLength: 100,
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  declare search?: string;

  @ApiPropertyOptional({
    enum: LeadSortBy,
    default: LeadSortBy.CREATED_AT,
    description: 'Field to sort by',
  })
  @IsOptional()
  @IsEnum(LeadSortBy)
  sortBy?: LeadSortBy = LeadSortBy.CREATED_AT;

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
