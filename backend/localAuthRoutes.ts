import express from 'express';
import pg from 'pg';
import {
  assertUniqueStoreName,
  authenticatePassword,
  getAllowedAdminEmail,
  hasLocalPassword,
  resolveLocalSession,
  revokeLocalSession,
} from './localAuth';
import {
  isRequestOriginAllowed,
  logError,
  logWarn,
  maskEmailForLog,
  resolveClientIp,
  sendErrorResponse,
} from './logger';
import { EmailLoginLockoutTracker } from './phase1Security';
import { invalidatePublicBootstrapCache } from './bootstrapCache';
import { containsDangerousPayload, INPUT_LIMITS, sanitizePlainText, validateSafeUrl } from './inputValidation';

export const localAuthEnabled = process.env.LOCAL_AUTH_MODE === 'true';
const poolMaxRaw = Number.parseInt(String(process.env.PG_POOL_MAX || '20'), 10);
const poolMax = Number.isFinite(poolMaxRaw) && poolMaxRaw >= 2 && poolMaxRaw <= 100 ? poolMaxRaw : 20;

let localPool: pg.Pool | null = null;
if (localAuthEnabled) {
  try {
    localPool = new pg.Pool({
      host: process.env.KAFPOOSH_DB_HOST || '127.0.0.1',
      port: Number(process.env.KAFPOOSH_DB_PORT || 55432),
      database: process.env.KAFPOOSH_DB_NAME,
      user: process.env.KAFPOOSH_DB_USER,
      password: process.env.KAFPOOSH_DB_PASSWORD,
      max: poolMax,
      connectionTimeoutMillis: 5000,
      idleTimeoutMillis: 30_000,
      statement_timeout: 15_000,
    });
  } catch {
    console.warn('DB not connected — mock active');
    localPool = {
      query: async () => ({ rows: [], rowCount: 0 }),
      connect: async () => ({ query: async () => ({ rows: [], rowCount: 0 }), release: () => {} }),
      on: () => {},
      end: async () => {},
    } as unknown as pg.Pool;
  }
}
export { localPool };

if (localPool) {
  localPool.on('error', (err) => {
    logError({ category: 'postgres', action: 'POOL_IDLE_ERROR', message: 'PostgreSQL pool error' }, err);
  });
}

const cookieName = 'npv_session';
export function localSessionToken(req: express.Request): string {
  const match = (req.headers.cookie || '').match(/(?:^|;\s*)npv_session=([A-Za-z0-9_-]{43})(?:;|$)/);
  return match?.[1] || '';
}

function consumeRateBucket(bucketMap: Map<string, number[]>, key: string, windowMs: number, max: number): boolean {
  const now = Date.now();
  const cutoff = now - windowMs;
  const recent = (bucketMap.get(key) || []).filter(time => time > cutoff);
  if (recent.length >= max) {
    bucketMap.set(key, recent);
    return false;
  }
  recent.push(now);
  bucketMap.set(key, recent);
  if (bucketMap.size > 5000) {
    for (const [entryKey, times] of bucketMap) {
      if (!times.length || times[times.length - 1] <= cutoff) bucketMap.delete(entryKey);
    }
  }
  return true;
}

export const localAuthRouter = express.Router();
const credentialAttempts = new Map<string, number[]>();
const adminActionAttempts = new Map<string, number[]>();
const emailLoginLockout = new EmailLoginLockoutTracker({
  maxFailures: 10,
  windowMs: 15 * 60_000,
  lockoutMs: 15 * 60_000,
});

function credentialRateLimit(req: express.Request, res: express.Response, next: express.NextFunction) {
  const key = `${req.path}:${resolveClientIp(req)}`;
  if (!consumeRateBucket(credentialAttempts, key, 15 * 60_000, 30)) {
    return sendErrorResponse(
      res,
      429,
      'تعداد تلاش‌های ورود یا ثبت‌نام بیش از حد مجاز است. لطفاً ۱۵ دقیقه بعد تلاش کنید.'
    );
  }
  return next();
}

localAuthRouter.use((req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!localPool) return sendErrorResponse(res, 503, 'Local authentication is not enabled.');
  if (req.method !== 'GET') {
    const origin = req.get('origin');
    if (origin && !isRequestOriginAllowed(req, origin, { localAuthEnabled })) {
      return sendErrorResponse(res, 403, 'Invalid origin.');
    }
    if (!req.is('application/json')) return sendErrorResponse(res, 415, 'JSON is required.');
  }
  next();
});

export function setLocalSessionCookie(req: express.Request, res: express.Response, token: string, expiresAt: Date) {
  res.cookie(cookieName, token, { httpOnly: true, sameSite: 'strict', secure: req.secure, path: '/', expires: expiresAt });
}
const setSessionCookie = setLocalSessionCookie;

// NOTE: POST /api/local-auth/register is handled in server.ts after OTP challenge helpers
// so new email accounts remain unverified until the 6-digit activation code is confirmed.

localAuthRouter.post('/login', credentialRateLimit, async (req, res) => {
  if (!localPool) return sendErrorResponse(res, 503, 'Authentication service unavailable.');
  const { email, password } = req.body || {};
  if (typeof email !== 'string' || typeof password !== 'string') {
    return sendErrorResponse(res, 400, 'Invalid credentials.');
  }

  const lockState = emailLoginLockout.checkLocked(email);
  if (lockState.locked) {
    res.setHeader('Retry-After', String(lockState.retryAfterSec));
    logWarn(
      {
        category: 'auth',
        action: 'EMAIL_LOGIN_LOCKED',
        message: 'Account login temporarily locked due to repeated failures',
        statusCode: 429,
        meta: { email: maskEmailForLog(email), retryAfterSec: lockState.retryAfterSec },
      },
      req
    );
    return sendErrorResponse(
      res,
      429,
      'تعداد تلاش‌های ناموفق ورود برای این ایمیل بیش از حد مجاز است. لطفاً ۱۵ دقیقه بعد تلاش کنید.'
    );
  }

  try {
    const session = await authenticatePassword(localPool, email, password).catch(err => {
      if (err?.message === 'Invalid email') return null;
      throw err;
    });
    if (!session) {
      const updatedLock = emailLoginLockout.recordFailure(email);
      if (updatedLock.locked) {
        logWarn(
          {
            category: 'auth',
            action: 'EMAIL_LOGIN_LOCKED_TRIGGERED',
            message: 'Account login lockout triggered after repeated failures',
            statusCode: 401,
            meta: { email: maskEmailForLog(email), retryAfterSec: updatedLock.retryAfterSec },
          },
          req
        );
      }
      return sendErrorResponse(res, 401, 'Invalid credentials or account unavailable.');
    }
    emailLoginLockout.clearSuccess(email);
    if (session.emailNotVerified) {
      return sendErrorResponse(
        res,
        403,
        'ایمیل شما هنوز تایید نشده است. لطفاً ابتدا کد فعال‌سازی ارسال‌شده به ایمیلتان را وارد کنید.',
        { code: 'EMAIL_NOT_VERIFIED', email: session.email }
      );
    }
    setSessionCookie(req, res, session.token, session.expiresAt);
    return res.json({ user: await resolveLocalSession(localPool, session.token) });
  } catch (err) {
    logError({ category: 'auth', action: 'LOGIN_FAILED', message: 'Local login failed', statusCode: 503 }, err, req);
    return sendErrorResponse(res, 503, 'Authentication service unavailable.');
  }
});

localAuthRouter.get('/session', async (req, res) => {
  if (!localPool) return sendErrorResponse(res, 503, 'Authentication service unavailable.');
  try {
    const token = localSessionToken(req);
    const user = token ? await resolveLocalSession(localPool, token) : null;
    const hasPassword = user ? await hasLocalPassword(localPool, user.uid) : false;
    return res.json({
      user,
      hasPassword,
      adminEmailLocked: Boolean(getAllowedAdminEmail()),
    });
  } catch (err) {
    logError({ category: 'auth', action: 'SESSION_LOOKUP_FAILED', message: 'Session check failed', statusCode: 503 }, err, req);
    return sendErrorResponse(res, 503, 'Authentication service unavailable.');
  }
});

localAuthRouter.post('/change-password', credentialRateLimit, async (_req, res) => {
  return res.status(403).json({
    error: 'تغییر رمز عبور نیازمند دریافت و تایید کد ۶ رقمی از طریق ایمیل حساب کاربری است.',
    code: 'EMAIL_VERIFICATION_REQUIRED',
  });
});

localAuthRouter.post('/logout', async (req, res) => {
  if (!localPool) return sendErrorResponse(res, 503, 'Authentication service unavailable.');
  try {
    const token = localSessionToken(req);
    if (token) await revokeLocalSession(localPool, token);
    res.clearCookie(cookieName, { httpOnly: true, sameSite: 'strict', secure: req.secure, path: '/' });
    return res.json({ ok: true });
  } catch (err) {
    logError({ category: 'auth', action: 'LOGOUT_FAILED', message: 'Logout failed', statusCode: 503 }, err, req);
    return sendErrorResponse(res, 503, 'Authentication service unavailable.');
  }
});

localAuthRouter.get('/users', async (req, res) => {
  if (!localPool) return sendErrorResponse(res, 503, 'User service unavailable.');
  try {
    const admin = await resolveLocalSession(localPool, localSessionToken(req));
    if (!admin) return res.sendStatus(401);
    if (admin.role !== 'admin') return res.sendStatus(403);
    const { rows } = await localPool.query('SELECT * FROM public.users ORDER BY created_at DESC LIMIT 1000');
    return res.json({ users: rows });
  } catch (err) {
    logError({ category: 'auth', action: 'LIST_USERS_FAILED', message: 'Users fetch failed', statusCode: 503 }, err, req);
    return sendErrorResponse(res, 503, 'User service unavailable.');
  }
});

const adminProfileFields = ['display_name', 'display_name_en', 'allowed_categories', 'max_image_size_mb', 'upload_limit', 'max_collections', 'membership_expires_at', 'is_suspended', 'ban_reason', 'allow_direct_chat', 'location', 'company_logo', 'company_slogan', 'company_description', 'custom_menu_config', 'default_language', 'store_sort_order'];
const ownProfileFields = ['company_logo', 'company_slogan', 'company_description', 'favorites'];
localAuthRouter.post('/users/:uid/profile', async (req, res) => {
  if (!localPool) return res.sendStatus(503);
  try {
    const actor = await resolveLocalSession(localPool, localSessionToken(req));
    if (!actor) return res.sendStatus(401);
    if (!consumeRateBucket(adminActionAttempts, `profile:${actor.uid}`, 15 * 60_000, 600)) {
      return res.status(429).json({ error: 'تعداد تغییرات پروفایل در چند دقیقه گذشته بسیار بالا بوده است؛ لطفاً چند لحظه صبر کنید.' });
    }
    const data = req.body;
    if (!data || typeof data !== 'object' || Array.isArray(data)) return res.status(400).json({ error: 'Invalid profile.' });
    const keys = Object.keys(data);
    const allowed = actor.role === 'admin' ? [...adminProfileFields, ...(actor.uid === req.params.uid ? ownProfileFields : [])] : actor.uid === req.params.uid ? ownProfileFields : [];
    if (!keys.length || keys.some(key => !allowed.includes(key))) return res.status(403).json({ error: 'Profile fields not permitted.' });
    if (actor.role === 'admin' && actor.uid === req.params.uid && keys.includes('is_suspended')) return res.status(403).json({ error: 'Cannot suspend your own administrator account.' });
    for (const key of keys) {
      const value = data[key];
      if (['allowed_categories', 'favorites'].includes(key)) {
        const limit = key === 'favorites' ? 200 : 500;
        const idPattern = key === 'favorites' ? /^[a-zA-Z0-9_-]{1,120}$/ : /^[a-zA-Z0-9_-]{1,150}$/;
        if (!Array.isArray(value) || value.length > limit || value.some(item => typeof item !== 'string' || !idPattern.test(item) || containsDangerousPayload(item))) {
          return res.status(400).json({ error: 'Invalid profile value.' });
        }
        if (key === 'favorites') {
          data[key] = Array.from(new Set(value));
        }
      }
      if (['is_suspended', 'allow_direct_chat'].includes(key) && typeof value !== 'boolean') return res.status(400).json({ error: 'Invalid profile value.' });
      if (['upload_limit', 'max_collections', 'store_sort_order'].includes(key) && (!Number.isSafeInteger(value) || value < 0 || value > 100000)) return res.status(400).json({ error: 'Invalid profile value.' });
      if (key === 'max_image_size_mb' && (typeof value !== 'number' || !Number.isFinite(value) || value <= 0 || value > 100)) return res.status(400).json({ error: 'Invalid profile value.' });
      if (key === 'membership_expires_at' && value !== null && (!Number.isSafeInteger(value) || value < 0)) return res.status(400).json({ error: 'Invalid profile value.' });
      if (key === 'company_logo') {
        const logoRes = validateSafeUrl(value ?? '', { allowRelative: true, maxLength: INPUT_LIMITS.url });
        if (!logoRes.ok) return res.status(400).json({ error: logoRes.reason || 'Invalid company logo URL.' });
        data[key] = logoRes.value;
      } else if (['display_name', 'display_name_en', 'ban_reason', 'location', 'company_slogan', 'company_description', 'default_language'].includes(key) && value !== null) {
        const max =
          key === 'company_description' || key === 'ban_reason'
            ? INPUT_LIMITS.description
            : key === 'location'
            ? INPUT_LIMITS.address
            : key === 'default_language'
            ? 10
            : INPUT_LIMITS.title;
        const textRes = sanitizePlainText(value, max, { multiline: key === 'company_description' || key === 'ban_reason' });
        if (!textRes.ok) return res.status(400).json({ error: textRes.reason || 'Invalid profile value.' });
        data[key] = textRes.value;
      }
      if (key === 'custom_menu_config') {
        const serialized = value && typeof value === 'object' && !Array.isArray(value) ? JSON.stringify(value) : '';
        if (!serialized || serialized.length > 20000 || containsDangerousPayload(serialized)) {
          return res.status(400).json({ error: 'Invalid profile value.' });
        }
      }
    }
    const values = keys.map(key => {
      if (key === 'custom_menu_config') return JSON.stringify(data[key]);
      if ((key === 'display_name' || key === 'display_name_en') && typeof data[key] === 'string') return data[key].trim();
      return data[key];
    });
    const client = await localPool.connect();
    try {
      await client.query('BEGIN');
      const existingTarget = await client.query(
        "SELECT uid, role, display_name, display_name_en FROM public.users WHERE uid = $1 AND (role <> 'admin' OR uid = $2) FOR UPDATE",
        [req.params.uid, actor.uid]
      );
      if (!existingTarget.rowCount) { await client.query('ROLLBACK'); return res.sendStatus(404); }
      const targetRow = existingTarget.rows[0];
      if (keys.includes('display_name') || keys.includes('display_name_en')) {
        const nextFa = keys.includes('display_name') ? String(data.display_name ?? '').trim() : String(targetRow.display_name ?? '').trim();
        const nextEn = keys.includes('display_name_en') ? String(data.display_name_en ?? '').trim() : String(targetRow.display_name_en ?? '').trim();
        if (keys.includes('display_name') && !nextFa && (targetRow.role === 'seller' || targetRow.role === 'admin')) {
          await client.query('ROLLBACK');
          return res.status(400).json({ error: 'نام فارسی فروشگاه نمی‌تواند خالی باشد.' });
        }
        if (targetRow.role === 'seller' || targetRow.role === 'admin') {
          await assertUniqueStoreName(client, req.params.uid, nextFa, nextEn);
        }
      }
      const updated = await client.query(`UPDATE public.users SET ${keys.map((key, index) => `${key} = $${index + 1}`).join(', ')} WHERE uid = $${keys.length + 1} AND (role <> 'admin' OR uid = $${keys.length + 2}) RETURNING *`, [...values, req.params.uid, actor.uid]);
      if (!updated.rowCount) { await client.query('ROLLBACK'); return res.sendStatus(404); }
      if (keys.includes('allowed_categories')) {
        const synced = await client.query("UPDATE public.users SET custom_menu_config = jsonb_set(COALESCE(custom_menu_config, '{}'::jsonb), '{productCategoryAccess}', to_jsonb($1::text[]), true) WHERE uid = $2 RETURNING *", [data.allowed_categories, req.params.uid]);
        updated.rows[0] = synced.rows[0];
      }
      if (keys.includes('display_name') || keys.includes('display_name_en')) {
        await client.query('UPDATE public.products SET seller_name = $1, seller_name_en = $2 WHERE seller_id = $3', [updated.rows[0].display_name, updated.rows[0].display_name_en, req.params.uid]);
        await client.query('UPDATE public.product_reviews SET seller_name = $1 WHERE seller_id = $2', [updated.rows[0].display_name, req.params.uid]);
      }
      await client.query('COMMIT');
      invalidatePublicBootstrapCache();
      return res.json({ user: updated.rows[0] });
    } catch (error: any) {
      await client.query('ROLLBACK').catch(() => {});
      if (error?.code === 'DUPLICATE_STORE_NAME') {
        return res.status(409).json({ error: error.message });
      }
      throw error;
    }
    finally { client.release(); }
  } catch (err: any) {
    if (err?.code === 'DUPLICATE_STORE_NAME') {
      return sendErrorResponse(res, 409, err.message);
    }
    logError({ category: 'auth', action: 'PROFILE_UPDATE_FAILED', message: 'Profile update failed', statusCode: 503, meta: { targetUid: req.params.uid } }, err, req);
    return sendErrorResponse(res, 503, 'Profile could not be updated.');
  }
});

localAuthRouter.post('/users/:uid/role', async (req, res) => {
  if (!localPool) return sendErrorResponse(res, 503, 'User service unavailable.');
  const role = req.body?.role;
  if (role !== 'visitor' && role !== 'seller') return sendErrorResponse(res, 400, 'Invalid account role.');
  try {
    const admin = await resolveLocalSession(localPool, localSessionToken(req));
    if (!admin) return res.sendStatus(401);
    if (admin.role !== 'admin') return res.sendStatus(403);
    if (!consumeRateBucket(adminActionAttempts, `role:${admin.uid}`, 15 * 60_000, 600)) {
      return sendErrorResponse(res, 429, 'تعداد تغییرات نقش در چند دقیقه گذشته بسیار بالا بوده است؛ لطفاً چند لحظه صبر کنید.');
    }
    const client = await localPool.connect();
    try {
      await client.query('BEGIN');
      const existing = await client.query(
        "SELECT uid, role, display_name, display_name_en FROM public.users WHERE uid = $1 AND role <> 'admin' FOR UPDATE",
        [req.params.uid]
      );
      if (!existing.rowCount) { await client.query('ROLLBACK'); return res.sendStatus(404); }
      if (role === 'seller') {
        await assertUniqueStoreName(client, req.params.uid, existing.rows[0].display_name, existing.rows[0].display_name_en);
      }
      await client.query("UPDATE public.users SET role = $1 WHERE uid = $2 AND role <> 'admin'", [role, req.params.uid]);
      await client.query('COMMIT');
      invalidatePublicBootstrapCache();
      return res.json({ ok: true });
    } catch (error: any) {
      await client.query('ROLLBACK').catch(() => {});
      if (error?.code === 'DUPLICATE_STORE_NAME') {
        return sendErrorResponse(res, 409, error.message);
      }
      throw error;
    } finally {
      client.release();
    }
  } catch (err: any) {
    if (err?.code === 'DUPLICATE_STORE_NAME') {
      return sendErrorResponse(res, 409, err.message);
    }
    logError({ category: 'auth', action: 'ROLE_UPDATE_FAILED', message: 'User role update failed', statusCode: 503, meta: { targetUid: req.params.uid } }, err, req);
    return sendErrorResponse(res, 503, 'User service unavailable.');
  }
});
