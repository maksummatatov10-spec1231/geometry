import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { AutoLevelScene } from '../js/scene3d.js';
import { generateAutoLevel } from '../js/auto.js';

function cameraModel(length, mode = 'overview') {
  const scene = Object.create(AutoLevelScene.prototype);
  scene.level = { length };
  scene.cameraMode = mode;
  return scene;
}

test('overview orthographic width contains the complete level at wide and narrow aspects', () => {
  const scene = cameraModel(6000);
  for (const aspect of [0.5, 0.75, 1, 16 / 9, 3]) {
    const viewSize = scene.getBaseViewSize(aspect);
    assert.ok(viewSize * aspect >= 6000 + 1200, `aspect ${aspect} clips the level`);
  }
});

test('follow camera keeps its close design-review framing', () => {
  const scene = cameraModel(6000, 'follow');
  assert.equal(scene.getBaseViewSize(16 / 9), 460);
});

test('scene graph builds every auto object and approximate hitbox overlay', () => {
  const level = generateAutoLevel({ seed: 42, length: 6000 });
  const scene = Object.create(AutoLevelScene.prototype);
  scene.level = level;
  scene.objectGroup = new THREE.Group();
  scene.hitboxGroup = new THREE.Group();
  scene.showHitboxes = false;
  scene.buildLevel(level);
  assert.equal(scene.objectMeshes.length, level.objects.length);
  assert.equal(scene.objectGroup.children.length, level.objects.length);
  assert.equal(scene.hitboxGroup.children.length, level.objects.length);
  scene.setShowHitboxes(true);
  assert.equal(scene.hitboxGroup.visible, true);
});
