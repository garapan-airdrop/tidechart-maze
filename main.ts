// Tidechart hand-in: copy game/ and screenshots/ to the output directory and
// write dossier.json with the vendored make.fun library, exactly as scored.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

mkdirSync(outputDir, { recursive: true });

for (const part of ['game', 'screenshots']) {
  const source = join(here, part);
  if (!existsSync(source)) {
    console.error(`missing ${part}/ next to main.ts`);
    process.exit(1);
  }
  cpSync(source, join(outputDir, part), { recursive: true });
}

const dossier = buildDossier(outputDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});
writeFileSync(join(outputDir, 'dossier.json'), dossier);
console.log(`tidechart: game + screenshots copied to ${outputDir}, dossier.json written (${dossier.length} bytes)`);
