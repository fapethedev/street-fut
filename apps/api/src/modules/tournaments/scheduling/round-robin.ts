export interface RoundRobinMatch {
  round: number;
  leg: 1 | 2;
  homeTeamId: string;
  awayTeamId: string;
}

export interface RoundRobinOptions {
  doubleRoundRobin?: boolean;
}

/**
 * Generates a balanced Round-Robin schedule using the circle (Berger) rotation method.
 * Supports odd team counts via a virtual BYE and optional double round-robin (home & away).
 */
export function generateRoundRobinSchedule(
  teamIds: readonly string[],
  options: RoundRobinOptions = {},
): RoundRobinMatch[] {
  const uniqueIds = new Set(teamIds);
  if (teamIds.length < 2) {
    throw new Error('Round-Robin requires at least 2 teams');
  }
  if (uniqueIds.size !== teamIds.length) {
    throw new Error('Round-Robin team IDs must be unique');
  }

  const participants: Array<string | null> = [...teamIds];
  if (participants.length % 2 !== 0) {
    participants.push(null);
  }

  const totalParticipants = participants.length;
  const roundsPerLeg = totalParticipants - 1;
  const half = totalParticipants / 2;

  const rotating = participants.slice(1);
  const pivot = participants[0] ?? null;
  const firstLeg: RoundRobinMatch[] = [];

  for (let roundIndex = 0; roundIndex < roundsPerLeg; roundIndex++) {
    const roundNumber = roundIndex + 1;
    const currentOrder: Array<string | null> = [pivot, ...rotating];

    for (let slot = 0; slot < half; slot++) {
      const first = currentOrder[slot] ?? null;
      const second = currentOrder[totalParticipants - 1 - slot] ?? null;

      if (!first || !second) {
        continue;
      }

      // Alternate home/away for the fixed pivot and spread alternation across pairings
      const swap = slot === 0 ? roundIndex % 2 === 1 : (roundIndex + slot) % 2 === 1;
      const homeTeamId = swap ? second : first;
      const awayTeamId = swap ? first : second;

      firstLeg.push({
        round: roundNumber,
        leg: 1,
        homeTeamId,
        awayTeamId,
      });
    }

    // Rotate clockwise: last element moves to index 0 of `rotating`
    const last = rotating.pop();
    if (last !== undefined) {
      rotating.unshift(last);
    }
  }

  if (!options.doubleRoundRobin) {
    return firstLeg;
  }

  const secondLeg: RoundRobinMatch[] = firstLeg.map((match) => ({
    round: match.round + roundsPerLeg,
    leg: 2,
    homeTeamId: match.awayTeamId,
    awayTeamId: match.homeTeamId,
  }));

  return [...firstLeg, ...secondLeg];
}
