import { GRID, OBJECT_TYPES, isPortalType, clone, safeColor } from './levels.js';

const PLAYER_SIZE = 28;
const PLAYER_HALF = PLAYER_SIZE / 2;
const NORMAL_GRAVITY = 1800;
const JUMP_SPEED = 650;
const BASE_SPEED = 230;
const CEILING = 240;

function intersects(a, b) {
  return a.x < b.x + b.width && a.x + a.width > b.x &&
    a.y < b.y + b.height && a.y + a.height > b.y;
}

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function roundedRect(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function drawSaw(ctx, x, y, radius, color, rotation = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  const teeth = 12;
  for (let i = 0; i < teeth * 2; i += 1) {
    const angle = (i / (teeth * 2)) * Math.PI * 2;
    const r = i % 2 === 0 ? radius : radius * 0.76;
    const px = Math.cos(angle) * r;
    const py = Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#11152a';
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.32, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawObject(ctx, object, toScreen, time, level) {
  const [sx, sy] = toScreen(object.x, object.y);
  const scale = toScreen.scale;
  const size = 30 * scale;
  const colorKey = object.color || OBJECT_TYPES[object.type]?.color || 'primary';
  const color = safeColor(level.colors[colorKey] || level.colors.primary, '#ffffff');
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(-(Number(object.rotation) || 0) * Math.PI / 180);
  ctx.shadowColor = color;
  ctx.shadowBlur = object.type === 'coin' || object.type === 'jumpOrb' ? 14 : 5;
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.5, 2 * scale);

  if (object.type === 'block') {
    roundedRect(ctx, -size / 2, -size / 2, size, size, 2 * scale);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255,255,255,.32)';
    ctx.strokeRect(-size / 2 + 3 * scale, -size / 2 + 3 * scale, size - 6 * scale, size - 6 * scale);
  } else if (object.type === 'spike') {
    ctx.beginPath();
    ctx.moveTo(-size / 2, size / 2);
    ctx.lineTo(0, -size / 2);
    ctx.lineTo(size / 2, size / 2);
    ctx.closePath();
    ctx.fill();
  } else if (object.type === 'saw' || object.type.startsWith('saw')) {
    drawSaw(ctx, 0, 0, size * 0.65, color, time * 2);
  } else if (object.type === 'jumpPad') {
    roundedRect(ctx, -size / 2, size * 0.18, size, size * 0.32, 3 * scale);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-size * 0.32, size * 0.12);
    ctx.lineTo(0, -size * 0.35);
    ctx.lineTo(size * 0.32, size * 0.12);
    ctx.closePath();
    ctx.fill();
  } else if (object.type === 'jumpOrb') {
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.43, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.19, 0, Math.PI * 2);
    ctx.fill();
  } else if (isPortalType(object.type)) {
    roundedRect(ctx, -size * 0.42, -size * 0.55, size * 0.84, size * 1.1, size * 0.18);
    ctx.stroke();
    ctx.beginPath();
    if (object.type === 'gravityPortal' || object.type === 'gravityFlipPortal') {
      const direction = object.type === 'gravityFlipPortal' ? 1 : -1;
      ctx.moveTo(0, size * 0.28 * direction);
      ctx.lineTo(0, -size * 0.28 * direction);
      ctx.moveTo(-size * 0.18, -size * 0.08 * direction);
      ctx.lineTo(0, -size * 0.28 * direction);
      ctx.lineTo(size * 0.18, -size * 0.08 * direction);
    } else {
      ctx.rect(-size * 0.2, -size * 0.2, size * 0.4, size * 0.4);
    }
    ctx.stroke();
  } else if (object.type === 'coin') {
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.38, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#6b4b00';
    ctx.font = `bold ${Math.max(10, size * 0.48)}px Arial`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('C', 0, 1);
  }
  ctx.restore();
}

/**
 * A compact classic-mode physics preview. It is intentionally a preview, not
 * a replacement for testing the exported level in the real Geometry Dash client.
 */
export class GameEngine {
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.callbacks = callbacks;
    this.level = null;
    this.running = false;
    this.raf = null;
    this.lastTime = 0;
    this.time = 0;
    this.attempt = 1;
    this.collected = new Set();
    this.used = new Set();
    this.padCooldown = new Map();
    this.resizeObserver = null;
    this.handleResize = this.resize.bind(this);
    window.addEventListener('resize', this.handleResize);
    if (typeof ResizeObserver === 'function') {
      this.resizeObserver = new ResizeObserver(this.handleResize);
      this.resizeObserver.observe(canvas);
    }
    this.resize();
  }

  resize() {
    if (!this.canvas || !this.ctx) return;
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(1, Math.round(rect.width * dpr));
    const height = Math.max(1, Math.round(rect.height * dpr));
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
    this.dpr = dpr;
    this.width = rect.width || 800;
    this.height = rect.height || 450;
    if (this.level) this.draw();
  }

  load(level) {
    this.stop();
    this.level = clone(level);
    this.attempt = 1;
    this.resetState();
    this.resize();
    this.draw();
  }

  resetState() {
    if (!this.level) return;
    this.player = {
      x: this.level.start?.x ?? 0,
      y: this.level.start?.y ?? PLAYER_HALF,
      vy: 0,
      onGround: true,
      gravity: 1,
    };
    this.time = 0;
    this.status = 'ready';
    this.collected = new Set();
    this.used = new Set();
    this.padCooldown = new Map();
    this.cameraX = 0;
    this.emitState();
  }

  start() {
    if (!this.level) return;
    if (this.status === 'dead' || this.status === 'won') this.resetState();
    this.status = 'playing';
    this.running = true;
    this.lastTime = performance.now();
    this.emitState();
    if (!this.raf) this.raf = requestAnimationFrame(time => this.loop(time));
  }

  restart() {
    if (!this.level) return;
    this.attempt += 1;
    this.resetState();
    this.start();
  }

  pause() {
    if (!this.level) return;
    if (this.status === 'playing') this.status = 'paused';
    else if (this.status === 'paused') this.status = 'playing';
    this.lastTime = performance.now();
    this.emitState();
  }

  jump() {
    if (!this.level) return;
    if (this.status === 'dead' || this.status === 'won') {
      this.restart();
      return;
    }
    if (this.status === 'ready') this.start();
    if (this.status === 'paused') {
      this.pause();
      return;
    }
    if (this.status !== 'playing') return;
    if (this.player.onGround) {
      this.player.vy = this.player.gravity * JUMP_SPEED;
      this.player.onGround = false;
      this.callbacks.onJump?.();
    }
  }

  stop() {
    this.running = false;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = null;
  }

  destroy() {
    this.stop();
    window.removeEventListener('resize', this.handleResize);
    this.resizeObserver?.disconnect();
  }

  emitState() {
    this.callbacks.onState?.({
      status: this.status,
      attempt: this.attempt,
      coins: this.collected.size,
      progress: this.level ? Math.min(100, Math.max(0, (this.player.x / this.level.length) * 100)) : 0,
    });
  }

  loop(now) {
    if (!this.running) {
      this.raf = null;
      return;
    }
    const dt = Math.min(0.04, Math.max(0, (now - this.lastTime) / 1000));
    this.lastTime = now;
    if (this.status === 'playing') this.update(dt);
    this.draw();
    this.raf = requestAnimationFrame(time => this.loop(time));
  }

  playerBox() {
    return {
      x: this.player.x - PLAYER_HALF * 0.82,
      y: this.player.y - PLAYER_HALF * 0.82,
      width: PLAYER_SIZE * 0.82,
      height: PLAYER_SIZE * 0.82,
    };
  }

  die() {
    if (this.status !== 'playing') return;
    this.status = 'dead';
    this.emitState();
    this.callbacks.onDeath?.();
  }

  win() {
    if (this.status !== 'playing') return;
    this.status = 'won';
    this.emitState();
    this.callbacks.onWin?.();
  }

  update(dt) {
    const player = this.player;
    const previous = { x: player.x, y: player.y, vy: player.vy };
    this.time += dt;
    const speed = BASE_SPEED * (Number(this.level.speed) || 1);
    player.x += speed * dt;
    player.vy -= NORMAL_GRAVITY * player.gravity * dt;
    player.y += player.vy * dt;
    player.onGround = false;

    // The continuous ground is part of classic Geometry Dash levels.
    if (player.gravity === 1 && player.y - PLAYER_HALF <= 0 && player.vy <= 0) {
      player.y = PLAYER_HALF;
      player.vy = 0;
      player.onGround = true;
    }
    if (player.gravity === -1 && player.y + PLAYER_HALF >= CEILING && player.vy >= 0) {
      player.y = CEILING - PLAYER_HALF;
      player.vy = 0;
      player.onGround = true;
    }

    const box = this.playerBox();
    for (const object of this.level.objects) {
      if (Math.abs(object.x - player.x) > 100) continue;
      const key = object.id;
      if (object.type === 'coin') {
        if (!this.collected.has(key) && distance(player.x, player.y, object.x, object.y) < 30) {
          this.collected.add(key);
          this.callbacks.onCoin?.(this.collected.size);
        }
        continue;
      }
      if (object.type === 'jumpPad') {
        const cooldown = this.padCooldown.get(key) || 0;
        if (cooldown <= 0 && intersects(box, { x: object.x - 18, y: object.y - 18, width: 36, height: 36 })) {
          player.vy = player.gravity * (JUMP_SPEED + 80);
          player.onGround = false;
          this.padCooldown.set(key, 0.5);
          this.callbacks.onJump?.();
        }
        continue;
      }
      if (object.type === 'jumpOrb') {
        if (!this.used.has(key) && distance(player.x, player.y, object.x, object.y) < 38) {
          this.used.add(key);
          player.vy = player.gravity * JUMP_SPEED;
          player.onGround = false;
          this.callbacks.onJump?.();
        }
        continue;
      }
      if (object.type === 'gravityPortal') {
        if (!this.used.has(key) && intersects(box, { x: object.x - 18, y: object.y - 24, width: 36, height: 48 })) {
          this.used.add(key);
          player.gravity *= -1;
          player.vy = 0;
          player.onGround = false;
        }
        continue;
      }
      // Advanced mode portals are visual in this simplified classic-mode
      // preview; their official physics is deliberately not emulated.
      if (isPortalType(object.type)) continue;
      if (object.type === 'block') {
        const objectBox = { x: object.x - 15, y: object.y - 15, width: 30, height: 30 };
        if (!intersects(box, objectBox)) continue;
        const wasAbove = previous.y - PLAYER_HALF >= objectBox.y + objectBox.height - 5;
        const wasBelow = previous.y + PLAYER_HALF <= objectBox.y + 5;
        if (player.gravity === 1 && wasAbove && player.vy <= 0) {
          player.y = objectBox.y + objectBox.height + PLAYER_HALF;
          player.vy = 0;
          player.onGround = true;
        } else if (player.gravity === -1 && wasBelow && player.vy >= 0) {
          player.y = objectBox.y - PLAYER_HALF;
          player.vy = 0;
          player.onGround = true;
        } else {
          this.die();
          return;
        }
        continue;
      }
      if (object.type === 'spike') {
        const hazard = { x: object.x - 11, y: object.y - 12, width: 22, height: 24 };
        if (intersects(box, hazard)) {
          this.die();
          return;
        }
      } else if (object.type === 'saw' || object.type.startsWith('saw')) {
        if (distance(player.x, player.y, object.x, object.y) < 29) {
          this.die();
          return;
        }
      }
    }

    for (const [key, value] of this.padCooldown) {
      const next = value - dt;
      if (next <= 0) this.padCooldown.delete(key); else this.padCooldown.set(key, next);
    }

    if (player.y < -120 || player.y > CEILING + 120) {
      this.die();
      return;
    }
    if (player.x >= this.level.length) this.win();
    this.emitState();
  }

  draw() {
    if (!this.level || !this.ctx) return;
    const ctx = this.ctx;
    const dpr = this.dpr || 1;
    const width = this.width || 800;
    const height = this.height || 450;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const colors = this.level.colors;
    const background = ctx.createLinearGradient(0, 0, 0, height);
    background.addColorStop(0, colors.background || '#111326');
    background.addColorStop(1, '#080b16');
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, width, height);

    // Subtle parallax stars make the preview feel like a game rather than a table.
    ctx.fillStyle = 'rgba(255,255,255,.22)';
    for (let i = 0; i < 28; i += 1) {
      const x = ((i * 173 + this.cameraX * 0.08) % (width + 100)) - 50;
      const y = 25 + ((i * 67) % Math.max(50, height * 0.55));
      ctx.fillRect(x, y, i % 4 === 0 ? 2 : 1, i % 4 === 0 ? 2 : 1);
    }

    const scale = Math.max(0.62, Math.min(1.35, width / 850));
    const groundY = height * 0.79;
    const cameraTarget = Math.max(-80, this.player.x - 170 / scale);
    this.cameraX += (cameraTarget - this.cameraX) * 0.14;
    const toScreen = (x, y) => [(x - this.cameraX) * scale, groundY - y * scale];
    toScreen.scale = scale;

    // Grid and ground.
    ctx.strokeStyle = 'rgba(148,163,205,.09)';
    ctx.lineWidth = 1;
    const firstGrid = Math.floor((this.cameraX - 100) / GRID) * GRID;
    for (let x = firstGrid; x < this.cameraX + width / scale + 100; x += GRID) {
      const [sx] = toScreen(x, 0);
      ctx.beginPath(); ctx.moveTo(sx, 0); ctx.lineTo(sx, groundY); ctx.stroke();
    }
    for (let y = 0; y <= CEILING; y += GRID) {
      const [, sy] = toScreen(0, y);
      ctx.beginPath(); ctx.moveTo(0, sy); ctx.lineTo(width, sy); ctx.stroke();
    }
    ctx.fillStyle = colors.ground || '#292544';
    ctx.fillRect(0, groundY, width, height - groundY);
    ctx.fillStyle = colors.cyan || '#61e7ff';
    ctx.fillRect(0, groundY - 2, width, 2);
    ctx.fillStyle = 'rgba(255,255,255,.18)';
    for (let x = firstGrid; x < this.cameraX + width / scale + 100; x += GRID * 2) {
      const [sx] = toScreen(x, 0);
      ctx.fillRect(sx, groundY + 8, 1, height - groundY - 8);
    }

    const visibleObjects = this.level.objects.filter(object => {
      const sx = (object.x - this.cameraX) * scale;
      return sx > -100 && sx < width + 100;
    });
    visibleObjects.forEach(object => {
      if (object.type === 'coin' && this.collected.has(object.id)) return;
      if ((object.type === 'jumpOrb' || object.type === 'gravityPortal') && this.used.has(object.id)) return;
      drawObject(ctx, object, toScreen, this.time, this.level);
    });

    // Finish line.
    const [finishX] = toScreen(this.level.length, 0);
    if (finishX > -50 && finishX < width + 50) {
      ctx.save();
      ctx.strokeStyle = colors.primary || '#c8f56a';
      ctx.shadowColor = colors.primary || '#c8f56a';
      ctx.shadowBlur = 18;
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(finishX, 30); ctx.lineTo(finishX, groundY); ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = colors.primary || '#c8f56a';
      ctx.font = 'bold 12px Arial';
      ctx.textAlign = 'center';
      ctx.fillText('FINISH', finishX, 22);
      ctx.restore();
    }

    // Player cube.
    const [playerX, playerY] = toScreen(this.player.x, this.player.y);
    const playerColor = colors.primary || '#c8f56a';
    ctx.save();
    ctx.translate(playerX, playerY);
    ctx.rotate(this.time * 2.5 + this.player.vy * 0.001);
    ctx.shadowColor = playerColor;
    ctx.shadowBlur = 22;
    ctx.fillStyle = playerColor;
    roundedRect(ctx, -PLAYER_HALF * scale, -PLAYER_HALF * scale, PLAYER_SIZE * scale, PLAYER_SIZE * scale, 3 * scale);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255,255,255,.65)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-PLAYER_HALF * scale + 4, -PLAYER_HALF * scale + 4, PLAYER_SIZE * scale - 8, PLAYER_SIZE * scale - 8);
    ctx.restore();

    if (this.status === 'ready') {
      ctx.fillStyle = 'rgba(255,255,255,.8)';
      ctx.font = 'bold 13px Arial';
      ctx.textAlign = 'center';
      ctx.fillText('TAP OR PRESS SPACE TO START', width / 2, 42);
    }
  }
}

