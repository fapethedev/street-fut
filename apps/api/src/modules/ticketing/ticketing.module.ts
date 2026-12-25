import { Module } from '@nestjs/common';
import {
  FreeAndGatePaymentProvider,
  PAYMENT_PROVIDER,
} from './payment-provider.interface.js';
import { TicketCryptoService } from './ticket-crypto.service.js';
import { TicketingController } from './ticketing.controller.js';
import { TicketingRepository } from './ticketing.repository.js';
import { TicketingService } from './ticketing.service.js';

@Module({
  controllers: [TicketingController],
  providers: [
    TicketCryptoService,
    {
      provide: PAYMENT_PROVIDER,
      useClass: FreeAndGatePaymentProvider,
    },
    TicketingRepository,
    TicketingService,
  ],
  exports: [TicketingService, TicketCryptoService],
})
export class TicketingModule {}
