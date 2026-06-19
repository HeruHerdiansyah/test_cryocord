import { ApiProperty } from '@nestjs/swagger';
import {
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsUUID,
  Length,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';

export enum WebhookPaymentStatus {
  PAID = 'PAID',
}

export class PaymentWebhookDto {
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
    description: 'Payment status',
    enum: WebhookPaymentStatus,
    example: 'PAID',
  })
  @IsNotEmpty()
  @IsEnum(WebhookPaymentStatus)
  payment_status: WebhookPaymentStatus;

  @ApiProperty({ description: 'Payment amount', example: 50000 })
  @IsNotEmpty()
  @IsNumber()
  @Min(0.01)
  amount: number;

  @ApiProperty({
    description: 'ISO 4217 currency code',
    example: 'MYR',
    minLength: 3,
    maxLength: 3,
    pattern: '^[A-Z]{3}$',
  })
  @IsNotEmpty()
  @Length(3, 3)
  @Matches(/^[A-Z]{3}$/, {
    message: 'currency must be a valid ISO 4217 code (3 uppercase letters)',
  })
  currency: string;

  @ApiProperty({
    description:
      'Required — UUID event ID from the payment gateway (e.g., Stripe, PayPal). ' +
      'Used as idempotency key to prevent duplicate payment processing. ' +
      'Must be a valid UUID as issued by the payment provider.',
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
