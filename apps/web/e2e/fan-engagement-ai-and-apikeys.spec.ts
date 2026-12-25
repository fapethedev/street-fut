import { expect, test } from '@playwright/test';

test.describe('Fan Engagement (Pick’em & MVP), AI Recaps, NL Analytics & MCP API Keys', () => {
  test('saves Pick’em prediction before kickoff, shows AI recap & 3 pts after finish, answers NL analytics, and creates/revokes an MCP API key', async ({
    page,
  }) => {
    const runId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const email = `p8-${runId}@street-fut.local`;
    const orgSlug = `org-p8-${runId}`;
    const tournamentName = `Coupe IA ${runId}`;
    const tournamentSlug = `coupe-ia-${runId}`;

    // 1. Register organizer
    await page.goto('/fr/auth/login');
    await page.getByRole('button', { name: 'Créer un compte' }).click();
    await page.getByLabel('Nom complet').fill('Orga IA');
    await page.getByLabel('Adresse e-mail').fill(email);
    await page.getByLabel('Mot de passe').fill('AiPass2026!');
    await page.getByRole('button', { name: 'Créer mon compte' }).click();
    await expect(page).toHaveURL(/\/fr\/dashboard$/);

    // 2. Provision org, tournament, teams, player & schedule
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
          { name: `IA ${orgSlugValue}`, slug: orgSlugValue },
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

        const teamA = await postJson<{ id: string }>(
          `/api/tournaments/${tournament.id}/teams`,
          { name: 'FC Bastille', shortName: 'BAS' },
        );
        const teamB = await postJson<{ id: string }>(
          `/api/tournaments/${tournament.id}/teams`,
          { name: 'AS Nation', shortName: 'NAT' },
        );
        const player = await postJson<{ id: string }>(
          `/api/teams/${teamA.id}/players`,
          { displayName: 'Yanis Moreau', jerseyNumber: 9 },
        );

        const sched = await postJson<{
          matches: Array<{ id: string; homeTeamId: string }>;
        }>(`/api/tournaments/${tournament.id}/generate-schedule`, {
          replaceScheduled: false,
        });

        const match = sched.matches[0]!;
        const homeIsA = match.homeTeamId === teamA.id;
        return {
          tournamentId: tournament.id,
          tournamentSlug: tournament.slug,
          matchId: match.id,
          homeIsA,
          teamAId: teamA.id,
          teamBId: teamB.id,
          playerId: player.id,
        };
      },
      { orgSlugValue: orgSlug, tName: tournamentName, tSlug: tournamentSlug },
    );

    // 3. Submit Pick'em prediction (2-0 for home) on public portal before kickoff
    await page.goto(`/fr/tournaments/${setup.tournamentSlug}`);
    await page.getByRole('tab', { name: 'Pronostics & MVP' }).click();
    const pickemPanel = page.getByTestId('pickem-mvp-panel');
    await expect(pickemPanel).toBeVisible();

    const firstForm = pickemPanel.locator('form').first();
    const inputs = firstForm.locator('input[type="number"]');
    await inputs.nth(0).fill(setup.homeIsA ? '2' : '0');
    await inputs.nth(1).fill(setup.homeIsA ? '0' : '2');
    await firstForm.locator('button[type="submit"]').click();
    await expect(pickemPanel.getByRole('status')).toBeVisible();

    // 4. Start match, record 2 goals (minute 20 & 80) and finish match
    await page.evaluate(async (ctx) => {
      async function post(url: string, body?: unknown) {
        const res = await fetch(url, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'accept-language': 'fr',
          },
          body: body ? JSON.stringify(body) : undefined,
        });
        if (!res.ok) {
          throw new Error(`POST ${url} (${res.status}): ${await res.text()}`);
        }
      }

      await post(`/api/matches/${ctx.matchId}/start`);
      await post(`/api/matches/${ctx.matchId}/events`, {
        teamId: ctx.teamAId,
        playerId: ctx.playerId,
        type: 'GOAL',
        minute: 20,
        clientEventId: crypto.randomUUID(),
      });
      await post(`/api/matches/${ctx.matchId}/events`, {
        teamId: ctx.teamAId,
        playerId: ctx.playerId,
        type: 'GOAL',
        minute: 80,
        clientEventId: crypto.randomUUID(),
      });
      await post(`/api/matches/${ctx.matchId}/finish`, {});
    }, setup);

    // Wait briefly for pg-boss AI recap generation then reload portal
    await page.waitForTimeout(1500);
    await page.reload();
    await page.getByRole('tab', { name: 'Pronostics & MVP' }).click();
    await expect(page.getByTestId('pickem-leaderboard-section')).toContainText(
      '3',
    );

    await page.getByRole('tab', { name: 'Direct Play-by-Play' }).click();
    await expect(page.getByTestId('match-recap-card')).toBeVisible({
      timeout: 15_000,
    });

    // 5. Ask natural-language question in dashboard Analyste IA tab
    await page.goto(`/fr/dashboard/tournaments/${setup.tournamentSlug}`);
    await page.getByRole('tab', { name: 'Analyste IA' }).click();
    const analystPanel = page.getByTestId('analytics-assistant-panel');
    await expect(analystPanel).toBeVisible();
    await analystPanel
      .locator('input')
      .fill('Quelle équipe encaisse le plus de buts après la 75e minute ?');
    await analystPanel.locator('button[type="submit"]').click();
    await expect(analystPanel).toContainText('GOALS_CONCEDED_AFTER_MINUTE');

    // 6. Create and revoke MCP API key in /fr/dashboard/profile
    await page.goto('/fr/dashboard/profile');
    const apiKeysPanel = page.getByTestId('api-keys-panel');
    await expect(apiKeysPanel).toBeVisible();
    await apiKeysPanel.locator('#api-key-name').fill('Claude Desktop E2E');
    await apiKeysPanel.locator('button[type="submit"]').click();
    await expect(page.getByTestId('api-key-plaintext')).toContainText('sfk_');

    // Revoke the key
    await apiKeysPanel.getByRole('button', { name: 'Révoquer' }).first().click();
    await expect(apiKeysPanel).not.toContainText('Claude Desktop E2E');
  });
});
