import * as THREE from '../node_modules/three/build/three.module.js';
import { isPortalType, OBJECT_TYPES } from './levels.js';
import { NIGHT_DRIVING, getBeat, clamp, timelineScale } from './music.js';

const PORTAL_COLORS = {
  shipPortal: '#65e6ff', ballPortal: '#ff5ca8', wavePortal: '#61e7ff',
  ufoPortal: '#ffd166', robotPortal: '#9b8cff', spiderPortal: '#ff9f43',
  miniPortal: '#ff8fd8', bigPortal: '#c8f56a', gravityPortal: '#61e7ff',
  gravityFlipPortal: '#ffd166', swingPortal: '#b69cff', cubePortal: '#c8f56a',
};

const SHOT_LABELS = {
  intro: 'ESTABLISHING SHOT', chase: 'CHASE CAM', side: 'SIDE TRACK',
  low: 'LOW DOLLY', orbit: 'ORBIT CAM', overhead: 'OVERHEAD',
  dolly: 'NEON DOLLY', outro: 'FINAL CHORD',
};

function colorFor(object, level) {
  if (PORTAL_COLORS[object.type]) return PORTAL_COLORS[object.type];
  const key = object.color || OBJECT_TYPES[object.type]?.color || 'primary';
  return level.colors?.[key] || level.colors?.primary || '#c8f56a';
}

function standardMaterial(color, emissive = 0.08, roughness = 0.3, metalness = 0.35) {
  return new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: emissive,
    roughness,
    metalness,
  });
}

function glowMaterial(color, opacity = 1) {
  return new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity });
}

function addEdges(mesh, color = '#d9e6ff', opacity = 0.35) {
  const edges = new THREE.LineSegments(
    new THREE.EdgesGeometry(mesh.geometry),
    new THREE.LineBasicMaterial({ color, transparent: true, opacity }),
  );
  mesh.add(edges);
  return mesh;
}

function disposeGroup(group) {
  if (!group) return;
  group.traverse(object => {
    object.geometry?.dispose();
    if (Array.isArray(object.material)) object.material.forEach(material => material.dispose());
    else object.material?.dispose();
  });
  group.clear();
}

function seededRandom(seed) {
  let state = (Number(seed) || 42) >>> 0;
  return () => {
    state += 0x6D2B79F5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A local Three.js cinematic scene. It is a visual AUTO preview, not an
 * official Geometry Dash physics engine or a promise of native import support.
 */
export class AutoLevelScene {
  constructor(canvas, level, callbacks = {}) {
    this.canvas = canvas;
    this.level = level;
    this.callbacks = callbacks;
    this.disposed = false;
    this.active = true;
    this.playing = false;
    this.showHitboxes = false;
    this.cameraMode = level?.cinematic ? 'cinematic' : 'follow';
    this.zoom = 1;
    this.freeTargetX = level?.length ? level.length / 2 : 0;
    this.player = { x: level?.start?.x ?? 0, y: level?.start?.y ?? 15, mode: 'cube' };
    this.time = 0;
    this.fallbackTime = 0;
    this.visualTime = 0;
    this.lastTime = 0;
    this.frame = null;
    this.drag = null;
    this.objectMeshes = [];
    this.neonMaterials = [];
    this.playerHistory = [];
    this.currentMode = null;
    this.currentShot = null;
    this.audio = null;
    this.audioSource = null;
    this.audioError = null;
    this.duration = level?.cinematic?.duration || level?.music?.duration || NIGHT_DRIVING.duration;
    this.volume = 0.78;
    this.muted = false;
    this.cameraInitialized = false;
    this.handleResize = this.resize.bind(this);
    this.handlePointerDown = this.pointerDown.bind(this);
    this.handlePointerMove = this.pointerMove.bind(this);
    this.handlePointerUp = this.pointerUp.bind(this);
    this.handleWheel = this.wheel.bind(this);
  }

  async init() {
    // Audio is independent of WebGL. Keep it available even on devices where
    // the 3D renderer cannot be created.
    try { this.setupAudio(); } catch (error) {
      this.audioError = error;
      this.callbacks.onError?.(error);
    }
    try {
      this.renderer = new THREE.WebGLRenderer({
        canvas: this.canvas,
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch (error) {
      this.webglError = error;
      this.callbacks.onFallback?.(error);
      return this;
    }
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.2;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(this.level.colors?.background || '#070b18');
    this.scene.fog = new THREE.FogExp2(this.level.colors?.background || '#070b18', 0.00025);

    // Orthographic cameras are useful for design review; perspective cameras
    // provide the actual cinematic shots.
    this.camera = new THREE.OrthographicCamera(-500, 500, 500, -500, 1, 100000);
    this.camera.up.set(0, 0, 1);
    this.perspectiveCamera = new THREE.PerspectiveCamera(48, 16 / 9, 1, 100000);
    this.perspectiveCamera.up.set(0, 0, 1);
    this.activeCamera = this.perspectiveCamera;
    this.cameraTarget = new THREE.Vector3(this.player.x, 0, 60);
    this.desiredCameraPosition = new THREE.Vector3();
    this.desiredCameraTarget = new THREE.Vector3();

    const hemisphere = new THREE.HemisphereLight(0xb9d7ff, 0x171329, 1.65);
    this.scene.add(hemisphere);
    const sun = new THREE.DirectionalLight(0xffffff, 2.5);
    sun.position.set(-300, -450, 900);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -900;
    sun.shadow.camera.right = 900;
    sun.shadow.camera.top = 900;
    sun.shadow.camera.bottom = -900;
    sun.shadow.camera.far = 5000;
    this.sun = sun;
    this.scene.add(sun, sun.target);
    const rim = new THREE.DirectionalLight(0x61e7ff, 1.5);
    rim.position.set(500, 400, 350);
    this.scene.add(rim);
    const magentaRim = new THREE.DirectionalLight(0xff4d9d, 0.85);
    magentaRim.position.set(-500, 300, 180);
    this.scene.add(magentaRim);

    this.worldGroup = new THREE.Group();
    this.objectGroup = new THREE.Group();
    this.hitboxGroup = new THREE.Group();
    this.hitboxGroup.visible = false;
    this.fxGroup = new THREE.Group();
    this.skyGroup = new THREE.Group();
    this.scene.add(this.worldGroup, this.objectGroup, this.hitboxGroup, this.fxGroup, this.skyGroup);
    this.buildGround();
    this.buildCity();
    this.buildSky();
    this.buildLevel(this.level);
    this.playerMesh = this.createPlayer('cube');
    this.scene.add(this.playerMesh);
    this.createPlayerTrail();
    this.buildFinish();
    await this.setupPostprocessing();

    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    this.canvas.addEventListener('pointermove', this.handlePointerMove);
    this.canvas.addEventListener('pointerup', this.handlePointerUp);
    this.canvas.addEventListener('pointercancel', this.handlePointerUp);
    this.canvas.addEventListener('wheel', this.handleWheel, { passive: false });
    if (typeof ResizeObserver === 'function') {
      this.resizeObserver = new ResizeObserver(this.handleResize);
      this.resizeObserver.observe(this.canvas);
    } else {
      window.addEventListener('resize', this.handleResize);
    }
    this.resize();
    this.updatePlayer(0, 0, true);
    this.updateCamera(true);
    this.lastTime = performance.now();
    this.frame = requestAnimationFrame(time => this.animate(time));
    return this;
  }

  async setupPostprocessing() {
    // Bloom is an enhancement, never a requirement for the preview to work.
    try {
      const [{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OutputPass }] = await Promise.all([
        import('../node_modules/three/examples/jsm/postprocessing/EffectComposer.js'),
        import('../node_modules/three/examples/jsm/postprocessing/RenderPass.js'),
        import('../node_modules/three/examples/jsm/postprocessing/UnrealBloomPass.js'),
        import('../node_modules/three/examples/jsm/postprocessing/OutputPass.js'),
      ]);
      if (this.disposed) return;
      const width = this.canvas.clientWidth || 800;
      const height = this.canvas.clientHeight || 450;
      this.composer = new EffectComposer(this.renderer);
      this.renderPass = new RenderPass(this.scene, this.activeCamera);
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.62, 0.55, 0.82);
      this.composer.addPass(this.renderPass);
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
      this.composer.setSize(width, height);
    } catch (error) {
      // A direct renderer is a perfectly usable fallback on mobile GPUs.
      this.composer = null;
      console.warn('Bloom unavailable; using direct WebGL rendering.', error.message);
    }
  }

  setupAudio() {
    if (typeof Audio === 'undefined') return;
    this.audio = new Audio();
    this.audio.preload = 'auto';
    this.audio.volume = this.volume;
    this.audio.muted = this.muted;
    this.audioSource = this.level.music?.src || NIGHT_DRIVING.src;
    this.audio.src = this.audioSource;
    this.audio.addEventListener('loadedmetadata', () => {
      if (Number.isFinite(this.audio.duration) && this.audio.duration > 0) {
        this.duration = this.audio.duration;
        this.callbacks.onDuration?.(this.duration);
      }
    });
    this.audio.addEventListener('durationchange', () => {
      if (Number.isFinite(this.audio.duration) && this.audio.duration > 0) {
        this.duration = this.audio.duration;
        this.callbacks.onDuration?.(this.duration);
      }
    });
    this.audio.addEventListener('ended', () => {
      this.playing = false;
      this.callbacks.onState?.({ playing: false, ended: true, time: this.getDuration() });
    });
    this.audio.addEventListener('error', () => {
      this.audioError = new Error('The music file could not be decoded.');
      this.callbacks.onError?.(this.audioError);
    });
    try { this.audio.load(); } catch (error) {
      this.audioError = error;
      this.callbacks.onError?.(error);
    }
  }

  setMusicSource(source) {
    const next = typeof source === 'string' ? { src: source } : source;
    if (!next?.src) return;
    const wasPlaying = this.playing;
    this.setPlaying(false);
    this.audioSource = next.src;
    this.duration = Number(next.duration) || this.level.music?.duration || NIGHT_DRIVING.duration;
    this.time = 0;
    this.fallbackTime = 0;
    if (this.audio) {
      this.audio.src = next.src;
      try { this.audio.currentTime = 0; } catch (_) { /* metadata may not be ready */ }
      this.audio.load();
    }
    this.currentMode = null;
    this.updatePlayer(0, 0, true);
    this.updateCamera(true);
    this.callbacks.onMusic?.(next);
    if (wasPlaying) this.setPlaying(true);
  }

  getDuration() {
    if (this.audio && Number.isFinite(this.audio.duration) && this.audio.duration > 0) return this.audio.duration;
    return this.duration || this.level?.cinematic?.duration || NIGHT_DRIVING.duration;
  }

  setVolume(value) {
    this.volume = clamp(Number(value) || 0, 0, 1);
    if (this.audio) this.audio.volume = this.volume;
  }

  setMuted(value) {
    this.muted = Boolean(value);
    if (this.audio) this.audio.muted = this.muted;
  }

  buildGround() {
    const length = this.level.length;
    const ground = new THREE.Mesh(
      new THREE.BoxGeometry(length + 900, 600, 24),
      new THREE.MeshStandardMaterial({
        color: this.level.colors?.ground || '#111a2e', roughness: 0.24, metalness: 0.72,
      }),
    );
    ground.position.set(length / 2, 0, -12);
    ground.receiveShadow = true;
    this.worldGroup.add(ground);

    const positions = [];
    for (let x = 0; x <= length; x += 60) positions.push(x, -300, 1, x, 300, 1);
    for (let y = -300; y <= 300; y += 60) positions.push(0, y, 1, length, y, 1);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    const grid = new THREE.LineSegments(
      geometry,
      new THREE.LineBasicMaterial({ color: 0x8ea5d8, transparent: true, opacity: 0.13 }),
    );
    this.worldGroup.add(grid);

    // Continuous neon rails and instanced center dashes read as a night road.
    [ -220, 220 ].forEach((y, index) => {
      const rail = new THREE.Mesh(
        new THREE.BoxGeometry(length + 700, 5, 5),
        glowMaterial(index ? '#ff4d9d' : '#61e7ff'),
      );
      rail.position.set(length / 2, y, 3);
      this.worldGroup.add(rail);
    });
    const dashCount = Math.ceil(length / 120);
    const dashes = new THREE.InstancedMesh(
      new THREE.BoxGeometry(48, 3, 2),
      glowMaterial('#65e6ff', 0.72),
      dashCount,
    );
    const dummy = new THREE.Object3D();
    for (let index = 0; index < dashCount; index += 1) {
      dummy.position.set(index * 120 + 30, 0, 2);
      dummy.updateMatrix();
      dashes.setMatrixAt(index, dummy.matrix);
    }
    dashes.instanceMatrix.needsUpdate = true;
    this.worldGroup.add(dashes);
  }

  buildCity() {
    const random = seededRandom(this.level.auto?.seed || 42);
    const length = this.level.length;
    const city = new THREE.Group();
    const bodyColors = ['#0c1324', '#101a2d', '#151329', '#0b1722'];
    const neonColors = ['#61e7ff', '#ff4d9d', '#9b8cff', '#ffd166'];
    for (let x = 240; x < length; x += 420) {
      for (const side of [-1, 1]) {
        if (random() < 0.12) continue;
        const width = 100 + random() * 150;
        const depth = 90 + random() * 150;
        const height = 120 + random() * 430;
        const bx = x + random() * 170;
        const by = side * (370 + random() * 260);
        const body = new THREE.Mesh(
          new THREE.BoxGeometry(width, depth, height),
          standardMaterial(bodyColors[Math.floor(random() * bodyColors.length)], 0.025, 0.42, 0.68),
        );
        body.position.set(bx, by, height / 2 - 8);
        body.receiveShadow = true;
        city.add(body);

        const frontY = by - side * (depth / 2 + 2);
        const windowCount = 3 + Math.floor(random() * 4);
        for (let windowIndex = 0; windowIndex < windowCount; windowIndex += 1) {
          const color = neonColors[Math.floor(random() * neonColors.length)];
          const material = standardMaterial(color, 0.75, 0.25, 0.15);
          material.userData.baseEmissive = 0.75;
          this.neonMaterials.push(material);
          const strip = new THREE.Mesh(new THREE.BoxGeometry(width * (0.35 + random() * 0.4), 3, 3), material);
          strip.position.set(bx + (random() - 0.5) * width * 0.25, frontY, 35 + windowIndex * (height / (windowCount + 1)));
          city.add(strip);
        }
        if (random() > 0.35) {
          const signMaterial = standardMaterial(neonColors[Math.floor(random() * neonColors.length)], 0.95, 0.2, 0.1);
          signMaterial.userData.baseEmissive = 0.95;
          this.neonMaterials.push(signMaterial);
          const sign = new THREE.Mesh(new THREE.BoxGeometry(6, 5, height * 0.42), signMaterial);
          sign.position.set(bx + width * 0.32, frontY - side * 2, height * 0.54);
          city.add(sign);
        }
      }
    }
    this.cityGroup = city;
    this.worldGroup.add(city);
  }

  buildSky() {
    const random = seededRandom((this.level.auto?.seed || 42) + 991);
    const starPositions = [];
    for (let index = 0; index < 650; index += 1) {
      starPositions.push((random() - 0.5) * 2400, (random() - 0.5) * 2600, 300 + random() * 1300);
    }
    const starGeometry = new THREE.BufferGeometry();
    starGeometry.setAttribute('position', new THREE.Float32BufferAttribute(starPositions, 3));
    const stars = new THREE.Points(
      starGeometry,
      new THREE.PointsMaterial({ color: 0xb9d7ff, size: 2.1, transparent: true, opacity: 0.72, sizeAttenuation: true }),
    );
    this.skyGroup.add(stars);
    const moon = new THREE.Mesh(
      new THREE.SphereGeometry(95, 32, 16),
      new THREE.MeshBasicMaterial({ color: 0xb9c9ff, fog: false }),
    );
    moon.position.set(850, 950, 760);
    this.moon = moon;
    this.skyGroup.add(moon);
    const halo = new THREE.Mesh(
      new THREE.SphereGeometry(112, 32, 16),
      new THREE.MeshBasicMaterial({ color: 0x61e7ff, transparent: true, opacity: 0.08, fog: false }),
    );
    halo.position.copy(moon.position);
    this.skyGroup.add(halo);
  }

  buildLevel(level) {
    this.level = level;
    disposeGroup(this.objectGroup);
    disposeGroup(this.hitboxGroup);
    this.objectMeshes = [];
    level.objects.forEach(object => {
      const mesh = this.createObject(object);
      this.objectGroup.add(mesh);
      this.objectMeshes.push({ object, mesh, baseScale: mesh.scale.x || 1 });
      const hitbox = this.createHitbox(object);
      if (hitbox) this.hitboxGroup.add(hitbox);
    });
    this.hitboxGroup.visible = this.showHitboxes;
  }

  createObject(object) {
    const color = colorFor(object, this.level);
    const material = standardMaterial(color, isPortalType(object.type) || object.type === 'coin' ? 0.48 : 0.1);
    let mesh;
    if (object.type === 'block') {
      mesh = new THREE.Mesh(new THREE.BoxGeometry(30, 30, 30), material);
      mesh.position.set(object.x, 0, object.y);
      addEdges(mesh);
    } else if (object.type === 'spike') {
      mesh = new THREE.Mesh(new THREE.ConeGeometry(18, 30, 4), material);
      mesh.rotation.x = Math.PI / 2;
      mesh.rotation.z = (Number(object.rotation) || 0) * Math.PI / 180;
      mesh.position.set(object.x, 0, object.y + 15);
      addEdges(mesh, '#ffb3c7', 0.45);
    } else if (object.type === 'saw' || object.type.startsWith('saw')) {
      mesh = new THREE.Group();
      const ring = new THREE.Mesh(new THREE.TorusGeometry(23, 7, 8, 24), material);
      ring.rotation.x = Math.PI / 2;
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(7, 7, 12, 16), standardMaterial('#11152a', 0));
      mesh.add(ring, hub);
      mesh.position.set(object.x, 0, object.y);
      mesh.userData.spin = true;
    } else if (object.type === 'jumpPad') {
      mesh = new THREE.Group();
      const base = new THREE.Mesh(new THREE.CylinderGeometry(18, 18, 6, 24), material);
      base.rotation.x = Math.PI / 2;
      const arrow = new THREE.Mesh(new THREE.ConeGeometry(10, 18, 3), standardMaterial(color, 0.5));
      arrow.rotation.x = Math.PI / 2;
      arrow.position.z = 12;
      mesh.add(base, arrow);
      mesh.position.set(object.x, 0, object.y);
    } else if (object.type === 'jumpOrb') {
      mesh = new THREE.Mesh(new THREE.TorusGeometry(15, 3, 8, 24), material);
      mesh.rotation.x = Math.PI / 2;
      mesh.position.set(object.x, 0, object.y);
      mesh.userData.pulse = true;
    } else if (object.type === 'coin') {
      mesh = new THREE.Mesh(new THREE.CylinderGeometry(12, 12, 5, 24), material);
      mesh.position.set(object.x, 0, object.y);
      mesh.userData.pulse = true;
      addEdges(mesh, '#fff0a6', 0.5);
    } else if (isPortalType(object.type)) {
      mesh = new THREE.Group();
      const ring = new THREE.Mesh(new THREE.TorusGeometry(21, 4, 8, 32), material);
      ring.rotation.x = Math.PI / 2;
      const core = new THREE.Mesh(
        new THREE.CircleGeometry(17, 32),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.18, side: THREE.DoubleSide }),
      );
      core.rotation.x = Math.PI / 2;
      mesh.add(ring, core);
      mesh.position.set(object.x, 0, object.y);
      mesh.userData.pulse = true;
    } else {
      mesh = new THREE.Mesh(new THREE.BoxGeometry(24, 24, 24), material);
      mesh.position.set(object.x, 0, object.y);
    }
    mesh.traverse(child => {
      if (child.isMesh) {
        child.castShadow = object.type === 'block' || object.type === 'spike';
        child.receiveShadow = true;
      }
    });
    return mesh;
  }

  createHitbox(object) {
    let size = [30, 30, 30];
    let color = 0x65aaff;
    if (object.type === 'spike' || object.type === 'saw' || object.type.startsWith('saw')) { size = [22, 24, 24]; color = 0xff5c7a; }
    else if (isPortalType(object.type) || object.type === 'jumpPad' || object.type === 'jumpOrb' || object.type === 'coin') {
      size = [36, 36, 36]; color = 0x65e6a5;
    }
    const geometry = new THREE.EdgesGeometry(new THREE.BoxGeometry(...size));
    const lines = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.9 }));
    lines.position.set(object.x, 0, object.y);
    return lines;
  }

  createPlayer(mode = 'cube') {
    const color = this.level.colors?.primary || '#65e6ff';
    const player = new THREE.Group();
    const material = standardMaterial(color, 0.65, 0.2, 0.5);
    const dark = standardMaterial('#101629', 0.08, 0.28, 0.7);
    const accent = standardMaterial(this.level.colors?.secondary || '#ff4d9d', 0.7, 0.22, 0.35);
    const addMesh = (geometry, mat, position = [0, 0, 0], rotation = [0, 0, 0]) => {
      const mesh = new THREE.Mesh(geometry, mat);
      mesh.position.set(...position);
      mesh.rotation.set(...rotation);
      mesh.castShadow = true;
      player.add(mesh);
      return mesh;
    };

    if (mode === 'ship') {
      const body = addMesh(new THREE.ConeGeometry(18, 58, 4), material, [0, 0, 0], [0, 0, -Math.PI / 2]);
      addEdges(body, '#d9ffff', 0.7);
      addMesh(new THREE.BoxGeometry(42, 8, 5), accent, [-8, 0, -5]);
      addMesh(new THREE.BoxGeometry(42, 8, 5), accent, [-8, 0, 5]);
    } else if (mode === 'ball') {
      addMesh(new THREE.SphereGeometry(19, 24, 16), material);
      addMesh(new THREE.TorusGeometry(20, 2, 8, 32), accent, [0, 0, 0], [Math.PI / 2, 0, 0]);
    } else if (mode === 'wave') {
      addMesh(new THREE.BoxGeometry(42, 8, 12), material);
      addMesh(new THREE.BoxGeometry(18, 5, 5), accent, [-18, 0, 0]);
      addMesh(new THREE.TorusGeometry(25, 2, 8, 32), accent, [0, 0, 0], [Math.PI / 2, 0, 0]);
    } else if (mode === 'ufo') {
      addMesh(new THREE.CylinderGeometry(28, 20, 10, 24), material);
      addMesh(new THREE.SphereGeometry(15, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), accent, [0, 0, 5]);
      addMesh(new THREE.TorusGeometry(28, 2, 8, 32), accent, [0, 0, 0], [Math.PI / 2, 0, 0]);
    } else if (mode === 'robot') {
      addMesh(new THREE.BoxGeometry(28, 24, 30), material);
      addMesh(new THREE.BoxGeometry(20, 20, 16), dark, [0, 0, 24]);
      addMesh(new THREE.BoxGeometry(8, 30, 8), accent, [-20, 0, 0]);
      addMesh(new THREE.BoxGeometry(8, 30, 8), accent, [20, 0, 0]);
    } else if (mode === 'spider') {
      addMesh(new THREE.SphereGeometry(18, 20, 12), material);
      for (const side of [-1, 1]) {
        for (const forward of [-1, 1]) {
          addMesh(new THREE.BoxGeometry(30, 4, 4), accent, [forward * 12, side * 18, -8], [0, 0, side * forward * 0.5]);
        }
      }
    } else if (mode === 'swing') {
      addMesh(new THREE.BoxGeometry(24, 24, 24), material);
      addMesh(new THREE.BoxGeometry(58, 5, 5), accent);
      addMesh(new THREE.TorusGeometry(31, 2, 8, 32), accent, [0, 0, 0], [Math.PI / 2, 0, 0]);
    } else if (mode === 'gravity') {
      const cube = addMesh(new THREE.BoxGeometry(28, 28, 28), material);
      addEdges(cube, '#ffffff', 0.75);
      addMesh(new THREE.TorusGeometry(25, 2, 8, 32), accent, [0, 0, 0], [Math.PI / 2, 0, 0]);
    } else {
      const cube = addMesh(new THREE.BoxGeometry(28, 28, 28), material);
      addEdges(cube, '#ffffff', 0.75);
      addMesh(new THREE.BoxGeometry(20, 2, 2), accent, [0, -14, 0]);
    }
    if (mode === 'mini') player.scale.setScalar(0.55);
    if (mode === 'big') player.scale.setScalar(1.35);
    const aura = new THREE.Mesh(
      new THREE.TorusGeometry(25, 1.4, 8, 40),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.65 }),
    );
    aura.rotation.x = Math.PI / 2;
    aura.position.z = -18;
    player.add(aura);
    player.userData.aura = aura;
    const light = new THREE.PointLight(color, 3.2, 190, 2);
    player.add(light);
    player.userData.light = light;
    player.userData.mode = mode;
    player.position.set(this.player.x, 0, this.player.y);
    return player;
  }

  replacePlayerMesh(mode) {
    if (!this.playerMesh || this.currentMode === mode) return;
    this.scene.remove(this.playerMesh);
    disposeGroup(this.playerMesh);
    this.playerMesh = this.createPlayer(mode);
    this.scene.add(this.playerMesh);
    this.currentMode = mode;
    this.callbacks.onMode?.(mode);
  }

  createPlayerTrail() {
    const positions = new Float32Array(42 * 3);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const material = new THREE.LineBasicMaterial({ color: this.level.colors?.cyan || '#61e7ff', transparent: true, opacity: 0.62 });
    this.playerTrail = new THREE.Line(geometry, material);
    this.playerTrail.frustumCulled = false;
    this.fxGroup.add(this.playerTrail);
  }

  updatePlayerTrail() {
    if (!this.playerTrail) return;
    this.playerHistory.unshift({ x: this.player.x, y: this.player.y });
    if (this.playerHistory.length > 42) this.playerHistory.length = 42;
    const attribute = this.playerTrail.geometry.getAttribute('position');
    for (let index = 0; index < 42; index += 1) {
      const point = this.playerHistory[Math.min(index, this.playerHistory.length - 1)] || { x: this.player.x, y: this.player.y };
      attribute.setXYZ(index, point.x - index * 3.5, 0, point.y);
    }
    attribute.needsUpdate = true;
  }

  buildFinish() {
    const color = this.level.colors?.primary || '#65e6ff';
    const material = standardMaterial(color, 0.85, 0.2, 0.25);
    const group = new THREE.Group();
    const finishX = this.level.cinematic?.endX || this.level.length;
    [-110, 110].forEach(y => {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(10, 10, 190), material);
      pillar.position.set(finishX, y, 95);
      group.add(pillar);
    });
    const top = new THREE.Mesh(new THREE.BoxGeometry(10, 230, 10), material);
    top.position.set(finishX, 0, 190);
    group.add(top);
    const gate = new THREE.Mesh(new THREE.TorusGeometry(72, 3, 8, 48), glowMaterial(color, 0.65));
    gate.rotation.x = Math.PI / 2;
    gate.position.set(finishX, 0, 90);
    group.add(gate);
    this.worldGroup.add(group);
    this.finishGroup = group;
  }

  setLevel(level) {
    if (!level) return;
    this.setPlaying(false);
    const nextSource = level.music?.src || NIGHT_DRIVING.src;
    if (this.audio && nextSource !== this.audioSource) this.setMusicSource(nextSource);
    if (!this.scene || this.webglError) {
      this.level = level;
      this.duration = level.cinematic?.duration || level.music?.duration || NIGHT_DRIVING.duration;
      this.time = 0;
      this.fallbackTime = 0;
      if (this.audio) {
        try { this.audio.currentTime = 0; } catch (_) { /* metadata may not be ready */ }
      }
      this.player = { x: level.start?.x ?? 0, y: level.start?.y ?? 15, mode: 'cube' };
      this.currentMode = null;
      return;
    }
    this.level = level;
    const background = level.colors?.background || '#070b18';
    this.scene.background?.set(background);
    this.scene.fog?.color.set(background);
    this.duration = level.cinematic?.duration || level.music?.duration || NIGHT_DRIVING.duration;
    this.time = 0;
    this.fallbackTime = 0;
    if (this.audio) {
      try { this.audio.currentTime = 0; } catch (_) { /* metadata may not be ready */ }
    }
    this.player = { x: level.start?.x ?? 0, y: level.start?.y ?? 15, mode: 'cube' };
    this.currentMode = null;
    this.playerHistory = [];
    if (this.worldGroup) {
      this.scene.remove(this.worldGroup);
      disposeGroup(this.worldGroup);
    }
    this.worldGroup = new THREE.Group();
    this.scene.add(this.worldGroup);
    this.neonMaterials = [];
    this.buildGround();
    this.buildCity();
    this.buildLevel(level);
    this.buildFinish();
    if (this.playerMesh) {
      this.scene.remove(this.playerMesh);
      disposeGroup(this.playerMesh);
    }
    this.playerMesh = this.createPlayer('cube');
    this.scene.add(this.playerMesh);
    this.currentMode = 'cube';
    this.freeTargetX = level.length / 2;
    this.cameraMode = level.cinematic ? 'cinematic' : 'follow';
    this.cameraInitialized = false;
    this.updatePlayer(0, 0, true);
    this.updateCamera(true);
  }

  setPlaying(value) {
    const next = Boolean(value);
    if (next === this.playing) return;
    this.playing = next;
    this.lastTime = performance.now();
    if (next) {
      this.fallbackTime = this.time;
      if (this.audio) {
        if (this.time >= this.getDuration() - 0.05) {
          this.time = 0;
          this.fallbackTime = 0;
          this.audio.currentTime = 0;
        }
        try {
          const promise = this.audio.play();
          promise?.catch?.(error => {
            this.audioError = error;
            // The visual clock remains usable if a browser blocks audio.
            this.callbacks.onError?.(new Error(`Audio playback unavailable: ${error.message}`));
          });
        } catch (error) {
          this.audioError = error;
          this.callbacks.onError?.(error);
        }
      }
    } else {
      this.audio?.pause();
    }
    this.callbacks.onState?.({ playing: this.playing, time: this.time });
  }

  restart() {
    const wasPlaying = this.playing;
    this.setPlaying(false);
    this.time = 0;
    this.fallbackTime = 0;
    this.playerHistory = [];
    if (this.audio) {
      try { this.audio.currentTime = 0; } catch (_) { /* metadata may not be ready */ }
    }
    this.currentMode = null;
    this.updatePlayer(0, 0, true);
    this.updateCamera(true);
    this.callbacks.onState?.({ playing: false, time: 0, restarted: true });
    if (wasPlaying) this.setPlaying(true);
  }

  seek(value) {
    const next = clamp(Number(value) || 0, 0, this.getDuration());
    this.time = next;
    this.fallbackTime = next;
    if (this.audio) {
      try { this.audio.currentTime = next; } catch (_) { /* metadata may not be ready */ }
    }
    this.currentMode = null;
    this.updatePlayer(next, 0, true);
    this.updateCamera(true);
    this.callbacks.onTime?.(next, this.getDuration());
  }

  setCameraMode(mode) {
    const allowed = ['cinematic', 'follow', 'overview', 'free'];
    this.cameraMode = allowed.includes(mode) ? mode : this.level?.cinematic ? 'cinematic' : 'follow';
    if (this.cameraMode === 'free') this.freeTargetX = this.currentTargetX();
    this.cameraInitialized = false;
    this.updateCamera(true);
    this.callbacks.onCamera?.(this.cameraMode);
  }

  setShowHitboxes(value) {
    this.showHitboxes = Boolean(value);
    if (this.hitboxGroup) this.hitboxGroup.visible = this.showHitboxes;
  }

  currentTargetX() {
    if (this.cameraMode === 'overview') return this.level.length / 2;
    if (this.cameraMode === 'follow' || this.cameraMode === 'cinematic') return this.player.x;
    return this.freeTargetX;
  }

  getBaseViewSize(aspect) {
    if (this.cameraMode !== 'overview' && this.cameraMode !== 'free') return 460;
    return Math.max(500, (this.level.length + 1200) / Math.max(aspect, 0.01));
  }

  getCinematicShot(time) {
    const cinematic = this.level.cinematic;
    if (!cinematic) return { name: 'chase', section: null };
    const scale = timelineScale(this.getDuration(), this.level.music || NIGHT_DRIVING);
    const sourceTime = time / scale;
    if (sourceTime < cinematic.gameplayStart) return { name: 'intro', section: null };
    if (sourceTime >= cinematic.gameplayEnd) return { name: 'outro', section: null };
    const section = cinematic.sections.find(item => sourceTime >= item.startTime && sourceTime <= item.endTime)
      || cinematic.sections[cinematic.sections.length - 1];
    const bar = Math.floor((sourceTime - section.startTime) / (cinematic.beatInterval * 4));
    const alternate = ['chase', 'side', 'low', 'orbit', 'dolly', 'overhead'];
    const name = bar % 2 === 0 ? section.camera : alternate[(section.index + 1) % alternate.length];
    return { name, section };
  }

  cameraPose(shotName, time) {
    const x = this.player?.x ?? this.level.start?.x ?? 0;
    const y = this.player?.y ?? this.level.start?.y ?? 15;
    const cinematic = this.level.cinematic;
    if (shotName === 'intro') {
      const start = cinematic?.startX || 120;
      return { position: [start - 520, -720, 390], target: [start + 520, 0, 70] };
    }
    if (shotName === 'outro') {
      const end = cinematic?.endX || this.level.length;
      return { position: [end - 560, -680, 360], target: [end, 0, 85] };
    }
    if (shotName === 'side') return { position: [x + 70, -510, 185], target: [x + 120, 0, y] };
    if (shotName === 'low') return { position: [x - 120, -175, 48], target: [x + 260, 0, y + 55] };
    if (shotName === 'orbit') {
      const angle = time * 0.38;
      return { position: [x + Math.cos(angle) * 430, Math.sin(angle) * 430, 270 + Math.sin(time * 0.5) * 70], target: [x + 60, 0, y] };
    }
    if (shotName === 'overhead') return { position: [x + 100, -320, 720], target: [x + 180, 0, 0] };
    if (shotName === 'dolly') return { position: [x - 480 + Math.sin(time * 0.4) * 80, -270, 155], target: [x + 250, 0, y + 40] };
    return { position: [x - 270, -350, 220], target: [x + 180, 0, y + 30] };
  }

  updateCamera(immediate = false, dt = 0.016) {
    if (!this.camera || !this.renderer) return;
    const width = this.canvas.clientWidth || 800;
    const height = this.canvas.clientHeight || 450;
    const aspect = width / Math.max(1, height);
    const viewSize = this.getBaseViewSize(aspect) * this.zoom;
    const targetX = this.currentTargetX();

    this.camera.left = -viewSize * aspect / 2;
    this.camera.right = viewSize * aspect / 2;
    this.camera.top = viewSize / 2;
    this.camera.bottom = -viewSize / 2;
    this.camera.far = Math.max(100000, viewSize * 10);
    this.camera.position.set(targetX, -viewSize * 1.15, viewSize * 1.35);
    this.camera.lookAt(targetX, 0, 0);
    this.camera.updateProjectionMatrix();

    if (this.cameraMode === 'overview' || this.cameraMode === 'free') {
      this.activeCamera = this.camera;
    } else {
      this.activeCamera = this.perspectiveCamera;
      this.perspectiveCamera.aspect = aspect;
      this.perspectiveCamera.fov = clamp(48 * this.zoom, 24, 78);
      this.perspectiveCamera.updateProjectionMatrix();
      const shot = this.cameraMode === 'cinematic' ? this.getCinematicShot(this.time) : { name: 'chase' };
      if (shot.name !== this.currentShot) {
        this.currentShot = shot.name;
        this.callbacks.onShot?.(SHOT_LABELS[shot.name] || shot.name.toUpperCase(), shot.section?.name || '');
      }
      const pose = this.cameraPose(shot.name, this.time);
      this.desiredCameraPosition.set(...pose.position);
      this.desiredCameraTarget.set(...pose.target);
      if (immediate || !this.cameraInitialized) {
        this.perspectiveCamera.position.copy(this.desiredCameraPosition);
        this.cameraTarget.copy(this.desiredCameraTarget);
        this.cameraInitialized = true;
      } else {
        const smoothing = 1 - Math.exp(-Math.max(0.001, dt) * 3.4);
        this.perspectiveCamera.position.lerp(this.desiredCameraPosition, smoothing);
        this.cameraTarget.lerp(this.desiredCameraTarget, smoothing);
      }
      this.perspectiveCamera.lookAt(this.cameraTarget);
    }
    this.activeCamera.updateMatrixWorld();
    if (this.scene.fog) this.scene.fog.density = this.cameraMode === 'overview' || this.cameraMode === 'free' ? 0.12 / Math.max(viewSize, 460) : 0.00025;
    if (this.sun) {
      const shadowSpan = this.cameraMode === 'overview' || this.cameraMode === 'free' ? Math.max(900, viewSize * aspect / 2 + 300) : 850;
      this.sun.position.set(targetX - 300, -450, 900);
      this.sun.target.position.set(targetX, 0, 0);
      this.sun.target.updateMatrixWorld();
      Object.assign(this.sun.shadow.camera, {
        left: -shadowSpan, right: shadowSpan, top: shadowSpan, bottom: -shadowSpan,
      });
      this.sun.shadow.camera.updateProjectionMatrix();
    }
    if (this.skyGroup) this.skyGroup.position.x = targetX;
  }

  resize() {
    if (!this.renderer || this.disposed) return;
    const width = Math.max(1, this.canvas.clientWidth || 800);
    const height = Math.max(1, this.canvas.clientHeight || 450);
    this.renderer.setSize(width, height, false);
    this.perspectiveCamera.aspect = width / height;
    this.perspectiveCamera.updateProjectionMatrix();
    this.composer?.setSize(width, height);
    this.updateCamera(true);
  }

  pointerDown(event) {
    this.drag = { x: event.clientX, target: this.currentTargetX() };
    this.canvas.setPointerCapture?.(event.pointerId);
  }

  pointerMove(event) {
    if (!this.drag) return;
    const width = this.canvas.clientWidth || 800;
    const aspect = width / Math.max(1, this.canvas.clientHeight || 450);
    const viewSize = this.getBaseViewSize(aspect) * this.zoom;
    this.cameraMode = 'free';
    this.freeTargetX = clamp(this.drag.target - (event.clientX - this.drag.x) * viewSize / width, -200, this.level.length + 200);
    this.cameraInitialized = false;
    this.updateCamera(true);
  }

  pointerUp() {
    this.drag = null;
  }

  wheel(event) {
    event.preventDefault();
    this.zoom = clamp(this.zoom + event.deltaY * 0.001, 0.35, 4);
    this.updateCamera(true);
  }

  setActive(value) {
    this.active = Boolean(value);
    if (!this.active) {
      this.setPlaying(false);
      if (this.frame !== null) cancelAnimationFrame(this.frame);
      this.frame = null;
      return;
    }
    if (!this.disposed && this.frame === null) {
      this.lastTime = performance.now();
      this.frame = requestAnimationFrame(time => this.animate(time));
    }
  }

  getProgress(time = this.time) {
    const cinematic = this.level.cinematic;
    if (!cinematic) return clamp(this.player.x / this.level.length, 0, 1);
    const scale = timelineScale(this.getDuration(), this.level.music || NIGHT_DRIVING);
    const sourceTime = time / scale;
    if (sourceTime <= cinematic.gameplayStart) return 0;
    if (sourceTime >= cinematic.gameplayEnd) return 1;
    return clamp((sourceTime - cinematic.gameplayStart) / (cinematic.gameplayEnd - cinematic.gameplayStart), 0, 1);
  }

  getCinematicPlayer(time) {
    const cinematic = this.level.cinematic;
    const music = this.level.music || NIGHT_DRIVING;
    const scale = timelineScale(this.getDuration(), music);
    const sourceTime = time / scale;
    if (sourceTime <= cinematic.gameplayStart) {
      const introProgress = clamp(sourceTime / Math.max(0.001, cinematic.gameplayStart), 0, 1);
      const start = this.level.start?.x ?? cinematic.startX;
      return { x: start + (cinematic.startX - start) * introProgress, y: 15, mode: 'cube', section: null, beat: getBeat(sourceTime, music) };
    }
    if (sourceTime >= cinematic.gameplayEnd) return { x: cinematic.endX, y: 15, mode: 'cube', section: null, beat: getBeat(sourceTime, music) };
    const section = cinematic.sections.find(item => sourceTime >= item.startTime && sourceTime <= item.endTime)
      || cinematic.sections[cinematic.sections.length - 1];
    const progress = clamp((sourceTime - cinematic.gameplayStart) / (cinematic.gameplayEnd - cinematic.gameplayStart), 0, 1);
    const x = cinematic.startX + progress * (cinematic.endX - cinematic.startX);
    const beat = getBeat(sourceTime, music);
    const jump = Math.floor(beat.beat) % 4 === 2 ? Math.sin(beat.phase * Math.PI) * 85 : 0;
    let y = 15 + jump;
    if (section.mode === 'ship') y = 90 + Math.sin(sourceTime * 2) * 20 + jump * 0.3;
    else if (section.mode === 'ball') y = 45 + Math.abs(Math.sin(sourceTime * 3)) * 45;
    else if (section.mode === 'wave') y = 105 + Math.sin(sourceTime * 4) * 25;
    else if (section.mode === 'ufo') y = 135 + Math.sin(sourceTime * 1.7) * 20;
    else if (section.mode === 'swing') y = 75 + Math.sin(sourceTime * 2.5) * 35;
    else if (section.mode === 'gravity') y = 90 + Math.sin(sourceTime * 0.9) * 90;
    else if (section.mode === 'mini') y = 15 + jump * 0.5;
    else if (section.mode === 'big') y = 15 + jump * 1.2;
    return { x, y, mode: section.mode, section, beat };
  }

  updatePlayer(time, dt, immediate = false) {
    if (!this.playerMesh) return;
    let next;
    if (this.level.cinematic) {
      next = this.getCinematicPlayer(time);
    } else {
      if (this.playing && !immediate) {
        this.player.x = Math.min(this.level.length, this.player.x + 230 * dt * (Number(this.level.speed) || 1));
        this.player.y = 15 + Math.abs(Math.sin(this.visualTime * 3.2)) * 55;
      }
      next = { ...this.player, mode: 'cube', beat: getBeat(time, this.level.music || NIGHT_DRIVING) };
    }
    const modeChanged = next.mode !== this.currentMode;
    this.player = { ...this.player, ...next };
    if (modeChanged) this.replacePlayerMesh(next.mode);
    this.playerMesh.position.set(this.player.x, 0, this.player.y);
    const beat = next.beat || getBeat(time, this.level.music || NIGHT_DRIVING);
    const pulse = 1 + Math.max(0, 1 - beat.phase * 4) * 0.045;
    const baseScale = next.mode === 'mini' ? 0.55 : next.mode === 'big' ? 1.35 : 1;
    this.playerMesh.scale.setScalar(baseScale * pulse);
    if (next.mode === 'cube' || next.mode === 'robot' || next.mode === 'gravity') this.playerMesh.rotation.y = time * 2.4;
    else if (next.mode === 'ship') this.playerMesh.rotation.z = Math.sin(time * 2) * 0.12;
    else if (next.mode === 'wave') this.playerMesh.rotation.x = Math.sin(time * 4) * 0.18;
    else this.playerMesh.rotation.y = time * 0.8;
    if (this.playerMesh.userData.aura) this.playerMesh.userData.aura.rotation.z = time * 1.8;
    if (this.playerMesh.userData.light) this.playerMesh.userData.light.intensity = 2.8 + Math.max(0, 1 - beat.phase * 4) * 2.2;
    if (immediate) this.playerHistory = [];
    this.updatePlayerTrail();
  }

  updateEnvironment(time, dt) {
    this.visualTime += dt;
    const beat = getBeat(time, this.level.music || NIGHT_DRIVING);
    const pulse = beat.index >= 0 ? Math.max(0, 1 - beat.phase * 5) : 0;
    this.objectMeshes.forEach(({ mesh, baseScale }) => {
      if (mesh.userData.spin) mesh.rotation.y += dt * 2.4;
      if (mesh.userData.pulse) {
        const scale = baseScale * (1 + Math.sin(this.visualTime * 3 + mesh.position.x * 0.01) * 0.045 + pulse * 0.04);
        mesh.scale.setScalar(scale);
      }
    });
    this.neonMaterials.forEach(material => {
      material.emissiveIntensity = (material.userData.baseEmissive || 0.7) + pulse * 0.35;
    });
    if (this.moon) this.moon.rotation.y += dt * 0.015;
  }

  render() {
    if (!this.renderer || !this.activeCamera) return;
    if (this.composer && this.renderPass) {
      this.renderPass.camera = this.activeCamera;
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.activeCamera);
    }
  }

  animate(now) {
    if (this.disposed || !this.active) {
      this.frame = null;
      return;
    }
    const dt = Math.min(0.05, Math.max(0, (now - this.lastTime) / 1000));
    this.lastTime = now;
    if (this.playing) {
      this.fallbackTime += dt;
      if (this.audio && !this.audio.paused && !this.audio.ended && Number.isFinite(this.audio.currentTime)) {
        this.time = this.audio.currentTime;
        this.fallbackTime = this.time;
      } else {
        this.time = this.fallbackTime;
      }
      if (this.time >= this.getDuration()) {
        this.time = this.getDuration();
        this.setPlaying(false);
        this.callbacks.onState?.({ playing: false, ended: true, time: this.time });
      }
    } else if (this.audio && Number.isFinite(this.audio.currentTime)) {
      this.time = this.audio.currentTime;
    }
    this.updatePlayer(this.time, dt);
    this.updateEnvironment(this.time, dt);
    this.updateCamera(false, dt);
    this.render();
    this.callbacks.onTime?.(this.time, this.getDuration());
    this.callbacks.onProgress?.(this.getProgress(this.time));
    this.frame = requestAnimationFrame(time => this.animate(time));
  }

  destroy() {
    this.disposed = true;
    this.active = false;
    this.setPlaying(false);
    if (this.frame !== null) cancelAnimationFrame(this.frame);
    this.frame = null;
    this.resizeObserver?.disconnect();
    if (typeof window !== 'undefined') window.removeEventListener('resize', this.handleResize);
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    this.canvas.removeEventListener('pointermove', this.handlePointerMove);
    this.canvas.removeEventListener('pointerup', this.handlePointerUp);
    this.canvas.removeEventListener('pointercancel', this.handlePointerUp);
    this.canvas.removeEventListener('wheel', this.handleWheel);
    this.audio?.pause();
    this.audio = null;
    this.composer?.dispose?.();
    disposeGroup(this.worldGroup);
    disposeGroup(this.objectGroup);
    disposeGroup(this.hitboxGroup);
    disposeGroup(this.fxGroup);
    disposeGroup(this.skyGroup);
    if (this.playerMesh) disposeGroup(this.playerMesh);
    this.renderer?.dispose();
  }
}
