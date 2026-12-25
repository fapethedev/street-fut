import { Module } from '@nestjs/common';
import { DisciplineController } from './discipline.controller.js';
import { DisciplineRepository } from './discipline.repository.js';
import { DisciplineService } from './discipline.service.js';
import { EvaluateDisciplineWorker } from './evaluate-discipline.worker.js';

@Module({
  controllers: [DisciplineController],
  providers: [DisciplineRepository, DisciplineService, EvaluateDisciplineWorker],
  exports: [DisciplineService, DisciplineRepository],
})
export class DisciplineModule {}
