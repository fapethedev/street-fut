import { ApiProperty } from '@nestjs/swagger';
import { COMMENTARY_KINDS, type CommentaryKind } from '@street-fut/shared';

export class MatchCommentaryDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ format: 'uuid' })
  matchId: string;

  @ApiProperty()
  authorUserId: string;

  @ApiProperty({ example: 'Média Terrain' })
  authorName: string;

  @ApiProperty({ enum: COMMENTARY_KINDS, example: 'TEXT' })
  kind: CommentaryKind;

  @ApiProperty({ example: 'Superbe action collective côté gauche !' })
  content: string;

  @ApiProperty({ nullable: true, type: Number, example: 14 })
  minute: number | null;

  @ApiProperty({ nullable: true, type: String, format: 'uuid' })
  mediaAssetId: string | null;

  @ApiProperty({ nullable: true, type: String, example: '/api/media/...' })
  photoUrl: string | null;

  @ApiProperty({ format: 'date-time' })
  createdAt: string;
}
