import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

export const ALLOWED_MEDIA_WIDTHS = [160, 320, 480, 640, 800, 1200, 1600] as const;
export type AllowedMediaWidth = (typeof ALLOWED_MEDIA_WIDTHS)[number];

export const SAFE_MEDIA_OWNER_RE = /^[a-zA-Z0-9_-]{1,100}$/;
export const SAFE_MEDIA_FILE_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/i;

const MAX_CONCURRENT_RESIZES = 2;
let activeResizeCount = 0;
const resizeQueue: Array<() => void> = [];
const inFlightVariantResizes = new Map<string, Promise<string | null>>();

export function resolveWithinDir(baseDir: string, ...segments: string[]): string {
  const resolvedBase = path.resolve(baseDir);
  const target = path.resolve(resolvedBase, ...segments);
  if (target !== resolvedBase && !target.startsWith(resolvedBase + path.sep)) {
    throw new Error('Path confinement violation');
  }
  return target;
}

export function validateMediaWidthQuery(
  rawWidth: unknown
): { ok: true; width: AllowedMediaWidth | null } | { ok: false; error: string } {
  if (rawWidth === undefined || rawWidth === null || rawWidth === '') {
    return { ok: true, width: null };
  }
  const str = String(Array.isArray(rawWidth) ? rawWidth[0] : rawWidth).trim();
  if (!/^\d{1,5}$/.test(str)) {
    return { ok: false, error: 'Invalid image width parameter.' };
  }
  const parsed = Number.parseInt(str, 10);
  if (!(ALLOWED_MEDIA_WIDTHS as readonly number[]).includes(parsed)) {
    return { ok: false, error: 'Unsupported image width.' };
  }
  return { ok: true, width: parsed as AllowedMediaWidth };
}

async function runWithResizeConcurrency<T>(task: () => Promise<T>): Promise<T> {
  if (activeResizeCount >= MAX_CONCURRENT_RESIZES) {
    await new Promise<void>((resolve) => resizeQueue.push(resolve));
  }
  activeResizeCount++;
  try {
    return await task();
  } finally {
    activeResizeCount--;
    const next = resizeQueue.shift();
    if (next) next();
  }
}

export async function processUploadedImageBuffer(
  inputBuffer: Buffer,
  options: { maxDimension?: number; quality?: number } = {}
): Promise<{ buffer: Buffer; ext: 'webp'; width: number; height: number; hadAlpha: boolean }> {
  const maxDimension = Math.max(256, Math.min(3840, options.maxDimension ?? 2560));
  const quality = Math.max(50, Math.min(95, options.quality ?? 87));

  const pipeline = sharp(inputBuffer, {
    limitInputPixels: 64_000_000,
    failOn: 'error',
  });
  const meta = await pipeline.metadata();

  // .rotate() applies EXIF orientation and sharp omits metadata blocks by default (strips EXIF/GPS/camera tags)
  const { data, info } = await pipeline
    .rotate()
    .toColorspace('srgb')
    .resize({
      width: maxDimension,
      height: maxDimension,
      fit: 'inside',
      withoutEnlargement: true,
    })
    .webp({
      quality,
      effort: 4,
    })
    .toBuffer({ resolveWithObject: true });

  return {
    buffer: data,
    ext: 'webp',
    width: info.width,
    height: info.height,
    hadAlpha: Boolean(meta.hasAlpha),
  };
}

export async function getOrCreateResizedMediaVariant(params: {
  uploadsRoot: string;
  cacheRoot: string;
  owner: string;
  file: string;
  width: AllowedMediaWidth;
}): Promise<string | null> {
  const { uploadsRoot, cacheRoot, owner, file, width } = params;
  if (!SAFE_MEDIA_OWNER_RE.test(owner) || !SAFE_MEDIA_FILE_RE.test(file)) {
    return null;
  }

  const originalPath = resolveWithinDir(uploadsRoot, owner, file);
  const originalStat = await fs.stat(originalPath).catch(() => null);
  if (!originalStat || !originalStat.isFile()) {
    return null;
  }

  const ownerCacheDir = resolveWithinDir(cacheRoot, owner);
  const variantPath = resolveWithinDir(ownerCacheDir, `${file}.w${width}.webp`);
  const cachedStat = await fs.stat(variantPath).catch(() => null);
  if (cachedStat && cachedStat.isFile()) {
    return variantPath;
  }

  const lockKey = `${owner}/${file}:${width}`;
  const existingTask = inFlightVariantResizes.get(lockKey);
  if (existingTask) {
    return existingTask;
  }

  const task = runWithResizeConcurrency(async () => {
    const doubleCheck = await fs.stat(variantPath).catch(() => null);
    if (doubleCheck && doubleCheck.isFile()) {
      return variantPath;
    }
    await fs.mkdir(ownerCacheDir, { recursive: true });
    const tmpPath = resolveWithinDir(ownerCacheDir, `${file}.w${width}.tmp-${crypto.randomUUID()}.webp`);
    try {
      await sharp(originalPath, { limitInputPixels: 64_000_000 })
        .rotate()
        .toColorspace('srgb')
        .resize({
          width,
          fit: 'inside',
          withoutEnlargement: true,
        })
        .webp({ quality: width <= 480 ? 80 : 84, effort: 4 })
        .toFile(tmpPath);
      await fs.rename(tmpPath, variantPath);
      return variantPath;
    } catch {
      await fs.rm(tmpPath, { force: true }).catch(() => {});
      return null;
    }
  }).finally(() => {
    inFlightVariantResizes.delete(lockKey);
  });

  inFlightVariantResizes.set(lockKey, task);
  return task;
}

export async function prewarmMediaVariants(params: {
  uploadsRoot: string;
  cacheRoot: string;
  owner: string;
  file: string;
  widths?: readonly AllowedMediaWidth[];
}): Promise<void> {
  const defaultWidths: readonly AllowedMediaWidth[] = [320, 480, 640, 1200];
  const targetWidths: readonly AllowedMediaWidth[] =
    params.widths && params.widths.length > 0 ? params.widths : defaultWidths;
  for (const width of targetWidths) {
    try {
      await getOrCreateResizedMediaVariant({
        uploadsRoot: params.uploadsRoot,
        cacheRoot: params.cacheRoot,
        owner: params.owner,
        file: params.file,
        width,
      });
    } catch {
      // Non-blocking pre-warming; on-demand resize handles any missed variant
    }
  }
}

export async function purgeMediaCacheVariants(dataDir: string, owner: string, file: string): Promise<void> {
  if (!SAFE_MEDIA_OWNER_RE.test(owner) || !SAFE_MEDIA_FILE_RE.test(file)) return;
  const cacheRoot = path.resolve(dataDir, 'uploads-cache');
  const ownerCacheDir = resolveWithinDir(cacheRoot, owner);
  const prefix = `${file}.w`;
  const entries = await fs.readdir(ownerCacheDir).catch(() => [] as string[]);
  await Promise.all(
    entries
      .filter((name) => name.startsWith(prefix))
      .map((name) => fs.unlink(resolveWithinDir(ownerCacheDir, name)).catch(() => {}))
  );
}
