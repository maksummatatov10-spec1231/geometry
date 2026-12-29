import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { createStarterLevel, levelToRawString } from '../js/levels.js';
import { generateAutoLevel } from '../js/auto.js';
import { generateNightDrivingLevel } from '../js/night-drive.js';

function decodeBase64Url(value) {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  return Buffer.from(normalized + '='.repeat((4 - normalized.length % 4) % 4), 'base64');
}

function decodeArtifact(path) {
  const encoded = readFileSync(path, 'utf8').trim();
  let xml;
  if (path.endsWith('.gdlvl')) {
    assert.doesNotMatch(encoded, /[+/]/, `${path}: outer payload must be URL-safe`);
    xml = gunzipSync(decodeBase64Url(encoded)).toString('utf8');
  } else {
    xml = encoded;
  }
  assert.match(xml, /<plist\b/, `${path}: XML plist is missing`);
  const inner = xml.match(/<k>k4<\/k><s>([^<]+)<\/s>/)?.[1];
  assert.ok(inner, `${path}: k4 payload is missing`);
  assert.doesNotMatch(inner, /[+/]/, `${path}: inner payload must be URL-safe`);
  const raw = gunzipSync(decodeBase64Url(inner)).toString('utf8');
  const records = raw.split(';').filter(Boolean);
  const objects = records.slice(1);
  const count = Number(xml.match(/<k>k48<\/k><i>(\d+)<\/i>/)?.[1]);
  assert.equal(count, objects.length, `${path}: k48 does not match object records`);
  assert.equal(objects.filter(record => record.startsWith('1,31,')).length, 1, `${path}: expected one Start Position`);
  assert.equal(objects.filter(record => record.startsWith('1,3600,')).length, 1, `${path}: expected one End Trigger`);
  assert.match(objects.find(record => record.startsWith('1,31,')), /kA9,1/);
  return { xml, raw, objects };
}

const starter = createStarterLevel();
const auto = generateAutoLevel({ seed: 42, length: 6000, name: 'Neon Circuit 3D' });
const nightDrive = generateNightDrivingLevel({ seed: 42, length: 18000, name: 'Night Drive // AUTO' });
const cases = [
  ['exports/neon-rush.gdlvl', starter],
  ['exports/neon-rush.gmd', starter],
  ['exports/neon-circuit-3d.gdlvl', auto],
  ['exports/neon-circuit-3d.gmd', auto],
  ['exports/night-drive-auto.gdlvl', nightDrive],
  ['exports/night-drive-auto.gmd', nightDrive],
];

for (const [path, level] of cases) {
  const artifact = decodeArtifact(path);
  assert.equal(artifact.raw, levelToRawString(level, { includeEndTrigger: true }), `${path}: raw payload differs from source`);
  const source = JSON.parse(readFileSync(path.replace(/\.(?:gdlvl|gmd)$/, '.json'), 'utf8'));
  assert.equal(source.objects.length, level.objects.length, `${path}: JSON object count differs`);
  console.log(`PASS ${path}: ${artifact.objects.length} records (1 start + ${level.objects.length} objects + 1 end)`);
}

console.log('All native and community example artifacts passed independent gzip/XML/raw validation.');
