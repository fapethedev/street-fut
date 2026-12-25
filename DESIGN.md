# DESIGN.md — Identité visuelle Street-Fut (Stadium Broadcast)

Charte de design officielle de **Street-Fut**, conçue pour transmettre immédiatement l'énergie du **sport, du terrain et des tournois** tout en restant ultra-lisible en plein soleil (arbitrage smartphone) comme en nocturne (mode sombre *Night Stadium*).

---

## 1. Palette de couleurs officielle

| Token | Mode Clair (*Chalk & Turf*) | Mode Sombre (*Night Stadium*) | Usage principal |
| --- | --- | --- | --- |
| `--primary` | `#4ab18b` (Vert Pelouse) | `#4ab18b` (Vert Pelouse) | Actions principales, victoires, parcours vainqueur, marque |
| `--primary-foreground` | `#16201c` (Encre Pelouse — WCAG 6.2:1) | `#0e1512` (Encre profonde) | Texte et icônes sur fond primaire |
| `--background` | `#f6f2e8` (Crème Craie / Warm Chalk) | `#101614` (Charbon Stade) | Toile de fond principale |
| `--card` | `#fcfaf4` (Craie lumineuse) | `#17201d` (Ardoise Stade) | Cartes, scoreboards, panneaux |
| `--secondary` | `#ebe4d3` (Sable Craie) | `#1f2b27` (Surface secondaire) | Badges neutres, pills, onglets inactifs |
| `--foreground` | `#16201c` (Encre Pelouse) | `#f6f2e8` (Crème Craie) | Texte principal haute lisibilité |
| `--muted-foreground` | `#4c5b54` | `#9db0a7` | Métadonnées, légendes |
| `--signal` / `--destructive` | `#c43d25` (Rouge Flamme) | `#df5138` (Rouge Signal) | Badges `LIVE`, buts/alertes urgentes, cartons rouges, erreurs |
| `--signal-foreground` | `#f6f2e8` (WCAG 5.1:1) | `#f6f2e8` | Texte sur fond signal/rouge |
| `--warning` | `#d98a1c` (Ambre Carton) | `#eab308` | Cartons jaunes, files hors-ligne en attente |

> **Marque blanche (White-Label)** : chaque organisation peut surcharger `--primary`, `--secondary` et `--signal` sur son portail public via `organization_branding`. La fonction partagée `pickAccessibleForeground()` garantit automatiquement un contraste conforme WCAG 2.1.

---

## 2. Typographie (`next/font/google`)

- **Police principale (`--font-host-grotesk`) — `Host Grotesk`** : unique police d'interface, titres display, boutons, navigation et logo officiel `STREET-FUT`.
- **Police scores & chronos (`--font-space-grotesk`, classe `.font-score`) — `Space Grotesk`** : exclusivement réservée aux scores, chronomètres, minutes de match, classements, numéros de maillot et statistiques, toujours combinée avec `font-variant-numeric: tabular-nums`.

---

## 3. Assets officiels de marque

- **`apps/web/public/brand/`** :
  - `logo-badge.png` — blason circulaire complet couleur (`STREET-FUT · TOURNAMENT AND E-SPORT`) : Hero, écrans d'accueil, affiches sociales.
  - `logo-badge-dark.png` — variante fond sombre / footer.
  - `logo-mark-circle.png` — pastille compacte : header desktop & mobile, barre d'outils.
  - `logo-circle.png` — déclinaison verticale : pages de connexion & cartes.
  - `logo-monogram.png` — cachet monogramme `S` : filigrane & sceaux officiels.
- **`apps/web/public/icons/`** (pré-caché par Serwist PWA) : `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `apple-touch-icon.png`.
- **`apps/api/assets/brand/logo-badge.png`** : blason officiel intégré dans les en-têtes PDF `@react-pdf/renderer`.

---

## 4. Langage visuel Sport & Tournoi, Interactions & Audio

- **Motifs tactiques de terrain** : tracés géométriques SVG ultra-subtils adaptés à la discipline active (rond central/surface Football, arc 3 pts/raquette Basketball, filet/zone 3m Volleyball, zones 6m/9m Handball).
- **Scoreboards TV Broadcast** : chiffres surdimensionnés `Space Grotesk` `tabular-nums`, badge `LIVE` pulsant `#c43d25`, ruban horizontal « Matchday Ticker », flash de score lors des mises à jour SSE.
- **Vestiaire & Maillots** : cartes équipes à écusson coloré et cartes joueurs mettant en valeur le numéro de maillot façon flocage.
- **Effets sonores (Web Audio API)** & **vibrations haptiques** : synthétiseur hors-ligne (`whistleStart`, `whistleFullTime`, `goalHorn`, `cardAlert`, `buzzer`, `tapConfirm`) commutable depuis le header et respectueux de `prefers-reduced-motion`.
- **View Transitions (`<ViewTransition>`)** : continuité spatiale entre listes de tournois, portails publics et fiches équipes/joueurs.
