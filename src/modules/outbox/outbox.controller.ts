import {
  Controller,
  Post,
  Get,
  Param,
  HttpCode,
  HttpStatus,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiParam } from '@nestjs/swagger';
import { OutboxService } from './outbox.service';
import { OutboxEvent } from './entities/outbox-event.entity';
import { OutboxEventResponseDto } from './dto/outbox-response.dto';
import {
  OutboxNotFailedResponseDto,
  OutboxEventNotFoundResponseDto,
  InternalServerErrorResponseDto,
} from '../../common/dto';

@ApiTags('outbox')
@Controller('outbox')
export class OutboxController {
  constructor(private readonly outboxService: OutboxService) {}

  @Get(':id')
  @ApiOperation({ summary: 'Get outbox event by ID' })
  @ApiParam({ name: 'id', description: 'Outbox event UUID' })
  @ApiResponse({
    status: 200,
    description: 'Outbox event found',
    type: OutboxEventResponseDto,
  })
  @ApiResponse({
    status: 404,
    description: 'Outbox event not found',
    type: OutboxEventNotFoundResponseDto,
  })
  @ApiResponse({
    status: 500,
    description: 'Internal server error',
    type: InternalServerErrorResponseDto,
  })
  async findOne(@Param('id') id: string): Promise<OutboxEvent> {
    const event = await this.outboxService.findOne(id);
    if (!event) {
      throw new NotFoundException(`Outbox event ${id} not found`);
    }
    return event;
  }

  @Post(':id/retry')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Retry a failed outbox event' })
  @ApiParam({ name: 'id', description: 'Outbox event UUID' })
  @ApiResponse({
    status: 200,
    description: 'Event reset to PENDING for retry',
    type: OutboxEventResponseDto,
  })
  @ApiResponse({
    status: 400,
    description: 'Event is not in FAILED status',
    type: OutboxNotFailedResponseDto,
  })
  @ApiResponse({
    status: 404,
    description: 'Outbox event not found',
    type: OutboxEventNotFoundResponseDto,
  })
  @ApiResponse({
    status: 500,
    description: 'Internal server error',
    type: InternalServerErrorResponseDto,
  })
  async retry(@Param('id') id: string): Promise<OutboxEvent> {
    try {
      return await this.outboxService.retryEvent(id);
    } catch (error: any) {
      if (error.message.includes('not found')) {
        throw new NotFoundException(error.message);
      }
      throw new BadRequestException(error.message);
    }
  }
}
