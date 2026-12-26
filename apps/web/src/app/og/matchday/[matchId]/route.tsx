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
  const scheduledText = match.scheduledAt
    ? new Intl.DateTimeFormat(locale === 'fr' ? 'fr-FR' : 'en-GB', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'UTC',
      }).format(new Date(match.scheduledAt))
    : `${copy.roundLabel} ${match.round}`;

  return new ImageResponse(
    (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          width: '100%',
          height: '100%',
          backgroundColor: '#101614',
          color: '#f6f2e8',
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
              <span style={{ fontSize: 22, opacity: 0.75, letterSpacing: 2 }}>
                {match.tournamentName}
              </span>
              <span style={{ fontSize: 18, color: brand.primaryColor }}>
                {scheduledText}
              </span>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              backgroundColor: brand.accentColor,
              color: '#f6f2e8',
              padding: '10px 22px',
              borderRadius: 999,
              fontSize: 22,
              fontWeight: 800,
              letterSpacing: 2,
            }}
          >
            {copy.matchdayBadge}
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            flexDirection: dims.isVertical ? 'column' : 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: dims.isVertical ? 48 : 32,
            width: '100%',
            padding: dims.isVertical ? '64px 32px' : '36px 40px',
            borderRadius: 28,
            backgroundColor: '#192320',
            border: `2px solid ${brand.primaryColor}`,
          }}
        >
          <div
            style={{
              display: 'flex',
              ...(dims.isVertical ? {} : { flex: 1 }),
              flexDirection: 'column',
              alignItems: 'center',
              textAlign: 'center',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: 96,
                height: 96,
                borderRadius: 24,
                backgroundColor: brand.primaryColor,
                color: brand.primaryTextColor,
                fontSize: 34,
                fontWeight: 900,
                marginBottom: 16,
              }}
            >
              {(match.homeTeam?.shortName ?? homeName.slice(0, 3)).toUpperCase()}
            </div>
            <span style={{ fontSize: dims.isSquare ? 36 : 42, fontWeight: 800 }}>
              {homeName}
            </span>
          </div>

          <div
            style={{
              display: 'flex',
              padding: '16px 32px',
              borderRadius: 999,
              backgroundColor: '#101614',
              border: `2px solid ${brand.accentColor}`,
              color: '#f6f2e8',
              fontSize: 44,
              fontWeight: 900,
              letterSpacing: 4,
            }}
          >
            {copy.vs}
          </div>

          <div
            style={{
              display: 'flex',
              ...(dims.isVertical ? {} : { flex: 1 }),
              flexDirection: 'column',
              alignItems: 'center',
              textAlign: 'center',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: 96,
                height: 96,
                borderRadius: 24,
                backgroundColor: '#24312d',
                color: '#f6f2e8',
                fontSize: 34,
                fontWeight: 900,
                marginBottom: 16,
              }}
            >
              {(match.awayTeam?.shortName ?? awayName.slice(0, 3)).toUpperCase()}
            </div>
            <span style={{ fontSize: dims.isSquare ? 36 : 42, fontWeight: 800 }}>
              {awayName}
            </span>
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            width: '100%',
            borderTop: '1px solid #2b3833',
            paddingTop: 20,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
            {sponsors.length > 0 ? (
              sponsors.map((s) => (
                <div
                  key={s.name}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    backgroundColor: '#f6f2e8',
                    color: '#16201c',
                    padding: '6px 14px',
                    borderRadius: 10,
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
              ))
            ) : (
              <span style={{ fontSize: 18, opacity: 0.7 }}>
                {copy.roundLabel} {match.round}
              </span>
            )}
          </div>
          <span
            style={{
              fontSize: 18,
              fontWeight: 800,
              letterSpacing: 2,
              color: brand.primaryColor,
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
