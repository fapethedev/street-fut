import { Module } from '@nestjs/common';
import { StandingsModule } from '../standings/standings.module.js';
import { ImportExportController } from './import-export.controller.js';
import { ImportExportService } from './import-export.service.js';
import { SeasonsArchivesController } from './seasons-archives.controller.js';
import { SeasonsService } from './seasons.service.js';
import { BuildArchiveWorker } from './workers/build-archive.worker.js';

@Module({
  imports: [StandingsModule],
  controllers: [ImportExportController, SeasonsArchivesController],
  providers: [ImportExportService, SeasonsService, BuildArchiveWorker],
  exports: [ImportExportService, SeasonsService],
})
export class ImportExportModule {}
