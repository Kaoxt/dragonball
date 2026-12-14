import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';

test('all catalog Hi-Tech title exclusions match their current native brush geometry', () => {
  const output = execFileSync('python3', ['tools/card-effects/hi-tech-title-mask.py', '--check'], {
    cwd: new URL('..', import.meta.url), encoding: 'utf8'
  });
  assert.match(output, /Hi-Tech native headers verified; 3 shared masks match/);
});

test('all catalog Hi-Tech middle and PUR exclusions match the native brush geometry', () => {
  const output = execFileSync('python3', ['tools/card-effects/hi-tech-middle-mask.py', '--check'], {
    cwd: new URL('..', import.meta.url), encoding: 'utf8'
  });
  assert.match(output, /Hi-Tech native middle bars verified; 3 shared masks match/);
});

test('all live viewers load the silver surface stylesheet', () => {
  for (const page of ['cards', 'decks', 'arena', 'foil-test']) {
    const html = readFileSync(new URL(`../public/${page}/index.html`, import.meta.url), 'utf8');
    assert.ok(html.includes('/card-surface.css?v=20261214-silver-foil'), page);
  }
});
