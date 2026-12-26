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
  const [standingsRes, brandingRes, sponsorsRes] = await Promise.all([
    api.GET('/api/tournaments/{tournamentId}/standings', {
      params: { path: { tournamentId: tournament.id } },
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
  const rows = (standingsRes.data?.standings ?? []).slice(0, 6);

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
          padding: dims.isVertical ? 60 : 48,
          borderTop: `16px solid ${brand.primaryColor}`,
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
              <span style={{ fontSize: 18, color: brand.primaryColor }}>
                {copy.standingsBadge}
              </span>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              backgroundColor: brand.primaryColor,
              color: brand.primaryTextColor,
              padding: '8px 20px',
              borderRadius: 999,
              fontSize: 20,
              fontWeight: 800,
            }}
          >
            {copy.standingsBadge}
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
            width: '100%',
            backgroundColor: '#192320',
            borderRadius: 24,
            padding: 28,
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
            <span style={{ flex: 1 }}>{copy.teamCol}</span>
            <span style={{ width: 90, textAlign: 'right' }}>
              {copy.diffCol}
            </span>
            <span style={{ width: 96, textAlign: 'right' }}>{copy.ptsCol}</span>
          </div>

          {rows.length === 0 ? (
            <div style={{ display: 'flex', padding: 32, fontSize: 24, opacity: 0.7 }}>
              {copy.noData}
            </div>
          ) : (
            rows.map((row) => (
              <div
                key={row.teamId}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  padding: '12px 8px',
                  borderRadius: 12,
                  backgroundColor:
                    row.position === 1 ? brand.primaryColor : 'transparent',
                  color:
                    row.position === 1 ? brand.primaryTextColor : '#f6f2e8',
                  fontSize: 24,
                  fontWeight: row.position <= 3 ? 800 : 600,
                }}
              >
                <span style={{ width: 64 }}>{row.position}</span>
                <span style={{ flex: 1 }}>{row.teamName}</span>
                <span style={{ width: 90, textAlign: 'right' }}>
                  {row.goalDifference > 0
                    ? `+${row.goalDifference}`
                    : row.goalDifference}
                </span>
                <span style={{ width: 96, textAlign: 'right' }}>
                  {row.points}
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
            borderTop: '1px solid #2b3833',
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
                  backgroundColor: '#f6f2e8',
                  color: '#16201c',
                  padding: '6px 12px',
                  borderRadius: 8,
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
          <span style={{ fontSize: 18, fontWeight: 800, color: brand.primaryColor }}>
            {copy.poweredBy}
          </span>
        </div>
      </div>
    ),
    { width: dims.width, height: dims.height },
  );
}
