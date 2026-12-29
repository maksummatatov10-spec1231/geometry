import { createLevel, makeObject, THEMES, JUMP_PAD_GROUND_Y } from './levels.js';

export const AUTO_DEFAULT_LENGTH = 6000;
export const AUTO_MIN_LENGTH = 1800;
export const AUTO_MAX_LENGTH = 12000;

const PORTAL_SEQUENCE = [
  'shipPortal', 'ballPortal', 'wavePortal', 'ufoPortal', 'robotPortal',
  'spiderPortal', 'swingPortal', 'miniPortal', 'bigPortal', 'gravityFlipPortal', 'cubePortal',
];
const SAW_TYPES = ['saw', 'sawLarge', 'sawMedium', 'sawSmall'];
const THEME_SEQUENCE = ['synthwave', 'midnight', 'ember'];

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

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
 * Deterministic, deliberately readable auto-level layout.
 *
 * This is a level-design generator, not a solver. It does not claim that the
 * resulting route is beatable with official GD physics; advanced portals are
 * included as real object IDs for export and as visual elements in the 3D view.
 */
export function generateAutoLevel(options = {}) {
  const seed = Number(options.seed) || 42;
  const length = clamp(Math.round(Number(options.length) || AUTO_DEFAULT_LENGTH), AUTO_MIN_LENGTH, AUTO_MAX_LENGTH);
  const theme = THEMES[options.theme] ? options.theme : THEME_SEQUENCE[Math.abs(seed) % THEME_SEQUENCE.length];
  const random = randomGenerator(seed);
  const objects = [];

  const add = (type, x, y, extra = {}) => {
    const object = makeObject(type, x, y, extra);
    object.id = `auto-${objects.length + 1}`;
    objects.push(object);
  };

  // A quiet runway gives the camera and the player a readable starting area.
  [120, 180, 240].forEach((x, index) => add('block', x, 45 + index * 15));

  const advancedPortals = new Set([
    'shipPortal', 'ballPortal', 'wavePortal', 'ufoPortal', 'robotPortal',
    'spiderPortal', 'swingPortal',
  ]);
  let coinIndex = 0;
  let section = 0;
  for (let x = 480; x < length - 240; x += 360, section += 1) {
    const phase = section % PORTAL_SEQUENCE.length;
    const portal = PORTAL_SEQUENCE[phase];
    const elevation = 45 + (section % 3) * 15;

    // Each section has a different silhouette and a readable return portal.
    // These are design decisions, not a claim of official GD solvability.
    add('block', x, elevation);
    add('block', x + 45, elevation + 30);
    if (section % 4 === 3) add('block', x + 90, elevation + 60);

    add('spike', x + 120, 15, { rotation: section % 2 ? 180 : 0 });
    if (section % 3 === 2) add('spike', x + 165, 15, { rotation: 0 });
    if (section % 5 === 1) {
      add('spike', x + 60, 15, { rotation: 180 });
      add('spike', x + 90, 15);
    }

    const sawType = SAW_TYPES[section % SAW_TYPES.length];
    add(sawType, x + 180, 90 + (section % 3) * 30, { rotation: section * 15 });

    if (section % 2 === 0) add('jumpPad', x + 210, JUMP_PAD_GROUND_Y);
    else add('jumpOrb', x + 210, 90);

    add(portal, x + 270, 45);
    if (portal === 'gravityFlipPortal') add('gravityPortal', x + 330, 45);
    else if (portal === 'miniPortal') add('bigPortal', x + 330, 45);
    else if (portal !== 'cubePortal' && portal !== 'bigPortal') add('cubePortal', x + 330, 45);

    if (advancedPortals.has(portal)) {
      // Portal boundary silhouettes make the mode sections readable in 3D.
      add('block', x + 240, 180, { color: 'cyan' });
      add('block', x + 300, 210, { color: 'cyan' });
    }

    // Keep the collectible count within GD's usual three-user-coin limit.
    if (coinIndex < 3 && section % 2 === 1) {
      add('coin', x + 315, 120 + coinIndex * 15);
      coinIndex += 1;
    }

    // Seeded variation changes the silhouette while remaining reproducible.
    if (random() > 0.72 && section % 2 === 0) {
      add('block', x + 315, elevation + 30, { color: 'secondary' });
    }
    if (section % 3 === 0) {
      add('block', x + 150, 225, { color: 'secondary' });
      add('block', x + 180, 255, { color: 'cyan' });
    }
  }

  // A final platform marks the finish without adding a second end trigger to
  // the editable model; exportGdlvl adds the actual GD end trigger.
  add('block', length - 120, 75);
  add('block', length - 60, 105);

  const level = createLevel({
    name: options.name || `Auto ${seed}`,
    description: `Deterministic auto level · seed ${seed} · 3D design preview`,
    length,
    start: { x: 60, y: 15 },
    objects,
    theme,
    speed: 1,
    bpm: 140,
  });
  level.id = `auto-${seed}`;
  level.auto = {
    seed,
    generator: 'gd-forge-auto-v2',
    sections: section,
    portalSequence: [...PORTAL_SEQUENCE],
  };
  return level;
}
