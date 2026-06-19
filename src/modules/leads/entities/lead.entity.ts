import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
} from 'typeorm';
import { ApiProperty } from '@nestjs/swagger';
import { LeadStage } from '../../../common/enums';
import { Contract } from '../../contracts/entities/contract.entity';

@Entity('leads')
export class Lead {
  @ApiProperty({
    example: '550e8400-e29b-41d4-a716-446655440000',
    description: 'Lead UUID',
  })
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty({
    example: 'John Tan',
    description: 'Lead full name',
    maxLength: 255,
  })
  @Column({ type: 'varchar', length: 255 })
  name: string;

  @ApiProperty({
    example: 'john@example.com',
    description: 'Lead email address',
    maxLength: 320,
  })
  @Column({ type: 'varchar', length: 320, unique: true })
  email: string;

  @ApiProperty({
    example: '+6285123123123',
    description: 'Lead phone number',
    maxLength: 20,
  })
  @Column({ type: 'varchar', length: 20 })
  phone: string;

  @ApiProperty({
    example: 'website',
    description: 'Lead source',
    maxLength: 100,
  })
  @Column({ type: 'varchar', length: 100 })
  source: string;

  @ApiProperty({
    example: 'salesperson_1',
    description: 'Assigned salesperson ID',
    maxLength: 100,
  })
  @Column({ type: 'varchar', length: 100 })
  assigned_to: string;

  @ApiProperty({
    enum: LeadStage,
    example: LeadStage.NEW,
    description: 'Current pipeline stage',
  })
  @Column({
    type: 'enum',
    enum: LeadStage,
    default: LeadStage.NEW,
  })
  stage: LeadStage;

  @OneToMany(() => Contract, (contract) => contract.lead)
  contracts: Contract[];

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
