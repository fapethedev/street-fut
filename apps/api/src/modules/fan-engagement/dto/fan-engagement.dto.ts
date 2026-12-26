import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class MatchPredictionDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  tournamentId!: string;

  @ApiProperty()
  matchId!: string;

  @ApiProperty()
  userId!: string;

  @ApiProperty()
  predictedHomeScore!: number;

  @ApiProperty()
  predictedAwayScore!: number;

  @ApiPropertyOptional({ type: Number, nullable: true })
  pointsAwarded!: number | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  scoredAt!: string | null;

  @ApiProperty()
  updatedAt!: string;
}

export class PickemLeaderboardRowDto {
  @ApiProperty()
  rank!: number;

  @ApiProperty()
  denseRank!: number;

  @ApiProperty()
  userId!: string;

  @ApiProperty()
  userName!: string;

  @ApiProperty()
  totalPoints!: number;

  @ApiProperty()
  exactHits!: number;

  @ApiProperty()
  outcomeHits!: number;

  @ApiProperty()
  totalPredictions!: number;

  @ApiProperty()
  scoredPredictions!: number;
}

export class TournamentPickemLeaderboardDto {
  @ApiProperty()
  tournamentId!: string;

  @ApiProperty({ type: PickemLeaderboardRowDto, isArray: true })
  leaderboard!: PickemLeaderboardRowDto[];
}

export class MvpVoteCandidateDto {
  @ApiProperty()
  rank!: number;

  @ApiProperty()
  playerId!: string;

  @ApiProperty()
  displayName!: string;

  @ApiPropertyOptional({ type: Number, nullable: true })
  jerseyNumber!: number | null;

  @ApiProperty()
  teamId!: string;

  @ApiProperty()
  teamName!: string;

  @ApiProperty()
  votes!: number;

  @ApiProperty()
  percentage!: number;
}

export class MatchMvpResultsDto {
  @ApiProperty()
  matchId!: string;

  @ApiProperty()
  votingOpen!: boolean;

  @ApiProperty()
  windowReason!: string;

  @ApiPropertyOptional({ type: Number, nullable: true })
  opensInMinutes!: number | null;

  @ApiProperty()
  totalVotes!: number;

  @ApiProperty({ type: MvpVoteCandidateDto, isArray: true })
  candidates!: MvpVoteCandidateDto[];

  @ApiPropertyOptional({ type: MvpVoteCandidateDto, nullable: true })
  winner!: MvpVoteCandidateDto | null;
}

export class MvpVoteResponseDto {
  @ApiProperty()
  recorded!: boolean;

  @ApiProperty()
  matchId!: string;

  @ApiProperty()
  playerId!: string;
}
