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
  context: { params: Promise<{ matchId: string }> },
) {
  const { matchId } = await context.params;
  const { searchParams } = new URL(request.url);
  const locale = resolveOgLocale(searchParams.get('locale'));
  const format = resolveOgFormat(searchParams.get('format'));
  const dims = resolveOgDimensions(format);
  const copy = getOgCopy(locale);

  const api = createOgApiClient(locale);
  const matchRes = await api.GET('/api/matches/{id}', {
    params: { path: { id: matchId } },
  });

  if (!matchRes.response.ok || !matchRes.data) {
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

  const match = matchRes.data;
  const tourRes = await api.GET('/api/tournaments/{slug}', {
    params: { path: { slug: match.tournamentSlug } },
  });
  const organizationId = tourRes.data?.organizationId ?? null;

  const [brandingRes, sponsorsRes] = await Promise.all([
    organizationId
      ? api.GET('/api/organizations/{organizationId}/branding', {
          params: { path: { organizationId } },
        })
      : Promise.resolve({ response: { ok: false }, data: undefined }),
    api.GET('/api/tournaments/{tournamentId}/sponsors', {
      params: { path: { tournamentId: match.tournamentId } },
    }),
  ]);

  const brand = await resolveOgBrand(
    brandingRes.response.ok ? brandingRes.data : null,
  );
  const sponsors = await resolveOgSponsors(
    sponsorsRes.response.ok ? sponsorsRes.data : [],
  );

  const homeName = match.homeTeam?.name ?? copy.tbd;
  const awayName = match.awayTeam?.name ?? copy.tbd;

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
          padding: dims.isVertical ? 64 : 52,
          borderTop: `16px solid ${brand.primaryColor}`,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            width: '100%',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
            {brand.logoDataUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={brand.logoDataUrl}
                alt=""
                width={64}
                height={64}
                style={{ borderRadius: 12, objectFit: 'contain' }}
              />
            ) : null}
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: 26, fontWeight: 800 }}>
                {match.tournamentName}
              </span>
              <span style={{ fontSize: 18, color: '#475569' }}>
                {copy.roundLabel} {match.round}
              </span>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              backgroundColor: '#16201c',
              color: '#f6f2e8',
              padding: '10px 24px',
              borderRadius: 999,
              fontSize: 22,
              fontWeight: 800,
              letterSpacing: 2,
            }}
          >
            {copy.finalScoreBadge}
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            flexDirection: dims.isVertical ? 'column' : 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            width: '100%',
            gap: dims.isVertical ? 36 : 24,
            padding: dims.isVertical ? '64px 40px' : '44px 48px',
            borderRadius: 28,
            backgroundColor: '#101614',
            color: '#f6f2e8',
          }}
        >
          <div
            style={{
              display: 'flex',
              ...(dims.isVertical ? {} : { flex: 1 }),
              justifyContent: 'center',
              textAlign: 'center',
              fontSize: dims.isSquare ? 34 : 40,
              fontWeight: 800,
            }}
          >
            {homeName}
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 24,
              backgroundColor: brand.primaryColor,
              color: brand.primaryTextColor,
              padding: '18px 40px',
              borderRadius: 22,
              fontSize: dims.isVertical ? 96 : 84,
              fontWeight: 900,
            }}
          >
            <span>{match.homeScore}</span>
            <span style={{ opacity: 0.65 }}>–</span>
            <span>{match.awayScore}</span>
          </div>

          <div
            style={{
              display: 'flex',
              ...(dims.isVertical ? {} : { flex: 1 }),
              justifyContent: 'center',
              textAlign: 'center',
              fontSize: dims.isSquare ? 34 : 40,
              fontWeight: 800,
            }}
          >
            {awayName}
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            width: '100%',
            borderTop: '2px solid #d6d0c0',
            paddingTop: 20,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            {sponsors.map((s) => (
              <div
                key={s.name}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  backgroundColor: '#ffffff',
                  color: '#16201c',
                  padding: '6px 14px',
                  borderRadius: 10,
                  border: '1px solid #d6d0c0',
                  fontSize: 16,
                  fontWeight: 700,
                }}
              >
                {s.logoDataUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={s.logoDataUrl}
                    alt=""
                    height={24}
                    style={{ objectFit: 'contain' }}
                  />
                ) : null}
                <span>{s.name}</span>
              </div>
            ))}
          </div>
          <span
            style={{
              fontSize: 18,
              fontWeight: 800,
              letterSpacing: 2,
              color: '#16201c',
            }}
          >
            {copy.poweredBy}
          </span>
        </div>
      </div>
    ),
    { width: dims.width, height: dims.height },
  );
}
