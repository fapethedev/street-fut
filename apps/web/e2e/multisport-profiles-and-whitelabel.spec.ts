import { expect, test } from '@playwright/test';

test.describe('Multi-sport Basketball 3v3, unified /dashboard profiles & white-label branding', () => {
  test('configures white-label palette, creates Basketball 3v3 tournament, navigates unified /dashboard spaces and officiates with adapted pad', async ({
    page,
  }) => {
    const runId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const email = `bball-${runId}@street-fut.local`;
    const orgName = `Fede Basket ${runId}`;
    const orgSlug = `fede-basket-${runId}`;
    const tournamentName = `Open 3x3 ${runId}`;
    const tournamentSlug = `open-3x3-${runId}`;

    // 1. Register organizer & create organization
    await page.goto('/fr/auth/login');
    await page.getByRole('button', { name: 'Créer un compte' }).click();
    await page.getByLabel('Nom complet').fill('Coach Malik');
    await page.getByLabel('Adresse e-mail').fill(email);
    await page.getByLabel('Mot de passe').fill('BasketPass2026!');
    await page.getByRole('button', { name: 'Créer mon compte' }).click();
    await expect(page).toHaveURL(/\/fr\/dashboard$/);

    const createOrgForm = page.getByTestId('create-organization-form');
    await createOrgForm.getByLabel("Nom de l'organisation").fill(orgName);
    await createOrgForm.getByLabel('Identifiant URL (slug)').fill(orgSlug);
    await createOrgForm
      .getByRole('button', { name: "Créer l'organisation" })
      .click();
    await expect(page.getByTestId('active-org-badge')).toContainText(orgName);

    // 2. Customize White-Label Branding (#1e40af)
    const brandingForm = page.getByTestId('branding-settings-form');
    await brandingForm.locator('input[type="text"]').first().fill('#1e40af');
    await brandingForm
      .getByRole('button', { name: "Enregistrer l'identité" })
      .click();
    await expect(page.getByTestId('branding-settings-panel')).toContainText(
      'Identité visuelle enregistrée',
    );

    // 3. Create a Basketball 3 vs 3 tournament using the multi-sport selectors
    const createTournamentForm = page.getByTestId('create-tournament-form');
    await createTournamentForm
      .getByLabel('Nom du tournoi')
      .fill(tournamentName);
    await createTournamentForm.getByLabel('Slug public').fill(tournamentSlug);
    await createTournamentForm
      .getByLabel('Sport', { exact: true })
      .selectOption('BASKETBALL');
    await createTournamentForm
      .getByLabel('Variante & règlement')
      .selectOption('basketball_3v3');
    await createTournamentForm
      .getByRole('button', { name: 'Créer le tournoi' })
      .click();

    const tournamentsTable = page.getByTestId('dashboard-tournaments-table');
    await expect(tournamentsTable).toContainText(tournamentName);
    await expect(tournamentsTable).toContainText('Basketball 3 vs 3');

    // 4. Add 2 teams + 1 player and generate schedule
    await tournamentsTable.getByRole('link', { name: 'Gérer' }).first().click();
    await expect(page).toHaveURL(
      new RegExp(`/fr/dashboard/tournaments/${tournamentSlug}$`),
    );

    const addTeamForm = page.getByTestId('add-team-form');
    await addTeamForm.getByLabel("Nom de l'équipe").fill('Street Dunkers');
    await addTeamForm.getByLabel('Sigle').fill('DNK');
    await addTeamForm
      .getByRole('button', { name: "Ajouter l'équipe" })
      .click();
    await expect(page.getByTestId('teams-roster-panel')).toContainText(
      'Street Dunkers',
    );

    const addPlayerForm = page.getByTestId('add-player-form');
    await addPlayerForm.getByLabel('Nom du joueur').fill('Lucas Moreau');
    await addPlayerForm.getByLabel('N° maillot').fill('23');
    await addPlayerForm
      .getByRole('button', { name: 'Ajouter le joueur' })
      .click();
    await expect(page.getByTestId('teams-roster-panel')).toContainText(
      'Lucas Moreau',
    );

    await addTeamForm.getByLabel("Nom de l'équipe").fill('Metro Ballers');
    await addTeamForm.getByLabel('Sigle').fill('MTR');
    await addTeamForm
      .getByRole('button', { name: "Ajouter l'équipe" })
      .click();

    await page.getByRole('tab', { name: 'Calendrier & arbitres' }).click();
    await page.getByTestId('generate-schedule-button').click();
    await expect(page.getByTestId('schedule-referees-panel')).toContainText(
      '1 match généré.',
    );

    // 5. Verify unified /dashboard/profile via sidebar
    const sidebar = page.getByTestId('dashboard-sidebar');
    await sidebar.getByRole('link', { name: 'Mon profil' }).click();
    await expect(page).toHaveURL(/\/fr\/dashboard\/profile$/);
    await expect(page.getByTestId('dashboard-profile-view')).toContainText(
      'Coach Malik',
    );
    await expect(page.getByTestId('dashboard-profile-view')).toContainText(
      orgName,
    );

    // 6. Navigate to /dashboard/referee via sidebar and launch Basketball 3v3 match
    await sidebar.getByRole('link', { name: 'Arbitrage' }).click();
    await expect(page).toHaveURL(/\/fr\/dashboard\/referee$/);
    await expect(page.getByTestId('referee-hub')).toContainText(tournamentName);
    await page
      .getByTestId('referee-hub')
      .getByRole('link', { name: 'Ouvrir la feuille terrain' })
      .first()
      .click();
    await expect(page).toHaveURL(/\/fr\/referee\/match\//);

    // 7. Start match and verify Basketball-adapted event pad (+3, +2, +1 — NO football 'But')
    await page.getByRole('button', { name: "Donner le coup d'envoi" }).click();
    await expect(page.getByRole('button', { name: 'Tir 3 pts (+3)' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Panier (+2)' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'But', exact: true })).toHaveCount(0);

    // Select Street Dunkers and score +3 with #23 Lucas Moreau
    await page.getByRole('button', { name: /Street Dunkers/ }).click();
    await page.getByRole('button', { name: 'Tir 3 pts (+3)' }).click();
    await page.getByRole('button', { name: /#23 Lucas Moreau/ }).click();
    await page.getByRole('button', { name: "Valider l'événement" }).click();

    // Select Metro Ballers and score +2
    await page.getByRole('button', { name: /Metro Ballers/ }).click();
    await page.getByRole('button', { name: 'Panier (+2)' }).click();
    await page.getByRole('button', { name: "Valider l'événement" }).click();

    // Score must reflect 3 - 2 (or 2 - 3 depending on home/away assignment)
    await expect(page.locator('[aria-live="polite"]')).toContainText(
      /(3\s*-\s*2|2\s*-\s*3)/,
    );

    // Finish Basketball match
    await page.getByRole('button', { name: 'Clôturer le match' }).click();
    const dialog = page.locator('dialog[open]');
    await dialog.getByRole('button', { name: 'Confirmer la clôture' }).click();
    await expect(page.getByText('Terminé')).toBeVisible();

    // 8. Verify white-label theme + Basketball 3x3 points on public portal
    await expect(async () => {
      await page.goto(`/fr/tournaments/${tournamentSlug}`);
      const whiteLabelRoot = page.locator('[data-white-label="true"]');
      await expect(whiteLabelRoot).toBeVisible();
      await expect(page.getByText('Basketball 3 vs 3')).toBeVisible();
      await page.getByRole('tab', { name: 'Buteurs' }).click();
      await expect(page.getByTestId('top-scorers-table')).toContainText(
        'Lucas Moreau',
      );
      await expect(
        page
          .getByTestId('top-scorers-table')
          .locator('tbody tr', { hasText: 'Lucas Moreau' }),
      ).toContainText('3');
    }).toPass({ timeout: 15_000, intervals: [1_000, 1_500, 2_000] });

    // 9. Verify public catalog /en/tournaments with Basketball filter
    await page.goto('/en/tournaments');
    await page.getByRole('button', { name: 'Basketball' }).click();
    await expect(page.getByTestId('tournaments-directory')).toContainText(
      tournamentName,
    );
    await expect(page.getByTestId('tournaments-directory')).toContainText(
      'Basketball 3x3',
    );
  });
});
