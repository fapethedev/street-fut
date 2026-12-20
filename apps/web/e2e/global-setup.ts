import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

function findMonorepoRoot(startDir: string): string {
  let current = startDir;
  for (let depth = 0; depth < 6; depth += 1) {
    if (existsSync(resolve(current, 'pnpm-workspace.yaml'))) {
      return current;
    }
    const parent = resolve(current, '..');
    if (parent === current) break;
    current = parent;
  }
  return resolve(startDir, '../..');
}

export default async function globalSetup(): Promise<void> {
  const repoRoot = findMonorepoRoot(process.cwd());
  const databaseUrl =
    process.env.DATABASE_URL ??
    'postgresql://postgres:postgres@localhost:5432/street_fut';

  execFileSync('pnpm', ['--filter', '@street-fut/api', 'db:migrate'], {
    cwd: repoRoot,
    env: {
      ...process.env,
      DATABASE_URL: databaseUrl,
    },
    stdio: 'inherit',
  });
}
