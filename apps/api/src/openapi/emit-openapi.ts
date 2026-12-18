import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { NestFactory } from '@nestjs/core';
import { buildOpenApiDocument } from './build-openapi.js';

async function generateOpenApiSpec(): Promise<void> {
  // Ensure spec generation runs offline without opening pg-boss workers or LISTEN sockets.
  process.env.PGBOSS_ENABLED = 'false';
  process.env.REALTIME_ENABLED = 'false';

  const { AppModule } = await import('../app.module.js');
  const app = await NestFactory.create(AppModule, {
    bodyParser: false,
    logger: false,
  });

  const document = buildOpenApiDocument(app);
  const outputPath = resolve(import.meta.dirname, '../../openapi.json');
  await writeFile(outputPath, `${JSON.stringify(document, null, 2)}\n`, 'utf8');

  await app.close();
  console.log(`OpenAPI specification written to ${outputPath}`);
}

await generateOpenApiSpec();
