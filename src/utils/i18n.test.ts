import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildLanguageSwitchUrl,
  formatLocalizedNumber,
  formatLocalizedPrice,
  formatTwoDigits,
  getLanguageMeta,
  normalizeLanguage,
  resolveInitialLanguage,
} from './i18n';

test('normalizeLanguage maps fa and en variants strictly', () => {
  assert.equal(normalizeLanguage('fa'), 'fa');
  assert.equal(normalizeLanguage('fa-IR'), 'fa');
  assert.equal(normalizeLanguage('en'), 'en');
  assert.equal(normalizeLanguage('EN-us'), 'en');
  assert.equal(normalizeLanguage('fr'), null);
  assert.equal(normalizeLanguage(undefined), null);
});

test('resolveInitialLanguage prioritizes query parameter over storage and defaults to fa', () => {
  assert.equal(
    resolveInitialLanguage({ search: '?lang=en', stored: 'fa' }),
    'en'
  );
  assert.equal(
    resolveInitialLanguage({ search: '?lang=fa', stored: 'en' }),
    'fa'
  );
  assert.equal(
    resolveInitialLanguage({ search: '?view=sim', stored: 'en' }),
    'en'
  );
  assert.equal(
    resolveInitialLanguage({ search: '?lang=invalid', stored: 'en' }),
    'en'
  );
  assert.equal(
    resolveInitialLanguage({ search: '', stored: null }),
    'fa'
  );
});

test('getLanguageMeta returns matching dir, locale, and HTML attributes', () => {
  const faMeta = getLanguageMeta('fa');
  assert.equal(faMeta.dir, 'rtl');
  assert.equal(faMeta.htmlLang, 'fa');
  assert.equal(faMeta.locale, 'fa-IR');

  const enMeta = getLanguageMeta('en');
  assert.equal(enMeta.dir, 'ltr');
  assert.equal(enMeta.htmlLang, 'en');
  assert.equal(enMeta.locale, 'en-US');
});

test('formatTwoDigits uses Persian numerals in fa and ASCII numerals in en', () => {
  assert.equal(formatTwoDigits(1, 'fa'), '۰۱');
  assert.equal(formatTwoDigits(4, 'fa'), '۰۴');
  assert.equal(formatTwoDigits(1, 'en'), '01');
  assert.equal(formatTwoDigits(12, 'en'), '12');
});

test('formatLocalizedNumber and formatLocalizedPrice format per active language', () => {
  assert.equal(formatLocalizedNumber(125000, 'en'), '125,000');
  assert.equal(formatLocalizedPrice(125000, 'en'), '125,000 Toman');
  assert.ok(formatLocalizedPrice(125000, 'fa').includes('تومان'));
});

test('buildLanguageSwitchUrl updates ?lang= only when present without clobbering routes', () => {
  assert.equal(
    buildLanguageSwitchUrl('/dotkala/dotvisionx/rug?view=sim&lang=fa', 'en'),
    '/dotkala/dotvisionx/rug?view=sim&lang=en'
  );
  assert.equal(
    buildLanguageSwitchUrl('/dotkala', 'en'),
    '/dotkala'
  );
});
