import { ApiProperty } from '@nestjs/swagger';
import { OutboxEvent } from '../entities/outbox-event.entity';

export class OutboxEventResponseDto {
  @ApiProperty({ example: true })
  success: boolean;

  @ApiProperty({ example: 'Data retrieved successfully' })
  message: string;

  @ApiProperty({ type: OutboxEvent })
  data: OutboxEvent;
}
