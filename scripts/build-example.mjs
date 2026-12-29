import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createStarterLevel, exportGmd, exportGdlvl } from '../js/levels.js';

const outputDirectory = fileURLToPath(new URL('../exports/', import.meta.url));
mkdirSync(outputDirectory, { recursive: true });

const level = createStarterLevel();
level.id = 'neon-rush-starter';
level.objects.forEach((object, index) => { object.id = `starter-${index + 1}`; });

const exportOptions = { includeEndTrigger: true };
const gmd = await exportGmd(level, exportOptions);
const gdlvl = await exportGdlvl(level);

writeFileSync(new URL('neon-rush.json', new URL('../exports/', import.meta.url)), `${JSON.stringify(level, null, 2)}\n`);
writeFileSync(new URL('neon-rush.gmd', new URL('../exports/', import.meta.url)), gmd);
writeFileSync(new URL('neon-rush.gdlvl', new URL('../exports/', import.meta.url)), gdlvl);

console.log(`Built ${outputDirectory}neon-rush.gdlvl`);
console.log(`Built ${outputDirectory}neon-rush.gmd`);
console.log(`Objects: ${level.objects.length} editor objects + 1 end trigger`);
