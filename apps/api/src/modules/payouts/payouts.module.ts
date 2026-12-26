import { Module } from '@nestjs/common';
import { PayoutsController } from '@/modules/payouts/controllers/payouts.controller.js';
import { PayoutAccountsService } from '@/modules/payouts/services/payout-accounts.service.js';
import { PayoutsService } from '@/modules/payouts/services/payouts.service.js';

@Module({ controllers: [PayoutsController], providers: [PayoutsService, PayoutAccountsService] })
export class PayoutsModule {}
