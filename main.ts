// BotArena hand-in program (Node 22, no build step, no network).
//
// The make.fun scorer runs this file in a sandbox and judges what it leaves in
// the output directory. So this program does exactly three things, in order:
//
//   1. copies game/       — the playable static duel arena, as committed
//   2. copies screenshots/ — the four renders, first by name is the cover
//   3. writes dossier.json — built by the vendored make.fun library from the
//      copies it just made, so the dossier always describes the handed-in
//      files and never a stale tree.
//
// Output goes to /output, or to MAKEFUN_OUTPUT_DIR when that is set (local
// test runs). Nothing is fetched, nothing is generated beyond the dossier,
// and the game files are copied byte for byte.

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

// The repository root is where this file lives, wherever the sandbox mounts it.
const repoRoot = dirname(fileURLToPath(import.meta.url));

// Where the hand-in lands. The scorer reads /output; a local run can point
// MAKEFUN_OUTPUT_DIR at a scratch directory instead.
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The caps the bounty gate holds the dossier to. Passing them here makes this
// program refuse exactly what the scorer would refuse, at hand-in time rather
// than at grading time.
const DOSSIER_CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
};

// The two directories an entry hands in, in copy order.
const HAND_IN_DIRS = ['game', 'screenshots'] as const;

/** Fail loudly and early: a half-written output directory helps nobody. */
function requireDir(path: string, what: string): void {
  if (!existsSync(path) || !statSync(path).isDirectory()) {
    throw new Error(`BotArena hand-in: ${what} is missing at ${path}`);
  }
}

/** Count files under a directory, recursively, for the hand-in summary. */
function countFiles(dir: string): number {
  let total = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    total += entry.isDirectory() ? countFiles(join(dir, entry.name)) : 1;
  }
  return total;
}

/** Copy one hand-in directory into the output, replacing any earlier copy. */
function copyHandInDir(name: string): number {
  const from = join(repoRoot, name);
  const to = join(outputDir, name);
  requireDir(from, `${name}/`);
  cpSync(from, to, { recursive: true, force: true });
  return countFiles(to);
}

function main(): void {
  mkdirSync(outputDir, { recursive: true });

  // The game must open as committed: game/index.html is its front door.
  requireDir(join(repoRoot, 'game'), 'game/');
  if (!existsSync(join(repoRoot, 'game', 'index.html'))) {
    throw new Error('BotArena hand-in: game/index.html is missing');
  }

  const copied = HAND_IN_DIRS.map((name) => ({ name, files: copyHandInDir(name) }));

  // Build the dossier from the output copies, not the repository, so what is
  // judged is byte-identical to what was handed in.
  const dossier = buildDossier(outputDir, DOSSIER_CAPS);
  const dossierPath = join(outputDir, 'dossier.json');
  writeFileSync(dossierPath, dossier);

  // A short, honest summary for whoever reads the sandbox log.
  for (const { name, files } of copied) {
    console.log(`BotArena: copied ${name}/ (${files} files) to ${join(outputDir, name)}`);
  }
  console.log(`BotArena: wrote dossier.json (${dossier.length} bytes) to ${dossierPath}`);
}

main();
