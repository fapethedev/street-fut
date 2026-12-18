import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { JOB_QUEUES } from '@street-fut/shared';
import { describe, expect, it, vi } from 'vitest';
import type { JobsService } from '../jobs/jobs.service.js';
import type {
  DocumentMetadataRow,
  DocumentsRepository,
} from './documents.repository.js';
import { DocumentsService } from './documents.service.js';

function makeDocRow(
  overrides: Partial<DocumentMetadataRow> = {},
): DocumentMetadataRow {
  return {
    id: '01950000-0000-7000-8000-000000000100',
    organizationId: 'org-1',
    tournamentId: '01950000-0000-7000-8000-000000000010',
    matchId: '01950000-0000-7000-8000-000000000020',
    playerId: null,
    type: 'MATCH_SHEET',
    locale: 'en',
    status: 'PENDING',
    fileName: 'match-sheet-01950000-en.pdf',
    mimeType: 'application/pdf',
    sizeBytes: null,
    errorMessage: null,
    requestedByUserId: 'ref-1',
    generatedAt: null,
    createdAt: new Date('2026-12-18T10:00:00.000Z'),
    updatedAt: new Date('2026-12-18T10:00:00.000Z'),
    ...overrides,
  };
}

describe('DocumentsService', () => {
  it('enqueues a match sheet job for the assigned referee in requested locale', async () => {
    const send = vi.fn().mockResolvedValue('job-1');
    const jobs = { send } as unknown as JobsService;
    const createPending = vi.fn().mockResolvedValue(makeDocRow());
    const repo = {
      findMatchContext: vi.fn().mockResolvedValue({
        matchId: '01950000-0000-7000-8000-000000000020',
        tournamentId: '01950000-0000-7000-8000-000000000010',
        organizationId: 'org-1',
        tournamentSlug: 'cup-2026',
        refereeUserId: 'ref-1',
      }),
      getOrganizationMemberRole: vi.fn().mockResolvedValue('referee'),
      createPending,
    } as unknown as DocumentsRepository;

    const service = new DocumentsService(repo, jobs);
    const result = await service.requestMatchSheet(
      '01950000-0000-7000-8000-000000000020',
      'org-1',
      'ref-1',
      'en',
    );

    expect(result.status).toBe('PENDING');
    expect(result.locale).toBe('en');
    expect(send).toHaveBeenCalledWith(
      JOB_QUEUES.GENERATE_PDF,
      {
        documentId: result.id,
        type: 'MATCH_SHEET',
        locale: 'en',
      },
      { singletonKey: `pdf:doc:${result.id}` },
    );
  });

  it('forbids an unassigned referee from generating a match sheet', async () => {
    const jobs = { send: vi.fn() } as unknown as JobsService;
    const repo = {
      findMatchContext: vi.fn().mockResolvedValue({
        matchId: 'm1',
        tournamentId: 't1',
        organizationId: 'org-1',
        tournamentSlug: 'cup',
        refereeUserId: 'ref-1',
      }),
      getOrganizationMemberRole: vi.fn().mockResolvedValue('referee'),
    } as unknown as DocumentsRepository;

    const service = new DocumentsService(repo, jobs);
    await expect(
      service.requestMatchSheet('m1', 'org-1', 'ref-2', 'fr'),
    ).rejects.toThrow(ForbiddenException);
  });

  it('forbids a captain from generating a license for another team player', async () => {
    const jobs = { send: vi.fn() } as unknown as JobsService;
    const repo = {
      findPlayerContext: vi.fn().mockResolvedValue({
        playerId: 'p1',
        teamId: 'team-1',
        tournamentId: 't1',
        organizationId: 'org-1',
        captainUserId: 'captain-1',
      }),
      getOrganizationMemberRole: vi.fn().mockResolvedValue('captain'),
    } as unknown as DocumentsRepository;

    const service = new DocumentsService(repo, jobs);
    await expect(
      service.requestPlayerLicense('p1', 'org-1', 'captain-other', 'fr'),
    ).rejects.toThrow(ForbiddenException);
  });

  it('rejects downloading a PENDING document with 409 Conflict', async () => {
    const jobs = { send: vi.fn() } as unknown as JobsService;
    const repo = {
      findBinaryById: vi.fn().mockResolvedValue({
        ...makeDocRow({ status: 'PENDING' }),
        content: null,
      }),
    } as unknown as DocumentsRepository;

    const service = new DocumentsService(repo, jobs);
    await expect(
      service.getDownloadPayload(
        '01950000-0000-7000-8000-000000000100',
        'org-1',
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('hides documents belonging to another organization with 404 NotFound', async () => {
    const jobs = { send: vi.fn() } as unknown as JobsService;
    const repo = {
      findById: vi.fn().mockResolvedValue(makeDocRow({ organizationId: 'org-other' })),
    } as unknown as DocumentsRepository;

    const service = new DocumentsService(repo, jobs);
    await expect(
      service.getById('01950000-0000-7000-8000-000000000100', 'org-1'),
    ).rejects.toThrow(NotFoundException);
  });
});
