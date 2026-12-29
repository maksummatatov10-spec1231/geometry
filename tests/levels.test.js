import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generateAutoLevel, AUTO_MIN_LENGTH, AUTO_MAX_LENGTH } from '../js/auto.js';
import {
  createStarterLevel, generateLevel, normalizeLevel, levelToRawString, levelToSpwn,
  encodeSharePayload, decodeSharePayload, buildGmdText, encodeLevelString,
  decodeLevelString, exportGdlvl, decodeGdlvl, exportedObjectCount, validateLevel, OBJECT_TYPES, isPortalType,
} from '../js/levels.js';

test('starter level has valid objects and a GD object stream', () => {
  const level = createStarterLevel();
  const result = validateLevel(level);
  assert.equal(result.valid, true);
  assert.ok(level.objects.length > 0);
  const raw = levelToRawString(level);
  assert.match(raw, /^kS38,/);
  assert.match(raw, /kA40,1/);
  assert.match(raw, /1,1,2,/);
  assert.match(raw, /1,8,2,/);
  assert.match(raw, /1,35,2,780,3,2/);
  assert.match(raw.split(';').find(record => record.startsWith('1,35,')), /36,1/);
  assert.match(raw, /;$/.test(raw) ? /;$/ : /$/);
});

test('procedural generation is deterministic for the same seed', () => {
  const first = generateLevel({ seed: 123, length: 1200, density: 0.5 });
  const second = generateLevel({ seed: 123, length: 1200, density: 0.5 });
  assert.deepEqual(first.objects.map(object => [object.type, object.x, object.y]), second.objects.map(object => [object.type, object.x, object.y]));
});

test('auto generator is deterministic, bounded, and keeps three coins', () => {
  const first = generateAutoLevel({ seed: 77, length: 6000 });
  const second = generateAutoLevel({ seed: 77, length: 6000 });
  assert.deepEqual(first.objects.map(object => [object.id, object.type, object.x, object.y, object.rotation]), second.objects.map(object => [object.id, object.type, object.x, object.y, object.rotation]));
  assert.equal(first.length, 6000);
  assert.ok(first.objects.length > 50);
  assert.equal(first.objects.filter(object => object.type === 'coin').length, 3);
  assert.ok(first.objects.some(object => object.type === 'shipPortal'));
  assert.ok(first.objects.some(object => object.type === 'cubePortal'));
  assert.ok(first.objects.some(object => object.type === 'swingPortal'));
  assert.ok(first.objects.some(object => object.type === 'sawLarge'));
  assert.ok(first.objects.some(object => object.type === 'gravityFlipPortal'));
  assert.ok(first.objects.filter(object => object.type === 'jumpPad').every(object => object.y === 2));
  assert.ok(first.objects.every(object => object.x >= 0 && object.x <= first.length));
  assert.equal(generateAutoLevel({ seed: 1, length: 1 }).length, AUTO_MIN_LENGTH);
  assert.equal(generateAutoLevel({ seed: 1, length: 999999 }).length, AUTO_MAX_LENGTH);

  const raw = levelToRawString(first, { includeEndTrigger: true });
  assert.match(raw, /1,13,2,/);
  assert.match(raw, /1,660,2,/);
  assert.match(raw, /1,1933,2,/);
  assert.match(raw, /1,1705,2,/);
  assert.match(raw, /1,11,2,/);
  assert.match(raw, /36,1/);
  assert.equal(isPortalType('shipPortal'), true);
  assert.equal(isPortalType('block'), false);
});

test('JSON import normalization keeps coordinates finite', () => {
  const level = createStarterLevel();
  const restored = normalizeLevel(JSON.parse(JSON.stringify(level)));
  assert.equal(restored.name, level.name);
  assert.equal(restored.objects.length, level.objects.length);
  assert.deepEqual(restored.start, level.start);
  level.start = { ...level.start, gamemode: 5, mini: true, dual: false, flippedGravity: true };
  const restoredWithStartState = normalizeLevel(level);
  assert.deepEqual(restoredWithStartState.start, level.start);
  const startRecord = levelToRawString(restoredWithStartState).split(';').find(record => record.startsWith('1,31,'));
  assert.match(startRecord, /kA2,5/);
  assert.match(startRecord, /kA3,1/);
  assert.match(startRecord, /kA11,1/);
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
  assert.match(raw, /1,3600,2,2400,3,15,36,1,460,1,461,1,487,1;/);
  assert.match(xml, new RegExp(`<k>k48</k><i>${level.objects.length + 2}</i>`));
  assert.equal(exportedObjectCount(level, { includeEndTrigger: true }), level.objects.length + 2);
  const start = raw.split(';').find(record => record.startsWith('1,31,'));
  assert.ok(start, 'Start Position ID 31 is emitted');
  assert.match(start, /kA9,1/);
  assert.match(start, /2,60/);
  assert.match(start, /3,15/);

  const coin = raw.split(';').find(record => record.startsWith('1,1329,'));
  assert.ok(coin, 'user coin is serialized');
  assert.doesNotMatch(coin, /(?:^|,)12,/);
  assert.match(coin, /107,1/);
  assert.match(coin, /36,1/);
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
    gravityPortal: 10, cubePortal: 12, shipPortal: 13, ballPortal: 47,
    wavePortal: 660, ufoPortal: 111, robotPortal: 745, spiderPortal: 1331,
    swingPortal: 1933, gravityFlipPortal: 11,
    sawLarge: 1705, sawMedium: 1706, sawSmall: 1707,
    miniPortal: 101, bigPortal: 99, coin: 1329,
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
