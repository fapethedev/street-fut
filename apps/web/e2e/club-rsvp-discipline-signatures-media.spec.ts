import { expect, test } from '@playwright/test';

test.describe('Club RSVP, automatic suspension, tactile signature PDF & editorial Live Ticker', () => {
  test('triggers automatic suspension on red card, records tactile signature into PDF and streams editorial commentary on public portal', async ({
    page,
  }) => {
    const runId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const email = `p6-${runId}@street-fut.local`;
    const orgSlug = `org-p6-${runId}`;
    const tournamentName = `Federal Cup ${runId}`;
    const tournamentSlug = `federal-cup-${runId}`;

    // 1. Register organizer via login form
    await page.goto('/fr/auth/login');
    await page.getByRole('button', { name: 'Créer un compte' }).click();
    await page.getByLabel('Nom complet').fill('Orga Federal');
    await page.getByLabel('Adresse e-mail').fill(email);
    await page.getByLabel('Mot de passe').fill('FederalPass2026!');
    await page.getByRole('button', { name: 'Créer mon compte' }).click();
    await expect(page).toHaveURL(/\/fr\/dashboard$/);

    // 2. Provision org, double round-robin Football 5v5 tournament, 2 teams, player and 2 matches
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
            throw new Error(`POST ${url} failed (${res.status}): ${await res.text()}`);
          }
          return (await res.json()) as T;
        }

        const org = await postJson<{ id: string }>(
          '/api/auth/organization/create',
          { name: `Fed ${orgSlugValue}`, slug: orgSlugValue },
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
            isDoubleRoundRobin: true,
          },
        );

        const homeTeam = await postJson<{ id: string; name: string }>(
          `/api/tournaments/${tournament.id}/teams`,
          { name: 'FC Belleville', shortName: 'BEL' },
        );
        await postJson<{ id: string; name: string }>(
          `/api/tournaments/${tournament.id}/teams`,
          { name: 'AS Bastille', shortName: 'BAS' },
        );
        const player = await postJson<{ id: string; displayName: string }>(
          `/api/teams/${homeTeam.id}/players`,
          { displayName: 'Sofiane Test', jerseyNumber: 7 },
        );
        const schedule = await postJson<{
          matches: Array<{ id: string; homeTeamId: string; awayTeamId: string }>;
        }>(`/api/tournaments/${tournament.id}/generate-schedule`, {
          replaceScheduled: false,
        });

        const m1 = schedule.matches[0]!;
        const m2 = schedule.matches[1]!;
        return {
          tournamentSlug: tournament.slug,
          match1Id: m1.id,
          match2Id: m2.id,
          sofianeSide: m1.homeTeamId === homeTeam.id ? 'HOME' : 'AWAY',
          playerName: player.displayName,
        };
      },
      { orgSlugValue: orgSlug, tName: tournamentName, tSlug: tournamentSlug },
    );

    // 3. Officiate Match 1: Kick off -> Red card on #7 Sofiane Test -> Tactile Canvas signature -> Finish
    await page.goto(`/fr/referee/match/${setup.match1Id}`);
    await page.getByRole('button', { name: "Donner le coup d'envoi" }).click();
    await expect(page.getByText('En cours')).toBeVisible();

    if (setup.sofianeSide === 'AWAY') {
      await page.getByRole('button', { name: /FC Belleville/ }).click();
    }
    await page.getByRole('button', { name: 'Carton rouge', exact: true }).click();
    await page.getByRole('button', { name: /#7 Sofiane Test/ }).click();
    await page.getByRole('button', { name: "Valider l'événement" }).click();

    // Draw signature on the high-DPI canvas
    const canvas = page.getByTestId('signature-canvas');
    await expect(canvas).toBeVisible();
    await canvas.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    const box = await canvas.boundingBox();
    if (!box) throw new Error('Signature canvas has no bounding box');
    await page.mouse.move(box.x + box.width * 0.15, box.y + box.height * 0.5);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.45, box.y + box.height * 0.7, {
      steps: 6,
    });
    await page.mouse.move(box.x + box.width * 0.75, box.y + box.height * 0.35, {
      steps: 6,
    });
    await page.mouse.up();
    await page.getByRole('button', { name: 'Valider la signature' }).click();
    await expect(page.getByTestId('signature-pad-section')).toContainText('SHA-256');

    // Finish match 1
    await page.getByRole('button', { name: 'Clôturer le match' }).click();
    await page.locator('dialog[open]').getByRole('button', { name: 'Confirmer la clôture' }).click();
    await expect(page.getByText('Terminé')).toBeVisible();

    // Generate PDF with embedded signature & verify valid %PDF- bytes
    await page.getByRole('button', { name: 'Générer le PDF (FR)' }).click();
    const downloadLink = page.getByRole('link', { name: 'Télécharger' }).first();
    await expect(downloadLink).toBeVisible({ timeout: 25_000 });
    const href = await downloadLink.getAttribute('href');
    const pdfRes = await page.request.get(href!);
    expect(pdfRes.status()).toBe(200);
    const pdfBuf = await pdfRes.body();
    expect(pdfBuf.subarray(0, 5).toString('ascii')).toBe('%PDF-');

    // 4. Verify automatic suspension appears in absences footer of Match 2
    await expect(async () => {
      await page.goto(`/fr/referee/match/${setup.match2Id}`);
      await expect(page.getByTestId('match-absences-footer')).toContainText(
        'Sofiane Test',
      );
      await expect(page.getByTestId('match-absences-footer')).toContainText(
        'Suspendu',
      );
    }).toPass({ timeout: 15_000, intervals: [1_000, 1_500, 2_000] });

    // 5. Verify Discipline tab inside organizer console
    await page.goto(`/fr/dashboard/tournaments/${setup.tournamentSlug}`);
    await page.getByRole('tab', { name: 'Discipline & suspensions' }).click();
    await expect(page.getByTestId('discipline-panel')).toContainText(
      'Sofiane Test',
    );
    await expect(page.getByTestId('discipline-panel')).toContainText(
      'DIRECT_RED_CARD',
    );

    // 6. Post editorial Live Ticker commentary from /fr/dashboard/media/match/[id]
    await page.goto(`/fr/dashboard/media/match/${setup.match1Id}`);
    await page
      .getByLabel('Message en direct')
      .fill('Ambiance exceptionnelle au bord du terrain !');
    await page.getByRole('button', { name: 'Publier dans le direct' }).click();
    await expect(page.getByTestId('media-match-console')).toContainText(
      'Ambiance exceptionnelle au bord du terrain !',
    );

    // 7. Verify merged Live Play-by-Play feed appears on public portal
    await page.goto(`/fr/tournaments/${setup.tournamentSlug}`);
    await page.getByRole('tab', { name: 'Direct Play-by-Play' }).click();
    const feed = page.getByTestId('live-play-by-play-feed');
    await expect(feed).toContainText('Carton rouge');
    await expect(feed).toContainText(
      'Ambiance exceptionnelle au bord du terrain !',
    );
  });
});
