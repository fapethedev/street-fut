import {
  Controller,
  Header,
  Param,
  ParseUUIDPipe,
  Sse,
  type MessageEvent,
} from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { AllowAnonymous } from '@thallesp/nestjs-better-auth';
import type { Observable } from 'rxjs';
import { API_PREFIX } from '../../common/constants.js';
import { RealtimeService } from './realtime.service.js';

@ApiTags('realtime')
@Controller(`${API_PREFIX}/realtime`)
export class RealtimeController {
  constructor(private readonly realtimeService: RealtimeService) {}

  @Sse('matches/:matchId')
  @AllowAnonymous()
  @Header('Cache-Control', 'no-cache, no-transform')
  @Header('X-Accel-Buffering', 'no')
  @ApiOperation({
    summary:
      'Stream live match updates over Server-Sent Events (backed by PostgreSQL LISTEN/NOTIFY)',
  })
  @ApiParam({ name: 'matchId', format: 'uuid' })
  @ApiOkResponse({
    description:
      'text/event-stream delivering connected, match.*, document.ready and heartbeat events',
  })
  streamMatch(
    @Param('matchId', ParseUUIDPipe) matchId: string,
  ): Observable<MessageEvent> {
    return this.realtimeService.streamForMatch(matchId);
  }

  @Sse('tournaments/:tournamentId')
  @AllowAnonymous()
  @Header('Cache-Control', 'no-cache, no-transform')
  @Header('X-Accel-Buffering', 'no')
  @ApiOperation({
    summary:
      'Stream live match and document updates for a whole tournament over SSE',
  })
  @ApiParam({ name: 'tournamentId', format: 'uuid' })
  @ApiOkResponse({
    description:
      'text/event-stream delivering connected, match.*, document.ready and heartbeat events for the tournament',
  })
  streamTournament(
    @Param('tournamentId', ParseUUIDPipe) tournamentId: string,
  ): Observable<MessageEvent> {
    return this.realtimeService.streamForTournament(tournamentId);
  }
}
