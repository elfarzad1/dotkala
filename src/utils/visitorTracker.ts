export type TrackedPageType =
  | 'home'
  | 'catalog'
  | 'product'
  | 'store'
  | 'blog'
  | 'cart'
  | 'ar'
  | 'studio'
  | 'about'
  | 'contact'
  | 'legal'
  | 'dashboard'
  | 'other';

export interface VisitPayload {
  path: string;
  pageType: TrackedPageType;
  entityId?: string | null;
  entityTitle?: string | null;
  referrer?: string | null;
  screenWidth?: number;
}

const SESSION_STORAGE_KEY = 'npv_vid';
let cachedSessionId: string | null = null;
let lastTrackedSignature = '';
let lastTrackedAt = 0;

function getVisitorSessionId(): string {
  if (cachedSessionId) return cachedSessionId;
  try {
    const existing = localStorage.getItem(SESSION_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,80}$/.test(existing)) {
      cachedSessionId = existing;
      return existing;
    }
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? `v_${crypto.randomUUID().replace(/-/g, '')}`
        : `v_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
    localStorage.setItem(SESSION_STORAGE_KEY, generated);
    cachedSessionId = generated;
    return generated;
  } catch {
    cachedSessionId = `v_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    return cachedSessionId;
  }
}

export function trackPageVisit(payload: VisitPayload): void {
  if (typeof window === 'undefined') return;
  const cleanPath = (payload.path || window.location.pathname || '/').slice(0, 300);
  const signature = `${cleanPath}|${payload.pageType}|${payload.entityId || ''}`;
  const now = Date.now();
  if (signature === lastTrackedSignature && now - lastTrackedAt < 3500) {
    return;
  }
  lastTrackedSignature = signature;
  lastTrackedAt = now;

  const body = JSON.stringify({
    sessionId: getVisitorSessionId(),
    path: cleanPath,
    pageType: payload.pageType,
    entityId: payload.entityId || null,
    entityTitle: payload.entityTitle ? payload.entityTitle.slice(0, 200) : null,
    referrer: payload.referrer ?? (document.referrer || ''),
    screenWidth: payload.screenWidth ?? window.innerWidth,
  });

  try {
    void fetch('/api/analytics/visit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: true,
      credentials: 'same-origin',
    }).catch(() => {});
  } catch {
    // Non-blocking analytics beacon
  }
}
