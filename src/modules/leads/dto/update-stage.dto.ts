import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsNotEmpty } from 'class-validator';
import { LeadStage } from '../../../common/enums';

export class UpdateStageDto {
  @ApiProperty({
    enum: LeadStage,
    example: LeadStage.CONTACTED,
    description: 'New stage for the lead',
  })
  @IsNotEmpty()
  @IsEnum(LeadStage)
  stage: LeadStage;
}
