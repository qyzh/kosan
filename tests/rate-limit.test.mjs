import test from 'node:test';
import assert from 'node:assert/strict';
import { createRateLimiter, getClientIp } from '../src/lib/server/rate-limit.ts';

function clock(start = 1_000_000) {
  let t = start;
  return { now: () => t, advance: (ms) => (t += ms) };
}

test('limits after the configured number of hits and reports Retry-After', () => {
  const c = clock();
  const rl = createRateLimiter({ limit: 3, windowMs: 60_000, now: c.now });
  for (let i = 0; i < 3; i += 1) {
    assert.equal(rl.check('a').limited, false);
    rl.hit('a');
  }
  const res = rl.check('a');
  assert.equal(res.limited, true);
  assert.equal(res.retryAfterSeconds, 60);
  c.advance(30_000);
  assert.equal(rl.check('a').retryAfterSeconds, 30);
});

test('keys are independent and the window expires', () => {
  const c = clock();
  const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
  rl.hit('a');
  assert.equal(rl.check('a').limited, true);
  assert.equal(rl.check('b').limited, false);
  c.advance(1001);
  assert.equal(rl.check('a').limited, false);
});

test('reset clears a key', () => {
  const rl = createRateLimiter({ limit: 1, windowMs: 1000 });
  rl.hit('a');
  rl.reset('a');
  assert.equal(rl.check('a').limited, false);
});

test('bounded key count', () => {
  const rl = createRateLimiter({ limit: 1, windowMs: 60_000, maxKeys: 3 });
  for (const k of ['a', 'b', 'c', 'd']) rl.hit(k);
  assert.equal(rl.check('a').limited, false); // oldest evicted
  assert.equal(rl.check('d').limited, true);
});

test('getClientIp prefers first x-forwarded-for, then x-real-ip, then unknown', () => {
  assert.equal(getClientIp(new Headers({ 'x-forwarded-for': '203.0.113.5, 10.0.0.1' })), '203.0.113.5');
  assert.equal(getClientIp(new Headers({ 'x-real-ip': '198.51.100.7' })), '198.51.100.7');
  assert.equal(getClientIp(new Headers()), 'unknown');
});
