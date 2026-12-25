import { Logger } from '@nestjs/common';
import type { AiProviderName, AppLocale } from '@street-fut/shared';
import {
  EMBEDDING_DIMENSIONS,
  type AiProvider,
  type GeneratedRecapResult,
  type MatchRecapSourceData,
} from './ai-provider.interface.js';
import { DeterministicAiProvider } from './deterministic-ai.provider.js';

export interface ExternalAiOptions {
  provider: Exclude<AiProviderName, 'deterministic'>;
  apiKey?: string;
  model?: string;
  embeddingModel?: string;
  ollamaBaseUrl: string;
}

function normalizeVector(raw: number[]): number[] {
  const sliced = raw.slice(0, EMBEDDING_DIMENSIONS);
  while (sliced.length < EMBEDDING_DIMENSIONS) sliced.push(0);
  const norm = Math.sqrt(sliced.reduce((sum, v) => sum + v * v, 0));
  return norm > 0 ? sliced.map((v) => v / norm) : sliced;
}

/**
 * Lightweight native-fetch multi-provider adapter (Gemini / OpenAI / Ollama)
 * with guaranteed graceful fallback to DeterministicAiProvider when offline or unconfigured.
 */
export class ExternalAiProvider implements AiProvider {
  readonly name: AiProviderName;
  private readonly logger = new Logger(ExternalAiProvider.name);
  private readonly fallback = new DeterministicAiProvider();

  constructor(private readonly options: ExternalAiOptions) {
    this.name = options.provider;
  }

  async generateMatchRecap(
    source: MatchRecapSourceData,
    locale: AppLocale,
  ): Promise<GeneratedRecapResult> {
    if (this.options.provider !== 'ollama' && !this.options.apiKey) {
      return this.fallback.generateMatchRecap(source, locale);
    }

    const prompt = JSON.stringify({
      instruction:
        locale === 'fr'
          ? 'Rédige un compte-rendu sportif JSON {"headline": string, "summary": string, "highlights": string[]} en français.'
          : 'Write a sports match recap JSON {"headline": string, "summary": string, "highlights": string[]} in English.',
      match: {
        tournament: source.tournamentName,
        home: source.homeTeamName,
        away: source.awayTeamName,
        score: `${source.homeScore}-${source.awayScore}`,
        events: source.events.slice(0, 40),
        mvp: source.mvpName,
      },
    });

    try {
      let rawText: string | null = null;
      let modelName = this.options.model ?? 'default';

      if (this.options.provider === 'gemini') {
        modelName = this.options.model ?? 'gemini-2.5-flash';
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(this.options.apiKey!)}`,
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: { responseMimeType: 'application/json' },
            }),
            signal: AbortSignal.timeout(10_000),
          },
        );
        if (res.ok) {
          const data = (await res.json()) as {
            candidates?: Array<{
              content?: { parts?: Array<{ text?: string }> };
            }>;
          };
          rawText = data.candidates?.[0]?.content?.parts?.[0]?.text ?? null;
        }
      } else if (this.options.provider === 'openai') {
        modelName = this.options.model ?? 'gpt-4o-mini';
        const res = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            authorization: `Bearer ${this.options.apiKey!}`,
          },
          body: JSON.stringify({
            model: modelName,
            response_format: { type: 'json_object' },
            messages: [{ role: 'user', content: prompt }],
          }),
          signal: AbortSignal.timeout(10_000),
        });
        if (res.ok) {
          const data = (await res.json()) as {
            choices?: Array<{ message?: { content?: string } }>;
          };
          rawText = data.choices?.[0]?.message?.content ?? null;
        }
      } else {
        modelName = this.options.model ?? 'llama3.2';
        const res = await fetch(
          `${this.options.ollamaBaseUrl.replace(/\/$/, '')}/api/generate`,
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              model: modelName,
              prompt,
              format: 'json',
              stream: false,
            }),
            signal: AbortSignal.timeout(15_000),
          },
        );
        if (res.ok) {
          const data = (await res.json()) as { response?: string };
          rawText = data.response ?? null;
        }
      }

      if (!rawText) {
        return this.fallback.generateMatchRecap(source, locale);
      }
      const parsed = JSON.parse(rawText) as {
        headline?: string;
        summary?: string;
        highlights?: string[];
      };
      if (!parsed.headline || !parsed.summary) {
        return this.fallback.generateMatchRecap(source, locale);
      }
      return {
        locale,
        headline: parsed.headline,
        summary: parsed.summary,
        highlights: Array.isArray(parsed.highlights)
          ? parsed.highlights.filter((h) => typeof h === 'string')
          : [],
        provider: this.options.provider,
        modelName,
      };
    } catch (error) {
      this.logger.warn(
        `External AI provider "${this.options.provider}" failed; falling back to deterministic recap`,
        error instanceof Error ? error.message : String(error),
      );
      return this.fallback.generateMatchRecap(source, locale);
    }
  }

  async embedText(text: string): Promise<number[]> {
    if (this.options.provider !== 'ollama' && !this.options.apiKey) {
      return this.fallback.embedText(text);
    }

    try {
      if (this.options.provider === 'gemini') {
        const model = this.options.embeddingModel ?? 'text-embedding-004';
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:embedContent?key=${encodeURIComponent(this.options.apiKey!)}`,
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              content: { parts: [{ text }] },
              outputDimensionality: EMBEDDING_DIMENSIONS,
            }),
            signal: AbortSignal.timeout(8_000),
          },
        );
        if (res.ok) {
          const data = (await res.json()) as {
            embedding?: { values?: number[] };
          };
          if (data.embedding?.values?.length) {
            return normalizeVector(data.embedding.values);
          }
        }
      } else if (this.options.provider === 'openai') {
        const model = this.options.embeddingModel ?? 'text-embedding-3-small';
        const res = await fetch('https://api.openai.com/v1/embeddings', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            authorization: `Bearer ${this.options.apiKey!}`,
          },
          body: JSON.stringify({
            model,
            input: text,
            dimensions: EMBEDDING_DIMENSIONS,
          }),
          signal: AbortSignal.timeout(8_000),
        });
        if (res.ok) {
          const data = (await res.json()) as {
            data?: Array<{ embedding?: number[] }>;
          };
          const vec = data.data?.[0]?.embedding;
          if (vec?.length) return normalizeVector(vec);
        }
      } else {
        const model = this.options.embeddingModel ?? 'nomic-embed-text';
        const res = await fetch(
          `${this.options.ollamaBaseUrl.replace(/\/$/, '')}/api/embeddings`,
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ model, prompt: text }),
            signal: AbortSignal.timeout(8_000),
          },
        );
        if (res.ok) {
          const data = (await res.json()) as { embedding?: number[] };
          if (data.embedding?.length) return normalizeVector(data.embedding);
        }
      }
    } catch {
      // Fallback cleanly below
    }

    return this.fallback.embedText(text);
  }
}
