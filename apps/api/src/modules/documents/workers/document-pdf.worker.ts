import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import {
  JOB_QUEUES,
  documentTypeSchema,
  localeSchema,
} from '@street-fut/shared';
import { z } from 'zod';
import { JobsService } from '../../jobs/jobs.service.js';
import { RealtimeService } from '../../realtime/realtime.service.js';
import { DocumentsRepository } from '../documents.repository.js';
import { PdfRendererService } from '../pdf-renderer.service.js';

export const generatePdfJobPayloadSchema = z.object({
  documentId: z.uuid(),
  type: documentTypeSchema,
  locale: localeSchema,
});

export type GeneratePdfJobPayload = z.infer<typeof generatePdfJobPayloadSchema>;

@Injectable()
export class DocumentPdfWorker implements OnModuleInit {
  private readonly logger = new Logger(DocumentPdfWorker.name);

  constructor(
    private readonly jobsService: JobsService,
    private readonly repository: DocumentsRepository,
    private readonly pdfRenderer: PdfRendererService,
    private readonly realtimeService: RealtimeService,
  ) {}

  onModuleInit(): void {
    this.jobsService.registerWorker<GeneratePdfJobPayload>(
      JOB_QUEUES.GENERATE_PDF,
      (payload) => this.process(payload),
    );
  }

  async process(rawPayload: unknown): Promise<void> {
    const payload = generatePdfJobPayloadSchema.parse(rawPayload);
    const existing = await this.repository.findById(payload.documentId);

    if (!existing) {
      this.logger.warn('Skipping PDF generation for missing document record', {
        documentId: payload.documentId,
      });
      return;
    }

    if (existing.status === 'READY') {
      this.logger.debug('Document already READY; skipping duplicate job', {
        documentId: existing.id,
      });
      return;
    }

    const generatedAt = new Date();

    try {
      let pdfBuffer: Buffer | null = null;

      if (payload.type === 'MATCH_SHEET' && existing.matchId) {
        const data = await this.repository.loadMatchSheetData(
          existing.id,
          existing.matchId,
          payload.locale,
          generatedAt,
        );
        if (data) {
          pdfBuffer = await this.pdfRenderer.renderMatchSheet(data);
        }
      } else if (payload.type === 'PLAYER_LICENSE' && existing.playerId) {
        const data = await this.repository.loadPlayerLicenseData(
          existing.id,
          existing.playerId,
          payload.locale,
          generatedAt,
        );
        if (data) {
          pdfBuffer = await this.pdfRenderer.renderPlayerLicense(data);
        }
      } else if (
        payload.type === 'TOURNAMENT_BRACKET' &&
        existing.tournamentId
      ) {
        const data = await this.repository.loadTournamentBracketData(
          existing.id,
          existing.tournamentId,
          payload.locale,
          generatedAt,
        );
        if (data) {
          pdfBuffer = await this.pdfRenderer.renderTournamentBracket(data);
        }
      }

      if (!pdfBuffer) {
        await this.repository.markFailed(
          existing.id,
          'Target entity no longer exists',
        );
        return;
      }

      await this.repository.markReady(existing.id, pdfBuffer, generatedAt);

      if (existing.tournamentId) {
        await this.realtimeService.publish({
          type: 'document.ready',
          tournamentId: existing.tournamentId,
          matchId: existing.matchId,
          documentId: existing.id,
          updatedAt: generatedAt.toISOString(),
        });
      }

      this.logger.log('Official PDF generated and stored in PostgreSQL', {
        documentId: existing.id,
        type: payload.type,
        locale: payload.locale,
        sizeBytes: pdfBuffer.byteLength,
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'PDF generation error';
      await this.repository.markFailed(existing.id, message);
      throw error;
    }
  }
}
