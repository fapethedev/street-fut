import { describe, expect, it } from 'vitest';
import { ac, organizationRoles } from './auth/permissions.js';
import { DEFAULT_LOCALE, isAppLocale, parseAcceptLanguage } from './constants/locales.js';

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
    it('defines organizer, referee and captain roles with expected boundaries', () => {
      expect(Object.keys(organizationRoles)).toEqual(['organizer', 'referee', 'captain']);
      expect(ac.statements.match).toContain('officiate');
      expect(organizationRoles.organizer.authorize({ tournament: ['create', 'delete'] }).success).toBe(true);
      expect(organizationRoles.referee.authorize({ match: ['officiate', 'close'] }).success).toBe(true);
      expect(organizationRoles.referee.authorize({ tournament: ['delete'] }).success).toBe(false);
      expect(organizationRoles.captain.authorize({ team: ['manage-roster'] }).success).toBe(true);
      expect(organizationRoles.captain.authorize({ match: ['officiate'] }).success).toBe(false);
    });
  });
});
