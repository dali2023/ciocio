import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { DataSource } from 'typeorm';
import { config } from './config';
import { AccessGuard } from './common/auth';
import { ErrorFilter } from './common/errors';
import { dataSource } from './data-source';
import { AccountController } from './modules/account.controller';
import { AdminConfigController } from './modules/admin-config.controller';
import { AdminOpsController, OpsBus, StaffAuthController } from './modules/admin-ops.controller';
import { OrdersService } from './modules/orders.service';
import { PublicController } from './modules/public.controller';
import { InsightsController, SuggestionsController } from './modules/insights.controller';
import { JourneysAdminController, JourneysController } from './modules/journeys.controller';
import { SupportAdminController, SupportController } from './modules/support.controller';
import { ReservationsService } from './modules/reservations.service';

@Module({
  imports: [ThrottlerModule.forRoot({
    // Par adresse IP : les clients d'un même opérateur mobile ou du wifi d'une boutique en partagent souvent une seule.
    throttlers: [{ limit: 1000, ttl: 60_000 }],
    // Le rendu serveur Next.js partage une seule IP : il s'identifie par une clé interne.
    skipIf: (c) => !!config.internalKey && c.switchToHttp().getRequest().headers['x-internal-key'] === config.internalKey,
  })],
  controllers: [PublicController, AccountController, StaffAuthController, AdminOpsController, AdminConfigController,
    SupportController, SupportAdminController, JourneysController, JourneysAdminController, InsightsController, SuggestionsController],
  providers: [
    { provide: DataSource, useFactory: async () => (dataSource.isInitialized ? dataSource : dataSource.initialize()) },
    OrdersService, ReservationsService, OpsBus,
    { provide: APP_GUARD, useClass: ThrottlerGuard }, { provide: APP_GUARD, useClass: AccessGuard }, { provide: APP_FILTER, useClass: ErrorFilter },
  ],
})
export class AppModule {}
