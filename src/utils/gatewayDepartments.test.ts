import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DOTKALA_SUBCATEGORIES,
  getVisibleUpcomingDepartments,
  resolveActiveDepartmentId,
  stepSlideIndex,
} from './gatewayDepartments';

test('stepSlideIndex wraps forward and backward safely across slides', () => {
  assert.equal(stepSlideIndex(0, 1, 3), 1);
  assert.equal(stepSlideIndex(2, 1, 3), 0);
  assert.equal(stepSlideIndex(0, -1, 3), 2);
  assert.equal(stepSlideIndex(1, -1, 3), 0);
  assert.equal(stepSlideIndex(5, 1, 1), 0);
  assert.equal(stepSlideIndex(0, -1, 0), 0);
});

test('getVisibleUpcomingDepartments excludes mobile departments and puts Art Gallery second', () => {
  const depts = getVisibleUpcomingDepartments();
  assert.deepEqual(
    depts.map((d) => d.id),
    ['art-gallery', 'sport', 'ar-jewelry']
  );
  assert.equal(resolveActiveDepartmentId('art-gallery'), 'art-gallery');
  assert.equal(resolveActiveDepartmentId('dotkala'), 'dotkala');
});

test('DOTKALA_SUBCATEGORIES exposes four unique store routes with bilingual copy', () => {
  const paths = new Set(DOTKALA_SUBCATEGORIES.map((item) => item.path));
  assert.equal(DOTKALA_SUBCATEGORIES.length, 4);
  assert.equal(paths.size, 4);
  for (const sub of DOTKALA_SUBCATEGORIES) {
    assert.ok(sub.titleEn.trim().length > 0);
    assert.ok(sub.subtitleEn.trim().length > 0);
  }
  for (const dept of getVisibleUpcomingDepartments()) {
    assert.ok(dept.nameEn.trim().length > 0);
    assert.ok(dept.statusLabelEn.trim().length > 0);
    assert.ok(dept.summaryEn.trim().length > 0);
  }
});
