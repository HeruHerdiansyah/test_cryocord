import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { OutboxStatus } from '../../../common/enums';
import { Contract } from '../../contracts/entities/contract.entity';

@Entity('outbox_events')
export class OutboxEvent {
  @ApiProperty({
    example: '550e8400-e29b-41d4-a716-446655440004',
    description: 'Outbox event UUID',
  })
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty({
    example: 'CREATE_INVOICE',
    description: 'Event type',
    maxLength: 100,
  })
  @Column({ type: 'varchar', length: 100 })
  event_type: string;

  @ApiProperty({
    example: { contract_id: 'uuid', amount: 50000 },
    description: 'Event payload',
  })
  @Column({ type: 'jsonb' })
  payload: Record<string, any>;

  @ApiProperty({
    enum: OutboxStatus,
    example: OutboxStatus.PENDING,
    description: 'Event status',
  })
  @Column({
    type: 'enum',
    enum: OutboxStatus,
    default: OutboxStatus.PENDING,
  })
  status: OutboxStatus;

  @ApiProperty({ example: 0, description: 'Number of retry attempts' })
  @Column({ type: 'int', default: 0 })
  retry_count: number;

  @ApiProperty({ example: 3, description: 'Maximum retry attempts' })
  @Column({ type: 'int', default: 3 })
  max_retries: number;

  @ApiPropertyOptional({
    example: 'Connection timeout',
    description: 'Last error message',
  })
  @Column({ type: 'text', nullable: true })
  last_error: string | null;

  @ApiProperty({
    example: '550e8400-e29b-41d4-a716-446655440001',
    description: 'Contract UUID (FK)',
  })
  @Column({ type: 'uuid' })
  contract_id: string;

  @ManyToOne(() => Contract)
  @JoinColumn({ name: 'contract_id' })
  contract: Contract;

  @ApiProperty({
    example: '550e8400-e29b-41d4-a716-446655440001',
    description: 'Idempotency key',
    maxLength: 255,
  })
  @Column({ type: 'varchar', length: 255, unique: true })
  idempotency_key: string;

  @ApiProperty({
    example: '2026-06-18 03:29:15',
    description: 'Creation timestamp',
  })
  @CreateDateColumn()
  created_at: Date;

  @ApiPropertyOptional({
    example: '2026-06-18 03:29:20',
    description: 'Processing timestamp',
  })
  @Column({ type: 'timestamp', nullable: true })
  processed_at: Date | null;

  @ApiPropertyOptional({
    example: '2026-06-18 03:29:25',
    description: 'Next retry timestamp',
  })
  @Column({ type: 'timestamp', nullable: true })
  next_retry_at: Date | null;
}
