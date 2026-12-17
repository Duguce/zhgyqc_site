import test from 'node:test';
import assert from 'node:assert/strict';
import { transition } from '../../../assets/xiaoman/core/actions.mjs';
import { createBehavior } from '../../../assets/xiaoman/core/behavior.mjs';
import { touchGestures } from '../../../assets/xiaoman/input/touch.mjs';
import { choose } from '../../../assets/xiaoman/core/traits.mjs';

test('Priorities follow intent even for the same action, with a fresh turn for every accepted clip', () => {
  const { state } = createBehavior();
  assert.equal(transition(state, 'unknown'), false);
  assert.equal(transition(state, 'tail', 'idle'), true);
  assert.equal(transition(state, 'circle', 'pointer'), true);
  assert.equal(transition(state, 'tail', 'direct'), true);
  assert.equal(transition(state, 'circle', 'pointer'), false);
  assert.equal(transition(state, 'menu'), true);
  assert.equal(transition(state, 'tail', 'idle'), false);
  assert.equal(transition(state, 'drag', 'drag'), true);
  assert.equal(transition(state, 'menu'), false);
  assert.equal(transition(state, 'land'), true);
  assert.equal(state.turn, 6);
});

test('Short head strokes, intentional drags and mirrored taps have disjoint hit areas', () => {
  const controller = new AbortController();
  const touch = touchGestures(controller.signal);
  const begin = (x, y, mirrored = false) => touch.begin(x, y, 54, mirrored, () => assert.fail());
  assert.equal(begin(0, 0), undefined);
  assert.equal(begin(.38, .16).end(0, 0), 'tail');
  assert.equal(begin(.38, .16, true).end(0, 0), 'spread');
  const stroke = begin(0, -.25);
  assert.ok(stroke.move(12, 1));
  assert.ok(stroke.move(-4, 1));
  assert.equal(stroke.end(-4, 1), 'pet');
  const slide = begin(0, -.25);
  assert.ok(slide.move(12, 1));
  assert.equal(slide.end(12, 1), 'drag');
  assert.equal(slide.move(36, 1), false);
  assert.equal(slide.move(2, 12), false);
  assert.equal(begin(0, -.3).end(1, 0), 'pending');
  assert.equal(begin(0, -.3).end(1, 0), 'shy');
  assert.equal(begin(0, -.3).end(1, 0), 'pending');
  controller.abort();
});

test('Trait weighting changes preferences without bypassing weather or cooldowns', () => {
  const neutral = [0, 0, 0, 0, 0];
  for (const [i, action] of ['wag', 'groom', 'tail', 'dream', 'inspect'].entries()) {
    const pool = ['blink', action];
    assert.equal(choose(pool, () => .34, neutral), 'blink');
    const profile = neutral.slice();
    profile[i] = 1;
    assert.equal(choose(pool, () => .34, profile), action);
    assert.equal(choose(['snowball'], () => .5, profile), 'snowball');
  }
});
