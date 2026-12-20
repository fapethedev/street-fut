export const SPORT_CATEGORIES = [
  'FOOTBALL',
  'BASKETBALL',
  'VOLLEYBALL',
  'HANDBALL',
] as const;
export type SportCategory = (typeof SPORT_CATEGORIES)[number];

export const SPORT_VARIANTS = [
  // Football (5)
  'football_11v11',
  'futsal',
  'beach_soccer',
  'super_7',
  'football_5v5',
  // Basketball (3)
  'basketball_5v5',
  'basketball_3v3',
  'basketball_1v1',
  // Volleyball (3)
  'beach_volley',
  'soft_volley',
  'snow_volley',
  // Handball (4)
  'handball_7v7',
  'beach_hand',
  'handball_4v4',
  'handball_11v11',
] as const;
export type SportVariant = (typeof SPORT_VARIANTS)[number];

export const SCORING_MODES = ['GOALS', 'POINTS', 'SETS'] as const;
export type ScoringMode = (typeof SCORING_MODES)[number];
