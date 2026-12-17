export interface SeededTeam {
  id: string;
  seed?: number | null;
}

export type BracketSlotSide = 'HOME' | 'AWAY';

export interface KnockoutBracketMatch {
  /** Stable 0-based index within the returned array for wiring `nextMatchId` on persistence. */
  index: number;
  round: number;
  bracketSlot: number;
  homeTeamId: string | null;
  awayTeamId: string | null;
  nextMatchIndex: number | null;
  nextMatchSlot: BracketSlotSide | null;
}

/**
 * Generates standard tournament seed positions for a power-of-two bracket size
 * so top seeds (#1 and #2) can only meet in the final.
 */
function buildStandardSeedOrder(bracketSize: number): number[] {
  let order = [1, 2];
  while (order.length < bracketSize) {
    const nextSize = order.length * 2;
    const expanded: number[] = [];
    for (const seed of order) {
      expanded.push(seed, nextSize + 1 - seed);
    }
    order = expanded;
  }
  return order;
}

/**
 * Generates a single-elimination knockout bracket with standard seeding and automatic BYE promotion.
 * Always emits exactly `teams.length - 1` playable matches.
 */
export function generateKnockoutBracket(
  teams: readonly SeededTeam[],
): KnockoutBracketMatch[] {
  if (teams.length < 2) {
    throw new Error('Knockout bracket requires at least 2 teams');
  }

  const seen = new Set<string>();
  for (const team of teams) {
    if (seen.has(team.id)) {
      throw new Error('Knockout bracket team IDs must be unique');
    }
    seen.add(team.id);
  }

  // Sort explicitly seeded teams ascending first, then preserve registration order
  const orderedTeams = [...teams].sort((a, b) => {
    const aSeed = a.seed ?? Number.POSITIVE_INFINITY;
    const bSeed = b.seed ?? Number.POSITIVE_INFINITY;
    if (aSeed !== bSeed) {
      return aSeed - bSeed;
    }
    return 0;
  });

  let bracketSize = 2;
  let totalRounds = 1;
  while (bracketSize < orderedTeams.length) {
    bracketSize *= 2;
    totalRounds += 1;
  }

  const seedOrder = buildStandardSeedOrder(bracketSize);
  const slotTeam = (seedNumber: number): string | null =>
    orderedTeams[seedNumber - 1]?.id ?? null;

  // Build full conceptual tree (rounds 1..totalRounds), then prune BYE nodes in round 1
  interface TreeNode {
    round: number;
    bracketSlot: number;
    homeTeamId: string | null;
    awayTeamId: string | null;
    parentRound: number | null;
    parentSlot: number | null;
    parentSide: BracketSlotSide | null;
    isByeAutoAdvance: boolean;
  }

  const nodesByKey = new Map<string, TreeNode>();
  const keyOf = (round: number, slot: number) => `${round}:${slot}`;

  for (let round = 1; round <= totalRounds; round++) {
    const matchesInRound = bracketSize / 2 ** round;
    for (let slot = 1; slot <= matchesInRound; slot++) {
      const hasNext = round < totalRounds;
      const parentSlot = hasNext ? Math.ceil(slot / 2) : null;
      const parentSide: BracketSlotSide | null = hasNext
        ? slot % 2 === 1
          ? 'HOME'
          : 'AWAY'
        : null;

      nodesByKey.set(keyOf(round, slot), {
        round,
        bracketSlot: slot,
        homeTeamId: null,
        awayTeamId: null,
        parentRound: hasNext ? round + 1 : null,
        parentSlot,
        parentSide,
        isByeAutoAdvance: false,
      });
    }
  }

  // Populate round 1 from standard seed pairings and promote BYEs directly into round 2
  const roundOneMatches = bracketSize / 2;
  for (let slot = 1; slot <= roundOneMatches; slot++) {
    const homeSeed = seedOrder[(slot - 1) * 2]!;
    const awaySeed = seedOrder[(slot - 1) * 2 + 1]!;
    const homeTeamId = slotTeam(homeSeed);
    const awayTeamId = slotTeam(awaySeed);
    const node = nodesByKey.get(keyOf(1, slot))!;

    if (homeTeamId && awayTeamId) {
      node.homeTeamId = homeTeamId;
      node.awayTeamId = awayTeamId;
    } else if (homeTeamId || awayTeamId) {
      // Single team faces a BYE: skip round 1 match and promote directly to round 2
      node.isByeAutoAdvance = true;
      const promotedTeamId = homeTeamId ?? awayTeamId;
      if (node.parentRound && node.parentSlot && node.parentSide) {
        const parent = nodesByKey.get(keyOf(node.parentRound, node.parentSlot))!;
        if (node.parentSide === 'HOME') {
          parent.homeTeamId = promotedTeamId;
        } else {
          parent.awayTeamId = promotedTeamId;
        }
      }
    } else {
      node.isByeAutoAdvance = true;
    }
  }

  // Assign contiguous indices to playable matches only
  const playableNodes = Array.from(nodesByKey.values()).filter(
    (node) => !node.isByeAutoAdvance,
  );
  const indexByKey = new Map<string, number>();
  playableNodes.forEach((node, index) => {
    indexByKey.set(keyOf(node.round, node.bracketSlot), index);
  });

  return playableNodes.map((node, index) => {
    const nextMatchIndex =
      node.parentRound && node.parentSlot
        ? (indexByKey.get(keyOf(node.parentRound, node.parentSlot)) ?? null)
        : null;

    return {
      index,
      round: node.round,
      bracketSlot: node.bracketSlot,
      homeTeamId: node.homeTeamId,
      awayTeamId: node.awayTeamId,
      nextMatchIndex,
      nextMatchSlot: nextMatchIndex !== null ? node.parentSide : null,
    };
  });
}
