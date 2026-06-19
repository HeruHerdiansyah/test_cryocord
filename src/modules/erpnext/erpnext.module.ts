import { Module, Global } from '@nestjs/common';
import { ErpNextService } from './erpnext.service';

@Global()
@Module({
  providers: [ErpNextService],
  exports: [ErpNextService],
})
export class ErpNextModule {}
