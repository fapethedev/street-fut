import { timingSafeEqual } from 'node:crypto';
import { revalidateTag } from 'next/cache';
import { NextResponse, type NextRequest } from 'next/server';

const MAX_TAGS_PER_REQUEST = 20;
const MAX_TAG_LENGTH = 128;

function isValidSecret(provided: string | null, expected: string): boolean {
  if (!provided || !expected) {
    return false;
  }
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.byteLength !== b.byteLength) {
    return false;
  }
  return timingSafeEqual(a, b);
}

function parseTagsPayload(body: unknown): string[] | null {
  if (!body || typeof body !== 'object' || !('tags' in body)) {
    return null;
  }
  const { tags } = body as { tags: unknown };
  if (
    !Array.isArray(tags) ||
    tags.length === 0 ||
    tags.length > MAX_TAGS_PER_REQUEST
  ) {
    return null;
  }
  const cleaned: string[] = [];
  for (const item of tags) {
    if (
      typeof item !== 'string' ||
      item.trim().length === 0 ||
      item.length > MAX_TAG_LENGTH
    ) {
      return null;
    }
    cleaned.push(item.trim());
  }
  return Array.from(new Set(cleaned));
}

export async function POST(request: NextRequest) {
  const expectedSecret =
    process.env.REVALIDATE_SECRET ?? 'dev-only-revalidate-secret-key';
  const providedSecret = request.headers.get('x-revalidate-secret');

  if (!isValidSecret(providedSecret, expectedSecret)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const tags = parseTagsPayload(body);
  if (!tags) {
    return NextResponse.json(
      { error: 'Expected non-empty "tags" string array' },
      { status: 400 },
    );
  }

  for (const tag of tags) {
    revalidateTag(tag, { expire: 0 });
  }

  return NextResponse.json({
    revalidated: true,
    tags,
    timestamp: new Date().toISOString(),
  });
}
