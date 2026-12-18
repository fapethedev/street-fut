import { describe, expect, it, vi } from 'vitest';
import type { JobsService } from '../../jobs/jobs.service.js';
import type { RealtimeService } from '../../realtime/realtime.service.js';
import type {
  DocumentMetadataRow,
  DocumentsRepository,
} from '../documents.repository.js';
import type { PdfRendererService } from '../pdf-renderer.service.js';
import { DocumentPdfWorker } from './document-pdf.worker.js';

function makeDoc(
  overrides: Partial<DocumentMetadataRow> = {},
): DocumentMetadataRow {
  return {
    id: '01950000-0000-7000-8000-000000000500',
    organizationId: 'org-1',
    tournamentId: '01950000-0000-7000-8000-000000000010',
    matchId: '01950000-0000-7000-8000-000000000020',
    playerId: null,
    type: 'MATCH_SHEET',
    locale: 'fr',
    status: 'PENDING',
    fileName: 'match-sheet.pdf',
    mimeType: 'application/pdf',
    sizeBytes: null,
    errorMessage: null,
    requestedByUserId: 'ref-1',
    generatedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

describe('DocumentPdfWorker', () => {
  it('is idempotent and skips regeneration when document is already READY', async () => {
    const renderMatchSheet = vi.fn();
    const markReady = vi.fn();
    const worker = new DocumentPdfWorker(
      { registerWorker: vi.fn() } as unknown as JobsService,
      {
        findById: vi.fn().mockResolvedValue(makeDoc({ status: 'READY' })),
        markReady,
      } as unknown as DocumentsRepository,
      { renderMatchSheet } as unknown as PdfRendererService,
      { publish: vi.fn() } as unknown as RealtimeService,
    );

    await worker.process({
      documentId: '01950000-0000-7000-8000-000000000500',
      type: 'MATCH_SHEET',
      locale: 'fr',
    });

    expect(renderMatchSheet).not.toHaveBeenCalled();
    expect(markReady).not.toHaveBeenCalled();
  });

  it('renders PDF, stores binary in PostgreSQL and publishes document.ready SSE', async () => {
    const fakePdf = Buffer.from('%PDF-1.7\nfake\n%%EOF');
    const markReady = vi.fn().mockResolvedValue(makeDoc({ status: 'READY' }));
    const publish = vi.fn().mockResolvedValue(undefined);
    const worker = new DocumentPdfWorker(
      { registerWorker: vi.fn() } as unknown as JobsService,
      {
        findById: vi.fn().mockResolvedValue(makeDoc()),
        loadMatchSheetData: vi.fn().mockResolvedValue({ matchId: 'm1' }),
        markReady,
      } as unknown as DocumentsRepository,
      {
        renderMatchSheet: vi.fn().mockResolvedValue(fakePdf),
      } as unknown as PdfRendererService,
      { publish } as unknown as RealtimeService,
    );

    await worker.process({
      documentId: '01950000-0000-7000-8000-000000000500',
      type: 'MATCH_SHEET',
      locale: 'fr',
    });

    expect(markReady).toHaveBeenCalledWith(
      '01950000-0000-7000-8000-000000000500',
      fakePdf,
      expect.any(Date),
    );
    expect(publish).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'document.ready',
        documentId: '01950000-0000-7000-8000-000000000500',
      }),
    );
  });
});
