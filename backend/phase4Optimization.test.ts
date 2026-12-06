import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {
  ALLOWED_MEDIA_WIDTHS,
  processUploadedImageBuffer,
  resolveWithinDir,
  validateMediaWidthQuery,
} from './mediaTransform';
import {
  getOrLoadPublicBootstrap,
  invalidatePublicBootstrapCache,
} from './bootstrapCache';
import {
  buildMediaSrcSet,
  buildMediaWidthUrl,
  isLocalMediaUrl,
} from '../src/utils/responsiveImage';

test('validateMediaWidthQuery accepts allowed widths and empty values, rejects invalid widths', () => {
  assert.deepEqual(validateMediaWidthQuery(undefined), { ok: true, width: null });
  assert.deepEqual(validateMediaWidthQuery(null), { ok: true, width: null });
  assert.deepEqual(validateMediaWidthQuery(''), { ok: true, width: null });

  for (const w of ALLOWED_MEDIA_WIDTHS) {
    assert.deepEqual(validateMediaWidthQuery(String(w)), { ok: true, width: w });
  }

  for (const bad of ['999', '0', '-1', 'abc', '1200px', '320.5']) {
    const res = validateMediaWidthQuery(bad);
    assert.equal(res.ok, false, `Expected width "${bad}" to be rejected`);
  }
});

test('resolveWithinDir enforces directory confinement', () => {
  const safe = resolveWithinDir('/tmp/uploads', 'owner1', 'file.webp');
  assert.equal(safe, '/tmp/uploads/owner1/file.webp');
  assert.throws(() => resolveWithinDir('/tmp/uploads', '../etc/passwd'));
});

test('responsiveImage helpers transform only local /media UUID URLs', () => {
  const uuidPath = '/media/seller_1/123e4567-e89b-12d3-a456-426614174000.webp';
  const fullOriginUrl = `https://dotvisionx.ir${uuidPath}?w=1200`;

  assert.equal(isLocalMediaUrl(uuidPath), true);
  assert.equal(isLocalMediaUrl(fullOriginUrl), true);
  assert.equal(buildMediaWidthUrl(uuidPath, 480), `${uuidPath}?w=480`);
  assert.equal(
    buildMediaWidthUrl(fullOriginUrl, 320),
    `https://dotvisionx.ir${uuidPath}?w=320`
  );
  assert.equal(
    buildMediaSrcSet(uuidPath, [800, 320, 800, 999]),
    `${uuidPath}?w=320 320w, ${uuidPath}?w=800 800w`
  );

  const nonLocalUrls = [
    'https://images.unsplash.com/photo-123456?auto=format',
    '/assets/decor_room_1.webp',
    '/api/proxy-image?url=https%3A%2F%2Fexample.com%2Fa.jpg',
    'data:image/png;base64,iVBORw0KGgo=',
    'blob:https://dotvisionx.ir/1234',
  ];

  for (const url of nonLocalUrls) {
    assert.equal(isLocalMediaUrl(url), false, `Expected ${url} not to match local media`);
    assert.equal(buildMediaWidthUrl(url, 480), url);
    assert.equal(buildMediaSrcSet(url, [320, 480]), undefined);
  }
});

test('processUploadedImageBuffer converts JPEG with EXIF into bounded EXIF-free WebP', async () => {
  const largeJpeg = await sharp({
    create: {
      width: 3000,
      height: 1500,
      channels: 3,
      background: { r: 48, g: 75, b: 61 },
    },
  })
    .withMetadata({
      orientation: 6,
      exif: {
        IFD0: {
          ImageDescription: 'Camera Secret Tag',
          Make: 'TestCam',
        },
      },
    })
    .jpeg({ quality: 90 })
    .toBuffer();

  const result = await processUploadedImageBuffer(largeJpeg, { maxDimension: 2048, quality: 88 });
  assert.equal(result.ext, 'webp');
  assert.equal(result.hadAlpha, false);
  assert.ok(result.width <= 2048 && result.height <= 2048);

  const outMeta = await sharp(result.buffer).metadata();
  assert.equal(outMeta.format, 'webp');
  assert.equal(outMeta.exif, undefined);
});

test('processUploadedImageBuffer preserves alpha transparency from RGBA PNG into WebP', async () => {
  const width = 4;
  const height = 4;
  const raw = Buffer.alloc(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const offset = i * 4;
    if (i === 0) {
      // Top-left transparent corner pixel
      raw[offset] = 0;
      raw[offset + 1] = 0;
      raw[offset + 2] = 0;
      raw[offset + 3] = 0;
    } else {
      raw[offset] = 200;
      raw[offset + 1] = 150;
      raw[offset + 2] = 80;
      raw[offset + 3] = 255;
    }
  }

  const rgbaPng = await sharp(raw, { raw: { width, height, channels: 4 } }).png().toBuffer();
  const result = await processUploadedImageBuffer(rgbaPng);

  assert.equal(result.ext, 'webp');
  assert.equal(result.hadAlpha, true);

  const decoded = await sharp(result.buffer)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  assert.equal(decoded.info.channels, 4);
  assert.equal(decoded.data[3], 0, 'Top-left corner alpha channel should remain transparent');
  assert.equal(decoded.data[7], 255, 'Opaque pixel alpha channel should remain 255');
});

test('getOrLoadPublicBootstrap deduplicates concurrent loads and resets on invalidation', async () => {
  invalidatePublicBootstrapCache();
  let calls = 0;

  const loader = async () => {
    calls += 1;
    await new Promise((r) => setTimeout(r, 10));
    return { json: `{"v":${calls}}`, etag: `"v${calls}"` };
  };

  const [a, b] = await Promise.all([
    getOrLoadPublicBootstrap(loader),
    getOrLoadPublicBootstrap(loader),
  ]);
  assert.equal(calls, 1);
  assert.equal(a.json, '{"v":1}');
  assert.equal(b.etag, '"v1"');

  const c = await getOrLoadPublicBootstrap(loader);
  assert.equal(calls, 1);
  assert.equal(c.json, '{"v":1}');

  invalidatePublicBootstrapCache();
  const d = await getOrLoadPublicBootstrap(loader);
  assert.equal(calls, 2);
  assert.equal(d.json, '{"v":2}');
});
