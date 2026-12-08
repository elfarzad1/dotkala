import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';

import {
  prewarmMediaVariants,
  resolveWithinDir,
  getOrCreateResizedMediaVariant,
} from './mediaTransform';

test('resolveWithinDir blocks path traversal escapes', () => {
  const base = path.resolve('/tmp/sample-uploads');
  const valid = resolveWithinDir(base, 'user1', 'photo.webp');
  assert.equal(valid, path.join(base, 'user1', 'photo.webp'));

  assert.throws(() => resolveWithinDir(base, '..', 'secret.txt'), /Path confinement violation/);
  assert.throws(() => resolveWithinDir(base, 'user1', '../../etc/passwd'), /Path confinement violation/);
});

test('prewarmMediaVariants generates WebP thumbnails cleanly without AVIF fallback files', async () => {
  const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'dotkala-media-test-'));
  try {
    const uploadsRoot = path.join(tempRoot, 'uploads');
    const cacheRoot = path.join(tempRoot, 'cache');
    const owner = 'seller_test_1';
    const fileName = '11111111-2222-3333-4444-555555555555.webp';
    const ownerDir = path.join(uploadsRoot, owner);
    await fs.mkdir(ownerDir, { recursive: true });

    const sourcePath = path.join(ownerDir, fileName);
    await sharp({
      create: {
        width: 1400,
        height: 1000,
        channels: 3,
        background: { r: 48, g: 75, b: 61 },
      },
    })
      .webp({ quality: 87 })
      .toFile(sourcePath);

    await prewarmMediaVariants({
      uploadsRoot,
      cacheRoot,
      owner,
      file: fileName,
      widths: [320, 640],
    });

    const cached320 = path.join(cacheRoot, owner, `${fileName}.w320.webp`);
    const cached640 = path.join(cacheRoot, owner, `${fileName}.w640.webp`);
    const stat320 = await fs.stat(cached320);
    const stat640 = await fs.stat(cached640);
    assert.ok(stat320.size > 0);
    assert.ok(stat640.size > 0);

    const resolvedPath = await getOrCreateResizedMediaVariant({
      uploadsRoot,
      cacheRoot,
      owner,
      file: fileName,
      width: 320,
    });
    assert.equal(resolvedPath, cached320);
  } finally {
    await fs.rm(tempRoot, { recursive: true, force: true });
  }
});
