import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { Contract } from '../modules/contracts/entities/contract.entity';
import { OutboxEvent } from '../modules/outbox/entities/outbox-event.entity';
import { ReconciliationService } from './reconciliation.service';
import { ErpNextModule } from '../modules/erpnext/erpnext.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Contract, OutboxEvent]),
    ErpNextModule,
    ScheduleModule,
  ],
  providers: [ReconciliationService],
})
export class ReconciliationModule {}
