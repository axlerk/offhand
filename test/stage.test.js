import test from 'node:test';
import assert from 'node:assert/strict';
import { stageSize, uiScale } from '../app/js/stage.js';

test('phones and compact windows retain their original geometry', () => {
  for (const [w, h] of [[320, 568], [393, 852], [440, 956], [480, 1366], [768, 810]]) {
    assert.equal(uiScale(w, h), 1);
    assert.equal(uiScale(h, w), 1);
  }
});

test('tablet scaling uses both axes, leaves room for the board and stops at 145%', () => {
  assert.ok(uiScale(768, 1024) > 1.25);
  assert.ok(uiScale(820, 1180) > uiScale(768, 1024));
  assert.equal(uiScale(1024, 1366), 1.45);
  for (let w = 500; w <= 1280; w += 20) {
    for (let h = Math.max(w, 820); h <= 1600; h += 20) {
      const scale = uiScale(w, h);
      assert.equal(uiScale(h, w), scale);
      assert.ok(scale > 1 && scale <= 1.45);
      assert.ok(w / scale >= 480 && h / scale >= 810 - 1e-9);
    }
  }
});

test('turning the device swaps the layout axes and preserves scale', () => {
  for (const [w, h] of [[320, 568], [393, 852], [768, 1024], [820, 1180], [1024, 1366]]) {
    const portrait = stageSize(w, h);
    const landscape = stageSize(h, w);
    assert.equal(portrait.land, false);
    assert.equal(landscape.land, true);
    assert.equal(landscape.W, portrait.H);
    assert.equal(landscape.H, portrait.W);
    assert.equal(landscape.scale, portrait.scale);
    assert.ok(Math.abs(landscape.W * landscape.scale - h) < 1e-8);
    assert.ok(Math.abs(landscape.H * landscape.scale - w) < 1e-8);
  }
});
