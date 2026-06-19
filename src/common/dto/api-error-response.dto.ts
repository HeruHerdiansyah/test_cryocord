import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

// ─── Validation Detail (shared) ──────────────────────────────────────────────

export class ValidationErrorDetailDto {
  @ApiPropertyOptional({
    example: 'email',
    description: 'Field that failed validation',
  })
  field?: string;

  @ApiProperty({
    example: ['must be an email'],
    description: 'Validation error messages for this field',
    type: [String],
  })
  messages: string[];
}

// ─── 404 Not Found — per Resource ────────────────────────────────────────────

export class LeadNotFoundResponseDto {
  @ApiProperty({ example: false })
  success: boolean;

  @ApiProperty({
    example: 'Lead with id 550e8400-e29b-41d4-a716-446655440000 not found',
    description: 'Lead not found message',
  })
  message: string;
}

export class ContractNotFoundResponseDto {
  @ApiProperty({ example: false })
  success: boolean;

  @ApiProperty({
    example: 'Contract with id 550e8400-e29b-41d4-a716-446655440001 not found',
    description: 'Contract not found message',
  })
  message: string;
}

export class OutboxEventNotFoundResponseDto {
  @ApiProperty({ example: false })
  success: boolean;

  @ApiProperty({
    example: 'Outbox event 550e8400-e29b-41d4-a716-446655440004 not found',
    description: 'Outbox event not found message',
  })
  message: string;
}

// ─── 400 Bad Request — per Context ───────────────────────────────────────────

export class LeadInvalidStageResponseDto {
  @ApiProperty({ example: false })
  success: boolean;

  @ApiProperty({
    example:
      'Invalid stage transition from NEW to SIGNED. Allowed next stage: CONTACTED',
    description: 'Invalid stage transition message',
  })
  message: string;
}

export class ContractLeadNotReadyResponseDto {
  @ApiProperty({ example: false })
  success: boolean;

  @ApiProperty({
    example:
      'Lead must be in NEGOTIATION stage to create a contract. Current stage: CONTACTED',
    description: 'Lead stage not ready for contract creation',
  })
  message: string;
}

export class PaymentNoInvoiceResponseDto {
  @ApiProperty({ example: false })
  success: boolean;

  @ApiProperty({
    example:
      'Contract must have invoice_status=CREATED before payment. Current: PENDING',
    description: 'Invoice not created yet for this contract',
  })
  message: string;
}

export class OutboxNotFailedResponseDto {
  @ApiProperty({ example: false })
  success: boolean;

  @ApiProperty({
    example: 'Event is not in FAILED status',
    description:
      'Outbox event cannot be retried because it is not in FAILED status',
  })
  message: string;
}

export class ContractDuplicateProviderResponseDto {
  @ApiProperty({ example: false })
  success: boolean;

  @ApiProperty({
    example: 'Duplicate provider_event_id',
    description: 'Provider event ID already used for this contract',
  })
  message: string;
}

// ─── 409 Conflict — per Context ──────────────────────────────────────────────

export class LeadEmailConflictResponseDto {
  @ApiProperty({ example: false })
  success: boolean;

  @ApiProperty({
    example: 'Lead with email john@example.com already exists',
    description: 'Lead email already exists',
  })
  message: string;
}

export class ContractAlreadySignedResponseDto {
  @ApiProperty({ example: false })
  success: boolean;

  @ApiProperty({
    example: 'Contract is already signed',
    description: 'Contract conflict message',
  })
  message: string;
}

export class WebhookDuplicateResponseDto {
  @ApiProperty({ example: false })
  success: boolean;

  @ApiProperty({
    example: 'Duplicate provider_event_id — webhook already processed',
    description: 'Duplicate webhook event message',
  })
  message: string;
}

// ─── 422 Validation — per Endpoint ───────────────────────────────────────────

export class LeadCreateValidationResponseDto {
  @ApiProperty({ example: false })
  success: boolean;

  @ApiProperty({ example: 'Validation failed' })
  message: string;

  @ApiProperty({
    type: () => [ValidationErrorDetailDto],
    example: [
      { field: 'name', messages: ['should not be empty'] },
      { field: 'email', messages: ['must be an email'] },
      {
        field: 'phone',
        messages: [
          'should not be empty',
          'must be longer than or equal to 8 characters',
        ],
      },
    ],
    description: 'Field-level validation errors for lead creation',
  })
  errors: ValidationErrorDetailDto[];
}

export class LeadStageValidationResponseDto {
  @ApiProperty({ example: false })
  success: boolean;

  @ApiProperty({ example: 'Validation failed' })
  message: string;

  @ApiProperty({
    type: () => [ValidationErrorDetailDto],
    example: [
      {
        field: 'stage',
        messages: [
          'must be one of the following values: NEW, CONTACTED, QUALIFIED, NEGOTIATION, CONTRACT_CREATED, SIGNED, INVOICED, PAID',
        ],
      },
    ],
    description: 'Field-level validation errors for stage update',
  })
  errors: ValidationErrorDetailDto[];
}

export class ContractCreateValidationResponseDto {
  @ApiProperty({ example: false })
  success: boolean;

  @ApiProperty({ example: 'Validation failed' })
  message: string;

  @ApiProperty({
    type: () => [ValidationErrorDetailDto],
    example: [
      { field: 'lead_id', messages: ['must be a UUID'] },
      { field: 'customer_name', messages: ['should not be empty'] },
      { field: 'contract_title', messages: ['should not be empty'] },
      { field: 'amount', messages: ['must not be less than 0.01'] },
    ],
    description: 'Field-level validation errors for contract creation',
  })
  errors: ValidationErrorDetailDto[];
}

export class EsignatureWebhookValidationResponseDto {
  @ApiProperty({ example: false })
  success: boolean;

  @ApiProperty({ example: 'Validation failed' })
  message: string;

  @ApiProperty({
    type: () => [ValidationErrorDetailDto],
    example: [
      { field: 'contract_id', messages: ['must be a UUID'] },
      {
        field: 'signature_status',
        messages: ['must be one of the following values: SIGNED'],
      },
      { field: 'provider_event_id', messages: ['must be a UUID'] },
    ],
    description: 'Field-level validation errors for e-signature webhook',
  })
  errors: ValidationErrorDetailDto[];
}

export class PaymentWebhookValidationResponseDto {
  @ApiProperty({ example: false })
  success: boolean;

  @ApiProperty({ example: 'Validation failed' })
  message: string;

  @ApiProperty({
    type: () => [ValidationErrorDetailDto],
    example: [
      { field: 'contract_id', messages: ['must be a UUID'] },
      {
        field: 'payment_status',
        messages: ['must be one of the following values: PAID'],
      },
      { field: 'amount', messages: ['must not be less than 0.01'] },
      {
        field: 'currency',
        messages: ['must be a valid ISO 4217 code (3 uppercase letters)'],
      },
      { field: 'provider_event_id', messages: ['must be a UUID'] },
    ],
    description: 'Field-level validation errors for payment webhook',
  })
  errors: ValidationErrorDetailDto[];
}

// ─── 500 Internal Server Error ───────────────────────────────────────────────

export class InternalServerErrorResponseDto {
  @ApiProperty({ example: false })
  success: boolean;

  @ApiProperty({
    example: 'Internal server error',
    description: 'Unexpected server error message',
  })
  message: string;
}
