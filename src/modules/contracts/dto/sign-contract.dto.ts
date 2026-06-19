import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class SignContractDto {
  @ApiPropertyOptional({
    description:
      'Optional — provide when signing via an e-signature provider for idempotency tracking. ' +
      'Can be any string reference (e.g., internal ID or provider reference). ' +
      'If omitted, the contract is treated as manually signed without a provider.',
    example: 'manual-sign-ref-001',
    maxLength: 255,
  })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  provider_event_id?: string;
}
