import { compressImageToBlob, MAX_FILE_SIZE_BYTES, MAX_FILE_SIZE_MB } from './imageCompressor';
import { localAuthMode } from '../lib/localAuth';

export { MAX_FILE_SIZE_BYTES, MAX_FILE_SIZE_MB };
export const MAX_UPLOAD_FILE_SIZE_BYTES = MAX_FILE_SIZE_BYTES;

export interface StorageUploadOptions {
  maxBytes?: number;
  maxDimension?: number;
  quality?: number;
  category?: 'catalog' | 'chat-attachment' | 'review-attachment';
  onProgress?: (percent: number) => void;
}

export interface StorageUploadResult {
  url: string;
  wasCompressed: boolean;
  originalBytes: number;
  finalBytes: number;
}

const DEFAULT_CHUNK_BYTES = 128 * 1024; // 128 KB: resilient against DPI/proxy resets
const MICRO_CHUNK_BYTES = 48 * 1024; // 48 KB fallback for severely degraded 2G/3G links
const CHUNK_TIMEOUT_MS = 30_000;
const CONTROL_TIMEOUT_MS = 20_000;
const CHUNK_RETRY_DELAYS_MS = [500, 1200, 2400, 4000, 6500, 9000];
const CONTROL_RETRY_DELAYS_MS = [600, 1400, 2800, 5000];

class RetryableUploadError extends Error {
  status?: number;
  missingChunks?: number[];
  constructor(message: string, status?: number, missingChunks?: number[]) {
    super(message);
    this.name = 'RetryableUploadError';
    this.status = status;
    this.missingChunks = missingChunks;
  }
}

function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function withJitter(baseMs: number): number {
  return baseMs + Math.floor(Math.random() * 280);
}

async function waitUntilOnline(maxWaitMs = 25_000): Promise<void> {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return;
  if (navigator.onLine !== false) return;

  await new Promise<void>((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      window.removeEventListener('online', finish);
      clearTimeout(timer);
      resolve();
    };
    const timer = window.setTimeout(finish, maxWaitMs);
    window.addEventListener('online', finish, { once: true });
  });
}

async function computeSha256Hex(buffer: ArrayBuffer | Uint8Array): Promise<string | null> {
  try {
    if (typeof crypto === 'undefined' || !crypto.subtle) return null;
    const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    const copied = new Uint8Array(bytes.byteLength);
    copied.set(bytes);
    const digest = await crypto.subtle.digest('SHA-256', copied.buffer);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  } catch {
    return null;
  }
}

function formatRequestIdSuffix(parsed: any): string {
  return typeof parsed?.requestId === 'string' && parsed.requestId.trim()
    ? ` (کد پیگیری: ${parsed.requestId.trim()})`
    : '';
}

function extractRetryableStatusError(status: number, parsed: any): Error {
  const reqSuffix = formatRequestIdSuffix(parsed);
  if (status === 413) {
    return new RetryableUploadError(`قطعه ارسالی از سقف موقت پراکسی بزرگ‌تر بود (HTTP 413).${reqSuffix}`, 413);
  }
  if (status === 422 || status === 408 || status === 429 || status === 502 || status === 503 || status === 504) {
    return new RetryableUploadError(
      `${parsed?.error || 'اختلال موقت شبکه یا پراکسی سرور هنگام انتقال داده؛ در حال تلاش مجدد...'}${reqSuffix}`,
      status
    );
  }
  if (status === 409 && Array.isArray(parsed?.missingChunks)) {
    return new RetryableUploadError(
      `${parsed?.error || 'برخی قطعات نیاز به ارسال مجدد دارند.'}${reqSuffix}`,
      409,
      parsed.missingChunks
    );
  }
  return new Error(`${parsed?.error || `آپلود تصویر ناموفق بود (${status || 'network'}).`}${reqSuffix}`);
}

async function requestJsonWithRetry(
  url: string,
  init: RequestInit,
  retryDelays = CONTROL_RETRY_DELAYS_MS
): Promise<any> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retryDelays.length; attempt++) {
    await waitUntilOnline();
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), CONTROL_TIMEOUT_MS) : null;
    const cacheBustUrl = `${url}${url.includes('?') ? '&' : '?'}_a=${attempt}`;
    try {
      const response = await fetch(cacheBustUrl, {
        ...init,
        credentials: 'same-origin',
        cache: 'no-store',
        signal: controller?.signal,
        headers: {
          ...(init.headers || {}),
          'X-Requested-With': 'XMLHttpRequest',
        },
      });
      const parsed = await response.json().catch(() => ({}));
      if (response.ok) return parsed;
      throw extractRetryableStatusError(response.status, parsed);
    } catch (err: any) {
      const isAbortTimeout = err?.name === 'AbortError';
      const isNetworkFail = !(err instanceof RetryableUploadError) && (isAbortTimeout || err instanceof TypeError || err?.message === 'Failed to fetch');
      const shouldRetry = (err instanceof RetryableUploadError || isNetworkFail) && attempt < retryDelays.length;
      if (shouldRetry) {
        lastError = err;
        await sleepMs(withJitter(retryDelays[attempt]));
        continue;
      }
      if (isAbortTimeout || isNetworkFail) {
        throw new RetryableUploadError(
          'ارتباط با سرور هنگام هماهنگی آپلود برقرار نشد (قطع موقت اینترنت یا ناپایداری شبکه).'
        );
      }
      throw err;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
  throw lastError instanceof Error ? lastError : new RetryableUploadError('ارتباط با سرور ناموفق بود.');
}

function sendChunkViaXhr(
  url: string,
  chunkBytes: Uint8Array,
  chunkSha256: string | null,
  onSliceProgress: (loadedFraction: number) => void
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url, true);
    xhr.withCredentials = true;
    xhr.timeout = CHUNK_TIMEOUT_MS;
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');
    xhr.setRequestHeader('X-Requested-With', 'XMLHttpRequest');
    if (chunkSha256) {
      xhr.setRequestHeader('X-Chunk-Sha256', chunkSha256);
    }
    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        onSliceProgress(Math.min(1, ev.loaded / ev.total));
      }
    };
    xhr.onload = () => {
      let parsed: any = {};
      try {
        parsed = JSON.parse(xhr.responseText || '{}');
      } catch {
        parsed = {};
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        onSliceProgress(1);
        resolve();
        return;
      }
      reject(extractRetryableStatusError(xhr.status, parsed));
    };
    xhr.onerror = () =>
      reject(
        new RetryableUploadError(
          'قطع لحظه‌ای شبکه یا ریست شدن سوکت هنگام ارسال قطعه تصویر.'
        )
      );
    xhr.ontimeout = () =>
      reject(new RetryableUploadError('تاخیر بیش از حد در ارسال قطعه تصویر (Timeout).'));
    xhr.onabort = () => reject(new Error('آپلود تصویر لغو شد.'));
    const bodyCopy = new Uint8Array(chunkBytes.byteLength);
    bodyCopy.set(chunkBytes);
    xhr.send(new Blob([bodyCopy], { type: 'application/octet-stream' }));
  });
}

async function sendChunkViaFetch(
  url: string,
  chunkBytes: Uint8Array,
  chunkSha256: string | null,
  onSliceProgress: (loadedFraction: number) => void
): Promise<void> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), CHUNK_TIMEOUT_MS) : null;
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/octet-stream',
      'X-Requested-With': 'XMLHttpRequest',
    };
    if (chunkSha256) headers['X-Chunk-Sha256'] = chunkSha256;
    const bodyCopy = new Uint8Array(chunkBytes.byteLength);
    bodyCopy.set(chunkBytes);
    const response = await fetch(url, {
      method: 'PUT',
      credentials: 'same-origin',
      cache: 'no-store',
      headers,
      body: new Blob([bodyCopy], { type: 'application/octet-stream' }),
      signal: controller?.signal,
    });
    const parsed = await response.json().catch(() => ({}));
    if (response.ok) {
      onSliceProgress(1);
      return;
    }
    throw extractRetryableStatusError(response.status, parsed);
  } catch (err: any) {
    if (err instanceof RetryableUploadError) throw err;
    if (err?.name === 'AbortError' || err instanceof TypeError || err?.message === 'Failed to fetch') {
      throw new RetryableUploadError('قطع موقت اتصال یا ناپایداری پراکسی هنگام ارسال قطعه تصویر.');
    }
    throw err;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function uploadSingleChunkResilient(
  uploadId: string,
  chunkIndex: number,
  chunkBytes: Uint8Array,
  onSliceProgress: (fraction: number) => void
): Promise<void> {
  const chunkSha = await computeSha256Hex(chunkBytes);
  let lastError: unknown;

  for (let attempt = 0; attempt <= CHUNK_RETRY_DELAYS_MS.length; attempt++) {
    await waitUntilOnline();
    const url = `/api/local-storage/chunk/${encodeURIComponent(uploadId)}/${chunkIndex}?attempt=${attempt}`;
    // Alternate between XHR (has byte-level upload progress) and fetch(cache: no-store) to break stuck HTTP/3 or Keep-Alive sockets
    const useFetch = attempt % 2 === 1 || typeof XMLHttpRequest === 'undefined';
    try {
      if (useFetch) {
        await sendChunkViaFetch(url, chunkBytes, chunkSha, onSliceProgress);
      } else {
        await sendChunkViaXhr(url, chunkBytes, chunkSha, onSliceProgress);
      }
      return;
    } catch (err: any) {
      if (!(err instanceof RetryableUploadError)) {
        throw err;
      }
      lastError = err;
      if (attempt < CHUNK_RETRY_DELAYS_MS.length) {
        await sleepMs(withJitter(CHUNK_RETRY_DELAYS_MS[attempt]));
        continue;
      }
    }
  }

  // Final status reconciliation: verify if the server actually persisted the chunk despite response drop
  try {
    const statusRes = await requestJsonWithRetry(
      `/api/local-storage/status/${encodeURIComponent(uploadId)}`,
      { method: 'GET' },
      [500]
    );
    if (Array.isArray(statusRes?.receivedChunks) && statusRes.receivedChunks.includes(chunkIndex)) {
      onSliceProgress(1);
      return;
    }
  } catch {
    // ignore reconciliation failure
  }

  throw lastError instanceof Error
    ? lastError
    : new RetryableUploadError('ارسال قطعه تصویر با وجود تلاش‌های مجدد ناموفق بود.');
}

async function runChunkedSessionUpload(
  bytes: Uint8Array,
  totalSha256: string | null,
  chunkSize: number,
  category: 'catalog' | 'chat-attachment' | 'review-attachment',
  onProgress?: (percent: number) => void
): Promise<string> {
  const totalSize = bytes.byteLength;
  const totalChunks = Math.max(1, Math.ceil(totalSize / chunkSize));

  const initRes = await requestJsonWithRetry('/api/local-storage/init', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      totalSize,
      chunkSize,
      totalChunks,
      category,
      ...(totalSha256 ? { totalSha256 } : {}),
    }),
  });

  const uploadId = String(initRes?.uploadId || '');
  if (!uploadId) {
    throw new RetryableUploadError('نشست آپلود سرور ایجاد نشد.');
  }

  const updateChunkProgress = (chunkIndex: number, sliceFraction: number) => {
    if (!onProgress) return;
    const baseDone = chunkIndex * chunkSize;
    const sliceLen = Math.min(chunkSize, totalSize - baseDone);
    const totalDone = Math.min(totalSize, baseDone + sliceLen * sliceFraction);
    const mapped = Math.min(94, Math.max(24, Math.round(24 + (totalDone / totalSize) * 70)));
    onProgress(mapped);
  };

  try {
    for (let idx = 0; idx < totalChunks; idx++) {
      const start = idx * chunkSize;
      const end = Math.min(totalSize, start + chunkSize);
      const slice = bytes.subarray(start, end);
      await uploadSingleChunkResilient(uploadId, idx, slice, (frac) => updateChunkProgress(idx, frac));
    }

    onProgress?.(96);

    for (let repairPass = 0; repairPass < 2; repairPass++) {
      try {
        const completeRes = await requestJsonWithRetry(
          `/api/local-storage/complete/${encodeURIComponent(uploadId)}`,
          { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }
        );
        if (typeof completeRes?.url === 'string') {
          onProgress?.(99);
          return completeRes.url;
        }
        throw new Error(completeRes?.error || 'تکمیل و تایید تصویر در سرور ناموفق بود.');
      } catch (err: any) {
        if (err instanceof RetryableUploadError && err.status === 409 && Array.isArray(err.missingChunks) && err.missingChunks.length > 0) {
          for (const missingIdx of err.missingChunks) {
            if (missingIdx >= 0 && missingIdx < totalChunks) {
              const start = missingIdx * chunkSize;
              const end = Math.min(totalSize, start + chunkSize);
              await uploadSingleChunkResilient(uploadId, missingIdx, bytes.subarray(start, end), () => {});
            }
          }
          continue;
        }
        throw err;
      }
    }

    throw new RetryableUploadError('تایید نهایی قطعات تصویر در سرور کامل نشد.');
  } catch (err) {
    // Best-effort cleanup of abandoned temp directory
    fetch(`/api/local-storage/abort/${encodeURIComponent(uploadId)}`, {
      method: 'DELETE',
      credentials: 'same-origin',
      headers: { 'X-Requested-With': 'XMLHttpRequest' },
      keepalive: true,
    }).catch(() => {});
    throw err;
  }
}

export async function uploadImageWithDetails(
  imageOrFile: File | Blob | string,
  _filename?: string,
  options: StorageUploadOptions = {}
): Promise<StorageUploadResult> {
  if (typeof imageOrFile === 'string') {
    const trimmed = imageOrFile.trim();
    if (
      (localAuthMode && /^\/media\/[a-zA-Z0-9_-]{1,100}\/[0-9a-f-]{36}\.(?:jpg|png|webp)$/.test(trimmed)) ||
      /^https?:\/\//.test(trimmed)
    ) {
      options.onProgress?.(100);
      return { url: trimmed, wasCompressed: false, originalBytes: 0, finalBytes: 0 };
    }
    if (trimmed.startsWith('data:')) {
      throw new Error('استفاده از رشته Base64 در پروژه مجاز نیست. لطفاً فایل تصویر را مستقیماً آپلود کنید.');
    }
    throw new Error('آدرس تصویر نامعتبر است. لطفاً فایل تصویر را انتخاب کنید.');
  }

  if (!localAuthMode) throw new Error('فضای ذخیره‌سازی محلی فعال نیست.');

  const category: 'catalog' | 'chat-attachment' | 'review-attachment' =
    options.category === 'chat-attachment'
      ? 'chat-attachment'
      : options.category === 'review-attachment'
        ? 'review-attachment'
        : 'catalog';
  const effectiveMaxBytes =
    category === 'chat-attachment'
      ? Math.min(options.maxBytes ?? 1024 * 1024, 1024 * 1024)
      : category === 'review-attachment'
        ? Math.min(options.maxBytes ?? 2 * 1024 * 1024, 2 * 1024 * 1024)
        : (options.maxBytes ?? MAX_FILE_SIZE_BYTES);

  options.onProgress?.(8);
  let compressed = await compressImageToBlob(imageOrFile, {
    maxDimension: options.maxDimension ?? (category === 'catalog' ? 2560 : 1280),
    quality: options.quality ?? (category === 'catalog' ? 0.92 : 0.84),
    targetMaxSizeBytes: effectiveMaxBytes,
  });
  if ((category === 'chat-attachment' || category === 'review-attachment') && compressed.blob.size > effectiveMaxBytes) {
    compressed = await compressImageToBlob(compressed.blob, {
      maxDimension: category === 'chat-attachment' ? 900 : 1080,
      quality: 0.72,
      mimeType: 'image/jpeg',
      targetMaxSizeBytes: effectiveMaxBytes,
    });
  }
  if ((category === 'chat-attachment' || category === 'review-attachment') && compressed.blob.size > effectiveMaxBytes) {
    throw new Error(
      category === 'chat-attachment'
        ? 'حجم تصویر در چت نباید بیشتر از ۱ مگابایت باشد.'
        : 'حجم تصویر نظر نباید بیشتر از ۲ مگابایت باشد.'
    );
  }
  options.onProgress?.(20);

  // Detach bytes completely into an in-memory Uint8Array so OS/cloud file handles cannot trigger ERR_UPLOAD_FILE_CHANGED
  const rawBuffer = await compressed.blob.arrayBuffer();
  const bytes = new Uint8Array(rawBuffer);
  const totalSha256 = await computeSha256Hex(bytes);
  options.onProgress?.(24);

  const primaryChunkSize = Math.min(DEFAULT_CHUNK_BYTES, Math.max(bytes.byteLength, 1));
  try {
    const url = await runChunkedSessionUpload(bytes, totalSha256, primaryChunkSize, category, options.onProgress);
    options.onProgress?.(100);
    return {
      url,
      wasCompressed: compressed.wasCompressed,
      originalBytes: compressed.originalBytes,
      finalBytes: compressed.finalBytes,
    };
  } catch (primaryErr: any) {
    // If network/proxy rejected or stalled 128 KB chunks, automatically downgrade to 48 KB micro-chunks
    const shouldTryMicroChunks =
      primaryErr instanceof RetryableUploadError && bytes.byteLength > MICRO_CHUNK_BYTES;
    if (!shouldTryMicroChunks) {
      throw primaryErr instanceof Error
        ? primaryErr
        : new Error('خطای شبکه در آپلود تصویر رخ داد.');
    }

    options.onProgress?.(24);
    const url = await runChunkedSessionUpload(bytes, totalSha256, MICRO_CHUNK_BYTES, category, options.onProgress);
    options.onProgress?.(100);
    return {
      url,
      wasCompressed: compressed.wasCompressed,
      originalBytes: compressed.originalBytes,
      finalBytes: compressed.finalBytes,
    };
  }
}

export async function uploadImageToStorage(
  imageOrFile: File | Blob | string,
  filename?: string,
  options: StorageUploadOptions = {}
): Promise<string> {
  return (await uploadImageWithDetails(imageOrFile, filename, options)).url;
}

export async function deleteImageFromStorage(imageUrl: string): Promise<boolean> {
  if (!localAuthMode || !imageUrl || typeof imageUrl !== 'string') return false;
  const match = imageUrl.match(/^\/media\/([a-zA-Z0-9_-]{1,100})\/([0-9a-f-]{36}\.(?:jpg|png|webp))$/);
  if (!match) return false;
  const response = await fetch(`/api/local-storage/${match[1]}/${match[2]}`, {
    method: 'DELETE',
    credentials: 'same-origin',
    headers: { 'X-Requested-With': 'XMLHttpRequest' },
  });
  if (!response.ok) throw new Error('حذف تصویر ناموفق بود.');
  return true;
}
