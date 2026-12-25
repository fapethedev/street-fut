import { Module } from '@nestjs/common';
import { RsvpController } from './rsvp.controller.js';
import { RsvpRepository } from './rsvp.repository.js';
import { RsvpService } from './rsvp.service.js';

@Module({
  controllers: [RsvpController],
  providers: [RsvpRepository, RsvpService],
  exports: [RsvpService, RsvpRepository],
})
export class RsvpModule {}
