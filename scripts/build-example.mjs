import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createStarterLevel, exportGmd, exportGdlvl } from '../js/levels.js';
import { generateAutoLevel } from '../js/auto.js';
import { generateNightDrivingLevel } from '../js/night-drive.js';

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

const autoLevel = generateAutoLevel({ seed: 42, length: 6000, name: 'Neon Circuit 3D' });
const autoGmd = await exportGmd(autoLevel, exportOptions);
const autoGdlvl = await exportGdlvl(autoLevel);
writeFileSync(new URL('neon-circuit-3d.json', new URL('../exports/', import.meta.url)), `${JSON.stringify(autoLevel, null, 2)}\n`);
writeFileSync(new URL('neon-circuit-3d.gmd', new URL('../exports/', import.meta.url)), autoGmd);
writeFileSync(new URL('neon-circuit-3d.gdlvl', new URL('../exports/', import.meta.url)), autoGdlvl);

const nightDrive = generateNightDrivingLevel({ seed: 42, length: 18000, name: 'Night Drive // AUTO' });
const nightGmd = await exportGmd(nightDrive, exportOptions);
const nightGdlvl = await exportGdlvl(nightDrive);
writeFileSync(new URL('night-drive-auto.json', new URL('../exports/', import.meta.url)), `${JSON.stringify(nightDrive, null, 2)}\n`);
writeFileSync(new URL('night-drive-auto.gmd', new URL('../exports/', import.meta.url)), nightGmd);
writeFileSync(new URL('night-drive-auto.gdlvl', new URL('../exports/', import.meta.url)), nightGdlvl);

console.log(`Built ${outputDirectory}neon-rush.gdlvl`);
console.log(`Built ${outputDirectory}neon-rush.gmd`);
console.log(`Built ${outputDirectory}neon-circuit-3d.gdlvl`);
console.log(`Built ${outputDirectory}night-drive-auto.gdlvl`);
console.log(`Starter records: 1 start + ${level.objects.length} objects + 1 end trigger`);
console.log(`Auto records: 1 start + ${autoLevel.objects.length} objects + 1 end trigger`);
console.log(`Night Drive records: 1 start + ${nightDrive.objects.length} objects + 1 end trigger`);
