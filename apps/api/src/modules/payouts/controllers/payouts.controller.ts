import { Body, Controller, Get, HttpCode, Post, Put, UseGuards } from '@nestjs/common';
import type { PayoutsView } from '@kataar/shared';
import { IdempotencyExempt } from '@/common/idempotency/idempotency-exempt.decorator.js';
import type { Principal } from '@/common/types/principal.js';
import { CurrentPrincipal } from '@/modules/auth/decorators/current-principal.decorator.js';
import { PrincipalGuard } from '@/modules/auth/guards/principal.guard.js';
import { BankAccountDto, PayoutAccountDto } from '@/modules/payouts/dto/payout-account.dto.js';
import { PayoutAccountsService } from '@/modules/payouts/services/payout-accounts.service.js';
import { PayoutsService } from '@/modules/payouts/services/payouts.service.js';

@Controller('v1')
@UseGuards(PrincipalGuard)
export class PayoutsController {
  constructor(
    private readonly payouts: PayoutsService,
    private readonly accounts: PayoutAccountsService,
  ) {}

  @Get('payouts')
  view(@CurrentPrincipal() principal: Principal): Promise<PayoutsView> {
    return this.payouts.loadPayouts(principal);
  }

  // Exempt: nothing about a request that carries bank details is kept, not even a fingerprint of it.
  @Post('payout-account')
  @HttpCode(204)
  @IdempotencyExempt()
  create(@CurrentPrincipal() principal: Principal, @Body() body: PayoutAccountDto): Promise<void> {
    return this.accounts.create(principal, body);
  }

  @Put('payout-account/bank')
  @HttpCode(204)
  @IdempotencyExempt()
  changeBank(
    @CurrentPrincipal() principal: Principal,
    @Body() body: BankAccountDto,
  ): Promise<void> {
    return this.accounts.changeBank(principal, body);
  }
}
