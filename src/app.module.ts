import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import configuration from './config/configuration';
import { DatabaseModule } from './database/database.module';
import { LeadsModule } from './modules/leads/leads.module';
import { ContractsModule } from './modules/contracts/contracts.module';
import { WebhooksModule } from './modules/webhooks/webhooks.module';
import { ErpNextModule } from './modules/erpnext/erpnext.module';
import { OutboxModule } from './modules/outbox/outbox.module';
import { ReconciliationModule } from './reconciliation/reconciliation.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
    }),
    ScheduleModule.forRoot(),
    DatabaseModule,
    LeadsModule,
    ContractsModule,
    WebhooksModule,
    ErpNextModule,
    OutboxModule,
    ReconciliationModule,
  ],
})
export class AppModule {}
