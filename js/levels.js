/*
 * GD Forge level model and Geometry Dash serialization helpers.
 *
 * The editor uses a small, readable JSON document. Geometry Dash uses a
 * different, semicolon-separated level string; the functions below keep the
 * conversion in one place so the preview and the export cannot drift apart.
 */

export const GRID = 30;
export const LEVEL_FORMAT_VERSION = 1;
// GD 2.2+ end trigger. Native .gdlvl export includes it at the finish marker.
export const END_TRIGGER_ID = 3600;
export const START_POSITION_ID = 31;
// Game-exported levels place ground pads at y=2, then 32, 62, ... on the
// 30-unit platform rows (rather than the block center row y=15).
export const JUMP_PAD_GROUND_Y = 2;

export const OBJECT_TYPES = Object.freeze({
  block: {
    label: 'Блок', short: 'БЛОК', gdId: 1, category: 'Основное',
    color: 'primary', description: 'Твёрдая платформа',
  },
  spike: {
    // ID 8 is the regular Black Gradient Spike. ID 7 is a decorative pillar.
    label: 'Шип', short: 'ШИП', gdId: 8, category: 'Опасности',
    color: 'secondary', description: 'Уничтожает при касании',
  },
  saw: {
    // ID 88 is the large black sawblade; ID 17 is a short decorative rod.
    // The 2.2 object catalog also has separate Saw Blade variants.
    label: 'Пила', short: 'ПИЛА', gdId: 88, category: 'Опасности',
    color: 'secondary', description: 'Круглая опасность',
  },
  sawLarge: {
    label: 'Large saw', short: 'S1', gdId: 1705, category: 'Опасности',
    color: 'secondary', description: 'Large Saw Blade · community ID 1705',
  },
  sawMedium: {
    label: 'Medium saw', short: 'S2', gdId: 1706, category: 'Опасности',
    color: 'secondary', description: 'Medium Saw Blade · community ID 1706',
  },
  sawSmall: {
    label: 'Small saw', short: 'S3', gdId: 1707, category: 'Опасности',
    color: 'secondary', description: 'Small Saw Blade · community ID 1707',
  },
  jumpPad: {
    label: 'Джамп-пад', short: 'ПАД', gdId: 35, category: 'Механика',
    color: 'accent', description: 'Автоматический прыжок',
  },
  jumpOrb: {
    label: 'Джамп-орб', short: 'ОРБ', gdId: 36, category: 'Механика',
    color: 'accent', description: 'Прыжок в воздухе',
  },
  gravityPortal: {
    label: 'Blue gravity', short: 'ГРАВ', gdId: 10, category: 'Порталы',
    color: 'cyan', description: 'Blue Gravity Portal · community ID 10',
  },
  gravityFlipPortal: {
    label: 'Yellow gravity', short: 'ГРАВ↑', gdId: 11, category: 'Порталы',
    color: 'gold', description: 'Yellow Gravity Portal · community ID 11',
  },
  cubePortal: {
    label: 'Портал куба', short: 'КУБ', gdId: 12, category: 'Порталы',
    color: 'cyan', description: 'Возвращает режим куба',
  },
  shipPortal: {
    label: 'Портал корабля', short: 'КОР', gdId: 13, category: 'Порталы',
    color: 'cyan', description: 'Ship mode · visual preview only',
  },
  ballPortal: {
    label: 'Ball-портал', short: 'BALL', gdId: 47, category: 'Порталы',
    color: 'cyan', description: 'Ball mode · visual preview only',
  },
  wavePortal: {
    label: 'Wave-портал', short: 'WAVE', gdId: 660, category: 'Порталы',
    color: 'cyan', description: 'Wave mode · visual preview only',
  },
  ufoPortal: {
    label: 'UFO-портал', short: 'UFO', gdId: 111, category: 'Порталы',
    color: 'cyan', description: 'UFO mode · visual preview only',
  },
  robotPortal: {
    label: 'Robot-портал', short: 'ROBOT', gdId: 745, category: 'Порталы',
    color: 'cyan', description: 'Robot mode · visual preview only',
  },
  spiderPortal: {
    label: 'Spider-портал', short: 'SPIDER', gdId: 1331, category: 'Порталы',
    color: 'cyan', description: 'Spider mode · visual preview only',
  },
  swingPortal: {
    label: 'Swing-портал', short: 'SWING', gdId: 1933, category: 'Порталы',
    color: 'cyan', description: 'Swing mode · community ID 1933 · visual preview only',
  },
  miniPortal: {
    label: 'Mini-портал', short: 'MINI', gdId: 101, category: 'Порталы',
    color: 'cyan', description: 'Mini mode · visual preview only',
  },
  bigPortal: {
    label: 'Big-портал', short: 'BIG', gdId: 99, category: 'Порталы',
    color: 'cyan', description: 'Big mode · visual preview only',
  },
  coin: {
    label: 'Монета', short: 'МОН', gdId: 1329, category: 'Коллекционные',
    color: 'gold', description: 'Коллекционный предмет',
  },
});

const PORTAL_TYPE_SET = new Set([
  'gravityPortal', 'gravityFlipPortal', 'cubePortal', 'shipPortal', 'ballPortal', 'wavePortal',
  'ufoPortal', 'robotPortal', 'spiderPortal', 'swingPortal', 'miniPortal', 'bigPortal',
]);

export function isPortalType(type) {
  return PORTAL_TYPE_SET.has(type);
}

export const THEMES = Object.freeze({
  synthwave: {
    label: 'Synthwave',
    background: '#111326', ground: '#292544', primary: '#c8f56a',
    secondary: '#ff5ca8', cyan: '#61e7ff', gold: '#ffd166',
  },
  midnight: {
    label: 'Midnight',
    background: '#0c1424', ground: '#172b42', primary: '#65e6ff',
    secondary: '#9b8cff', cyan: '#65e6ff', gold: '#ffd166',
  },
  ember: {
    label: 'Ember',
    background: '#211322', ground: '#3b2130', primary: '#ffb65c',
    secondary: '#ff5c7a', cyan: '#ff9f43', gold: '#ffe066',
  },
});

const DEFAULT_COLORS = THEMES.synthwave;
let idCounter = 0;

export function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

export function uid(prefix = 'obj') {
  idCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${idCounter.toString(36)}`;
}

export function safeColor(value, fallback = '#ffffff') {
  return /^#[0-9a-f]{6}$/i.test(String(value || '')) ? value : fallback;
}

export function hexToRgb(hex) {
  const color = safeColor(hex).slice(1);
  return {
    r: parseInt(color.slice(0, 2), 16),
    g: parseInt(color.slice(2, 4), 16),
    b: parseInt(color.slice(4, 6), 16),
  };
}

export function makeObject(type, x, y, extra = {}) {
  const definition = OBJECT_TYPES[type] || OBJECT_TYPES.block;
  return {
    id: uid(type),
    type,
    x: Number(x) || 0,
    y: Number(y) || 0,
    rotation: 0,
    color: definition.color,
    layer: 1,
    ...extra,
  };
}

export function createLevel(options = {}) {
  const themeName = THEMES[options.theme] ? options.theme : 'synthwave';
  const theme = THEMES[themeName];
  const start = options.start && typeof options.start === 'object' ? options.start : {};
  const startX = Number(start.x);
  const startY = Number(start.y);
  const level = {
    format: 'gd-forge',
    version: LEVEL_FORMAT_VERSION,
    id: options.id || uid('level'),
    name: options.name || 'Untitled level',
    author: options.author || 'GD Forge',
    description: options.description || 'Создано в GD Forge',
    theme: themeName,
    length: Number(options.length) || 2400,
    speed: Number(options.speed) || 1,
    bpm: Number(options.bpm) || 140,
    start: {
      ...start,
      x: Number.isFinite(startX) ? startX : 60,
      y: Number.isFinite(startY) ? startY : 15,
    },
    colors: { ...theme, ...(options.colors || {}) },
    objects: Array.isArray(options.objects) ? options.objects : [],
  };
  // Preview metadata is part of the editable document when it is supplied.
  // Serializers intentionally ignore it, but JSON/share round-trips must not
  // silently erase the music and cinematic route.
  if (options.auto && typeof options.auto === 'object') level.auto = clone(options.auto);
  if (options.music && typeof options.music === 'object') level.music = clone(options.music);
  if (options.cinematic && typeof options.cinematic === 'object') level.cinematic = clone(options.cinematic);
  return level;
}

/** A small, deterministic procedural level generator. */
export function generateLevel(options = {}) {
  const seed = Number(options.seed) || 42;
  const length = Math.max(900, Math.min(12000, Number(options.length) || 2400));
  const density = Math.max(0.1, Math.min(1, Number(options.density) || 0.65));
  let state = seed >>> 0;
  const random = () => {
    state += 0x6D2B79F5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const objects = [];
  let x = 480;
  let index = 0;
  while (x < length - 240) {
    const roll = random();
    if (roll < 0.72 * density) {
      objects.push(makeObject('spike', x, 15, { rotation: random() > 0.82 ? 180 : 0 }));
    } else if (roll < 0.86 * density) {
      objects.push(makeObject('block', x, 45 + Math.floor(random() * 3) * 30));
    } else if (roll < 0.94 * density) {
      objects.push(makeObject('jumpPad', x, 15));
    } else {
      objects.push(makeObject('coin', x, 75 + Math.floor(random() * 3) * 30));
    }
    if (index % 4 === 2 && random() > 0.45) {
      objects.push(makeObject('jumpOrb', x + 90, 90));
    }
    if (index % 7 === 5 && random() > 0.6) {
      objects.push(makeObject('gravityPortal', x + 120, 45));
    }
    x += 240 + Math.floor(random() * 3) * 60;
    index += 1;
  }

  return createLevel({
    name: options.name || `Generated ${seed}`,
    description: `Procedural level · seed ${seed}`,
    length,
    objects,
    theme: options.theme || 'synthwave',
    speed: options.speed || 1,
    bpm: options.bpm || 140,
  });
}

export function createStarterLevel() {
  const objects = [];
  const spikes = [600, 960, 1320, 1680, 2040];
  spikes.forEach((x, index) => {
    objects.push(makeObject('spike', x, 15));
    if (index % 2 === 0) objects.push(makeObject('coin', x, 90));
  });
  objects.push(makeObject('jumpPad', 780, JUMP_PAD_GROUND_Y));
  objects.push(makeObject('jumpOrb', 1500, 90));
  objects.push(makeObject('block', 1140, 75));
  objects.push(makeObject('block', 1170, 75));
  objects.push(makeObject('gravityPortal', 1860, 45));
  objects.push(makeObject('cubePortal', 2220, 45));
  return createLevel({
    name: 'Neon Rush',
    description: 'A friendly first level. Tap, jump, and find the rhythm.',
    length: 2400,
    start: { x: 60, y: 15 },
    objects,
    theme: 'synthwave',
    bpm: 140,
  });
}

export function createBlankLevel() {
  return createLevel({
    name: 'My level',
    description: 'Blank canvas',
    length: 1800,
    objects: [],
  });
}

export function normalizeLevel(input) {
  if (!input || typeof input !== 'object') throw new Error('Level must be an object.');
  const source = input.level && typeof input.level === 'object' ? input.level : input;
  const theme = THEMES[source.theme] ? source.theme : 'synthwave';
  const objects = Array.isArray(source.objects) ? source.objects : [];
  if (objects.length > 5000) throw new Error('Too many objects (maximum is 5000).');
  const normalizedObjects = objects.map((object, index) => {
    if (!object || !OBJECT_TYPES[object.type]) {
      throw new Error(`Unknown object type at position ${index + 1}.`);
    }
    const x = Number(object.x);
    const y = Number(object.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      throw new Error(`Invalid coordinates at position ${index + 1}.`);
    }
    return {
      ...makeObject(object.type, x, y),
      ...object,
      id: String(object.id || uid(object.type)),
      x,
      y,
      rotation: Number.isFinite(Number(object.rotation)) ? Number(object.rotation) : 0,
      layer: Number.isFinite(Number(object.layer)) ? Number(object.layer) : 1,
    };
  });
  const length = Number(source.length);
  if (!Number.isFinite(length) || length < 300 || length > 20000) {
    throw new Error('Level length must be between 300 and 20000.');
  }
  return createLevel({
    ...source,
    id: String(source.id || uid('level')),
    name: String(source.name || 'Untitled level').slice(0, 80),
    author: String(source.author || 'GD Forge').slice(0, 80),
    description: String(source.description || '').slice(0, 500),
    theme,
    length,
    speed: Math.max(0.5, Math.min(3, Number(source.speed) || 1)),
    bpm: Math.max(60, Math.min(240, Number(source.bpm) || 140)),
    colors: { ...THEMES[theme], ...(source.colors || {}) },
    start: source.start,
    objects: normalizedObjects,
    auto: source.auto,
    music: source.music,
    cinematic: source.cinematic,
  });
}

export function validateLevel(level) {
  const errors = [];
  const warnings = [];
  try {
    normalizeLevel(level);
  } catch (error) {
    errors.push(error.message);
  }
  if (!String(level?.name || '').trim()) errors.push('Give the level a name.');
  if (!Array.isArray(level?.objects) || level.objects.length === 0) {
    warnings.push('The level is empty. Add objects before exporting.');
  }
  const coins = level?.objects?.filter(object => object.type === 'coin').length || 0;
  if (coins > 3) warnings.push('Geometry Dash user levels normally use up to 3 user coins.');
  return { errors, warnings, valid: errors.length === 0 };
}

function colorEntry(hex, channel, blending = 0) {
  const { r, g, b } = hexToRgb(hex);
  // This is the compact color-channel representation used by GD 2.x level strings.
  return `1_${r}_2_${g}_3_${b}_11_255_12_255_13_255_4_-1_5_${blending}_6_${channel}_7_1_15_1_18_0_8_1`;
}

function number(value) {
  return Number.isFinite(Number(value)) ? String(Number(value)) : '0';
}

/** Convert the readable editor document to Geometry Dash's inner level string. */
export function levelToRawString(level, options = {}) {
  const colors = level.colors || DEFAULT_COLORS;
  const colorString = [
    colorEntry(colors.background, 1000),
    colorEntry(colors.ground, 1001),
    colorEntry(colors.cyan || '#ffffff', 1002),
    colorEntry(colors.primary, 1005),
    colorEntry(colors.secondary, 1006),
    colorEntry(colors.gold || colors.primary, 1004),
  ].join('|');
  const speedValues = { 0.5: 1, 1: 0, 2: 2, 3: 3 };
  const speed = speedValues[level.speed] ?? 0;
  const header = [
    `kS38,${colorString}`,
    'kA13,0', 'kA15,0', 'kA16,0', 'kA14,', 'kA6,0', 'kA7,0',
    'kA25,0', 'kA17,0', 'kA18,0', 'kS39,0', 'kA2,0', 'kA3,0', 'kA8,0',
    `kA4,${speed}`, 'kA9,0', 'kA10,0', 'kA11,0', 'kA20,0', 'kA22,0',
    // Documented compatibility defaults used by native 2.2-era samples.
    // In particular kA40 enables the 2.2 gameplay changes for Swing and
    // other newer portals instead of silently selecting legacy behavior.
    'kA27,1', 'kA29,0', 'kA31,1', 'kA32,1', 'kA33,1', 'kA34,1',
    'kA36,0', 'kA37,1', 'kA38,1', 'kA39,1', 'kA40,1', 'kA41,1',
    'kA42,1', 'kA43,0', 'kA45,1',
  ].join(',');
  const objects = [...level.objects]
    .sort((a, b) => a.x - b.x)
    .map(object => {
      const definition = OBJECT_TYPES[object.type] || OBJECT_TYPES.block;
      const mainChannel = object.color === 'secondary' ? 1006 : object.color === 'gold' ? 1004 : object.color === 'cyan' ? 1002 : 1005;
      const layer = Number.isFinite(Number(object.layer)) ? Number(object.layer) : 1;
      const properties = [
        `1,${definition.gdId}`,
        `2,${number(object.x)}`,
        `3,${number(object.y)}`,
      ];
      if (Number(object.rotation)) properties.push(`6,${number(object.rotation)}`);
      if (layer !== 1) properties.push(`20,${number(layer)}`);
      if (object.color) properties.push(`21,${mainChannel}`);
      if (Number.isFinite(Number(object.zLayer))) properties.push(`24,${number(object.zLayer)}`);
      // Key 12 is for secret coins, not user coins (ID 1329). Animation
      // speed 107 is valid for the animated user-coin object.
      if (object.type === 'coin') properties.push('107,1', '36,1');
      else if (object.type === 'jumpOrb') properties.push('11,1', '36,1');
      else if (object.type === 'jumpPad' || isPortalType(object.type)) properties.push('36,1');
      return properties.join(',');
    });

  // A level-start header is not a Start Position object. GD needs a separate
  // ID 31 record with kA9=1; real .gdlvl samples use the same gameplay keys.
  if (options.includeStartPosition !== false) {
    const start = level.start || {};
    const startProperties = [
      `1,${START_POSITION_ID}`,
      `2,${number(start.x ?? 60)}`,
      `3,${number(start.y ?? 15)}`,
      '36,1',
      `kA2,${number(start.gamemode ?? 0)}`,
      `kA3,${number(start.mini ? 1 : 0)}`,
      `kA8,${number(start.dual ? 1 : 0)}`,
      `kA4,${speed}`,
      'kA9,1',
      'kA21,0',
      `kA11,${number(start.flippedGravity ? 1 : 0)}`,
      'kA22,0',
    ];
    objects.unshift(startProperties.join(','));
  }
  if (options.includeEndTrigger) {
    // 460/461 suppress end effects/SFX; 487 is the instant end-trigger flag
    // used by game-exported 2.2 samples.
    objects.push(`1,${END_TRIGGER_ID},2,${number(level.length)},3,15,36,1,460,1,461,1,487,1`);
  }
  return `${header};${objects.length ? `${objects.join(';')};` : ''}`;
}

export function exportedObjectCount(level, options = {}) {
  const objectCount = Array.isArray(level.objects) ? level.objects.length : 0;
  return objectCount
    + (options.includeStartPosition === false ? 0 : 1)
    + (options.includeEndTrigger ? 1 : 0);
}

/**
 * Export the editable objects as a small SPWN program. SPWN uses the same
 * raw object coordinates as the inner GD object string. This is deliberately
 * limited to plain objects; complex triggers should be authored in SPWN itself.
 */
export function levelToSpwn(level) {
  const lines = [
    '// Generated by GD Forge. Back up your Geometry Dash save first.',
    '// Adds objects to an existing GD level; prepare its start, floor and end in GD first.',
    '// Compile with: spwn build level.spwn --console-output',
    'extract obj_props',
    '',
  ];
  [...level.objects].sort((a, b) => a.x - b.x).forEach((object, index) => {
    const definition = OBJECT_TYPES[object.type] || OBJECT_TYPES.block;
    lines.push(`// ${index + 1}. ${definition.label}`);
    lines.push('$.add(obj {');
    lines.push(`  OBJ_ID: ${definition.gdId},`);
    lines.push(`  X: ${number(object.x)},`);
    lines.push(`  Y: ${number(object.y)},`);
    if (object.rotation) lines.push(`  ROTATION: ${number(object.rotation)},`);
    lines.push('})');
    lines.push('');
  });
  return lines.join('\n');
}

export function bytesToBase64(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunk) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunk));
  }
  return btoa(binary);
}

export function bytesToUrlSafeBase64(bytes) {
  return bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_');
}

export function base64ToBytes(value) {
  const normalized = String(value || '').replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - normalized.length % 4) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, character => character.charCodeAt(0));
}

async function transformBytes(bytes, format, compress) {
  const Transform = compress ? CompressionStream : DecompressionStream;
  if (typeof Transform !== 'function') throw new Error('This browser does not support compression streams.');
  const stream = new Transform(format);
  const writer = stream.writable.getWriter();
  const reader = stream.readable.getReader();
  const writing = writer.write(bytes).then(() => writer.close());
  const chunks = [];
  let length = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      length += value.length;
    }
  }
  await writing;
  const result = new Uint8Array(length);
  let offset = 0;
  chunks.forEach(chunk => {
    result.set(chunk, offset);
    offset += chunk.length;
  });
  return result;
}

export async function encodeLevelString(raw) {
  const compressed = await transformBytes(new TextEncoder().encode(raw), 'gzip', true);
  return bytesToUrlSafeBase64(compressed);
}

export async function decodeLevelString(encoded) {
  const bytes = base64ToBytes(encoded);
  const decompressed = await transformBytes(bytes, 'gzip', false);
  return new TextDecoder().decode(decompressed);
}

function escapeXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/** Build the XML plist container understood by GDShare/GMD-API and native GD. */
export function buildGmdText(level, encodedLevelString, options = {}) {
  const description = bytesToBase64(new TextEncoder().encode(level.description || ''));
  const rows = [
    '<?xml version="1.0"?>',
    '<plist version="1.0" gjver="2.0">',
    '\t<dict>',
    '\t\t<k>kCEK</k><i>4</i>',
    `\t\t<k>k2</k><s>${escapeXml(level.name)}</s>`,
    `\t\t<k>k3</k><s>${description}</s>`,
    `\t\t<k>k4</k><s>${escapeXml(encodedLevelString)}</s>`,
    `\t\t<k>k5</k><s>${escapeXml(level.author || 'GD Forge')}</s>`,
    '\t\t<k>k101</k><s />',
    '\t\t<k>k13</k><t />',
    '\t\t<k>k16</k><i>1</i>',
    '\t\t<k>k17</k><i>22</i>',
    '\t\t<k>k21</k><i>2</i>',
    `\t\t<k>k23</k><i>${level.length >= 1800 ? 3 : level.length >= 900 ? 2 : 1}</i>`,
    `\t\t<k>k48</k><i>${exportedObjectCount(level, options)}</i>`,
    '\t\t<k>k50</k><i>51</i>',
    '\t\t<k>kI1</k><r>0</r>',
    '\t\t<k>kI2</k><r>0</r>',
    '\t\t<k>kI3</k><r>1</r>',
    '\t\t<k>kI6</k><d />',
    '\t</dict>',
    '</plist>',
    '',
  ];
  return rows.join('\n');
}

export async function exportGmd(level, options = {}) {
  const raw = levelToRawString(level, options);
  const encoded = await encodeLevelString(raw);
  return buildGmdText(level, encoded, options);
}

/**
 * Native GD 2.209+ level file: gzip the complete XML document, then encode it
 * with URL-safe Base64. This is deliberately separate from the .gmd community
 * wrapper; an actual import still needs to be checked in the target GD build.
 */
export async function exportGdlvl(level, options = {}) {
  const exportOptions = { includeEndTrigger: true, ...options };
  const gmdText = await exportGmd(level, exportOptions);
  const compressed = await transformBytes(new TextEncoder().encode(gmdText), 'gzip', true);
  return bytesToUrlSafeBase64(compressed);
}

/** Decode a .gdlvl payload back to its XML document for round-trip checks. */
export async function decodeGdlvl(payload) {
  const decompressed = await transformBytes(base64ToBytes(payload), 'gzip', false);
  return new TextDecoder().decode(decompressed);
}

/** A compact, shareable JSON payload for the browser preview link. */
export function encodeSharePayload(level) {
  const bytes = new TextEncoder().encode(JSON.stringify(level));
  return bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function decodeSharePayload(payload) {
  const normalized = String(payload || '').replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - normalized.length % 4) % 4);
  const bytes = base64ToBytes(padded);
  return normalizeLevel(JSON.parse(new TextDecoder().decode(bytes)));
}

export function fileSafeName(name) {
  return String(name || 'level')
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80) || 'level';
}
