import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository, LessThanOrEqual } from 'typeorm';
import { OutboxEvent } from './entities/outbox-event.entity';
import { OutboxStatus } from '../../common/enums';

@Injectable()
export class OutboxService {
  constructor(
    @InjectRepository(OutboxEvent)
    private readonly outboxRepository: Repository<OutboxEvent>,
    private readonly dataSource: DataSource,
  ) {}

  async findPendingEvents(limit = 10): Promise<OutboxEvent[]> {
    return this.dataSource.transaction(async (manager) => {
      return manager
        .createQueryBuilder(OutboxEvent, 'event')
        .where('event.status = :status', { status: OutboxStatus.PENDING })
        .andWhere(
          '(event.next_retry_at IS NULL OR event.next_retry_at <= :now)',
          {
            now: new Date(),
          },
        )
        .orderBy('event.created_at', 'ASC')
        .limit(limit)
        .setLock('pessimistic_write_or_fail')
        .setOnLocked('skip_locked')
        .getMany();
    });
  }

  async markProcessing(id: string): Promise<void> {
    await this.outboxRepository.update(id, {
      status: OutboxStatus.PROCESSING,
    });
  }

  async markCompleted(id: string): Promise<void> {
    await this.outboxRepository.update(id, {
      status: OutboxStatus.COMPLETED,
      processed_at: new Date(),
    });
  }

  async markFailed(
    id: string,
    error: string,
    retryCount: number,
  ): Promise<void> {
    const maxRetries = 3;
    const backoffMs = 5000 * Math.pow(2, retryCount);
    const nextRetryAt = new Date(Date.now() + backoffMs);
    const newStatus =
      retryCount >= maxRetries ? OutboxStatus.FAILED : OutboxStatus.PENDING;

    await this.outboxRepository.update(id, {
      status: newStatus,
      retry_count: retryCount + 1,
      last_error: error,
      next_retry_at: retryCount >= maxRetries ? null : nextRetryAt,
    });
  }

  async retryEvent(id: string): Promise<OutboxEvent> {
    const event = await this.outboxRepository.findOne({ where: { id } });
    if (!event) {
      throw new Error(`Outbox event ${id} not found`);
    }
    if (event.status !== OutboxStatus.FAILED) {
      throw new Error('Only FAILED events can be retried');
    }

    event.status = OutboxStatus.PENDING;
    event.retry_count = 0;
    event.next_retry_at = new Date();
    event.last_error = null;
    return this.outboxRepository.save(event);
  }

  async findOne(id: string): Promise<OutboxEvent | null> {
    return this.outboxRepository.findOne({ where: { id } });
  }
}
