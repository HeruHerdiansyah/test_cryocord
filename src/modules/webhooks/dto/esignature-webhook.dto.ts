import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsNotEmpty, IsUUID, MaxLength } from 'class-validator';

export enum WebhookSignatureStatus {
  SIGNED = 'SIGNED',
}

export class EsignatureWebhookDto {
  @ApiProperty({
    description: 'Contract UUID',
    example: '550e8400-e29b-41d4-a716-446655440001',
  })
  @IsNotEmpty()
  @IsUUID('4', {
    message:
      'contract_id must be a valid UUID v4 (e.g., 550e8400-e29b-41d4-a716-446655440001)',
  })
  contract_id: string;

  @ApiProperty({
    description: 'Signature status from provider',
    enum: WebhookSignatureStatus,
    example: 'SIGNED',
  })
  @IsNotEmpty()
  @IsEnum(WebhookSignatureStatus)
  signature_status: WebhookSignatureStatus;

  @ApiProperty({
    description:
      'Required — UUID event ID from the e-signature provider (e.g., DocuSign, HelloSign). ' +
      'Used as idempotency key to prevent duplicate webhook processing. ' +
      'Must be a valid UUID as issued by the provider.',
    example: '550e8400-e29b-41d4-a716-446655440002',
    maxLength: 255,
  })
  @IsNotEmpty()
  @IsUUID('4', {
    message:
      'provider_event_id must be a valid UUID v4 (e.g., 550e8400-e29b-41d4-a716-446655440002)',
  })
  @MaxLength(255)
  provider_event_id: string;
}
