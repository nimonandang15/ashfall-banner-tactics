// ASHFALL BANNER — hand-in program for the turn-based tactics bounty.
// Copies the static game and its screenshots into the output directory and
// writes the dossier the judge reads, using the kit's own library unchanged.
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The caps this bounty grades under: dossier text, screenshot count and size,
// and the game tree's file count, total bytes and path length.
const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function requireSource(name: string): string {
  const path = join(repoRoot, name);
  if (!existsSync(path)) {
    throw new Error(`ashfall-banner: ${name}/ is missing from the repository`);
  }
  return path;
}

function copyTree(name: string): void {
  const from = requireSource(name);
  const to = join(outputDir, name);
  cpSync(from, to, { recursive: true, dereference: false });
}

function main(): void {
  mkdirSync(outputDir, { recursive: true });
  copyTree('game');
  copyTree('screenshots');
  const dossier = buildDossier(outputDir, caps);
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
  const kib = Math.round(Buffer.byteLength(dossier) / 102.4) / 10;
  const summary = `game/ + screenshots/ copied, dossier.json ${kib} KiB`;
  console.log(`ashfall-banner: ${summary} -> ${outputDir}`);
}

try {
  main();
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`ashfall-banner: no dossier written: ${message}`);
  process.exitCode = 1;
}
