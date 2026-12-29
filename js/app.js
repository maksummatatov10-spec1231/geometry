import {
  GRID, OBJECT_TYPES, THEMES, JUMP_PAD_GROUND_Y, isPortalType, clone, createStarterLevel, createBlankLevel,
  generateLevel, normalizeLevel, validateLevel, levelToRawString, levelToSpwn, exportGmd, exportGdlvl,
  encodeSharePayload, decodeSharePayload, fileSafeName, makeObject, safeColor, uid,
} from './levels.js';
import { GameEngine } from './game.js';
import { generateNightDrivingLevel, NIGHT_DRIVE_DEFAULT_LENGTH, NIGHT_DRIVE_MIN_LENGTH, NIGHT_DRIVE_MAX_LENGTH } from './night-drive.js';
import { NIGHT_DRIVING, formatTime } from './music.js';

const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const STORAGE_KEY = 'gd-forge:level:v1';
const svg = $('#editor-canvas');
const inspector = $('#inspector-content');
const SVG_WIDTH = 1200;
const SVG_HEIGHT = 600;
const SVG_GROUND = 475;

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
}

function loadInitialLevel() {
  try {
    const hash = window.location.hash.match(/^#level=(.+)$/);
    if (hash) return decodeSharePayload(hash[1]);
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) return normalizeLevel(JSON.parse(saved));
  } catch (error) {
    console.warn('Could not restore the previous level:', error);
  }
  return createStarterLevel();
}

let level = loadInitialLevel();
let autoLevel = null;
let autoScene = null;
let autoSceneLoading = null;
let autoModalOpen = false;
let autoPlaying = false;
let autoMusicUrl = null;
let autoLastTransportUpdate = 0;
let selectedType = 'select';
let selectedId = null;
let zoom = 1;
let cameraX = 0;
let showGrid = true;
let history = [JSON.stringify(level)];
let historyIndex = 0;
let dragState = null;
let panState = null;
let currentCodeTab = 'json';
let currentCodeText = '';
let toastTimer = null;

function snapshot() {
  return JSON.stringify(level);
}

function saveLevel() {
  try {
    localStorage.setItem(STORAGE_KEY, snapshot());
    $('#save-state-text').textContent = 'Saved locally';
  } catch (_) {
    $('#save-state-text').textContent = 'Local save unavailable';
  }
}

function recordHistory() {
  const next = snapshot();
  if (history[historyIndex] === next) {
    saveLevel();
    renderAll();
    return;
  }
  history = history.slice(0, historyIndex + 1);
  history.push(next);
  if (history.length > 60) history.shift();
  historyIndex = history.length - 1;
  saveLevel();
  renderAll();
}

function resetHistory() {
  history = [snapshot()];
  historyIndex = 0;
  saveLevel();
  renderAll();
}

function restoreHistory(index) {
  if (index < 0 || index >= history.length) return;
  historyIndex = index;
  level = normalizeLevel(JSON.parse(history[historyIndex]));
  if (!level.objects.some(object => object.id === selectedId)) selectedId = null;
  saveLevel();
  renderAll();
}

function showToast(message, isError = false) {
  const toast = $('#toast');
  clearTimeout(toastTimer);
  toast.textContent = message;
  toast.style.borderColor = isError ? '#793d4b' : '#536b3b';
  toast.style.background = isError ? '#2b1822' : '#1b281b';
  toast.style.color = isError ? '#ff9aaa' : 'var(--accent)';
  toast.hidden = false;
  toastTimer = setTimeout(() => { toast.hidden = true; }, 3600);
}

function openModal(id) {
  $$('.modal-backdrop').forEach(modal => {
    if (modal.id === id) return;
    if (!modal.hidden) closeModal(modal.id);
    else modal.hidden = true;
  });
  const modal = document.getElementById(id);
  if (modal) modal.hidden = false;
}

function closeModal(id) {
  const modal = document.getElementById(id);
  if (modal) modal.hidden = true;
  if (id === 'play-modal') game.stop();
  if (id === 'auto-modal') {
    autoModalOpen = false;
    autoPlaying = false;
    autoScene?.setPlaying(false);
    autoScene?.setActive(false);
    updateAutoPlaybackUI(false);
  }
}

function downloadFile(content, filename, type = 'text/plain;charset=utf-8') {
  const blob = content instanceof Blob ? content : new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function updateAutoStats() {
  if (!autoLevel) return;
  const music = autoLevel.music || NIGHT_DRIVING;
  $('#auto-stats').textContent = `${autoLevel.objects.length} objects · ${autoLevel.cinematic?.sections.length || 0} scenes · seed ${autoLevel.auto?.seed || 42}`;
  $('#auto-track-title').textContent = music.title;
  $('#auto-track-artist').textContent = music.artist;
  $('#auto-track-meta').textContent = `${music.bpm} BPM · ${formatTime(music.duration)} · ${music.license}`;
  $('#auto-progress').style.width = '0%';
  $('#auto-current-time').textContent = '0:00';
  $('#auto-total-time').textContent = formatTime(music.duration);
  $('#auto-timeline').max = String(music.duration);
  $('#auto-timeline').value = '0';
}

function clearAutoMusic() {
  if (autoMusicUrl) URL.revokeObjectURL(autoMusicUrl.url);
  autoMusicUrl = null;
}

function regenerateAutoLevel({ applyToEditor = false } = {}) {
  autoScene?.setPlaying(false);
  clearAutoMusic();
  const seed = Number($('#auto-seed').value) || 42;
  const length = Number($('#auto-length').value) || NIGHT_DRIVE_DEFAULT_LENGTH;
  autoLevel = generateNightDrivingLevel({ seed, length, music: NIGHT_DRIVING });
  if (applyToEditor) {
    level = autoLevel;
    selectedId = null;
    cameraX = 0;
    resetHistory();
  }
  updateAutoStats();
  autoScene?.setLevel(autoLevel);
  return autoLevel;
}

function updateAutoTransport(time, duration, force = false) {
  const now = performance.now();
  if (!force && now - autoLastTransportUpdate < 90) return;
  autoLastTransportUpdate = now;
  const total = Number.isFinite(duration) && duration > 0 ? duration : autoLevel?.music?.duration || NIGHT_DRIVING.duration;
  $('#auto-current-time').textContent = formatTime(time);
  $('#auto-total-time').textContent = formatTime(total);
  if (document.activeElement !== $('#auto-timeline')) $('#auto-timeline').value = String(Math.min(time, total));
  $('#auto-timeline').max = String(total);
}

function updateAutoPlaybackUI(playing) {
  autoPlaying = Boolean(playing);
  $('#auto-play').innerHTML = `<svg><use href="#i-${autoPlaying ? 'pause' : 'play'}"/></svg>${autoPlaying ? 'Pause' : 'Play cinematic'}`;
  $('#auto-play').classList.toggle('active', autoPlaying);
  $('#auto-start-overlay').classList.toggle('hidden', autoPlaying);
  $('#auto-play-state').textContent = autoPlaying ? 'PLAYING · SOUND ON' : 'READY · SOUND ON';
}

async function ensureAutoScene() {
  if (autoScene) return autoScene;
  if (autoSceneLoading) return autoSceneLoading;
  autoSceneLoading = (async () => {
    const { AutoLevelScene } = await import('./scene3d.js');
    const scene = new AutoLevelScene($('#auto-canvas'), autoLevel, {
      onProgress: progress => { $('#auto-progress').style.width = `${Math.round(progress * 100)}%`; },
      onTime: (time, duration) => updateAutoTransport(time, duration),
      onDuration: duration => {
        $('#auto-total-time').textContent = formatTime(duration);
        $('#auto-timeline').max = String(duration);
      },
      onState: state => updateAutoPlaybackUI(state.playing),
      onShot: (label, section) => {
        $('#auto-shot-label').textContent = section ? `${label} / ${section}` : label;
      },
      onMode: mode => { $('#auto-mode-label').textContent = mode.toUpperCase(); },
      onMusic: music => {
        $('#auto-track-title').textContent = music.title || 'Your music';
        $('#auto-track-artist').textContent = music.artist || 'Local preview';
        $('#auto-track-meta').textContent = 'USER TRACK · BROWSER PREVIEW ONLY';
      },
      onError: error => showToast(error.message, true),
      onFallback: error => {
        $('#auto-fallback').hidden = false;
        $('#auto-fallback').textContent = `3D preview unavailable: ${error.message}. Music and AUTO transport still work.`;
      },
    });
    await scene.init();
    autoScene = scene;
    autoScene.setShowHitboxes($('#auto-hitboxes').classList.contains('active'));
    autoScene.setCameraMode($('#auto-camera').dataset.mode || 'cinematic');
    if (scene.webglError) scene.setActive(true);
    updateAutoTransport(scene.time, scene.getDuration(), true);
    return autoScene;
  })().finally(() => { autoSceneLoading = null; });
  return autoSceneLoading;
}

async function openAutoModal() {
  autoModalOpen = true;
  regenerateAutoLevel();
  openModal('auto-modal');
  $('#auto-fallback').hidden = true;
  $('#auto-start-overlay').classList.remove('hidden');
  updateAutoPlaybackUI(false);
  try {
    const scene = await ensureAutoScene();
    if (!autoModalOpen) {
      scene.setActive(false);
      return;
    }
    if (scene.level !== autoLevel) scene.setLevel(autoLevel);
    if (scene.webglError) {
      $('#auto-fallback').hidden = false;
      $('#auto-fallback').textContent = `3D preview unavailable: ${scene.webglError.message}. Music and AUTO transport still work.`;
    }
    scene.setActive(true);
    scene.setPlaying(false);
    updateAutoPlaybackUI(false);
  } catch (error) {
    console.warn('Could not initialize the 3D scene:', error);
    $('#auto-fallback').hidden = false;
    $('#auto-fallback').textContent = `3D preview unavailable: ${error.message}. You can still export JSON and GDLVL.`;
    showToast('3D preview unavailable — export is still available', true);
  }
}

async function toggleAutoPlayback() {
  try {
    const scene = await ensureAutoScene();
    const nextPlaying = !autoPlaying;
    scene.setPlaying(nextPlaying);
    updateAutoPlaybackUI(nextPlaying);
  } catch (error) {
    showToast(`3D preview unavailable: ${error.message}`, true);
  }
}

function restartAutoPlayback() {
  if (!autoScene) return;
  autoScene.restart();
  updateAutoTransport(0, autoScene.getDuration(), true);
  updateAutoPlaybackUI(autoScene.playing);
}

function cycleAutoCamera() {
  if (!autoScene) return;
  const modes = ['cinematic', 'follow', 'overview'];
  const current = $('#auto-camera').dataset.mode || 'cinematic';
  const next = modes[(modes.indexOf(current) + 1) % modes.length] || 'cinematic';
  $('#auto-camera').dataset.mode = next;
  $('#auto-camera').textContent = next === 'cinematic' ? 'Follow camera' : next === 'follow' ? 'Overview' : 'Cinematic camera';
  autoScene.setCameraMode(next);
}

async function useAutoMusic(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  let nextUrl = null;
  try {
    nextUrl = URL.createObjectURL(file);
    const scene = await ensureAutoScene();
    scene.setPlaying(false);
    if (autoMusicUrl) URL.revokeObjectURL(autoMusicUrl.url);
    autoMusicUrl = { url: nextUrl, src: nextUrl, title: file.name.replace(/\.[^.]+$/, ''), artist: 'Your music', custom: true };
    nextUrl = null;
    scene.setMusicSource(autoMusicUrl);
    updateAutoPlaybackUI(false);
    showToast('Your track is loaded for this browser preview');
  } catch (error) {
    if (nextUrl) URL.revokeObjectURL(nextUrl);
    showToast(`Could not load music: ${error.message}`, true);
  }
  event.target.value = '';
}

async function exportAutoLevel() {
  if (!autoLevel) regenerateAutoLevel();
  try {
    const content = await exportGdlvl(autoLevel);
    downloadFile(content, `${fileSafeName(autoLevel.name)}.gdlvl`, 'text/plain;charset=utf-8');
    showToast('.gdlvl downloaded — preview music is not embedded; GD import is not verified');
  } catch (error) {
    showToast(`Could not build .gdlvl: ${error.message}`, true);
  }
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    showToast('Скопировано');
  } catch (_) {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const copied = document.execCommand('copy');
    textarea.remove();
    showToast(copied ? 'Скопировано' : 'Не удалось скопировать', !copied);
  }
}

function currentScale() {
  return 0.75 * zoom;
}

function maxCamera() {
  return Math.max(0, level.length - SVG_WIDTH / currentScale() + 240);
}

function worldToSvg(x, y) {
  const scale = currentScale();
  return [60 + (x - cameraX) * scale, SVG_GROUND - y * scale];
}

function objectColor(object) {
  const key = object.color || OBJECT_TYPES[object.type]?.color || 'primary';
  return safeColor(level.colors[key] || level.colors.primary, '#ffffff');
}

function sawPath(cx, cy, radius) {
  const points = [];
  for (let i = 0; i < 24; i += 1) {
    const angle = (i / 24) * Math.PI * 2;
    const r = i % 2 === 0 ? radius : radius * 0.76;
    points.push(`${(cx + Math.cos(angle) * r).toFixed(2)},${(cy + Math.sin(angle) * r).toFixed(2)}`);
  }
  return points.join(' ');
}

function editorObjectMarkup(object) {
  const [x, y] = worldToSvg(object.x, object.y);
  const scale = currentScale();
  const size = 30 * scale;
  const color = objectColor(object);
  const selected = object.id === selectedId;
  const rotation = Number(object.rotation) || 0;
  const label = OBJECT_TYPES[object.type]?.label || object.type;
  let shape = '';
  if (object.type === 'block') {
    shape = `<rect x="${x - size / 2}" y="${y - size / 2}" width="${size}" height="${size}" rx="${2 * scale}" fill="${color}" stroke="rgba(255,255,255,.35)" stroke-width="1"/>`;
  } else if (object.type === 'spike') {
    shape = `<polygon points="${x - size / 2},${y + size / 2} ${x},${y - size / 2} ${x + size / 2},${y + size / 2}" fill="${color}"/>`;
  } else if (object.type === 'saw' || object.type.startsWith('saw')) {
    shape = `<polygon points="${sawPath(x, y, size * 0.65)}" fill="${color}"/><circle cx="${x}" cy="${y}" r="${size * 0.2}" fill="#101522"/>`;
  } else if (object.type === 'jumpPad') {
    shape = `<rect x="${x - size / 2}" y="${y + size * 0.12}" width="${size}" height="${size * 0.35}" rx="${2 * scale}" fill="${color}"/><polygon points="${x - size * 0.32},${y + size * 0.08} ${x},${y - size * 0.38} ${x + size * 0.32},${y + size * 0.08}" fill="${color}"/>`;
  } else if (object.type === 'jumpOrb') {
    shape = `<circle cx="${x}" cy="${y}" r="${size * 0.43}" fill="none" stroke="${color}" stroke-width="${3 * scale}"/><circle cx="${x}" cy="${y}" r="${size * 0.16}" fill="${color}"/>`;
  } else if (isPortalType(object.type)) {
    const portalLabel = escapeHtml(OBJECT_TYPES[object.type]?.short?.slice(0, 2) || 'P');
    shape = `<rect x="${x - size * 0.42}" y="${y - size * 0.55}" width="${size * 0.84}" height="${size * 1.1}" rx="${size * 0.18}" fill="none" stroke="${color}" stroke-width="${2 * scale}"/><text x="${x}" y="${y + 4 * scale}" text-anchor="middle" fill="${color}" font-size="${11 * scale}" font-weight="700">${portalLabel}</text>`;
  } else if (object.type === 'coin') {
    shape = `<circle cx="${x}" cy="${y}" r="${size * 0.38}" fill="${color}"/><text x="${x}" y="${y + 4 * scale}" text-anchor="middle" fill="#6b4b00" font-size="${13 * scale}" font-weight="900">C</text>`;
  }
  const boxSize = object.type === 'saw' ? size * 0.8 : size * 0.65;
  return `<g class="editor-object${selected ? ' selected' : ''}" data-object-id="${escapeHtml(object.id)}" transform="rotate(${-rotation} ${x} ${y})"><title>${escapeHtml(label)} · X ${object.x} · Y ${object.y}</title><rect class="selection-box" x="${x - boxSize}" y="${y - boxSize}" width="${boxSize * 2}" height="${boxSize * 2}" rx="4"/>${shape}</g>`;
}

function renderEditor() {
  cameraX = Math.max(-80, Math.min(cameraX, maxCamera()));
  const scale = currentScale();
  const visibleWidth = SVG_WIDTH / scale;
  const parts = [
    `<rect x="0" y="0" width="${SVG_WIDTH}" height="${SVG_HEIGHT}" fill="#101522" data-editor-background="true"/>`,
  ];
  if (showGrid) {
    const firstX = Math.floor((cameraX - 100) / GRID) * GRID;
    for (let x = firstX; x < cameraX + visibleWidth + 100; x += GRID) {
      const [sx] = worldToSvg(x, 0);
      const major = Math.round(x / GRID) % 4 === 0;
      parts.push(`<line class="editor-grid-line${major ? ' major' : ''}" x1="${sx}" y1="0" x2="${sx}" y2="${SVG_GROUND}"/>`);
    }
    for (let y = 0; y <= 240; y += GRID) {
      const [, sy] = worldToSvg(0, y);
      const major = y % 120 === 0;
      parts.push(`<line class="editor-grid-line${major ? ' major' : ''}" x1="0" y1="${sy}" x2="${SVG_WIDTH}" y2="${sy}"/>`);
    }
  }
  parts.push(`<rect class="editor-ground" x="0" y="${SVG_GROUND}" width="${SVG_WIDTH}" height="${SVG_HEIGHT - SVG_GROUND}" data-editor-background="true"/>`);
  parts.push(`<line class="editor-ground-line" x1="0" y1="${SVG_GROUND}" x2="${SVG_WIDTH}" y2="${SVG_GROUND}"/>`);

  const [startX] = worldToSvg(level.start?.x || 0, 0);
  parts.push(`<g class="editor-marker"><line x1="${startX}" y1="90" x2="${startX}" y2="${SVG_GROUND}" stroke="#c8f56a" stroke-width="2" stroke-dasharray="5 5"/><text class="marker-label" x="${startX + 8}" y="82" fill="#c8f56a">START</text></g>`);
  const [finishX] = worldToSvg(level.length, 0);
  if (finishX > -100 && finishX < SVG_WIDTH + 100) {
    parts.push(`<g class="editor-marker"><line x1="${finishX}" y1="90" x2="${finishX}" y2="${SVG_GROUND}" stroke="#ff5ca8" stroke-width="3"/><text class="marker-label" x="${finishX - 42}" y="82" fill="#ff5ca8">FINISH</text></g>`);
  }

  const visibleObjects = [...level.objects]
    .sort((a, b) => a.x - b.x)
    .filter(object => {
      const [x] = worldToSvg(object.x, object.y);
      return x > -80 && x < SVG_WIDTH + 80;
    });
  visibleObjects.forEach(object => parts.push(editorObjectMarkup(object)));
  svg.innerHTML = parts.join('');
  $('#canvas-empty-hint').hidden = level.objects.length > 0 || selectedType !== 'select';
  $('#editor-mode-text').textContent = selectedType === 'select' ? 'Выбор объектов' : `Постановка: ${OBJECT_TYPES[selectedType]?.label || selectedType}`;
  $('#zoom-value').textContent = `${Math.round(zoom * 100)}%`;
  $('#canvas-position').textContent = selectedId
    ? (() => { const object = level.objects.find(item => item.id === selectedId); return object ? `X ${String(object.x).padStart(3, '0')} · Y ${String(object.y).padStart(3, '0')}` : ''; })()
    : 'X 000 · Y 015';
  const range = $('#camera-range');
  range.max = String(Math.max(1, maxCamera()));
  range.value = String(Math.max(0, cameraX));
  range.disabled = maxCamera() <= 0;
  $('#grid-button').classList.toggle('active', showGrid);
}

function field(label, fieldName, value, options = {}) {
  const { type = 'text', min, max, step, suffix = '' } = options;
  return `<label class="field"><span>${escapeHtml(label)}${suffix}</span><input type="${type}" data-level-field="${fieldName}" value="${escapeHtml(value)}" ${min !== undefined ? `min="${min}"` : ''} ${max !== undefined ? `max="${max}"` : ''} ${step !== undefined ? `step="${step}"` : ''}></label>`;
}

function objectField(label, fieldName, value, options = {}) {
  const { type = 'number', min, max, step = 1 } = options;
  return `<label class="field"><span>${escapeHtml(label)}</span><input type="${type}" data-object-field="${fieldName}" value="${escapeHtml(value)}" ${min !== undefined ? `min="${min}"` : ''} ${max !== undefined ? `max="${max}"` : ''} step="${step}"></label>`;
}

function renderInspector() {
  const object = level.objects.find(item => item.id === selectedId);
  if (object) {
    const definition = OBJECT_TYPES[object.type];
    const colorOptions = ['primary', 'secondary', 'cyan', 'gold'];
    inspector.innerHTML = `
      <section class="inspector-section">
        <div class="selected-object-heading"><span class="object-icon ${object.type === 'spike' ? 'spike-icon' : object.type === 'block' ? 'block-icon' : 'orb-icon'}"></span><div><b>${escapeHtml(definition.label)}</b><small>GD object ID ${definition.gdId}</small></div></div>
        <div class="section-title"><span>ТРАНСФОРМ</span><span>${escapeHtml(object.id.slice(0, 12))}</span></div>
        <div class="field-row">${objectField('X', 'x', object.x, { min: 0, max: level.length })}${objectField('Y', 'y', object.y, { min: 0, max: 500 })}</div>
        <label class="field range-field"><span>ПОВОРОТ <b class="range-value">${object.rotation || 0}°</b></span><input type="range" data-object-field="rotation" min="-180" max="180" step="15" value="${object.rotation || 0}"></label>
        <label class="field"><span>ЦВЕТОВОЙ КАНАЛ</span><select data-object-field="color">${colorOptions.map(color => `<option value="${color}" ${object.color === color ? 'selected' : ''}>${color.toUpperCase()}</option>`).join('')}</select></label>
        <div class="inspector-actions"><button class="button button-ghost" type="button" data-action="duplicate"><svg><use href="#i-copy"/></svg>Дублировать</button><button class="button danger-button" type="button" data-action="delete"><svg><use href="#i-trash"/></svg>Удалить</button></div>
      </section>
      <section class="inspector-section"><div class="section-title"><span>УРОВЕНЬ</span><button class="text-button" type="button" data-action="deselect">Назад</button></div><p class="inspector-empty">Нажми на пустую сетку, чтобы снять выделение и изменить настройки уровня.</p></section>`;
    return;
  }

  inspector.innerHTML = `
    <section class="inspector-section">
      <div class="section-title"><span>НАСТРОЙКИ УРОВНЯ</span><span>GD 2.x</span></div>
      ${field('Описание', 'description', level.description)}
      <div class="field-row">${field('Длина', 'length', level.length, { type: 'number', min: 300, max: 20000, step: 300 })}${field('Скорость', 'speed', level.speed, { type: 'number', min: 0.5, max: 3, step: 0.5 })}</div>
      ${field('BPM', 'bpm', level.bpm, { type: 'number', min: 60, max: 240, step: 1 })}
      <div class="field"><span>ТЕМА</span><div class="theme-swatches">${Object.entries(THEMES).map(([key, theme]) => `<button class="theme-swatch ${level.theme === key ? 'active' : ''}" type="button" data-theme="${key}" title="${theme.label}" aria-label="${theme.label}"></button>`).join('')}</div></div>
    </section>
    <section class="inspector-section">
      <div class="section-title"><span>ЦВЕТА</span><span>HEX</span></div>
      ${['background', 'ground', 'primary', 'secondary', 'cyan', 'gold'].map(key => `<label class="field color-field"><input type="color" data-level-color="${key}" value="${safeColor(level.colors[key], '#ffffff')}"><span>${key.toUpperCase()}</span></label>`).join('')}
    </section>
    <section class="inspector-section"><div class="section-title"><span>ПРОВЕРКА</span><span id="validation-status">${validateLevel(level).valid ? 'OK' : 'ERROR'}</span></div><p class="inspector-empty">${validateLevel(level).warnings[0] || 'Уровень готов к playtest. экспорт .gmd потребует GDShare.'}</p></section>`;
}

function renderStats() {
  const coins = level.objects.filter(object => object.type === 'coin').length;
  $('#object-count').textContent = level.objects.length;
  $('#coin-count').textContent = coins;
  $('#length-stat').textContent = level.length >= 1000 ? `${(level.length / 1000).toFixed(1)}k` : level.length;
  $('#bpm-stat').textContent = level.bpm;
  $('#timeline-length').textContent = level.length;
  $('#level-name').value = document.activeElement === $('#level-name') ? $('#level-name').value : level.name;
  $('#play-title').textContent = level.name;
  $('#undo-button').disabled = historyIndex <= 0;
  $('#redo-button').disabled = historyIndex >= history.length - 1;
}

function renderAll() {
  $('#palette-count').textContent = String(Object.keys(OBJECT_TYPES).length);
  $$('.object-button').forEach(button => button.classList.toggle('active', button.dataset.type === selectedType));
  $('.select-tool').classList.toggle('active', selectedType === 'select');
  renderEditor();
  renderInspector();
  renderStats();
}

function setSelectedType(type) {
  selectedType = type;
  selectedId = null;
  $$('.object-button').forEach(button => button.classList.toggle('active', button.dataset.type === type));
  $('.select-tool').classList.toggle('active', type === 'select');
  if (window.innerWidth <= 900) setMobilePanel('editor');
  renderAll();
}

function setMobilePanel(panel) {
  document.body.dataset.mobilePanel = panel;
  $$('.mobile-nav button').forEach(button => button.classList.toggle('active', button.dataset.mobilePanel === panel));
  if (panel === 'code') openCode();
}

function eventWorld(event) {
  const point = svg.createSVGPoint();
  point.x = event.clientX;
  point.y = event.clientY;
  const matrix = svg.getScreenCTM();
  if (!matrix) return { x: 0, y: 15 };
  const local = point.matrixTransform(matrix.inverse());
  return {
    x: (local.x - 60) / currentScale() + cameraX,
    y: (SVG_GROUND - local.y) / currentScale(),
  };
}

function snappedY(type, value, minimum = 15) {
  if (type === 'jumpPad') {
    return Math.max(JUMP_PAD_GROUND_Y, Math.round((value - JUMP_PAD_GROUND_Y) / 30) * 30 + JUMP_PAD_GROUND_Y);
  }
  return Math.max(minimum, Math.round(value / 15) * 15);
}

function addObjectAt(point) {
  if (selectedType === 'select' || !OBJECT_TYPES[selectedType]) return;
  const x = Math.max(0, Math.min(level.length, Math.round(point.x / 15) * 15));
  const y = Math.min(450, snappedY(selectedType, point.y));
  const object = makeObject(selectedType, x, y);
  level.objects.push(object);
  selectedId = object.id;
  recordHistory();
  showToast(`${OBJECT_TYPES[selectedType].label} добавлен`);
}

svg.addEventListener('pointerdown', event => {
  if (event.button !== undefined && event.button !== 0) return;
  const objectElement = event.target.closest?.('[data-object-id]');
  if (objectElement) {
    const object = level.objects.find(item => item.id === objectElement.dataset.objectId);
    if (!object) return;
    selectedId = object.id;
    selectedType = 'select';
    dragState = { id: object.id, moved: false, startX: event.clientX, startY: event.clientY };
    svg.setPointerCapture?.(event.pointerId);
    renderAll();
    event.preventDefault();
    return;
  }
  if (selectedType !== 'select') {
    addObjectAt(eventWorld(event));
    event.preventDefault();
    return;
  }
  panState = { startX: event.clientX, startCamera: cameraX, moved: false };
  svg.setPointerCapture?.(event.pointerId);
});

svg.addEventListener('pointermove', event => {
  if (dragState) {
    const object = level.objects.find(item => item.id === dragState.id);
    if (!object) return;
    const point = eventWorld(event);
    const x = Math.max(0, Math.min(level.length, Math.round(point.x / 15) * 15));
    const y = Math.min(450, snappedY(object.type, point.y, 0));
    if (x !== object.x || y !== object.y) {
      object.x = x;
      object.y = y;
      dragState.moved = true;
      renderEditor();
    }
  } else if (panState) {
    const dx = event.clientX - panState.startX;
    if (Math.abs(dx) > 3) panState.moved = true;
    const bounds = svg.getBoundingClientRect();
    cameraX = panState.startCamera - dx * (SVG_WIDTH / Math.max(1, bounds.width)) / currentScale();
    renderEditor();
  }
});

function finishPointer() {
  if (dragState?.moved) recordHistory();
  else if (dragState) renderInspector();
  if (panState && !panState.moved) {
    selectedId = null;
    renderAll();
  }
  dragState = null;
  panState = null;
}
svg.addEventListener('pointerup', finishPointer);
svg.addEventListener('pointercancel', finishPointer);

// Palette and basic editor controls.
$$('[data-type]').forEach(button => button.addEventListener('click', () => setSelectedType(button.dataset.type)));
$$('.mobile-nav button').forEach(button => button.addEventListener('click', () => setMobilePanel(button.dataset.mobilePanel)));
$('#grid-button').addEventListener('click', () => { showGrid = !showGrid; renderEditor(); });
$('#zoom-in').addEventListener('click', () => { zoom = Math.min(1.8, zoom + 0.15); renderEditor(); });
$('#zoom-out').addEventListener('click', () => { zoom = Math.max(0.6, zoom - 0.15); renderEditor(); });
$('#undo-button').addEventListener('click', () => restoreHistory(historyIndex - 1));
$('#redo-button').addEventListener('click', () => restoreHistory(historyIndex + 1));
$('#camera-range').addEventListener('input', event => { cameraX = Number(event.target.value); renderEditor(); });
$('#level-name').addEventListener('input', event => { level.name = event.target.value; saveLevel(); renderStats(); });
$('#level-name').addEventListener('change', recordHistory);

inspector.addEventListener('change', event => {
  const objectInput = event.target.dataset.objectField;
  const levelInput = event.target.dataset.levelField;
  const colorInput = event.target.dataset.levelColor;
  if (objectInput) {
    const object = level.objects.find(item => item.id === selectedId);
    if (!object) return;
    object[objectInput] = objectInput === 'color' ? event.target.value : Number(event.target.value) || 0;
    recordHistory();
  } else if (levelInput) {
    const value = ['description'].includes(levelInput) ? event.target.value : Number(event.target.value) || 0;
    level[levelInput] = levelInput === 'length' ? Math.max(300, Math.min(20000, value)) : value;
    recordHistory();
  } else if (colorInput) {
    level.colors[colorInput] = safeColor(event.target.value, level.colors[colorInput]);
    recordHistory();
  }
});

inspector.addEventListener('input', event => {
  if (event.target.dataset.objectField === 'rotation') {
    const object = level.objects.find(item => item.id === selectedId);
    if (!object) return;
    object.rotation = Number(event.target.value);
    const value = event.target.closest('.range-field')?.querySelector('.range-value');
    if (value) value.textContent = `${object.rotation}°`;
    renderEditor();
  }
  if (event.target.dataset.levelColor) {
    level.colors[event.target.dataset.levelColor] = safeColor(event.target.value, '#ffffff');
    renderEditor();
  }
});

inspector.addEventListener('click', event => {
  const themeButton = event.target.closest('[data-theme]');
  if (themeButton) {
    const theme = themeButton.dataset.theme;
    if (!THEMES[theme]) return;
    level.theme = theme;
    level.colors = { ...THEMES[theme] };
    recordHistory();
    return;
  }
  const action = event.target.closest('[data-action]')?.dataset.action;
  if (!action) return;
  const object = level.objects.find(item => item.id === selectedId);
  if (action === 'deselect') selectedId = null;
  if (action === 'delete' && object) {
    level.objects = level.objects.filter(item => item.id !== object.id);
    selectedId = null;
  }
  if (action === 'duplicate' && object) {
    const copy = { ...clone(object), id: uid(object.type), x: Math.min(level.length, object.x + GRID) };
    level.objects.push(copy);
    selectedId = copy.id;
  }
  recordHistory();
});

// Playtest.
const game = new GameEngine($('#game-canvas'), {
  onState: state => {
    $('#game-attempt').textContent = String(state.attempt).padStart(2, '0');
    $('#game-coins').textContent = `${state.coins} / 3`;
    $('#game-progress-fill').style.width = `${state.progress}%`;
    updateGameOverlay(state.status);
  },
});

function updateGameOverlay(status) {
  const overlay = $('#game-overlay');
  const action = $('#game-overlay-action');
  if (status === 'playing') {
    overlay.classList.add('hidden-overlay');
    return;
  }
  overlay.classList.remove('hidden-overlay');
  const content = {
    ready: ['READY?', 'Нажми, чтобы прыгнуть', 'Пробел, клик или касание экрана', 'Начать'],
    paused: ['PAUSED', 'Пауза', 'Продолжи, когда будешь готов', 'Продолжить'],
    dead: ['TRY AGAIN', 'Попытка провалена', 'Настрой уровень и попробуй ещё раз', 'Ещё раз'],
    won: ['LEVEL COMPLETE', 'Уровень пройден!', 'Preview пройден. Теперь проверь SPWN-экспорт в GD.', 'Играть заново'],
  }[status] || ['PLAYTEST', 'Готов?', 'Нажми, чтобы начать', 'Начать'];
  $('.overlay-kicker').textContent = content[0];
  $('#game-overlay-title').textContent = content[1];
  $('#game-overlay-text').textContent = content[2];
  action.innerHTML = `<svg><use href="#i-${status === 'paused' ? 'play' : status === 'ready' ? 'play' : 'restart'}"/></svg>${content[3]}`;
}

function openPlaytest() {
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  $('#play-title').textContent = level.name;
  openModal('play-modal');
  game.load(level);
  updateGameOverlay('ready');
}

$('#play-button').addEventListener('click', openPlaytest);
$('#close-play').addEventListener('click', () => closeModal('play-modal'));
$('#game-pause').addEventListener('click', () => game.pause());
$('#game-restart').addEventListener('click', () => game.restart());
$('#game-canvas').addEventListener('pointerdown', event => { event.preventDefault(); game.jump(); });
$('#game-overlay-action').addEventListener('click', () => {
  if (game.status === 'ready') game.start();
  else if (game.status === 'paused') game.pause();
  else game.restart();
});

// Code viewer and downloads.
async function updateCodePreview() {
  const content = $('#code-content');
  if (currentCodeTab === 'json') currentCodeText = JSON.stringify(level, null, 2);
  else if (currentCodeTab === 'raw') currentCodeText = levelToRawString(level);
  else if (currentCodeTab === 'spwn') currentCodeText = levelToSpwn(level);
  else {
    content.textContent = 'Собираем .gmd…';
    try { currentCodeText = await exportGmd(level); }
    catch (error) { currentCodeText = `Не удалось собрать GMD: ${error.message}`; }
  }
  content.textContent = currentCodeText;
}

function openCode(tab = currentCodeTab) {
  currentCodeTab = tab;
  $$('[data-code-tab]').forEach(button => button.classList.toggle('active', button.dataset.codeTab === tab));
  openModal('code-modal');
  updateCodePreview();
}

$('#code-button').addEventListener('click', () => openCode('json'));
$$('[data-code-tab]').forEach(button => button.addEventListener('click', () => {
  currentCodeTab = button.dataset.codeTab;
  $$('[data-code-tab]').forEach(item => item.classList.toggle('active', item === button));
  updateCodePreview();
}));
$('#copy-code').addEventListener('click', () => copyText(currentCodeText));
$('#download-code').addEventListener('click', async () => {
  if (currentCodeTab === 'gmd' && !currentCodeText) await updateCodePreview();
  const extension = currentCodeTab === 'json' ? 'json' : currentCodeTab === 'raw' ? 'txt' : currentCodeTab === 'spwn' ? 'spwn' : 'gmd';
  downloadFile(currentCodeText, `${fileSafeName(level.name)}.${extension}`);
  showToast(`Файл .${extension} скачан`);
});

$('#export-button').addEventListener('click', () => openModal('export-modal'));
$('#auto-button').addEventListener('click', openAutoModal);
$('#auto-generate').addEventListener('click', async () => {
  regenerateAutoLevel({ applyToEditor: true });
  showToast('Night Drive AUTO regenerated');
  try { await ensureAutoScene(); } catch (error) { showToast(`3D preview unavailable: ${error.message}`, true); }
});
$('#auto-play').addEventListener('click', toggleAutoPlayback);
$('#auto-restart').addEventListener('click', restartAutoPlayback);
$('#auto-timeline').addEventListener('input', event => {
  autoScene?.seek(Number(event.target.value));
  updateAutoTransport(Number(event.target.value), autoScene?.getDuration(), true);
});
$('#auto-camera').addEventListener('click', () => {
  if (!autoScene) {
    showToast('Open the 3D preview first', true);
    return;
  }
  cycleAutoCamera();
});
$('#auto-hitboxes').addEventListener('click', async () => {
  const button = $('#auto-hitboxes');
  const active = !button.classList.contains('active');
  button.classList.toggle('active', active);
  button.setAttribute('aria-pressed', String(active));
  try { (await ensureAutoScene()).setShowHitboxes(active); }
  catch (error) { showToast(`3D preview unavailable: ${error.message}`, true); }
});
$('#auto-music-button').addEventListener('click', () => $('#auto-music-file').click());
$('#auto-music-file').addEventListener('change', useAutoMusic);
$('#auto-mute').addEventListener('click', () => {
  const muted = !autoScene?.muted;
  autoScene?.setMuted(muted);
  $('#auto-mute').textContent = muted ? 'Unmute' : 'Mute';
  $('#auto-mute').setAttribute('aria-pressed', String(muted));
});
$('#auto-volume').addEventListener('input', event => autoScene?.setVolume(Number(event.target.value)));
$('#auto-export').addEventListener('click', exportAutoLevel);
$('#download-json').addEventListener('click', () => {
  downloadFile(JSON.stringify(level, null, 2), `${fileSafeName(level.name)}.json`, 'application/json');
  showToast('JSON исходник скачан');
});
$('#download-raw').addEventListener('click', () => {
  downloadFile(levelToRawString(level), `${fileSafeName(level.name)}.txt`);
  showToast('Raw level string скачан');
});
$('#download-spwn').addEventListener('click', () => {
  downloadFile(levelToSpwn(level), `${fileSafeName(level.name)}.spwn`);
  showToast('.spwn скачан — сначала проверь через --console-output');
});
$('#download-gdlvl').addEventListener('click', async () => {
  try {
    const content = await exportGdlvl(level);
    downloadFile(content, `${fileSafeName(level.name)}.gdlvl`, 'text/plain;charset=utf-8');
    showToast('.gdlvl скачан — формат для GD 2.209+, импорт в игре не проверен');
  } catch (error) {
    showToast(`Не удалось собрать .gdlvl: ${error.message}`, true);
  }
});
$('#download-gmd').addEventListener('click', async () => {
  try {
    const content = await exportGmd(level);
    downloadFile(content, `${fileSafeName(level.name)}.gmd`, 'text/xml;charset=utf-8');
    showToast('.gmd скачан — community путь, импорт не подтверждён');
  } catch (error) {
    showToast(`Не удалось собрать .gmd: ${error.message}`, true);
  }
});
$('#share-level').addEventListener('click', () => {
  const url = new URL(window.location.href);
  url.hash = `level=${encodeSharePayload(level)}`;
  copyText(url.href);
});

// Templates, procedural generation, and JSON import.
$('#templates-button').addEventListener('click', () => openModal('templates-modal'));
$('#generator-button').addEventListener('click', () => openModal('templates-modal'));
$$('[data-template]').forEach(button => button.addEventListener('click', () => {
  level = button.dataset.template === 'blank' ? createBlankLevel() : createStarterLevel();
  selectedId = null;
  cameraX = 0;
  closeModal('templates-modal');
  resetHistory();
  showToast('Новый уровень открыт');
}));
$('#generator-density').addEventListener('input', event => { $('#density-output').textContent = `${event.target.value}%`; });
$('#generate-level').addEventListener('click', () => {
  level = generateLevel({
    seed: Number($('#generator-seed').value),
    length: Number($('#generator-length').value),
    density: Number($('#generator-density').value) / 100,
    name: `Generated ${$('#generator-seed').value}`,
  });
  selectedId = null;
  cameraX = 0;
  closeModal('templates-modal');
  resetHistory();
  showToast('Уровень сгенерирован из кода');
});
$('#import-button').addEventListener('click', () => $('#import-file').click());
$('#import-file').addEventListener('change', async event => {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    const imported = normalizeLevel(JSON.parse(await file.text()));
    level = imported;
    selectedId = null;
    cameraX = 0;
    resetHistory();
    showToast('JSON импортирован');
  } catch (error) {
    showToast(`Ошибка импорта: ${error.message}`, true);
  }
  event.target.value = '';
});

$$('[data-close]').forEach(button => button.addEventListener('click', () => closeModal(button.dataset.close)));
$$('.modal-backdrop').forEach(backdrop => backdrop.addEventListener('click', event => {
  if (event.target === backdrop && backdrop.id !== 'play-modal') closeModal(backdrop.id);
}));

document.addEventListener('keydown', event => {
  const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName);
  const playOpen = !$('#play-modal').hidden;
  const autoOpen = !$('#auto-modal').hidden;
  if (event.key === 'Escape') {
    const open = $$('.modal-backdrop').find(modal => !modal.hidden);
    if (open) closeModal(open.id);
    return;
  }
  if (typing) return;
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
    event.preventDefault();
    restoreHistory(historyIndex + (event.shiftKey ? 1 : -1));
    return;
  }
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y') {
    event.preventDefault();
    restoreHistory(historyIndex + 1);
    return;
  }
  if ((event.key === 'Delete' || event.key === 'Backspace') && selectedId && !playOpen) {
    event.preventDefault();
    level.objects = level.objects.filter(object => object.id !== selectedId);
    selectedId = null;
    recordHistory();
  }
  if (event.code === 'Space') {
    event.preventDefault();
    if (playOpen) game.jump();
    else if (autoOpen) toggleAutoPlayback();
    else openPlaytest();
  }
  if (event.key.toLowerCase() === 'r' && playOpen) game.restart();
});

// Start with a valid, saved document and a useful first render.
document.body.dataset.mobilePanel = 'editor';
saveLevel();
renderAll();
