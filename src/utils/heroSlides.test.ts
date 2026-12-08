import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildHeroGradientOverlay,
  isDarkHexColor,
  resolveHeroSurfaceColor,
} from './heroTheme.ts';

test('resolveHeroSurfaceColor falls back cleanly on invalid colors', () => {
  assert.equal(resolveHeroSurfaceColor(undefined), '#14271e');
  assert.equal(resolveHeroSurfaceColor('not-a-color'), '#14271e');
  assert.equal(resolveHeroSurfaceColor(' #1E293B '), '#1e293b');
});

test('isDarkHexColor identifies dark presets vs bright surfaces', () => {
  assert.equal(isDarkHexColor('#14271e'), true);
  assert.equal(isDarkHexColor('#1e293b'), true);
  assert.equal(isDarkHexColor('#3b241d'), true);
  assert.equal(isDarkHexColor('#f7f6f2'), false);
  assert.equal(isDarkHexColor('#ffffff'), false);
});

test('buildHeroGradientOverlay produces directional rgba gradient', () => {
  const rtl = buildHeroGradientOverlay('#14271e', true);
  const ltr = buildHeroGradientOverlay('#14271e', false);
  assert.ok(rtl.startsWith('linear-gradient(to left, rgba(20, 39, 30, 0.94)'));
  assert.ok(ltr.startsWith('linear-gradient(to right, rgba(20, 39, 30, 0.94)'));
});
