import { expect, test } from '@playwright/test';

test.describe('Mobile refereeing PWA, offline Serwist queue, PDF & revalidateTag', () => {
  test.use({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  });

  test('records match events offline, syncs FIFO on reconnect, generates FR PDF and revalidates public standings', async ({
    page,
    context,
  }) => {
    const runId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const email = `ref-e2e-${runId}@street-fut.local`;
    const orgSlug = `org-ref-${runId}`;
    const tournamentName = `Offline Cup ${runId}`;
    const tournamentSlug = `offline-cup-${runId}`;

    // 1. Register organizer/referee through the real login form to obtain HttpOnly session cookies
    await page.goto('/fr/auth/login');
    await page.getByRole('button', { name: 'Créer un compte' }).click();
    await page.getByLabel('Nom complet').fill('Arbitre Terrain');
    await page.getByLabel('Adresse e-mail').fill(email);
    await page.getByLabel('Mot de passe').fill('RefereePass2026!');
    await page.getByRole('button', { name: 'Créer mon compte' }).click();
    await expect(page).toHaveURL(/\/fr\/dashboard$/);

    // 2. Provision org, tournament, 2 teams, player #10 and 1 match using the authenticated browser context
    const setupData = await page.evaluate(
      async ({ orgSlugValue, tournamentNameValue, tournamentSlugValue }) => {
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
            throw new Error(`POST ${url} failed (${res.status}): ${await res.text()}`);
          }
          return (await res.json()) as T;
        }

        const org = await postJson<{ id: string }>(
          '/api/auth/organization/create',
          {
            name: `Org ${orgSlugValue}`,
            slug: orgSlugValue,
          },
        );
        await postJson('/api/auth/organization/set-active', {
          organizationId: org.id,
        });

        const tournament = await postJson<{ id: string; slug: string }>(
          '/api/tournaments',
          {
            name: tournamentNameValue,
            slug: tournamentSlugValue,
            sportOrGame: 'Football 5v5',
            format: 'LEAGUE',
            defaultLocale: 'fr',
            isDoubleRoundRobin: false,
            pointsWin: 3,
            pointsDraw: 1,
            pointsLoss: 0,
            eloKFactor: 32,
          },
        );

        const homeTeam = await postJson<{ id: string; name: string }>(
          `/api/tournaments/${tournament.id}/teams`,
          { name: 'FC Menilmontant', shortName: 'MEN', eloRating: 1000 },
        );
        const awayTeam = await postJson<{ id: string; name: string }>(
          `/api/tournaments/${tournament.id}/teams`,
          { name: 'AS Bastille', shortName: 'BAS', eloRating: 1000 },
        );

        const scorer = await postJson<{ id: string; displayName: string }>(
          `/api/teams/${homeTeam.id}/players`,
          {
            displayName: 'Youssef Ziani',
            jerseyNumber: 10,
            licenseCode: `LIC-OFF-${orgSlugValue}`,
          },
        );

        const schedule = await postJson<{
          matches: Array<{
            id: string;
            homeTeamId: string | null;
            awayTeamId: string | null;
          }>;
        }>(`/api/tournaments/${tournament.id}/generate-schedule`, {
          replaceScheduled: false,
        });

        const match = schedule.matches[0];
        if (!match) {
          throw new Error('Expected at least 1 generated match');
        }
        const homeIsFirst = match.homeTeamId === homeTeam.id;

        return {
          tournamentId: tournament.id,
          tournamentSlug: tournament.slug,
          matchId: match.id,
          homeTeamName: homeIsFirst ? homeTeam.name : awayTeam.name,
          scorerTeamSide: homeIsFirst ? ('HOME' as const) : ('AWAY' as const),
          scorerName: scorer.displayName,
        };
      },
      {
        orgSlugValue: orgSlug,
        tournamentNameValue: tournamentName,
        tournamentSlugValue: tournamentSlug,
      },
    );

    // 3. Pre-warm the public tournament ISR cache BEFORE the match is played (0 pts, 0 played)
    await page.goto(`/fr/tournaments/${setupData.tournamentSlug}`);
    await expect(page.getByTestId('standings-table')).toContainText(
      'FC Menilmontant',
    );
    const initialRow = page
      .getByTestId('standings-table')
      .locator('tbody tr', { hasText: 'FC Menilmontant' });
    await expect(initialRow.locator('td').nth(9)).toHaveText('0');

    // 4. Open mobile referee screen and verify Serwist Service Worker registration
    await page.goto(`/fr/referee/match/${setupData.matchId}`);
    await expect(
      page.getByRole('heading', { level: 1, name: "Feuille d'arbitrage terrain" }),
    ).toBeVisible();
    await expect(page.getByText('Programmé')).toBeVisible();

    const swActive = await page.evaluate(async () => {
      if (!('serviceWorker' in navigator)) return false;
      const registration = await navigator.serviceWorker.ready;
      return Boolean(registration.active);
    });
    expect(swActive).toBe(true);

    // 5. Kick off the match (SCHEDULED -> LIVE)
    await page.getByRole('button', { name: "Donner le coup d'envoi" }).click();
    await expect(page.getByText('En cours')).toBeVisible();
    await expect(page.getByText('Saisie rapide en 2 actions')).toBeVisible();

    // Ensure the team with our scorer (FC Menilmontant) is selected
    if (setupData.scorerTeamSide === 'AWAY') {
      await page.getByRole('button', { name: /FC Menilmontant/ }).click();
    }

    // 6. Simulate 4G network loss and record 2 events offline
    await context.setOffline(true);
    await expect(page.getByText('Hors ligne')).toBeVisible();

    // Event 1: Goal by #10 Youssef Ziani
    await page.getByRole('button', { name: 'But', exact: true }).click();
    await page.getByRole('button', { name: /#10 Youssef Ziani/ }).click();
    await page.getByRole('button', { name: "Valider l'événement" }).click();

    await expect(page.getByText('1 action en attente')).toBeVisible();
    const expectedScorePattern =
      setupData.scorerTeamSide === 'HOME' ? /1\s*-\s*0/ : /0\s*-\s*1/;
    await expect(page.locator('[aria-live="polite"]')).toContainText(
      expectedScorePattern,
    );

    // Event 2: Yellow Card
    await page
      .getByRole('button', { name: 'Carton jaune', exact: true })
      .click();
    await page.getByRole('button', { name: "Valider l'événement" }).click();

    await expect(page.getByText('2 actions en attente')).toBeVisible();

    // 7. Restore network -> verify automatic FIFO sync clears pending queue
    await context.setOffline(false);
    await expect(page.getByText('En ligne')).toBeVisible();
    await expect(page.getByText(/action.* en attente/)).toHaveCount(0);

    // Reload page to verify PostgreSQL persistence and zero duplicate events
    await page.reload();
    await expect(page.locator('[aria-live="polite"]')).toContainText(
      expectedScorePattern,
    );
    const timelineList = page.getByRole('list').first();
    await expect(timelineList.getByText('Youssef Ziani')).toBeVisible();
    await expect(timelineList.getByText('Carton jaune')).toBeVisible();
    // Exact count: MATCH_START + GOAL + YELLOW_CARD (zero duplicates after offline FIFO sync)
    await expect(timelineList.getByRole('listitem')).toHaveCount(3);

    // 8. Close match via native <dialog> confirmation
    await page.getByRole('button', { name: 'Clôturer le match' }).click();
    const confirmDialog = page.locator('dialog[open]');
    await expect(confirmDialog).toBeVisible();
    await confirmDialog
      .getByRole('button', { name: 'Confirmer la clôture' })
      .click();
    await expect(page.getByText('Terminé')).toBeVisible();

    // 9. Generate official FR PDF match sheet and verify valid binary PDF bytes
    await page.getByRole('button', { name: 'Générer le PDF (FR)' }).click();
    const downloadLink = page.getByRole('link', { name: 'Télécharger' }).first();
    await expect(downloadLink).toBeVisible({ timeout: 25_000 });

    const downloadHref = await downloadLink.getAttribute('href');
    expect(downloadHref).toMatch(/^\/api\/documents\/[^/]+\/download$/);

    const pdfResponse = await page.request.get(downloadHref!);
    expect(pdfResponse.status()).toBe(200);
    expect(pdfResponse.headers()['content-type']).toContain('application/pdf');
    const pdfBuffer = await pdfResponse.body();
    expect(pdfBuffer.byteLength).toBeGreaterThan(1000);
    expect(pdfBuffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');

    // 10. Verify immediate revalidateTag invalidation on the pre-warmed public tournament portal
    await expect(async () => {
      await page.goto(`/fr/tournaments/${setupData.tournamentSlug}`);
      const updatedRow = page
        .getByTestId('standings-table')
        .locator('tbody tr', { hasText: 'FC Menilmontant' });
      // Columns: 0=#, 1=Team, 2=Played, 3=Won, 4=Drawn, 5=Lost, 6=GF, 7=GA, 8=GD, 9=Points
      await expect(updatedRow.locator('td').nth(2)).toHaveText('1');
      await expect(updatedRow.locator('td').nth(3)).toHaveText('1');
      await expect(updatedRow.locator('td').nth(8)).toHaveText('+1');
      await expect(updatedRow.locator('td').nth(9)).toHaveText('3');
    }).toPass({ timeout: 15_000, intervals: [1_000, 1_500, 2_000] });

    // Verify Top Scorers tab reflects the goal scored offline
    await page.getByRole('tab', { name: 'Buteurs' }).click();
    const scorersTable = page.getByTestId('top-scorers-table');
    await expect(scorersTable).toContainText('Youssef Ziani');
    await expect(
      scorersTable.locator('tbody tr', { hasText: 'Youssef Ziani' }),
    ).toContainText('1');
  });
});
