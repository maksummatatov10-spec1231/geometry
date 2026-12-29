/**
 * Music metadata for the bundled Night Driving preview.
 *
 * The beat grid is intentionally kept as data, not hidden in the renderer.
 * This lets the generator, transport controls, and camera director use the
 * same clock. The source is CC0; see assets/music/CREDITS.md.
 */
export const NIGHT_DRIVING = Object.freeze({
  id: 'night-driving',
  title: 'Night Driving',
  artist: 'HoliznaCC0',
  src: 'assets/music/night-driving.mp3',
  duration: 131.352,
  bpm: 95,
  // The first strong beat of the main groove is at approximately 8.87 s.
  // Keeping the intro as a separate section makes the opening shot readable.
  beatOffset: 8.87,
  gameplayStart: 8.87,
  gameplayEnd: 110.55,
  sampleRate: 48000,
  channels: 2,
  license: 'CC0 1.0 Universal',
  licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
  artistUrl: 'https://freemusicarchive.org/music/holiznacc0/only-in-the-milky-way-part-3/night-driving',
  sourceUrl: 'https://github.com/cwilliams5/matrix-music-visualizer/blob/main/music/07-holiznacc0-night-driving.mp3',
  sha256: 'a0ca6a568ad101fac8a12d94679f10b4011e8c05941b5dd7fc13770fcfae598d',
});

export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function beatDuration(music = NIGHT_DRIVING) {
  return 60 / (Number(music?.bpm) || 95);
}

/** Return a continuous beat number and its position inside the current beat. */
export function getBeat(time, music = NIGHT_DRIVING) {
  const seconds = Math.max(0, Number(time) || 0);
  const beat = (seconds - (Number(music?.beatOffset) || 0)) / beatDuration(music);
  const index = Math.floor(beat);
  return {
    beat,
    index,
    phase: beat - index,
    interval: beatDuration(music),
  };
}

export function formatTime(value) {
  const seconds = Math.max(0, Number.isFinite(Number(value)) ? Number(value) : 0);
  const minutes = Math.floor(seconds / 60);
  const remainder = Math.floor(seconds % 60);
  return `${minutes}:${String(remainder).padStart(2, '0')}`;
}

/** Scale a source-track timeline for a user-supplied track of a new duration. */
export function timelineScale(duration, music = NIGHT_DRIVING) {
  const nextDuration = Number(duration);
  if (!Number.isFinite(nextDuration) || nextDuration <= 0) return 1;
  return nextDuration / (Number(music?.duration) || nextDuration);
}
