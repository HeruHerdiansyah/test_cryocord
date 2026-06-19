import { Controller, Post, Body, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { WebhooksService } from './webhooks.service';
import { EsignatureWebhookDto } from './dto/esignature-webhook.dto';
import { PaymentWebhookDto } from './dto/payment-webhook.dto';
import { WebhookResponseDto } from './dto/webhook-response.dto';
import {
  ContractNotFoundResponseDto,
  PaymentNoInvoiceResponseDto,
  WebhookDuplicateResponseDto,
  EsignatureWebhookValidationResponseDto,
  PaymentWebhookValidationResponseDto,
  InternalServerErrorResponseDto,
} from '../../common/dto';

@ApiTags('webhooks')
@Controller('webhooks')
export class WebhooksController {
  constructor(private readonly webhooksService: WebhooksService) {}

  @Post('esignature')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'E-signature webhook — marks contract as signed' })
  @ApiResponse({
    status: 200,
    description: 'Webhook processed, invoice creation queued',
    type: WebhookResponseDto,
  })
  @ApiResponse({
    status: 404,
    description: 'Contract not found',
    type: ContractNotFoundResponseDto,
  })
  @ApiResponse({
    status: 409,
    description: 'Duplicate webhook or already signed',
    type: WebhookDuplicateResponseDto,
  })
  @ApiResponse({
    status: 422,
    description: 'Validation error',
    type: EsignatureWebhookValidationResponseDto,
  })
  @ApiResponse({
    status: 500,
    description: 'Internal server error',
    type: InternalServerErrorResponseDto,
  })
  async handleEsignature(@Body() dto: EsignatureWebhookDto) {
    return this.webhooksService.handleEsignatureWebhook(dto);
  }

  @Post('payment')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Payment webhook — marks contract as paid' })
  @ApiResponse({
    status: 200,
    description: 'Payment status updated',
    type: WebhookResponseDto,
  })
  @ApiResponse({
    status: 400,
    description: 'No invoice exists for contract',
    type: PaymentNoInvoiceResponseDto,
  })
  @ApiResponse({
    status: 404,
    description: 'Contract not found',
    type: ContractNotFoundResponseDto,
  })
  @ApiResponse({
    status: 409,
    description: 'Duplicate webhook or already paid',
    type: WebhookDuplicateResponseDto,
  })
  @ApiResponse({
    status: 422,
    description: 'Validation error',
    type: PaymentWebhookValidationResponseDto,
  })
  @ApiResponse({
    status: 500,
    description: 'Internal server error',
    type: InternalServerErrorResponseDto,
  })
  async handlePayment(@Body() dto: PaymentWebhookDto) {
    return this.webhooksService.handlePaymentWebhook(dto);
  }
}
