import test from 'node:test';
import assert from 'node:assert/strict';
import { GameEngine } from '../js/game.js';

test('preview reset preserves explicit zero start coordinates', () => {
  const engine = Object.create(GameEngine.prototype);
  engine.level = { start: { x: 0, y: 0 }, objects: [], length: 300 };
  engine.callbacks = {};
  engine.resetState();
  assert.equal(engine.player.x, 0);
  assert.equal(engine.player.y, 0);
  assert.equal(engine.status, 'ready');
});
