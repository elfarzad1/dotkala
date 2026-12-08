import express from 'express';
import crypto from 'node:crypto';
import type { Pool } from 'pg';
import { logError, resolveClientIp, sendErrorResponse } from './logger';
import { sanitizePlainText, stripControlAndBidiChars } from './inputValidation';

export interface VisitorAnalyticsAuthContext {
  uid: string;
  role: 'admin' | 'seller' | 'visitor';
  displayName?: string;
}

export interface VisitorLogRecord {
  id: string;
  sessionId: string;
  userId: string | null;
  userRole: string;
  userName: string | null;
  path: string;
  pageType: string;
  entityId: string | null;
  entityTitle: string | null;
  deviceType: 'mobile' | 'tablet' | 'desktop';
  browserName: string;
  osName: string;
  referrerHost: string;
  screenWidth: number | null;
  ipHash: string;
  isBot: boolean;
  createdAt: number;
}

const VALID_PAGE_TYPES = new Set([
  'home',
  'catalog',
  'product',
  'store',
  'blog',
  'cart',
  'ar',
  'studio',
  'about',
  'contact',
  'legal',
  'dashboard',
  'other',
]);

const RUNTIME_HASH_SALT = crypto.randomBytes(24).toString('hex');
const visitRateBuckets = new Map<string, number[]>();
const recentVisitDedup = new Map<string, number>();
const previewVisitorLogs: VisitorLogRecord[] = [];

function hashVisitorIp(ip: string): string {
  const secret = (process.env.OTP_HASH_SECRET || process.env.APP_DATA_ENCRYPTION_KEY || RUNTIME_HASH_SALT).trim();
  return crypto.createHmac('sha256', secret).update(ip || 'unknown').digest('hex').slice(0, 16);
}

function parseUserAgentInfo(uaRaw: string, screenWidth: number | null): {
  deviceType: 'mobile' | 'tablet' | 'desktop';
  browserName: string;
  osName: string;
  isBot: boolean;
} {
  const ua = (uaRaw || '').toLowerCase();
  const isBot = /googlebot|bingbot|yandex|baiduspider|duckduckbot|slurp|facebot|ia_archiver|ahrefsbot|semrushbot|crawler|spider|headlesschrome|lighthouse/.test(ua);

  let deviceType: 'mobile' | 'tablet' | 'desktop' = 'desktop';
  if (/ipad|tablet|playbook|silk|(android(?!.*mobi))/.test(ua)) {
    deviceType = 'tablet';
  } else if (/mobi|iphone|ipod|android.*mobile|opera mini|iemobile/.test(ua)) {
    deviceType = 'mobile';
  } else if (screenWidth != null && screenWidth > 0) {
    if (screenWidth < 640) deviceType = 'mobile';
    else if (screenWidth < 1024) deviceType = 'tablet';
  }

  let osName = 'Other';
  if (/iphone|ipad|ipod/.test(ua)) osName = 'iOS';
  else if (/android/.test(ua)) osName = 'Android';
  else if (/windows/.test(ua)) osName = 'Windows';
  else if (/mac os x|macintosh/.test(ua)) osName = 'macOS';
  else if (/linux/.test(ua)) osName = 'Linux';

  let browserName = 'Other';
  if (/edg\//.test(ua)) browserName = 'Edge';
  else if (/samsungbrowser/.test(ua)) browserName = 'Samsung';
  else if (/opr\/|opera/.test(ua)) browserName = 'Opera';
  else if (/firefox|fxios/.test(ua)) browserName = 'Firefox';
  else if (/chrome|crios/.test(ua)) browserName = 'Chrome';
  else if (/safari/.test(ua)) browserName = 'Safari';

  return { deviceType, browserName, osName, isBot };
}

function parseReferrerHost(rawReferrer: unknown, currentHost: string): string {
  if (typeof rawReferrer !== 'string' || !rawReferrer.trim()) return 'direct';
  try {
    const parsed = new URL(rawReferrer.trim());
    if (!['http:', 'https:'].includes(parsed.protocol)) return 'direct';
    const host = parsed.hostname.toLowerCase();
    if (!host) return 'direct';
    if (currentHost && host === currentHost.toLowerCase().split(':')[0]) return 'internal';
    return host.slice(0, 120);
  } catch {
    return 'direct';
  }
}

function allowVisitRateLimit(req: express.Request): boolean {
  const now = Date.now();
  const windowMs = 60_000;
  const cutoff = now - windowMs;
  const key = resolveClientIp(req);
  const recent = (visitRateBuckets.get(key) || []).filter((ts) => ts > cutoff);
  if (recent.length >= 120) {
    visitRateBuckets.set(key, recent);
    return false;
  }
  recent.push(now);
  visitRateBuckets.set(key, recent);
  if (visitRateBuckets.size > 5000) {
    for (const [k, v] of visitRateBuckets) {
      if (!v.length || v[v.length - 1] <= cutoff) visitRateBuckets.delete(k);
    }
  }
  return true;
}

export function createVisitorAnalyticsRouter(params: {
  pool: Pool | null;
  localAuthEnabled: boolean;
  resolveOptionalActor: (req: express.Request) => Promise<VisitorAnalyticsAuthContext | null>;
  requireAdminActor: (req: express.Request, res: express.Response) => Promise<VisitorAnalyticsAuthContext | null>;
}) {
  const { pool, localAuthEnabled, resolveOptionalActor, requireAdminActor } = params;
  const router = express.Router();

  // Lightweight public page-view beacon
  router.post('/analytics/visit', async (req, res) => {
    if (!allowVisitRateLimit(req)) {
      return res.status(204).end();
    }
    const body = req.body || {};
    const rawPath = typeof body.path === 'string' ? stripControlAndBidiChars(body.path).trim() : '/';
    const cleanPath = (rawPath.startsWith('/') ? rawPath : `/${rawPath}`).slice(0, 300);
    if (cleanPath.startsWith('/api/') || cleanPath.startsWith('/media/')) {
      return res.status(204).end();
    }

    const sessionId =
      typeof body.sessionId === 'string' && /^[a-zA-Z0-9_-]{8,80}$/.test(body.sessionId.trim())
        ? body.sessionId.trim()
        : `anon-${hashVisitorIp(resolveClientIp(req))}`;
    const pageType =
      typeof body.pageType === 'string' && VALID_PAGE_TYPES.has(body.pageType)
        ? body.pageType
        : 'other';
    const entityId =
      typeof body.entityId === 'string' && body.entityId.trim()
        ? stripControlAndBidiChars(body.entityId).trim().slice(0, 120)
        : null;
    const entityTitleCheck =
      typeof body.entityTitle === 'string' && body.entityTitle.trim()
        ? sanitizePlainText(body.entityTitle, 200)
        : { ok: true, value: '' };
    const entityTitle = entityTitleCheck.ok && entityTitleCheck.value ? entityTitleCheck.value : null;
    const screenWidth =
      typeof body.screenWidth === 'number' && Number.isFinite(body.screenWidth) && body.screenWidth > 100 && body.screenWidth < 10000
        ? Math.round(body.screenWidth)
        : null;

    const dedupKey = `${sessionId}::${cleanPath}::${pageType}::${entityId || ''}`;
    const now = Date.now();
    const lastSeen = recentVisitDedup.get(dedupKey);
    if (lastSeen && now - lastSeen < 10_000) {
      return res.status(204).end();
    }
    recentVisitDedup.set(dedupKey, now);
    if (recentVisitDedup.size > 10000) {
      const expireBefore = now - 30_000;
      for (const [k, ts] of recentVisitDedup) {
        if (ts < expireBefore) recentVisitDedup.delete(k);
      }
    }

    const ua = String(req.headers['user-agent'] || '');
    const uaInfo = parseUserAgentInfo(ua, screenWidth);
    if (uaInfo.isBot) {
      return res.status(204).end();
    }

    const referrerHost = parseReferrerHost(body.referrer, String(req.headers.host || ''));
    const ipHash = hashVisitorIp(resolveClientIp(req));
    const actor = await resolveOptionalActor(req).catch(() => null);

    const record: VisitorLogRecord = {
      id: `v-${crypto.randomUUID()}`,
      sessionId,
      userId: actor?.uid || null,
      userRole: actor?.role || 'guest',
      userName: actor?.displayName ? String(actor.displayName).slice(0, 120) : null,
      path: cleanPath,
      pageType,
      entityId,
      entityTitle,
      deviceType: uaInfo.deviceType,
      browserName: uaInfo.browserName,
      osName: uaInfo.osName,
      referrerHost,
      screenWidth,
      ipHash,
      isBot: false,
      createdAt: now,
    };

    if (localAuthEnabled && pool) {
      pool
        .query(
          `INSERT INTO public.visitor_logs
           (id, session_id, user_id, user_role, user_name, path, page_type, entity_id, entity_title,
            device_type, browser_name, os_name, referrer_host, screen_width, ip_hash, is_bot, created_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)`,
          [
            record.id,
            record.sessionId,
            record.userId,
            record.userRole,
            record.userName,
            record.path,
            record.pageType,
            record.entityId,
            record.entityTitle,
            record.deviceType,
            record.browserName,
            record.osName,
            record.referrerHost,
            record.screenWidth,
            record.ipHash,
            record.isBot,
            record.createdAt,
          ]
        )
        .catch(() => {
          // non-blocking telemetry write
        });
    } else {
      previewVisitorLogs.unshift(record);
      if (previewVisitorLogs.length > 2000) previewVisitorLogs.length = 2000;
    }

    return res.status(202).json({ ok: true });
  });

  // Admin: comprehensive visitor analytics dashboard endpoint
  router.get('/admin/visitor-analytics', async (req, res) => {
    const admin = await requireAdminActor(req, res);
    if (!admin) return;

    const rawDays = Number.parseInt(String(req.query.days || '7'), 10);
    const days = [1, 7, 30, 90].includes(rawDays) ? rawDays : 7;
    const now = Date.now();
    const sinceMs = now - days * 24 * 60 * 60 * 1000;
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayStartMs = todayStart.getTime();

    if (!localAuthEnabled || !pool) {
      const windowLogs = previewVisitorLogs.filter((l) => l.createdAt >= sinceMs);
      const todayLogs = previewVisitorLogs.filter((l) => l.createdAt >= todayStartMs);
      const uniqueSessions = new Set(windowLogs.map((l) => l.sessionId)).size;
      const todayUnique = new Set(todayLogs.map((l) => l.sessionId)).size;
      const guestViews = windowLogs.filter((l) => l.userRole === 'guest').length;
      const arViews = windowLogs.filter((l) => l.pageType === 'ar' || l.pageType === 'studio').length;

      const deviceMap = new Map<string, number>();
      const pageTypeMap = new Map<string, number>();
      const refMap = new Map<string, number>();
      const prodMap = new Map<string, { entityId: string; title: string; count: number; unique: Set<string> }>();
      const storeMap = new Map<string, { entityId: string; title: string; count: number }>();
      const dayMap = new Map<string, { views: number; sessions: Set<string> }>();

      for (const l of windowLogs) {
        deviceMap.set(l.deviceType, (deviceMap.get(l.deviceType) || 0) + 1);
        pageTypeMap.set(l.pageType, (pageTypeMap.get(l.pageType) || 0) + 1);
        refMap.set(l.referrerHost, (refMap.get(l.referrerHost) || 0) + 1);
        const dayKey = new Date(l.createdAt).toISOString().slice(0, 10);
        const dayItem = dayMap.get(dayKey) || { views: 0, sessions: new Set<string>() };
        dayItem.views++;
        dayItem.sessions.add(l.sessionId);
        dayMap.set(dayKey, dayItem);

        if ((l.pageType === 'product' || l.pageType === 'ar') && l.entityId) {
          const item = prodMap.get(l.entityId) || {
            entityId: l.entityId,
            title: l.entityTitle || l.entityId,
            count: 0,
            unique: new Set<string>(),
          };
          item.count++;
          item.unique.add(l.sessionId);
          prodMap.set(l.entityId, item);
        }
        if (l.pageType === 'store' && l.entityId) {
          const item = storeMap.get(l.entityId) || {
            entityId: l.entityId,
            title: l.entityTitle || l.entityId,
            count: 0,
          };
          item.count++;
          storeMap.set(l.entityId, item);
        }
      }

      return res.json({
        days,
        summary: {
          totalViews: windowLogs.length,
          uniqueSessions,
          guestViews,
          loggedInViews: windowLogs.length - guestViews,
          todayViews: todayLogs.length,
          todayUniqueSessions: todayUnique,
          arViews,
        },
        dailySeries: Array.from(dayMap.entries())
          .sort((a, b) => a[0].localeCompare(b[0]))
          .map(([day, val]) => ({ day, views: val.views, uniqueVisitors: val.sessions.size })),
        byDevice: Array.from(deviceMap.entries()).map(([device, count]) => ({ device, count })),
        byPageType: Array.from(pageTypeMap.entries())
          .sort((a, b) => b[1] - a[1])
          .map(([pageType, count]) => ({ pageType, count })),
        topProducts: Array.from(prodMap.values())
          .sort((a, b) => b.count - a.count)
          .slice(0, 15)
          .map((p) => ({
            productId: p.entityId,
            title: p.title,
            views: p.count,
            uniqueVisitors: p.unique.size,
            imageUrl: null,
            sellerName: null,
          })),
        topStores: Array.from(storeMap.values())
          .sort((a, b) => b.count - a.count)
          .slice(0, 10)
          .map((s) => ({ storeId: s.entityId, title: s.title, views: s.count })),
        topReferrers: Array.from(refMap.entries())
          .sort((a, b) => b[1] - a[1])
          .slice(0, 10)
          .map(([referrer, count]) => ({ referrer, count })),
        recentLogs: windowLogs.slice(0, 60),
      });
    }

    try {
      const [
        summaryRes,
        todayRes,
        dailyRes,
        deviceRes,
        pageTypeRes,
        topProductsRes,
        topStoresRes,
        referrerRes,
        recentRes,
      ] = await Promise.all([
        pool.query(
          `SELECT
             COUNT(*)::int AS total_views,
             COUNT(DISTINCT session_id)::int AS unique_sessions,
             COUNT(*) FILTER (WHERE user_role = 'guest')::int AS guest_views,
             COUNT(*) FILTER (WHERE user_role <> 'guest')::int AS logged_in_views,
             COUNT(*) FILTER (WHERE page_type IN ('ar', 'studio'))::int AS ar_views
           FROM public.visitor_logs
           WHERE created_at >= $1 AND NOT is_bot`,
          [sinceMs]
        ),
        pool.query(
          `SELECT
             COUNT(*)::int AS today_views,
             COUNT(DISTINCT session_id)::int AS today_unique_sessions
           FROM public.visitor_logs
           WHERE created_at >= $1 AND NOT is_bot`,
          [todayStartMs]
        ),
        pool.query(
          `SELECT
             to_char(to_timestamp(created_at / 1000.0) AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day,
             COUNT(*)::int AS views,
             COUNT(DISTINCT session_id)::int AS unique_visitors
           FROM public.visitor_logs
           WHERE created_at >= $1 AND NOT is_bot
           GROUP BY 1
           ORDER BY 1 ASC`,
          [sinceMs]
        ),
        pool.query(
          `SELECT device_type AS device, COUNT(*)::int AS count
           FROM public.visitor_logs
           WHERE created_at >= $1 AND NOT is_bot
           GROUP BY device_type
           ORDER BY count DESC`,
          [sinceMs]
        ),
        pool.query(
          `SELECT page_type, COUNT(*)::int AS count
           FROM public.visitor_logs
           WHERE created_at >= $1 AND NOT is_bot
           GROUP BY page_type
           ORDER BY count DESC`,
          [sinceMs]
        ),
        pool.query(
          `SELECT
             v.entity_id AS product_id,
             COALESCE(MAX(p.title_fa), MAX(v.entity_title), v.entity_id) AS title,
             MAX(p.image_url) AS image_url,
             MAX(p.seller_name) AS seller_name,
             COUNT(*)::int AS views,
             COUNT(DISTINCT v.session_id)::int AS unique_visitors
           FROM public.visitor_logs v
           LEFT JOIN public.products p ON p.id = v.entity_id
           WHERE v.created_at >= $1
             AND NOT v.is_bot
             AND v.page_type IN ('product', 'ar')
             AND v.entity_id IS NOT NULL
           GROUP BY v.entity_id
           ORDER BY views DESC
           LIMIT 15`,
          [sinceMs]
        ),
        pool.query(
          `SELECT
             v.entity_id AS store_id,
             COALESCE(MAX(u.display_name), MAX(v.entity_title), v.entity_id) AS title,
             COUNT(*)::int AS views
           FROM public.visitor_logs v
           LEFT JOIN public.users u ON u.uid = v.entity_id
           WHERE v.created_at >= $1
             AND NOT v.is_bot
             AND v.page_type = 'store'
             AND v.entity_id IS NOT NULL
           GROUP BY v.entity_id
           ORDER BY views DESC
           LIMIT 10`,
          [sinceMs]
        ),
        pool.query(
          `SELECT referrer_host AS referrer, COUNT(*)::int AS count
           FROM public.visitor_logs
           WHERE created_at >= $1 AND NOT is_bot
           GROUP BY referrer_host
           ORDER BY count DESC
           LIMIT 10`,
          [sinceMs]
        ),
        pool.query(
          `SELECT
             id, session_id, user_id, user_role, user_name, path, page_type,
             entity_id, entity_title, device_type, browser_name, os_name,
             referrer_host, screen_width, created_at
           FROM public.visitor_logs
           WHERE created_at >= $1 AND NOT is_bot
           ORDER BY created_at DESC
           LIMIT 60`,
          [sinceMs]
        ),
      ]);

      const sumRow = summaryRes.rows[0] || {};
      const todayRow = todayRes.rows[0] || {};

      return res.json({
        days,
        summary: {
          totalViews: Number(sumRow.total_views || 0),
          uniqueSessions: Number(sumRow.unique_sessions || 0),
          guestViews: Number(sumRow.guest_views || 0),
          loggedInViews: Number(sumRow.logged_in_views || 0),
          todayViews: Number(todayRow.today_views || 0),
          todayUniqueSessions: Number(todayRow.today_unique_sessions || 0),
          arViews: Number(sumRow.ar_views || 0),
        },
        dailySeries: dailyRes.rows.map((r: any) => ({
          day: String(r.day),
          views: Number(r.views || 0),
          uniqueVisitors: Number(r.unique_visitors || 0),
        })),
        byDevice: deviceRes.rows.map((r: any) => ({
          device: String(r.device || 'desktop'),
          count: Number(r.count || 0),
        })),
        byPageType: pageTypeRes.rows.map((r: any) => ({
          pageType: String(r.page_type || 'other'),
          count: Number(r.count || 0),
        })),
        topProducts: topProductsRes.rows.map((r: any) => ({
          productId: String(r.product_id),
          title: String(r.title || r.product_id),
          imageUrl: r.image_url ? String(r.image_url) : null,
          sellerName: r.seller_name ? String(r.seller_name) : null,
          views: Number(r.views || 0),
          uniqueVisitors: Number(r.unique_visitors || 0),
        })),
        topStores: topStoresRes.rows.map((r: any) => ({
          storeId: String(r.store_id),
          title: String(r.title || r.store_id),
          views: Number(r.views || 0),
        })),
        topReferrers: referrerRes.rows.map((r: any) => ({
          referrer: String(r.referrer || 'direct'),
          count: Number(r.count || 0),
        })),
        recentLogs: recentRes.rows.map((r: any) => ({
          id: String(r.id),
          sessionId: String(r.session_id),
          userId: r.user_id ? String(r.user_id) : null,
          userRole: String(r.user_role || 'guest'),
          userName: r.user_name ? String(r.user_name) : null,
          path: String(r.path || '/'),
          pageType: String(r.page_type || 'other'),
          entityId: r.entity_id ? String(r.entity_id) : null,
          entityTitle: r.entity_title ? String(r.entity_title) : null,
          deviceType: String(r.device_type || 'desktop'),
          browserName: String(r.browser_name || 'Other'),
          osName: String(r.os_name || 'Other'),
          referrerHost: String(r.referrer_host || 'direct'),
          screenWidth: r.screen_width != null ? Number(r.screen_width) : null,
          createdAt: Number(r.created_at || 0),
        })),
      });
    } catch (err) {
      logError({ category: 'admin', action: 'VISITOR_ANALYTICS_FAILED', message: 'Failed to load visitor analytics', statusCode: 503 }, err, req);
      return sendErrorResponse(res, 503, 'آمار بازدیدکنندگان در حال حاضر در دسترس نیست.');
    }
  });

  return router;
}
