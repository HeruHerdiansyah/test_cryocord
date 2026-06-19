import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ContractStatus,
  SignatureStatus,
  InvoiceStatus,
  PaymentStatus,
} from '../../../common/enums';
import { Lead } from '../../leads/entities/lead.entity';

@Entity('contracts')
export class Contract {
  @ApiProperty({
    example: '550e8400-e29b-41d4-a716-446655440001',
    description: 'Contract UUID',
  })
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty({
    example: '550e8400-e29b-41d4-a716-446655440000',
    description: 'Lead UUID (FK)',
  })
  @Column({ type: 'uuid' })
  lead_id: string;

  @ManyToOne(() => Lead, (lead) => lead.contracts)
  @JoinColumn({ name: 'lead_id' })
  lead: Lead;

  @ApiProperty({
    example: 'John Tan',
    description: 'Customer name',
    maxLength: 255,
  })
  @Column({ type: 'varchar', length: 255 })
  customer_name: string;

  @ApiProperty({
    example: 'Service Package A',
    description: 'Contract title',
    maxLength: 500,
  })
  @Column({ type: 'varchar', length: 500 })
  contract_title: string;

  @ApiProperty({ example: 50000.0, description: 'Contract amount' })
  @Column({ type: 'decimal', precision: 12, scale: 2 })
  amount: number;

  @ApiProperty({
    example: 'MYR',
    description: 'ISO 4217 currency code',
    maxLength: 3,
  })
  @Column({ type: 'varchar', length: 3, default: 'MYR' })
  currency: string;

  @ApiProperty({
    enum: ContractStatus,
    example: ContractStatus.DRAFT,
    description: 'Contract status',
  })
  @Column({
    type: 'enum',
    enum: ContractStatus,
    default: ContractStatus.DRAFT,
  })
  status: ContractStatus;

  @ApiProperty({
    enum: SignatureStatus,
    example: SignatureStatus.UNSIGNED,
    description: 'Signature status',
  })
  @Column({
    type: 'enum',
    enum: SignatureStatus,
    default: SignatureStatus.UNSIGNED,
  })
  signature_status: SignatureStatus;

  @ApiPropertyOptional({
    example: '550e8400-e29b-41d4-a716-446655440002',
    description: 'E-signature provider event ID',
    maxLength: 255,
  })
  @Column({ type: 'varchar', length: 255, nullable: true, unique: true })
  signature_provider_event_id: string | null;

  @ApiProperty({
    enum: InvoiceStatus,
    example: InvoiceStatus.NONE,
    description: 'Invoice status',
  })
  @Column({
    type: 'enum',
    enum: InvoiceStatus,
    default: InvoiceStatus.NONE,
  })
  invoice_status: InvoiceStatus;

  @ApiPropertyOptional({
    example: 'ACC-SINV-2026-00001',
    description: 'ERPNext invoice ID',
    maxLength: 50,
  })
  @Column({ type: 'varchar', length: 50, nullable: true })
  erpnext_invoice_id: string | null;

  @ApiProperty({
    enum: PaymentStatus,
    example: PaymentStatus.UNPAID,
    description: 'Payment status',
  })
  @Column({
    type: 'enum',
    enum: PaymentStatus,
    default: PaymentStatus.UNPAID,
  })
  payment_status: PaymentStatus;

  @ApiPropertyOptional({
    example: '550e8400-e29b-41d4-a716-446655440003',
    description: 'Payment provider event ID',
    maxLength: 255,
  })
  @Column({ type: 'varchar', length: 255, nullable: true, unique: true })
  payment_provider_event_id: string | null;

  @ApiProperty({
    example: '2026-06-18 03:29:15',
    description: 'Creation timestamp',
  })
  @CreateDateColumn()
  created_at: Date;

  @ApiProperty({
    example: '2026-06-18 03:29:15',
    description: 'Last update timestamp',
  })
  @UpdateDateColumn()
  updated_at: Date;
}
