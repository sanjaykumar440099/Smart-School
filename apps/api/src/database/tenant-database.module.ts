import { Global, Module } from '@nestjs/common';
import { TenantDatabaseClientManager } from './tenant-database-client-manager.service.js';

@Global()
@Module({
  providers: [TenantDatabaseClientManager],
  exports: [TenantDatabaseClientManager],
})
export class TenantDatabaseModule {}
