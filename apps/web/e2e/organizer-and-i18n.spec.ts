import { expect, test } from '@playwright/test';

test.describe('Organizer workflow, public SSR/ISR portal and FR/EN i18n', () => {
  test('creates organization, league tournament, teams, schedule and validates multilingual public portal', async ({
    page,
    request,
  }) => {
    const runId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const email = `org-${runId}@street-fut.local`;
    const orgName = `Ligue Urbaine ${runId}`;
    const orgSlug = `ligue-urbaine-${runId}`;
    const tournamentName = `Street Cup ${runId}`;
    const tournamentSlug = `street-cup-${runId}`;

    // 1. Register a fresh organizer account via /fr/auth/login
    await page.goto('/fr/auth/login');
    await page.getByRole('button', { name: 'Créer un compte' }).click();
    await page.getByLabel('Nom complet').fill('Nadia Organisatrice');
    await page.getByLabel('Adresse e-mail').fill(email);
    await page.getByLabel('Mot de passe').fill('StreetFutPass2026!');
    await page.getByRole('button', { name: 'Créer mon compte' }).click();

    await expect(page).toHaveURL(/\/fr\/dashboard$/);

    // 2. Create and activate an organization
    const createOrgForm = page.getByTestId('create-organization-form');
    await createOrgForm.getByLabel("Nom de l'organisation").fill(orgName);
    await createOrgForm.getByLabel('Identifiant URL (slug)').fill(orgSlug);
    await createOrgForm
      .getByRole('button', { name: "Créer l'organisation" })
      .click();

    await expect(page.getByTestId('active-org-badge')).toContainText(orgName);

    // 3. Create a LEAGUE tournament and verify server-driven TanStack Table
    const createTournamentForm = page.getByTestId('create-tournament-form');
    await createTournamentForm
      .getByLabel('Nom du tournoi')
      .fill(tournamentName);
    await createTournamentForm.getByLabel('Slug public').fill(tournamentSlug);
    await createTournamentForm
      .getByLabel('Discipline / Jeu')
      .fill('Football 5v5');
    await createTournamentForm
      .getByRole('button', { name: 'Créer le tournoi' })
      .click();

    const tournamentsTable = page.getByTestId('dashboard-tournaments-table');
    await expect(tournamentsTable).toContainText(tournamentName);

    // Verify search filter works against API
    await tournamentsTable.getByRole('searchbox').fill(tournamentSlug);
    await expect(tournamentsTable).toContainText(tournamentName);

    // Open operational tournament console
    await tournamentsTable.getByRole('link', { name: 'Gérer' }).first().click();
    await expect(page).toHaveURL(
      new RegExp(`/fr/dashboard/tournaments/${tournamentSlug}$`),
    );

    // 4. Register 2 teams and add players
    const addTeamForm = page.getByTestId('add-team-form');
    await addTeamForm.getByLabel("Nom de l'équipe").fill('FC Belleville');
    await addTeamForm.getByLabel('Sigle').fill('BEL');
    await addTeamForm
      .getByRole('button', { name: "Ajouter l'équipe" })
      .click();
    await expect(page.getByTestId('teams-roster-panel')).toContainText(
      'FC Belleville',
    );

    const addPlayerForm = page.getByTestId('add-player-form');
    await addPlayerForm.getByLabel('Nom du joueur').fill('Karim Benali');
    await addPlayerForm.getByLabel('N° maillot').fill('10');
    await addPlayerForm.getByLabel('Code licence').fill(`LIC-${runId}-10`);
    await addPlayerForm
      .getByRole('button', { name: 'Ajouter le joueur' })
      .click();
    await expect(page.getByTestId('teams-roster-panel')).toContainText(
      'Karim Benali',
    );

    await addTeamForm.getByLabel("Nom de l'équipe").fill('AS Oberkampf');
    await addTeamForm.getByLabel('Sigle').fill('OBE');
    await addTeamForm
      .getByRole('button', { name: "Ajouter l'équipe" })
      .click();
    await expect(page.getByTestId('teams-roster-panel')).toContainText(
      'AS Oberkampf',
    );

    // 5. Generate Round-Robin schedule
    await page.getByRole('tab', { name: 'Calendrier & arbitres' }).click();
    await page.getByTestId('generate-schedule-button').click();
    await expect(page.getByTestId('schedule-referees-panel')).toContainText(
      '1 match généré.',
    );
    await expect(page.getByTestId('dashboard-matches-table')).toContainText(
      'FC Belleville',
    );
    await expect(page.getByTestId('dashboard-matches-table')).toContainText(
      'AS Oberkampf',
    );

    // 6. Visit public FR tournament portal & verify SEO hreflang + standings table
    await page.goto(`/fr/tournaments/${tournamentSlug}`);
    await expect(
      page.getByRole('heading', { level: 1, name: tournamentName }),
    ).toBeVisible();
    await expect(page.getByTestId('standings-table')).toContainText(
      'FC Belleville',
    );
    await expect(page.getByTestId('standings-table')).toContainText(
      'AS Oberkampf',
    );

    const hreflangFr = page.locator('link[rel="alternate"][hreflang="fr"]');
    const hreflangEn = page.locator('link[rel="alternate"][hreflang="en"]');
    await expect(hreflangFr).toHaveAttribute(
      'href',
      new RegExp(`/fr/tournaments/${tournamentSlug}$`),
    );
    await expect(hreflangEn).toHaveAttribute(
      'href',
      new RegExp(`/en/tournaments/${tournamentSlug}$`),
    );

    // 7. Switch language FR -> EN using LocaleSwitcher
    await page
      .getByRole('group', { name: 'Langue' })
      .getByRole('button', { name: 'EN' })
      .click();
    await expect(page).toHaveURL(
      new RegExp(`/en/tournaments/${tournamentSlug}$`),
    );
    await expect(page.getByRole('tab', { name: 'Standings' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Schedule' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Top Scorers' })).toBeVisible();

    // 8. Drill down into public team & player profile pages in EN
    await page
      .getByTestId('standings-table')
      .getByRole('link', { name: 'FC Belleville' })
      .click();
    await expect(page).toHaveURL(
      new RegExp(`/en/tournaments/${tournamentSlug}/teams/`),
    );
    await expect(page.getByText('Karim Benali')).toBeVisible();

    await page.getByRole('link', { name: 'Karim Benali' }).click();
    await expect(page).toHaveURL(
      new RegExp(`/en/tournaments/${tournamentSlug}/players/`),
    );
    await expect(
      page.getByRole('heading', { level: 1, name: 'Karim Benali' }),
    ).toBeVisible();
    await expect(
      page.getByText(`License code : LIC-${runId}-10`),
    ).toBeVisible();

    // 9. Verify multilingual sitemap.xml includes the public tournament (after pg-boss cache revalidation)
    await expect(async () => {
      const sitemapRes = await request.get('/sitemap.xml');
      expect(sitemapRes.status()).toBe(200);
      const sitemapXml = await sitemapRes.text();
      expect(sitemapXml).toContain(`/fr/tournaments/${tournamentSlug}`);
      expect(sitemapXml).toContain(`/en/tournaments/${tournamentSlug}`);
    }).toPass({ timeout: 15_000, intervals: [1_000, 1_500, 2_000] });
  });
});
