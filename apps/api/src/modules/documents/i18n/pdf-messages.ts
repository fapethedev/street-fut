import type { AppLocale, MatchEventType, MatchStatus } from '@street-fut/shared';

export interface PdfMessages {
  brand: string;
  generatedAt: string;
  documentRef: string;
  notSpecified: string;
  tbd: string;
  partnersTitle: string;
  statuses: Record<MatchStatus, string>;
  eventTypes: Record<MatchEventType, string>;
  matchSheet: {
    title: string;
    subtitle: string;
    tournament: string;
    organization: string;
    sport: string;
    matchId: string;
    roundLeg: string;
    status: string;
    scheduledAt: string;
    finishedAt: string;
    referee: string;
    winner: string;
    draw: string;
    rostersTitle: string;
    noPlayers: string;
    jersey: string;
    player: string;
    eventsTitle: string;
    noEvents: string;
    minute: string;
    event: string;
    team: string;
    actor: string;
    assist: string;
    timeUtc: string;
    auditTitle: string;
    auditAction: string;
    auditReason: string;
    absencesTitle: string;
    noAbsences: string;
    availabilityLabels: Record<'INJURED' | 'UNAVAILABLE' | 'SUSPENDED', string>;
    signaturesTitle: string;
    refereeSignature: string;
    homeCaptainSignature: string;
    awayCaptainSignature: string;
    signatureHint: string;
    unsignedHint: string;
    integrityHash: string;
  };
  playerLicense: {
    title: string;
    subtitle: string;
    officialBadge: string;
    playerName: string;
    jerseyNumber: string;
    licenseCode: string;
    team: string;
    tournament: string;
    organization: string;
    sport: string;
    issuedAt: string;
    validationNote: string;
    organizerStamp: string;
  };
  bracket: {
    title: string;
    subtitle: string;
    organization: string;
    sport: string;
    roundLabel: string;
    finalLabel: string;
    semiFinalLabel: string;
    quarterFinalLabel: string;
    winnerTag: string;
    noMatches: string;
  };
}

export const PDF_MESSAGES: Record<AppLocale, PdfMessages> = {
  fr: {
    brand: 'STREET-FUT',
    generatedAt: 'Généré le',
    documentRef: 'Réf. document',
    notSpecified: 'Non renseigné',
    tbd: 'À déterminer',
    partnersTitle: 'Partenaires officiels',
    statuses: {
      SCHEDULED: 'Programmé',
      LIVE: 'En cours',
      FINISHED: 'Terminé',
      DISPUTED: 'En litige',
    },
    eventTypes: {
      GOAL: 'But',
      ASSIST: 'Passe décisive',
      YELLOW_CARD: 'Carton jaune',
      RED_CARD: 'Carton rouge',
      PENALTY_SCORED: 'Penalty marqué',
      PENALTY_MISSED: 'Penalty manqué',
      OWN_GOAL: 'But contre son camp',
      SUBSTITUTION: 'Remplacement',
      PERIOD_START: 'Début de période',
      PERIOD_END: 'Fin de période',
      MATCH_START: 'Coup d’envoi',
      MATCH_END: 'Coup de sifflet final',
      TIMEOUT: 'Temps mort',
      CUSTOM: 'Événement',
      FREE_THROW_1PT: 'Lancer franc (+1 pt)',
      FIELD_GOAL_2PT: 'Panier (+2 pts)',
      THREE_POINTER_3PT: 'Tir à 3 points (+3 pts)',
      REBOUND: 'Rebond',
      STEAL: 'Interception',
      BLOCK: 'Contre',
      PERSONAL_FOUL: 'Faute personnelle',
      TECHNICAL_FOUL: 'Faute technique',
      UNSPORTSMANLIKE_FOUL: 'Faute antisportive',
      POINT_SCORED: 'Point marqué',
      ACE: 'Ace',
      BLOCK_POINT: 'Contre gagnant',
      ATTACK_KILL: 'Attaque gagnante',
      SERVICE_ERROR: 'Faute de service',
      SET_END: 'Fin de set',
      DOUBLE_GOAL_2PT: 'But double (+2 pts)',
      SEVEN_METER_SCORED: 'Jet de 7m marqué',
      SEVEN_METER_MISSED: 'Jet de 7m manqué',
      TWO_MINUTE_SUSPENSION: 'Exclusion 2 min',
      BLUE_CARD: 'Carton bleu',
    },
    matchSheet: {
      title: 'Feuille de match officielle',
      subtitle: 'Rapport d’arbitrage certifié — Street-Fut',
      tournament: 'Tournoi',
      organization: 'Organisation',
      sport: 'Discipline',
      matchId: 'ID Match',
      roundLeg: 'Tour / Manche',
      status: 'Statut',
      scheduledAt: 'Programmé le',
      finishedAt: 'Clôturé le',
      referee: 'Arbitre',
      winner: 'Vainqueur',
      draw: 'Match nul',
      rostersTitle: 'Compositions des équipes',
      noPlayers: 'Aucun joueur enregistré.',
      jersey: 'N°',
      player: 'Joueur',
      eventsTitle: 'Chronologie officielle des événements',
      noEvents: 'Aucun événement enregistré sur ce match.',
      minute: 'Min.',
      event: 'Événement',
      team: 'Équipe',
      actor: 'Joueur',
      assist: 'Passeur',
      timeUtc: 'Heure (UTC)',
      auditTitle: 'Journal des corrections post-clôture',
      auditAction: 'Action',
      auditReason: 'Motif',
      absencesTitle: 'Joueurs blessés, indisponibles et suspendus',
      noAbsences: 'Aucune absence ni suspension enregistrée.',
      availabilityLabels: {
        INJURED: 'Blessé',
        UNAVAILABLE: 'Indisponible',
        SUSPENDED: 'Suspendu',
      },
      signaturesTitle: 'Validation & signatures officielles',
      refereeSignature: 'Arbitre principal',
      homeCaptainSignature: 'Capitaine domicile',
      awayCaptainSignature: 'Capitaine extérieur',
      signatureHint: 'Nom et signature',
      unsignedHint: 'Non signé',
      integrityHash: 'Empreinte SHA-256',
    },
    playerLicense: {
      title: 'Licence joueur officielle',
      subtitle: 'Attestation d’inscription compétition — Street-Fut',
      officialBadge: 'LICENCE VALIDÉE',
      playerName: 'Nom du joueur',
      jerseyNumber: 'Numéro de maillot',
      licenseCode: 'Code licence',
      team: 'Équipe',
      tournament: 'Tournoi / Ligue',
      organization: 'Organisation',
      sport: 'Discipline',
      issuedAt: 'Date d’émission',
      validationNote:
        'Ce document atteste de l’inscription officielle du joueur au sein de l’effectif déclaré pour la compétition mentionnée.',
      organizerStamp: 'Visa & cachet de l’organisateur',
    },
    bracket: {
      title: 'Arbre de tournoi officiel',
      subtitle: 'Tableau à élimination directe — Street-Fut',
      organization: 'Organisation',
      sport: 'Discipline',
      roundLabel: 'Tour',
      finalLabel: 'Finale',
      semiFinalLabel: 'Demi-finales',
      quarterFinalLabel: 'Quarts de finale',
      winnerTag: 'Vainqueur',
      noMatches: 'Aucun match généré dans cet arbre de tournoi.',
    },
  },
  en: {
    brand: 'STREET-FUT',
    generatedAt: 'Generated on',
    documentRef: 'Document ref',
    notSpecified: 'Not specified',
    tbd: 'TBD',
    partnersTitle: 'Official partners',
    statuses: {
      SCHEDULED: 'Scheduled',
      LIVE: 'Live',
      FINISHED: 'Finished',
      DISPUTED: 'Disputed',
    },
    eventTypes: {
      GOAL: 'Goal',
      ASSIST: 'Assist',
      YELLOW_CARD: 'Yellow card',
      RED_CARD: 'Red card',
      PENALTY_SCORED: 'Penalty scored',
      PENALTY_MISSED: 'Penalty missed',
      OWN_GOAL: 'Own goal',
      SUBSTITUTION: 'Substitution',
      PERIOD_START: 'Period start',
      PERIOD_END: 'Period end',
      MATCH_START: 'Kick-off',
      MATCH_END: 'Full time',
      TIMEOUT: 'Timeout',
      CUSTOM: 'Custom event',
      FREE_THROW_1PT: 'Free throw (+1 pt)',
      FIELD_GOAL_2PT: '2-point field goal (+2 pts)',
      THREE_POINTER_3PT: '3-pointer (+3 pts)',
      REBOUND: 'Rebound',
      STEAL: 'Steal',
      BLOCK: 'Block',
      PERSONAL_FOUL: 'Personal foul',
      TECHNICAL_FOUL: 'Technical foul',
      UNSPORTSMANLIKE_FOUL: 'Unsportsmanlike foul',
      POINT_SCORED: 'Point scored',
      ACE: 'Ace',
      BLOCK_POINT: 'Block point',
      ATTACK_KILL: 'Attack kill',
      SERVICE_ERROR: 'Service error',
      SET_END: 'End of set',
      DOUBLE_GOAL_2PT: '2-point goal (+2 pts)',
      SEVEN_METER_SCORED: '7m throw scored',
      SEVEN_METER_MISSED: '7m throw missed',
      TWO_MINUTE_SUSPENSION: '2-min suspension',
      BLUE_CARD: 'Blue card',
    },
    matchSheet: {
      title: 'Official Match Sheet',
      subtitle: 'Certified officiating report — Street-Fut',
      tournament: 'Tournament',
      organization: 'Organization',
      sport: 'Sport / Game',
      matchId: 'Match ID',
      roundLeg: 'Round / Leg',
      status: 'Status',
      scheduledAt: 'Scheduled at',
      finishedAt: 'Finished at',
      referee: 'Referee',
      winner: 'Winner',
      draw: 'Draw',
      rostersTitle: 'Team Rosters',
      noPlayers: 'No players registered.',
      jersey: '#',
      player: 'Player',
      eventsTitle: 'Official Match Events Timeline',
      noEvents: 'No events recorded for this match.',
      minute: 'Min',
      event: 'Event',
      team: 'Team',
      actor: 'Player',
      assist: 'Assist',
      timeUtc: 'Time (UTC)',
      auditTitle: 'Post-Closure Audit Log',
      auditAction: 'Action',
      auditReason: 'Reason',
      absencesTitle: 'Injured, Unavailable & Suspended Players',
      noAbsences: 'No absences or suspensions recorded.',
      availabilityLabels: {
        INJURED: 'Injured',
        UNAVAILABLE: 'Unavailable',
        SUSPENDED: 'Suspended',
      },
      signaturesTitle: 'Official Verification & Signatures',
      refereeSignature: 'Main Referee',
      homeCaptainSignature: 'Home Captain',
      awayCaptainSignature: 'Away Captain',
      signatureHint: 'Name & signature',
      unsignedHint: 'Unsigned',
      integrityHash: 'SHA-256 Hash',
    },
    playerLicense: {
      title: 'Official Player License',
      subtitle: 'Competition registration certificate — Street-Fut',
      officialBadge: 'VERIFIED LICENSE',
      playerName: 'Player Name',
      jerseyNumber: 'Jersey Number',
      licenseCode: 'License Code',
      team: 'Team',
      tournament: 'Tournament / League',
      organization: 'Organization',
      sport: 'Sport / Game',
      issuedAt: 'Issued on',
      validationNote:
        'This document certifies that the player is officially registered on the team roster for the competition listed above.',
      organizerStamp: 'Organizer stamp & signature',
    },
    bracket: {
      title: 'Official Tournament Bracket',
      subtitle: 'Single-elimination bracket — Street-Fut',
      organization: 'Organization',
      sport: 'Sport / Game',
      roundLabel: 'Round',
      finalLabel: 'Final',
      semiFinalLabel: 'Semi-finals',
      quarterFinalLabel: 'Quarter-finals',
      winnerTag: 'Winner',
      noMatches: 'No bracket matches generated for this tournament.',
    },
  },
};

export function getPdfMessages(locale: AppLocale): PdfMessages {
  return PDF_MESSAGES[locale];
}

export function formatPdfDateTime(
  value: Date | string | null | undefined,
  locale: AppLocale,
): string {
  if (!value) {
    return PDF_MESSAGES[locale].notSpecified;
  }
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) {
    return PDF_MESSAGES[locale].notSpecified;
  }
  const formatter = new Intl.DateTimeFormat(
    locale === 'fr' ? 'fr-FR' : 'en-GB',
    {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'UTC',
    },
  );
  return `${formatter.format(date)} UTC`;
}

export function formatPdfTimeOnly(
  value: Date | string | null | undefined,
  locale: AppLocale,
): string {
  if (!value) return '-';
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return '-';
  return new Intl.DateTimeFormat(locale === 'fr' ? 'fr-FR' : 'en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    timeZone: 'UTC',
  }).format(date);
}
