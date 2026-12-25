import { Module } from '@nestjs/common';
import { CommentaryController } from './commentary.controller.js';
import { CommentaryRepository } from './commentary.repository.js';
import { CommentaryService } from './commentary.service.js';

@Module({
  controllers: [CommentaryController],
  providers: [CommentaryRepository, CommentaryService],
  exports: [CommentaryService],
})
export class CommentaryModule {}
