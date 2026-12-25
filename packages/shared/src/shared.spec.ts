import { describe, expect, it } from 'vitest';
import { ac, organizationRoles } from './auth/permissions.js';
import { DEFAULT_LOCALE, isAppLocale, parseAcceptLanguage } from './constants/locales.js';
import { DOCUMENT_STATUSES, DOCUMENT_TYPES } from './constants/statuses.js';
import { listDocumentsQuerySchema, requestDocumentSchema } from './schemas/documents.js';
import { listTournamentsQuerySchema } from './schemas/tournaments.js';

describe('@street-fut/shared', () => {
  describe('parseAcceptLanguage', () => {
    it('defaults to fr when header is missing or unsupported', () => {
      expect(parseAcceptLanguage(undefined)).toBe(DEFAULT_LOCALE);
      expect(parseAcceptLanguage('')).toBe('fr');
      expect(parseAcceptLanguage('es-ES,de;q=0.9')).toBe('fr');
    });

    it('respects q-factor ordering across fr and en', () => {
      expect(parseAcceptLanguage('en-US,en;q=0.9,fr;q=0.8')).toBe('en');
      expect(parseAcceptLanguage('de-DE;q=1.0,en;q=0.6,fr;q=0.9')).toBe('fr');
      expect(parseAcceptLanguage('fr-FR,fr;q=0.9')).toBe('fr');
    });

    it('validates supported locales strictly', () => {
      expect(isAppLocale('fr')).toBe(true);
      expect(isAppLocale('en')).toBe(true);
      expect(isAppLocale('es')).toBe(false);
    });
  });

  describe('organization RBAC permissions', () => {
    it('defines all five organization roles with strict permission boundaries', () => {
      expect(Object.keys(organizationRoles)).toEqual([
        'organizer',
        'referee',
        'captain',
        'player',
        'commentator',
      ]);
      expect(ac.statements.match).toContain('officiate');
      expect(organizationRoles.organizer.authorize({ tournament: ['create', 'delete'] }).success).toBe(true);
      expect(organizationRoles.organizer.authorize({ branding: ['update'] }).success).toBe(true);
      expect(organizationRoles.referee.authorize({ match: ['officiate', 'close'] }).success).toBe(true);
      expect(organizationRoles.referee.authorize({ tournament: ['delete'] }).success).toBe(false);
      expect(organizationRoles.captain.authorize({ team: ['manage-roster'] }).success).toBe(true);
      expect(organizationRoles.captain.authorize({ match: ['officiate'] }).success).toBe(false);
      expect(organizationRoles.player.authorize({ playerSelf: ['read', 'rsvp'] }).success).toBe(true);
      expect(organizationRoles.player.authorize({ match: ['officiate'] }).success).toBe(false);
      expect(organizationRoles.commentator.authorize({ commentary: ['create'] }).success).toBe(true);
      expect(organizationRoles.commentator.authorize({ matchEvent: ['create'] }).success).toBe(false);
    });
  });

  describe('documents constants and schemas', () => {
    it('exposes document types, statuses and validates request/query schemas', () => {
      expect(DOCUMENT_TYPES).toEqual([
        'MATCH_SHEET',
        'PLAYER_LICENSE',
        'TOURNAMENT_BRACKET',
      ]);
      expect(DOCUMENT_STATUSES).toEqual(['PENDING', 'READY', 'FAILED']);
      expect(requestDocumentSchema.parse({})).toEqual({});
      expect(requestDocumentSchema.parse({ locale: 'en' })).toEqual({ locale: 'en' });
      expect(requestDocumentSchema.safeParse({ locale: 'es' }).success).toBe(false);
      expect(
        listDocumentsQuerySchema.parse({
          type: 'MATCH_SHEET',
          status: 'READY',
        }),
      ).toEqual({
        type: 'MATCH_SHEET',
        status: 'READY',
      });
    });

    it('defaults and validates server sorting parameters for tournaments', () => {
      expect(listTournamentsQuerySchema.parse({})).toMatchObject({
        page: 1,
        limit: 20,
        sortBy: 'createdAt',
        sortOrder: 'desc',
      });
      expect(
        listTournamentsQuerySchema.parse({
          sortBy: 'name',
          sortOrder: 'asc',
          page: '2',
          limit: '10',
        }),
      ).toMatchObject({
        page: 2,
        limit: 10,
        sortBy: 'name',
        sortOrder: 'asc',
      });
      expect(
        listTournamentsQuerySchema.safeParse({ sortBy: 'DROP TABLE' }).success,
      ).toBe(false);
    });
  });
});
