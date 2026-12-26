import { expect, test } from '@playwright/test';

test.describe('Bulk CSV/XLSX Import, Seasons, Roster Cloning & ZIP Archives', () => {
  test('previews CSV errors, commits valid rows, creates a season, clones rosters, and downloads a valid ZIP archive', async ({
    page,
  }) => {
    const runId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const email = `p9-${runId}@street-fut.local`;
    const orgSlug = `org-p9-${runId}`;
    const sourceSlug = `tour-src-${runId}`;
    const targetSlug = `tour-dst-${runId}`;

    // 1. Register organizer
    await page.goto('/fr/auth/login');
    await page.getByRole('button', { name: 'Créer un compte' }).click();
    await page.getByLabel('Nom complet').fill('Orga P9');
    await page.getByLabel('Adresse e-mail').fill(email);
    await page.getByLabel('Mot de passe').fill('ArchivePass2026!');
    await page.getByRole('button', { name: 'Créer mon compte' }).click();
    await expect(page).toHaveURL(/\/fr\/dashboard$/);

    // 2. Provision org + 2 tournaments
    const setup = await page.evaluate(
      async ({ oSlug, sSlug, tSlug }) => {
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
          { name: `Fede ${oSlug}`, slug: oSlug },
        );
        await postJson('/api/auth/organization/set-active', {
          organizationId: org.id,
        });

        const src = await postJson<{ id: string; slug: string; name: string }>(
          '/api/tournaments',
          {
            name: `Source ${sSlug}`,
            slug: sSlug,
            sportCategory: 'FOOTBALL',
            sportVariant: 'football_5v5',
            format: 'LEAGUE',
          },
        );
        const dst = await postJson<{ id: string; slug: string; name: string }>(
          '/api/tournaments',
          {
            name: `Target ${tSlug}`,
            slug: tSlug,
            sportCategory: 'FOOTBALL',
            sportVariant: 'football_5v5',
            format: 'LEAGUE',
          },
        );

        return { src, dst };
      },
      { oSlug: orgSlug, sSlug: sourceSlug, tSlug: targetSlug },
    );

    // 3. Bulk CSV import with 1 invalid row -> preview -> skip invalid -> atomic commit
    await page.goto(`/fr/dashboard/tournaments/${setup.src.slug}`);
    await page.getByRole('tab', { name: 'Import / Export' }).click();
    const importPanel = page.getByTestId('bulk-import-panel');
    await expect(importPanel).toBeVisible();

    const csvPayload = [
      'equipe;sigle;joueur;maillot;licence',
      'FC Bastille;BAS;Yanis Moreau;9;LIC-001',
      'FC Bastille;BAS;Nadia Benali;10;LIC-002',
      'AS Nation;NAT;Lina Haddad;7;LIC-003',
      'AS Nation;NAT;Mauvais Numero;-5;LIC-BAD',
    ].join('\r\n');

    await page.getByTestId('bulk-import-file-input').setInputFiles({
      name: 'effectif-ligue.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(`\uFEFF${csvPayload}`, 'utf8'),
    });

    await expect(importPanel).toContainText('1 erreurs');
    await expect(importPanel).toContainText('3 valides');

    // Strict commit disabled until skip-invalid is enabled
    const commitBtn = page.getByTestId('bulk-import-commit-button');
    await expect(commitBtn).toBeDisabled();
    await page.getByTestId('bulk-import-skip-invalid').check();
    await expect(commitBtn).toBeEnabled();
    await commitBtn.click();
    await expect(page.getByTestId('bulk-import-commit-result')).toContainText(
      '2 équipe(s) créée(s)',
    );

    // Confirm teams appear in Teams tab
    await page.getByRole('tab', { name: 'Équipes & effectifs' }).click();
    await expect(page.locator('body')).toContainText('FC Bastille');
    await expect(page.locator('body')).toContainText('AS Nation');

    // 4. Navigate to /fr/dashboard/archives, create season, clone rosters & generate ZIP archive
    await page.goto('/fr/dashboard/archives');
    const hub = page.getByTestId('seasons-archives-hub');
    await expect(hub).toBeVisible();

    await hub.getByLabel('Nom de la saison').fill(`Saison 2026-2027 ${runId}`);
    await hub.getByRole('button', { name: 'Créer la saison' }).click();
    await expect(hub).toContainText(`Saison 2026-2027 ${runId}`);

    await hub.getByLabel('Tournoi source').selectOption(setup.src.id);
    await hub.getByLabel('Tournoi cible').selectOption(setup.dst.id);
    await page.getByTestId('clone-rosters-button').click();
    await expect(hub).toContainText('2 équipe(s) et 3 joueur(s) copiés');

    await hub.getByLabel('Cible à archiver').selectOption(setup.src.id);
    await page.getByTestId('request-archive-button').click();

    await expect(page.getByTestId('archive-row-READY').first()).toBeVisible({
      timeout: 20_000,
    });

    const downloadHref = await page
      .getByTestId('archive-row-READY')
      .first()
      .getByRole('link', { name: 'Télécharger ZIP' })
      .getAttribute('href');
    expect(downloadHref).toMatch(/\/api\/archives\/.*\/download/);

    const zipBytes = await page.evaluate(async (href) => {
      const res = await fetch(href!);
      if (!res.ok) throw new Error(`ZIP download failed (${res.status})`);
      const buf = new Uint8Array(await res.arrayBuffer());
      return Array.from(buf.slice(0, 4));
    }, downloadHref);
    expect(zipBytes).toEqual([0x50, 0x4b, 0x03, 0x04]);
  });
});
