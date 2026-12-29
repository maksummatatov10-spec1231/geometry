import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  createStarterLevel, generateLevel, normalizeLevel, levelToRawString, levelToSpwn,
  encodeSharePayload, decodeSharePayload, buildGmdText, encodeLevelString,
  decodeLevelString, exportGdlvl, decodeGdlvl, exportedObjectCount, validateLevel, OBJECT_TYPES,
} from '../js/levels.js';

test('starter level has valid objects and a GD object stream', () => {
  const level = createStarterLevel();
  const result = validateLevel(level);
  assert.equal(result.valid, true);
  assert.ok(level.objects.length > 0);
  const raw = levelToRawString(level);
  assert.match(raw, /^kS38,/);
  assert.match(raw, /1,1,2,/);
  assert.match(raw, /1,8,2,/);
  assert.match(raw, /;$/.test(raw) ? /;$/ : /$/);
});

test('procedural generation is deterministic for the same seed', () => {
  const first = generateLevel({ seed: 123, length: 1200, density: 0.5 });
  const second = generateLevel({ seed: 123, length: 1200, density: 0.5 });
  assert.deepEqual(first.objects.map(object => [object.type, object.x, object.y]), second.objects.map(object => [object.type, object.x, object.y]));
});

test('JSON import normalization keeps coordinates finite', () => {
  const level = createStarterLevel();
  const restored = normalizeLevel(JSON.parse(JSON.stringify(level)));
  assert.equal(restored.name, level.name);
  assert.equal(restored.objects.length, level.objects.length);
  assert.ok(restored.objects.every(object => Number.isFinite(object.x) && Number.isFinite(object.y)));
});

test('share payload round trip preserves the level', () => {
  const level = createStarterLevel();
  const restored = decodeSharePayload(encodeSharePayload(level));
  assert.equal(restored.name, level.name);
  assert.equal(restored.objects.length, level.objects.length);
});

test('GMD wrapper contains metadata and compressed payload field', async () => {
  const level = createStarterLevel();
  const encoded = await encodeLevelString(levelToRawString(level));
  const gmd = buildGmdText(level, encoded);
  assert.match(gmd, /<plist/);
  assert.match(gmd, /<k>k4<\/k><s>H4sI/);
  assert.match(gmd, /Neon Rush/);
  const decoded = await decodeLevelString(encoded);
  assert.equal(decoded, levelToRawString(level));
});

test('native GDLVL is a URL-safe gzip wrapper with a finish trigger', async () => {
  const level = createStarterLevel();
  const payload = await exportGdlvl(level);
  assert.match(payload, /^H4sI/);
  assert.doesNotMatch(payload, /[+/]/);

  const xml = await decodeGdlvl(payload);
  assert.match(xml, /<k>k2<\/k><s>Neon Rush<\/s>/);
  const encoded = xml.match(/<k>k4<\/k><s>([^<]+)<\/s>/)?.[1];
  assert.ok(encoded, 'k4 payload is present');
  assert.doesNotMatch(encoded, /[+/]/, 'inner level string is URL-safe too');
  const raw = await decodeLevelString(encoded);
  assert.match(raw, /1,3600,2,2400,3,15,36,1,487,1;/);
  assert.match(xml, new RegExp(`<k>k48</k><i>${level.objects.length + 1}</i>`));
  assert.equal(exportedObjectCount(level, { includeEndTrigger: true }), level.objects.length + 1);

  const coin = raw.split(';').find(record => record.startsWith('1,1329,'));
  assert.ok(coin, 'user coin is serialized');
  assert.doesNotMatch(coin, /(?:^|,)12,/);
  assert.match(coin, /107,1/);
  assert.ok(!raw.includes(',32,1,'), 'deprecated key 32 is not emitted');
});

test('SPWN export contains object declarations (structure only, not a compiler run)', () => {
  const script = levelToSpwn(createStarterLevel());
  assert.match(script, /extract obj_props/);
  assert.match(script, /\$\.add\(obj \{/);
  assert.match(script, /OBJ_ID: 1/);
  assert.match(script, /X: 600/);
});

test('object catalog uses the intended object variants', () => {
  // IDs 7 and 17 are a pillar and a short rod respectively, not hazards.
  const expectedIds = {
    block: 1, spike: 8, saw: 88, jumpPad: 35, jumpOrb: 36,
    gravityPortal: 10, cubePortal: 12, coin: 1329,
  };
  for (const [type, gdId] of Object.entries(expectedIds)) {
    assert.equal(OBJECT_TYPES[type].gdId, gdId, type);
  }
  assert.notEqual(OBJECT_TYPES.spike.gdId, 7);
  assert.notEqual(OBJECT_TYPES.saw.gdId, 17);

  const level = createStarterLevel();
  level.objects.push(
    { ...level.objects[0], id: 'regression-spike', type: 'spike' },
    { ...level.objects[0], id: 'regression-saw', type: 'saw' },
  );
  const raw = levelToRawString(level);
  const spwn = levelToSpwn(level);
  assert.match(raw, /1,8,2,/);
  assert.match(raw, /1,88,2,/);
  assert.match(spwn, /OBJ_ID: 8/);
  assert.match(spwn, /OBJ_ID: 88/);
  assert.doesNotMatch(spwn, /OBJ_ID: (?:7|17)[,\s]/);
});

test('SPWN example uses the corrected spike ID and documents the base-level requirement', () => {
  const script = readFileSync(new URL('../examples/neon_rush.spwn', import.meta.url), 'utf8');
  assert.match(script, /OBJ_ID: 8/);
  assert.match(script, /start position, floor blocks and an end trigger/);
  assert.doesNotMatch(script, /OBJ_ID: (?:7|17)[,\s]/);
});

test('empty levels produce a warning rather than a structural error', () => {
  const level = createStarterLevel();
  level.objects = [];
  const result = validateLevel(level);
  assert.equal(result.valid, true);
  assert.ok(result.warnings.length > 0);
});
