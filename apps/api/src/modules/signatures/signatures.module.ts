import { Module } from '@nestjs/common';
import { SignaturesController } from './signatures.controller.js';
import { SignaturesRepository } from './signatures.repository.js';
import { SignaturesService } from './signatures.service.js';

@Module({
  controllers: [SignaturesController],
  providers: [SignaturesRepository, SignaturesService],
  exports: [SignaturesService],
})
export class SignaturesModule {}
