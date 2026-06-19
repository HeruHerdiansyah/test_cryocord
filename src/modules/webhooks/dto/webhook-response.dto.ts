import { ApiProperty } from '@nestjs/swagger';

export class WebhookMessageDto {
  @ApiProperty({
    example: 'Contract signed and invoice creation queued',
    description: 'Processing result message',
  })
  message: string;
}

export class WebhookResponseDto {
  @ApiProperty({ example: true })
  success: boolean;

  @ApiProperty({ example: 'Webhook processed successfully' })
  message: string;

  @ApiProperty({ type: WebhookMessageDto })
  data: WebhookMessageDto;
}
