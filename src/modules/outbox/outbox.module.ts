import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { OutboxEvent } from './entities/outbox-event.entity';
import { Contract } from '../contracts/entities/contract.entity';
import { Lead } from '../leads/entities/lead.entity';
import { OutboxService } from './outbox.service';
import { OutboxProcessor } from './outbox.processor';
import { OutboxController } from './outbox.controller';
import { ErpNextModule } from '../erpnext/erpnext.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([OutboxEvent, Contract, Lead]),
    ErpNextModule,
    ScheduleModule,
  ],
  controllers: [OutboxController],
  providers: [OutboxService, OutboxProcessor],
  exports: [OutboxService],
})
export class OutboxModule {}
