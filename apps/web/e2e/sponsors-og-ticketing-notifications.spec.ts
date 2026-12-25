import { expect, test } from '@playwright/test';

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47]);

test.describe('Sponsors, next/og Social Posters, Offline QR Ticketing & Notifications', () => {
  test('renders sponsors, generates PNG OG cards, claims free QR ticket, scans offline with duplicate rejection and syncs on reconnect', async ({
    page,
    context,
  }) => {
    const runId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const email = `p7-${runId}@street-fut.local`;
    const orgSlug = `org-p7-${runId}`;
    const tournamentName = `Arena Cup ${runId}`;
    const tournamentSlug = `arena-cup-${runId}`;

    // 1. Register organizer
    await page.goto('/fr/auth/login');
    await page.getByRole('button', { name: 'Créer un compte' }).click();
    await page.getByLabel('Nom complet').fill('Orga Arena');
    await page.getByLabel('Adresse e-mail').fill(email);
    await page.getByLabel('Mot de passe').fill('ArenaPass2026!');
    await page.getByRole('button', { name: 'Créer mon compte' }).click();
    await expect(page).toHaveURL(/\/fr\/dashboard$/);

    // 2. Provision org, tournament, teams, schedule, sponsor, free ticket tier & webhook channel
    const setup = await page.evaluate(
      async ({ orgSlugValue, tName, tSlug }) => {
        async function postJson<T>(url: string, body: unknown): Promise<T> {
          const res = await fetch(url, {
            method: 'POST',
            headers: {
              'content-type': 'application/json',
              'accept-language': 'fr',
            },
            body: JSON.stringify(body),
          });
          if (!res.ok) {
            throw new Error(`POST ${url} (${res.status}): ${await res.text()}`);
          }
          return (await res.json()) as T;
        }

        const org = await postJson<{ id: string }>(
          '/api/auth/organization/create',
          { name: `Arena ${orgSlugValue}`, slug: orgSlugValue },
        );
        await postJson('/api/auth/organization/set-active', {
          organizationId: org.id,
        });

        const tournament = await postJson<{ id: string; slug: string }>(
          '/api/tournaments',
          {
            name: tName,
            slug: tSlug,
            sportCategory: 'FOOTBALL',
            sportVariant: 'football_5v5',
            format: 'LEAGUE',
          },
        );

        await postJson(`/api/tournaments/${tournament.id}/teams`, {
          name: 'FC Canal',
          shortName: 'CAN',
        });
        await postJson(`/api/tournaments/${tournament.id}/teams`, {
          name: 'AS République',
          shortName: 'REP',
        });
        const sched = await postJson<{ matches: Array<{ id: string }> }>(
          `/api/tournaments/${tournament.id}/generate-schedule`,
          { replaceScheduled: false },
        );

        await postJson('/api/sponsors', {
          tournamentId: tournament.id,
          name: 'MetroSport Partner',
          tier: 'TITLE',
          websiteUrl: 'https://metrosport.example',
        });

        const tier = await postJson<{ id: string }>(
          `/api/tournaments/${tournament.id}/ticket-tiers`,
          {
            name: 'Entrée Libre',
            priceCents: 0,
            currency: 'EUR',
            capacity: 50,
            isPublic: true,
          },
        );

        await postJson(
          `/api/tournaments/${tournament.id}/notification-channels`,
          {
            name: 'Discord Test',
            type: 'DISCORD',
            webhookUrl: 'https://discord.example/api/webhooks/1/abc',
            locale: 'fr',
            events: ['MATCH_STARTED', 'GOAL_SCORED', 'MATCH_FINISHED'],
          },
        );

        return {
          tournamentId: tournament.id,
          tournamentSlug: tournament.slug,
          matchId: sched.matches[0]!.id,
          tierId: tier.id,
        };
      },
      { orgSlugValue: orgSlug, tName: tournamentName, tSlug: tournamentSlug },
    );

    // 3. Verify Sponsors Strip + public free ticket claim on portal
    await page.goto(`/fr/tournaments/${setup.tournamentSlug}`);
    await expect(page.getByTestId('sponsors-strip')).toContainText(
      'MetroSport Partner',
    );
    const ticketCard = page.getByTestId('public-ticketing-card');
    await expect(ticketCard).toBeVisible();
    await ticketCard.getByLabel('Nom complet').fill('Nina Spectatrice');
    await ticketCard.getByLabel('Adresse e-mail').fill('nina@example.com');
    await ticketCard.getByRole('button', { name: 'Obtenir mon billet QR' }).click();
    await expect(ticketCard).toContainText('Billet émis avec succès !');

    const pdfHref = await ticketCard
      .getByRole('link', { name: 'Télécharger le billet PDF' })
      .getAttribute('href');
    const pdfRes = await page.request.get(pdfHref!);
    expect(pdfRes.status()).toBe(200);
    expect((await pdfRes.body()).subarray(0, 5).toString('ascii')).toBe('%PDF-');

    // Fetch issued token via API for offline check-in test
    const qrToken = await page.evaluate(async (tournamentId) => {
      const res = await fetch(`/api/tournaments/${tournamentId}/tickets`);
      const list = (await res.json()) as Array<{ qrToken: string }>;
      return list[0]!.qrToken;
    }, setup.tournamentId);

    // 4. Verify all 4 next/og routes return valid PNG bytes
    const ogUrls = [
      `/og/standings/${setup.tournamentSlug}?locale=fr&format=16:9`,
      `/og/top-scorer/${setup.tournamentSlug}?locale=en&format=1:1`,
      `/og/matchday/${setup.matchId}?locale=fr&format=9:16`,
      `/og/final-score/${setup.matchId}?locale=en&format=16:9`,
    ];
    for (const url of ogUrls) {
      const res = await page.request.get(url);
      expect(res.status(), `OG route failed: ${url}`).toBe(200);
      expect(res.headers()['content-type']).toContain('image/png');
      const body = await res.body();
      expect(body.subarray(0, 4).equals(PNG_MAGIC)).toBe(true);
    }

    // 5. Offline QR check-in scanner: preload -> offline -> ACCEPTED -> duplicate ALREADY_CHECKED_IN -> online sync
    await page.goto(`/fr/dashboard/checkin/${setup.tournamentId}`);
    await page.getByRole('button', { name: 'Précharger les billets hors-ligne' }).click();
    await expect(page.getByTestId('checkin-scanner-console')).toContainText(
      '1 billets',
    );

    await context.setOffline(true);
    await expect(page.getByTestId('checkin-scanner-console')).toContainText(
      'Hors-ligne',
    );

    const tokenInput = page.getByLabel('Jeton QR signé (SF1....)');
    await tokenInput.fill(qrToken);
    await page.getByRole('button', { name: 'Vérifier le billet' }).click();
    await expect(page.getByTestId('checkin-result-banner')).toContainText(
      'Entrée validée',
    );

    // Duplicate scan offline is rejected immediately
    await tokenInput.fill(qrToken);
    await page.getByRole('button', { name: 'Vérifier le billet' }).click();
    await expect(page.getByTestId('checkin-result-banner')).toContainText(
      'Déjà scanné',
    );
    await expect(page.getByTestId('pending-scans-badge')).toContainText(
      '2 scans en attente',
    );

    // Reconnect and verify FIFO sync clears pending queue and persists CHECKED_IN
    await context.setOffline(false);
    await expect(page.getByTestId('pending-scans-badge')).toHaveCount(0, {
      timeout: 15_000,
    });

    const syncedTicketStatus = await page.evaluate(async (tournamentId) => {
      const res = await fetch(`/api/tournaments/${tournamentId}/tickets`);
      const list = (await res.json()) as Array<{ status: string }>;
      return list[0]!.status;
    }, setup.tournamentId);
    expect(syncedTicketStatus).toBe('CHECKED_IN');

    // 6. Verify organizer console tabs (Social Studio & Notifications)
    await page.goto(`/fr/dashboard/tournaments/${setup.tournamentSlug}`);
    await page.getByRole('tab', { name: 'Affiches sociales' }).click();
    await expect(page.getByTestId('social-poster-studio')).toBeVisible();
    await page.getByRole('tab', { name: 'Notifications' }).click();
    await expect(page.getByTestId('notifications-panel')).toContainText(
      'Discord Test',
    );
  });
});
