import { ImageResponse } from 'next/og';
import {
  createOgApiClient,
  getOgCopy,
  resolveOgBrand,
  resolveOgDimensions,
  resolveOgFormat,
  resolveOgLocale,
  resolveOgSponsors,
} from '@/lib/og-shared';

export async function GET(
  request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const { slug } = await context.params;
  const { searchParams } = new URL(request.url);
  const locale = resolveOgLocale(searchParams.get('locale'));
  const format = resolveOgFormat(searchParams.get('format'));
  const dims = resolveOgDimensions(format);
  const copy = getOgCopy(locale);

  const api = createOgApiClient(locale);
  const tourRes = await api.GET('/api/tournaments/{slug}', {
    params: { path: { slug } },
  });

  if (!tourRes.response.ok || !tourRes.data) {
    return new ImageResponse(
      (
        <div
          style={{
            display: 'flex',
            width: '100%',
            height: '100%',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: '#101614',
            color: '#f6f2e8',
            fontSize: 42,
            fontWeight: 800,
          }}
        >
          {copy.notFound}
        </div>
      ),
      { width: dims.width, height: dims.height },
    );
  }

  const tournament = tourRes.data;
  const [scorersRes, brandingRes, sponsorsRes] = await Promise.all([
    api.GET('/api/tournaments/{tournamentId}/top-scorers', {
      params: { path: { tournamentId: tournament.id }, query: { limit: 5 } },
    }),
    api.GET('/api/organizations/{organizationId}/branding', {
      params: { path: { organizationId: tournament.organizationId } },
    }),
    api.GET('/api/tournaments/{tournamentId}/sponsors', {
      params: { path: { tournamentId: tournament.id } },
    }),
  ]);

  const brand = await resolveOgBrand(
    brandingRes.response.ok ? brandingRes.data : null,
  );
  const sponsors = await resolveOgSponsors(
    sponsorsRes.response.ok ? sponsorsRes.data : [],
  );
  const scorers = scorersRes.data?.scorers ?? [];

  return new ImageResponse(
    (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          width: '100%',
          height: '100%',
          backgroundColor: '#f6f2e8',
          color: '#16201c',
          padding: dims.isVertical ? 60 : 48,
          borderTop: `16px solid ${brand.accentColor}`,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
            {brand.logoDataUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={brand.logoDataUrl}
                alt=""
                width={60}
                height={60}
                style={{ borderRadius: 12, objectFit: 'contain' }}
              />
            ) : null}
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: 34, fontWeight: 900 }}>
                {tournament.name}
              </span>
              <span style={{ fontSize: 18, color: brand.accentColor, fontWeight: 700 }}>
                {copy.topScorerBadge}
              </span>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              backgroundColor: brand.accentColor,
              color: '#f6f2e8',
              padding: '8px 20px',
              borderRadius: 999,
              fontSize: 20,
              fontWeight: 800,
            }}
          >
            {copy.topScorerBadge}
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
            width: '100%',
            backgroundColor: '#101614',
            color: '#f6f2e8',
            borderRadius: 24,
            padding: 32,
          }}
        >
          <div
            style={{
              display: 'flex',
              fontSize: 18,
              opacity: 0.7,
              borderBottom: '1px solid #2b3833',
              paddingBottom: 10,
              fontWeight: 700,
            }}
          >
            <span style={{ width: 64 }}>{copy.rankCol}</span>
            <span style={{ flex: 1 }}>{copy.playerCol}</span>
            <span style={{ width: 96, textAlign: 'right' }}>
              {copy.assistsCol}
            </span>
            <span style={{ width: 110, textAlign: 'right' }}>
              {copy.goalsCol}
            </span>
          </div>

          {scorers.length === 0 ? (
            <div style={{ display: 'flex', padding: 32, fontSize: 24, opacity: 0.7 }}>
              {copy.noData}
            </div>
          ) : (
            scorers.map((row) => (
              <div
                key={row.playerId}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  padding: '14px 10px',
                  borderRadius: 12,
                  backgroundColor:
                    row.rank === 1 ? brand.primaryColor : 'transparent',
                  color: row.rank === 1 ? brand.primaryTextColor : '#f6f2e8',
                  fontSize: 24,
                  fontWeight: row.rank <= 3 ? 800 : 600,
                }}
              >
                <span style={{ width: 64 }}>{row.rank}</span>
                <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
                  <span>{row.displayName}</span>
                  <span style={{ fontSize: 15, opacity: 0.8 }}>
                    {row.teamName}
                  </span>
                </div>
                <span style={{ width: 96, textAlign: 'right' }}>
                  {row.assists}
                </span>
                <span style={{ width: 110, textAlign: 'right', fontSize: 30 }}>
                  {row.goals}
                </span>
              </div>
            ))
          )}
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderTop: '2px solid #d6d0c0',
            paddingTop: 18,
          }}
        >
          <div style={{ display: 'flex', gap: 14 }}>
            {sponsors.map((s) => (
              <div
                key={s.name}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  backgroundColor: '#ffffff',
                  color: '#16201c',
                  padding: '6px 12px',
                  borderRadius: 8,
                  border: '1px solid #d6d0c0',
                  fontSize: 15,
                  fontWeight: 700,
                }}
              >
                {s.logoDataUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={s.logoDataUrl}
                    alt=""
                    height={22}
                    style={{ objectFit: 'contain' }}
                  />
                ) : null}
                <span>{s.name}</span>
              </div>
            ))}
          </div>
          <span style={{ fontSize: 18, fontWeight: 800, color: '#16201c' }}>
            {copy.poweredBy}
          </span>
        </div>
      </div>
    ),
    { width: dims.width, height: dims.height },
  );
}
