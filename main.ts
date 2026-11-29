// Package the game and browser captures for the MakeFun dossier builder.
import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync, type Dirent } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, type DossierCaps } from './vendor/makefun-game.ts';

const dossierCaps: DossierCaps = {
  text_max_bytes: 160 * 1024,
  screenshots: { max: 4, max_bytes: 256 * 1024 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
};

const projectDir = dirname(fileURLToPath(import.meta.url));
const outputDir = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');
const screenshotsDir = resolve(projectDir, 'screenshots');

function isBrowserCapture(entry: Dirent): boolean {
  return entry.isFile() && !entry.name.startsWith('.') && /\.(?:png|jpe?g)$/i.test(entry.name);
}

mkdirSync(outputDir, { recursive: true });
cpSync(resolve(projectDir, 'game'), resolve(outputDir, 'game'), { recursive: true });

const captures = existsSync(screenshotsDir)
  ? readdirSync(screenshotsDir, { withFileTypes: true }).filter(isBrowserCapture)
  : [];
if (captures.length < 3 || captures.length > dossierCaps.screenshots.max) {
  throw new Error('The entry requires three or four browser captures under screenshots/.');
}

cpSync(screenshotsDir, resolve(outputDir, 'screenshots'), { recursive: true });
const dossier = buildDossier(outputDir, dossierCaps);
writeFileSync(resolve(outputDir, 'dossier.json'), dossier);
