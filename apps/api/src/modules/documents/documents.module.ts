import { Module } from '@nestjs/common';
import { DocumentsController } from './documents.controller.js';
import { DocumentsRepository } from './documents.repository.js';
import { DocumentsService } from './documents.service.js';
import { PdfRendererService } from './pdf-renderer.service.js';
import { DocumentPdfWorker } from './workers/document-pdf.worker.js';

@Module({
  controllers: [DocumentsController],
  providers: [
    DocumentsRepository,
    PdfRendererService,
    DocumentsService,
    DocumentPdfWorker,
  ],
  exports: [DocumentsService, PdfRendererService],
})
export class DocumentsModule {}
