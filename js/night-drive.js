import { createLevel, makeObject, JUMP_PAD_GROUND_Y } from './levels.js';
import { NIGHT_DRIVING, beatDuration, clamp } from './music.js';

export const NIGHT_DRIVE_DEFAULT_LENGTH = 18000;
export const NIGHT_DRIVE_MIN_LENGTH = 12000;
export const NIGHT_DRIVE_MAX_LENGTH = 20000;

const MODES = [
  { portal: 'shipPortal', mode: 'ship', label: 'SHIP', camera: 'chase' },
  { portal: 'ballPortal', mode: 'ball', label: 'BALL', camera: 'side' },
  { portal: 'wavePortal', mode: 'wave', label: 'WAVE', camera: 'low' },
  { portal: 'ufoPortal', mode: 'ufo', label: 'UFO', camera: 'orbit' },
  { portal: 'robotPortal', mode: 'robot', label: 'ROBOT', camera: 'chase' },
  { portal: 'spiderPortal', mode: 'spider', label: 'SPIDER', camera: 'side' },
  { portal: 'swingPortal', mode: 'swing', label: 'SWING', camera: 'dolly' },
  { portal: 'miniPortal', mode: 'mini', label: 'MINI', camera: 'overhead' },
  { portal: 'bigPortal', mode: 'big', label: 'BIG', camera: 'low' },
  { portal: 'gravityFlipPortal', mode: 'gravity', label: 'GRAVITY', camera: 'orbit' },
  { portal: 'cubePortal', mode: 'cube', label: 'CUBE', camera: 'chase' },
];

const SECTION_NAMES = [
  'IGNITION', 'NEON CURRENT', 'CHROME RAIN', 'AFTERGLOW', 'OVERDRIVE',
  'MIDNIGHT RUN', 'GLITCH WAVE', 'LAST LIGHT',
];

const NIGHT_COLORS = {
  background: '#070b18', ground: '#111a2e', primary: '#65e6ff',
  secondary: '#ff4d9d', cyan: '#61e7ff', gold: '#ffd166',
};

function randomGenerator(seed) {
  let state = seed >>> 0;
  return () => {
    state += 0x6D2B79F5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Build the full-track cinematic AUTO design.
 *
 * This is deliberately a design/choreography generator, not a claim that the
 * exported objects are a verified Geometry Dash solution. The browser AUTO
 * uses the attached route and the music clock; native GD import and official
 * physics still need to be checked separately.
 */
export function generateNightDrivingLevel(options = {}) {
  const seed = Number(options.seed) || 42;
  const music = options.music || NIGHT_DRIVING;
  const length = clamp(
    Math.round(Number(options.length) || NIGHT_DRIVE_DEFAULT_LENGTH),
    NIGHT_DRIVE_MIN_LENGTH,
    NIGHT_DRIVE_MAX_LENGTH,
  );
  const random = randomGenerator(seed);
  const objects = [];
  const sections = [];
  const route = [];
  const interval = beatDuration(music);
  const gameplayStart = Number(music.gameplayStart) || 8.87;
  const gameplayEnd = Number(music.gameplayEnd) || 110.55;
  const beatOffset = Number(music.beatOffset) || gameplayStart;
  const totalBeats = Math.max(32, Math.floor((gameplayEnd - beatOffset) / interval));
  const startX = 120;
  // The cinematic route ends at the same marker as the exported end trigger.
  const endX = length;
  const unitsPerBeat = (endX - startX) / totalBeats;
  const sectionBeats = 8;
  const sectionCount = Math.ceil(totalBeats / sectionBeats);
  let coinIndex = 0;

  const add = (type, x, y, extra = {}) => {
    const object = makeObject(type, clamp(x, 0, length), y, extra);
    object.id = `night-${objects.length + 1}`;
    objects.push(object);
    return object;
  };
  const xForBeat = beat => startX + beat * unitsPerBeat;
  const timeForBeat = beat => beatOffset + beat * interval;

  // Opening runway and the finish gate are part of the editable design too.
  [60, 90, 120].forEach((x, index) => add('block', x, 15 + index * 15, { color: index === 2 ? 'cyan' : 'primary' }));
  add('jumpPad', 150, JUMP_PAD_GROUND_Y, { color: 'cyan' });

  for (let sectionIndex = 0; sectionIndex < sectionCount; sectionIndex += 1) {
    const firstBeat = sectionIndex * sectionBeats;
    const lastBeat = Math.min(totalBeats, firstBeat + sectionBeats);
    const mode = MODES[sectionIndex % MODES.length];
    const startTime = timeForBeat(firstBeat);
    const endTime = timeForBeat(lastBeat);
    const start = xForBeat(firstBeat);
    const end = xForBeat(lastBeat);
    const name = SECTION_NAMES[sectionIndex % SECTION_NAMES.length];
    const section = {
      index: sectionIndex,
      name,
      mode: mode.mode,
      portal: mode.portal,
      label: mode.label,
      camera: mode.camera,
      startBeat: firstBeat,
      endBeat: lastBeat,
      startTime,
      endTime,
      startX: start,
      endX: end,
    };
    sections.push(section);
    route.push({ ...section, x: start, y: 15 });

    // Portal and a pair of architectural rails make each mode change legible.
    add(mode.portal, start, 45, { color: sectionIndex % 2 ? 'secondary' : 'cyan' });
    add('block', start - 30, 180, { color: 'secondary', layer: 2 });
    add('block', start + 30, 210, { color: 'cyan', layer: 2 });

    for (let beat = firstBeat; beat < lastBeat; beat += 1) {
      const x = xForBeat(beat);
      const localBeat = beat - firstBeat;
      const accent = random() > 0.72 ? 'secondary' : 'primary';

      // Low platforms and spikes alternate with airborne saws. The route in
      // the cinematic preview jumps on these same beat accents.
      if (localBeat % 4 === 1) {
        add('block', x + unitsPerBeat * 0.42, 15, { color: accent });
        add('spike', x + unitsPerBeat * 0.72, 15, { rotation: localBeat % 2 ? 180 : 0, color: 'secondary' });
      }
      if (localBeat % 4 === 2) {
        add(localBeat % 8 === 2 ? 'sawLarge' : 'sawMedium', x + unitsPerBeat * 0.5, 90 + (sectionIndex % 3) * 30, {
          rotation: beat * 15, color: 'secondary',
        });
      }
      if (localBeat % 4 === 3) {
        add('jumpPad', x + unitsPerBeat * 0.45, JUMP_PAD_GROUND_Y, { color: 'cyan' });
        add('jumpOrb', x + unitsPerBeat * 0.78, 90, { color: 'gold' });
      }
      if (localBeat === 6 && coinIndex < 3) {
        add('coin', x + unitsPerBeat * 0.55, 120 + coinIndex * 15, { color: 'gold' });
        coinIndex += 1;
      }
      // Sparse neon architecture, kept out of the player's center lane.
      if (localBeat % 2 === 0) {
        add('block', x + unitsPerBeat * 0.2, 240 + (sectionIndex % 2) * 30, { color: accent, layer: 2 });
      }
      route.push({
        index: route.length,
        section: sectionIndex,
        beat,
        time: timeForBeat(beat),
        x,
        y: localBeat % 4 === 2 ? 105 : 15,
        mode: mode.mode,
      });
    }
  }

  // A short outro leaves room for the final chord and a wide camera shot.
  add('block', endX - 30, 75, { color: 'cyan' });
  add('block', endX, 105, { color: 'primary' });
  // Keep the usual three-user-coin limit even for a short/custom grid.
  if (coinIndex < 3) add('coin', endX - 60, 150, { color: 'gold' });

  const level = createLevel({
    name: options.name || 'Night Drive // AUTO',
    description: `${music.title} — ${music.artist} · cinematic AUTO choreography · seed ${seed}`,
    length,
    start: { x: 60, y: 15 },
    objects,
    theme: 'midnight',
    colors: NIGHT_COLORS,
    speed: 1,
    bpm: Number(music.bpm) || 95,
  });
  level.id = `night-drive-${seed}`;
  level.music = { ...music };
  level.cinematic = {
    musicId: music.id,
    duration: Number(music.duration) || 131.352,
    gameplayStart,
    gameplayEnd,
    beatOffset,
    beatInterval: interval,
    totalBeats,
    startX,
    endX,
    unitsPerBeat,
    sections,
    route,
  };
  level.auto = {
    seed,
    generator: 'gd-forge-night-drive-v1',
    sections: sectionCount,
    music: music.id,
    cinematic: true,
  };
  return level;
}
