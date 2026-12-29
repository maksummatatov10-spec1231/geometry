import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generateNightDrivingLevel, NIGHT_DRIVE_DEFAULT_LENGTH, NIGHT_DRIVE_MIN_LENGTH, NIGHT_DRIVE_MAX_LENGTH } from '../js/night-drive.js';
import { NIGHT_DRIVING, formatTime, getBeat } from '../js/music.js';
import { normalizeLevel, decodeSharePayload, encodeSharePayload } from '../js/levels.js';
import { AutoLevelScene } from '../js/scene3d.js';

test('Night Drive generator is deterministic and keeps the full-track route bounded', () => {
  const first = generateNightDrivingLevel({ seed: 42 });
  const second = generateNightDrivingLevel({ seed: 42 });
  assert.deepEqual(first.objects.map(object => [object.id, object.type, object.x, object.y]), second.objects.map(object => [object.id, object.type, object.x, object.y]));
  assert.equal(first.length, NIGHT_DRIVE_DEFAULT_LENGTH);
  assert.equal(first.music.title, 'Night Driving');
  assert.equal(first.cinematic.sections.length, 20);
  assert.ok(first.cinematic.route.length > first.cinematic.totalBeats);
  assert.ok(first.objects.filter(object => object.type === 'coin').length <= 3);
  assert.ok(first.objects.every(object => Number.isFinite(object.x) && object.x >= 0 && object.x <= first.length));
  assert.equal(generateNightDrivingLevel({ length: 1 }).length, NIGHT_DRIVE_MIN_LENGTH);
  assert.equal(generateNightDrivingLevel({ length: 999999 }).length, NIGHT_DRIVE_MAX_LENGTH);
});

test('music metadata survives JSON normalization and share round trips', () => {
  const level = generateNightDrivingLevel({ seed: 7 });
  const normalized = normalizeLevel(JSON.parse(JSON.stringify(level)));
  assert.equal(normalized.music.src, NIGHT_DRIVING.src);
  assert.equal(normalized.cinematic.totalBeats, level.cinematic.totalBeats);
  const shared = decodeSharePayload(encodeSharePayload(level));
  assert.equal(shared.auto.generator, 'gd-forge-night-drive-v1');
  assert.equal(shared.cinematic.sections.length, level.cinematic.sections.length);
});

test('bundled MP3 is a non-empty ID3 file with the documented duration metadata', () => {
  const bytes = readFileSync(new URL('../assets/music/night-driving.mp3', import.meta.url));
  assert.equal(bytes.subarray(0, 3).toString(), 'ID3');
  assert.ok(bytes.length > 5_000_000);
  assert.equal(NIGHT_DRIVING.duration, 131.352);
  assert.equal(formatTime(NIGHT_DRIVING.duration), '2:11');
  const beat = getBeat(NIGHT_DRIVING.beatOffset + 60 / NIGHT_DRIVING.bpm * 2.25, NIGHT_DRIVING);
  assert.equal(beat.index, 2);
  assert.ok(Math.abs(beat.phase - 0.25) < 0.00001);
});

test('cinematic player and camera director follow the music timeline', () => {
  const level = generateNightDrivingLevel({ seed: 42 });
  const scene = Object.create(AutoLevelScene.prototype);
  scene.level = level;
  scene.duration = level.cinematic.duration;
  scene.getDuration = () => scene.duration;
  const opening = scene.getCinematicPlayer(0);
  const middle = scene.getCinematicPlayer(55);
  const ending = scene.getCinematicPlayer(level.cinematic.duration);
  assert.equal(opening.mode, 'cube');
  assert.notEqual(middle.mode, 'cube');
  assert.equal(ending.x, level.cinematic.endX);
  assert.equal(scene.getProgress(0), 0);
  assert.equal(scene.getProgress(level.cinematic.duration), 1);
  const shots = new Set([10, 25, 45, 65, 85, 105].map(time => scene.getCinematicShot(time).name));
  assert.ok(shots.size >= 3, `expected changing camera shots, got ${[...shots]}`);
  for (const time of [0, 20, 60, 110, 131]) {
    const pose = scene.cameraPose(scene.getCinematicShot(time).name, time);
    assert.ok(pose.position.every(Number.isFinite));
    assert.ok(pose.target.every(Number.isFinite));
  }
});
