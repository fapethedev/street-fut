import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppEnv } from '../../config/env.schema.js';
import { AiController } from './ai.controller.js';
import { AiRepository } from './ai.repository.js';
import { AiService } from './ai.service.js';
import {
  AI_PROVIDER,
  type AiProvider,
} from './providers/ai-provider.interface.js';
import { DeterministicAiProvider } from './providers/deterministic-ai.provider.js';
import { ExternalAiProvider } from './providers/external-ai.provider.js';
import { GenerateMatchRecapWorker } from './workers/generate-match-recap.worker.js';

@Module({
  controllers: [AiController],
  providers: [
    {
      provide: AI_PROVIDER,
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppEnv, true>): AiProvider => {
        const provider = config.get('AI_PROVIDER', { infer: true });
        if (provider === 'deterministic') {
          return new DeterministicAiProvider();
        }
        return new ExternalAiProvider({
          provider,
          apiKey: config.get('AI_API_KEY', { infer: true }),
          model: config.get('AI_MODEL', { infer: true }),
          embeddingModel: config.get('AI_EMBEDDING_MODEL', { infer: true }),
          ollamaBaseUrl: config.get('OLLAMA_BASE_URL', { infer: true }),
        });
      },
    },
    AiRepository,
    AiService,
    GenerateMatchRecapWorker,
  ],
  exports: [AiService, AiRepository],
})
export class AiModule {}
