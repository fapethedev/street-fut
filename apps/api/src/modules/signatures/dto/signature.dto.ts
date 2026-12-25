import { ApiProperty } from '@nestjs/swagger';
import { SIGNATURE_ROLES, type SignatureRole } from '@street-fut/shared';

export class MatchSignatureDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ format: 'uuid' })
  matchId: string;

  @ApiProperty({ enum: SIGNATURE_ROLES, example: 'REFEREE' })
  signerRole: SignatureRole;

  @ApiProperty({ example: 'Arbitre Central' })
  signerName: string;

  @ApiProperty({ example: 'data:image/png;base64,iVBOR...' })
  signatureDataUrl: string;

  @ApiProperty({ example: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855' })
  scoreSha256: string;

  @ApiProperty({ format: 'date-time' })
  signedAt: string;
}
