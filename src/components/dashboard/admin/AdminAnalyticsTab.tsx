import React from 'react';
import { BarChart3, Check, Copy, Database, Eye, Image as ImageIcon, RefreshCw, TrendingUp } from 'lucide-react';
import { ProductItem, UserProfile } from '../../../types/database';
import { INPUT_LIMITS, sanitizeTypedInput } from '../../../utils/inputSanitizer';

interface AdminAnalyticsTabProps {
  isFa: boolean;
  visitorDays: 1 | 7 | 30 | 90;
  onChangeVisitorDays: (days: 1 | 7 | 30 | 90) => void;
  visitorAnalytics: any | null;
  visitorLoading: boolean;
  visitorError: string | null;
  onRefreshVisitorAnalytics: (days: 1 | 7 | 30 | 90) => void;
  visitorPageFilter: string;
  onChangeVisitorPageFilter: (val: string) => void;
  totalInteractions: number;
  products: ProductItem[];
  sellersList: UserProfile[];
  sortedTags: Array<[string, number]>;
  copiedId: string | null;
  onCopyEnvKey: (key: string) => void;
  productSearch: string;
  onChangeProductSearch: (val: string) => void;
  filteredProducts: ProductItem[];
  productVisits: Record<string, { total: number; click: number; simulate: number; favorite: number }>;
}

export default function AdminAnalyticsTab({
  isFa,
  visitorDays,
  onChangeVisitorDays,
  visitorAnalytics,
  visitorLoading,
  visitorError,
  onRefreshVisitorAnalytics,
  visitorPageFilter,
  onChangeVisitorPageFilter,
  totalInteractions,
  products,
  sellersList,
  sortedTags,
  copiedId,
  onCopyEnvKey,
  productSearch,
  onChangeProductSearch,
  filteredProducts,
  productVisits,
}: AdminAnalyticsTabProps) {
  const sum = visitorAnalytics?.summary || {
    totalViews: 0,
    uniqueSessions: 0,
    guestViews: 0,
    loggedInViews: 0,
    todayViews: 0,
    todayUniqueSessions: 0,
    arViews: 0,
  };
  const dailySeries: Array<{ day: string; views: number; uniqueVisitors: number }> =
    visitorAnalytics?.dailySeries || [];
  const maxDailyViews = Math.max(1, ...dailySeries.map((d) => d.views));
  const byDevice: Array<{ device: string; count: number }> = visitorAnalytics?.byDevice || [];
  const byPageType: Array<{ pageType: string; count: number }> = visitorAnalytics?.byPageType || [];
  const topProducts: Array<{
    productId: string;
    title: string;
    imageUrl?: string | null;
    sellerName?: string | null;
    views: number;
    uniqueVisitors: number;
  }> = visitorAnalytics?.topProducts || [];
  const topStores: Array<{ storeId: string; title: string; views: number }> =
    visitorAnalytics?.topStores || [];
  const topReferrers: Array<{ referrer: string; count: number }> =
    visitorAnalytics?.topReferrers || [];
  const recentLogs: Array<any> = visitorAnalytics?.recentLogs || [];
  const filteredRecentLogs =
    visitorPageFilter === 'all'
      ? recentLogs
      : recentLogs.filter((r) => r.pageType === visitorPageFilter);

  const pageTypeLabel = (pt: string) => {
    const map: Record<string, string> = {
      home: isFa ? 'صفحه اصلی' : 'Home',
      catalog: isFa ? 'گالری / دسته‌بندی' : 'Catalog',
      product: isFa ? 'صفحه محصول' : 'Product',
      store: isFa ? 'صفحه غرفه' : 'Store',
      blog: isFa ? 'مجله و وبلاگ' : 'Blog',
      cart: isFa ? 'سبد خرید' : 'Cart',
      ar: isFa ? 'نمایش زنده AR' : 'AR View',
      studio: isFa ? 'شبیه‌ساز سه‌بعدی' : '3D Studio',
      about: isFa ? 'درباره ما' : 'About',
      contact: isFa ? 'تماس با ما' : 'Contact',
      legal: isFa ? 'قوانین' : 'Legal',
      dashboard: isFa ? 'پنل کاربری' : 'Dashboard',
      other: isFa ? 'سایر' : 'Other',
    };
    return map[pt] || pt;
  };

  return (
    <div className="space-y-5">
      {/* Visitor Telemetry Analytics Dashboard */}
      <div className="rounded-2xl border border-[#dce4db] bg-white p-5 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#eceee9]">
          <div>
            <div className="flex items-center gap-2 text-[#304b3d]">
              <BarChart3 className="w-5 h-5" />
              <h3 className="text-sm font-black text-[#25332d]">
                {isFa
                  ? 'آنالیتیکس جامع بازدیدکنندگان سایت (ثبت‌شده در پایگاه‌داده)'
                  : 'Live Website Visitor Analytics'}
              </h3>
            </div>
            <p className="text-xs text-[#64756d] mt-0.5">
              {isFa
                ? 'پایش دقیق بازدید صفحات، دستگاه کاربران، منبع ورودی، صفحات محصول، غرفه‌ها و لاگ‌های لحظه‌ای (بدون ثبت ربات‌ها).'
                : 'Tracks real human page views, unique sessions, devices, top products/stores, and referrers.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-xl border border-[#dce4db] bg-[#f7f6f2] p-1">
              {([
                { d: 1, labelFa: '۲۴ ساعت', labelEn: '24h' },
                { d: 7, labelFa: '۷ روز', labelEn: '7d' },
                { d: 30, labelFa: '۳۰ روز', labelEn: '30d' },
                { d: 90, labelFa: '۹۰ روز', labelEn: '90d' },
              ] as const).map((opt) => (
                <button
                  key={opt.d}
                  type="button"
                  onClick={() => onChangeVisitorDays(opt.d)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                    visitorDays === opt.d
                      ? 'bg-[#304b3d] text-white'
                      : 'text-[#4c5e56] hover:text-[#25332d]'
                  }`}
                >
                  {isFa ? opt.labelFa : opt.labelEn}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={visitorLoading}
              onClick={() => onRefreshVisitorAnalytics(visitorDays)}
              className="min-h-9 px-3 rounded-xl border border-[#dce4db] bg-[#f7f6f2] hover:bg-[#edf2eb] text-xs font-bold text-[#304b3d] flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${visitorLoading ? 'animate-spin' : ''}`} />
              <span>{isFa ? 'بروزرسانی' : 'Refresh'}</span>
            </button>
          </div>
        </div>

        {visitorError && (
          <div className="p-3 rounded-xl border border-rose-200 bg-rose-50 text-xs font-bold text-rose-700">
            {visitorError}
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <div className="p-3.5 rounded-xl bg-[#f7f6f2] border border-[#dce4db]">
            <span className="text-[11px] text-[#64756d] block">
              {isFa ? `کل بازدید (${visitorDays} روز)` : `Page Views (${visitorDays}d)`}
            </span>
            <div className="text-xl font-black text-[#25332d] mt-1 tabular-nums">
              {Number(sum.totalViews).toLocaleString(isFa ? 'fa-IR' : 'en-US')}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-[#f7f6f2] border border-[#dce4db]">
            <span className="text-[11px] text-[#64756d] block">
              {isFa ? 'بازدیدکنندگان یکتا' : 'Unique Visitors'}
            </span>
            <div className="text-xl font-black text-[#304b3d] mt-1 tabular-nums">
              {Number(sum.uniqueSessions).toLocaleString(isFa ? 'fa-IR' : 'en-US')}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-[#f7f6f2] border border-[#dce4db]">
            <span className="text-[11px] text-[#64756d] block">
              {isFa ? 'بازدید ۲۴ ساعت اخیر' : 'Last 24h Views'}
            </span>
            <div className="text-xl font-black text-[#304b3d] mt-1 tabular-nums">
              {Number(sum.todayViews).toLocaleString(isFa ? 'fa-IR' : 'en-US')}{' '}
              <span className="text-[11px] font-bold text-[#64756d]">
                ({Number(sum.todayUniqueSessions).toLocaleString(isFa ? 'fa-IR' : 'en-US')}{' '}
                {isFa ? 'یکتا' : 'uniq'})
              </span>
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-[#f7f6f2] border border-[#dce4db]">
            <span className="text-[11px] text-[#64756d] block">
              {isFa ? 'میهمان / اعضای واردشده' : 'Guest / Logged-in'}
            </span>
            <div className="text-sm font-black text-[#25332d] mt-1.5 tabular-nums">
              {Number(sum.guestViews).toLocaleString(isFa ? 'fa-IR' : 'en-US')} /{' '}
              <span className="text-[#304b3d]">
                {Number(sum.loggedInViews).toLocaleString(isFa ? 'fa-IR' : 'en-US')}
              </span>
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-[#edf5ef] border border-[#bdd1c3]">
            <span className="text-[11px] text-[#304b3d] block">
              {isFa ? 'اجرای نمایش زنده (AR)' : 'Live AR Views'}
            </span>
            <div className="text-xl font-black text-[#25332d] mt-1 tabular-nums">
              {Number(sum.arViews).toLocaleString(isFa ? 'fa-IR' : 'en-US')}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-6 rounded-xl border border-[#eceee9] bg-[#fbfbf9] p-4 space-y-3">
            <div className="text-xs font-black text-[#25332d]">
              {isFa ? 'روند روزانه بازدیدها و کاربران یکتا' : 'Daily Visits & Unique Visitors'}
            </div>
            {dailySeries.length > 0 ? (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {dailySeries.map((item) => (
                  <div key={item.day} className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] tabular-nums">
                      <span className="font-mono text-[#4c5e56]">{item.day}</span>
                      <span className="font-bold text-[#25332d]">
                        {item.views} {isFa ? 'بازدید' : 'views'} · {item.uniqueVisitors}{' '}
                        {isFa ? 'نفر یکتا' : 'unique'}
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-[#e6ebe4] overflow-hidden">
                      <div
                        className="h-full bg-[#304b3d] rounded-full"
                        style={{
                          width: `${Math.max(4, Math.round((item.views / maxDailyViews) * 100))}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-8 text-center text-xs text-[#64756d]">
                {isFa ? 'در این بازه زمانی هنوز بازدیدی ثبت نشده است.' : 'No visits recorded in this window.'}
              </div>
            )}
          </div>

          <div className="lg:col-span-3 rounded-xl border border-[#eceee9] bg-[#fbfbf9] p-4 space-y-3">
            <div className="text-xs font-black text-[#25332d]">
              {isFa ? 'نوع دستگاه و منابع ورود' : 'Devices & Referrers'}
            </div>
            <div className="space-y-1.5">
              {byDevice.map((d) => {
                const pct = sum.totalViews > 0 ? Math.round((d.count / sum.totalViews) * 100) : 0;
                const label =
                  d.device === 'mobile'
                    ? isFa
                      ? 'موبایل'
                      : 'Mobile'
                    : d.device === 'tablet'
                      ? isFa
                        ? 'تبلت'
                        : 'Tablet'
                      : isFa
                        ? 'دسکتاپ'
                        : 'Desktop';
                return (
                  <div
                    key={d.device}
                    className="flex items-center justify-between text-[11px] bg-white px-2.5 py-1.5 rounded-lg border border-[#eceee9] tabular-nums"
                  >
                    <span className="font-bold text-[#25332d]">{label}</span>
                    <span className="text-[#304b3d] font-bold">
                      {d.count} ({pct}%)
                    </span>
                  </div>
                );
              })}
            </div>
            <div className="pt-2 border-t border-[#eceee9] space-y-1">
              <span className="text-[11px] font-bold text-[#64756d] block">
                {isFa ? 'برترین مبدا ورود:' : 'Top Referrers:'}
              </span>
              {topReferrers.slice(0, 5).map((r) => (
                <div key={r.referrer} className="flex items-center justify-between text-[11px] tabular-nums">
                  <span className="truncate font-mono text-[#4c5e56] max-w-[140px]">{r.referrer}</span>
                  <span className="font-bold text-[#25332d]">{r.count}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-3 rounded-xl border border-[#eceee9] bg-[#fbfbf9] p-4 space-y-2.5">
            <div className="text-xs font-black text-[#25332d]">
              {isFa ? 'توزیع صفحات پربازدید' : 'Views by Section'}
            </div>
            <div className="space-y-1.5 max-h-52 overflow-y-auto">
              {byPageType.map((pt) => (
                <div
                  key={pt.pageType}
                  className="flex items-center justify-between text-[11px] bg-white px-2.5 py-1.5 rounded-lg border border-[#eceee9] tabular-nums"
                >
                  <span className="font-bold text-[#25332d]">{pageTypeLabel(pt.pageType)}</span>
                  <span className="font-black text-[#304b3d]">{pt.count}</span>
                </div>
              ))}
              {byPageType.length === 0 && (
                <div className="text-[11px] text-[#64756d] py-4 text-center">
                  {isFa ? 'داده‌ای ثبت نشده است' : 'No data'}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-xl border border-[#eceee9] bg-[#fbfbf9] p-4 space-y-2.5">
            <div className="text-xs font-black text-[#25332d]">
              {isFa ? 'پربازدیدترین محصولات بر اساس لاگ بازدیدکننده' : 'Top Viewed Products'}
            </div>
            <div className="space-y-1.5 max-h-56 overflow-y-auto">
              {topProducts.map((tp) => (
                <div
                  key={tp.productId}
                  className="flex items-center justify-between gap-2 bg-white px-2.5 py-2 rounded-lg border border-[#eceee9] text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-[#25332d] truncate">{tp.title}</div>
                    {tp.sellerName && <div className="text-[10px] text-[#64756d] truncate">{tp.sellerName}</div>}
                  </div>
                  <div className="shrink-0 text-[11px] font-bold text-[#304b3d] tabular-nums">
                    {tp.views} {isFa ? 'بازدید' : 'views'} · {tp.uniqueVisitors} {isFa ? 'یکتا' : 'uniq'}
                  </div>
                </div>
              ))}
              {topProducts.length === 0 && (
                <div className="text-[11px] text-[#64756d] py-6 text-center">
                  {isFa ? 'هنوز بازدید محصولی ثبت نشده است.' : 'No product views yet.'}
                </div>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-[#eceee9] bg-[#fbfbf9] p-4 space-y-2.5">
            <div className="text-xs font-black text-[#25332d]">
              {isFa ? 'پربازدیدترین غرفه‌ها و فروشگاه‌ها' : 'Top Viewed Stores'}
            </div>
            <div className="space-y-1.5 max-h-56 overflow-y-auto">
              {topStores.map((ts) => (
                <div
                  key={ts.storeId}
                  className="flex items-center justify-between gap-2 bg-white px-2.5 py-2 rounded-lg border border-[#eceee9] text-xs"
                >
                  <span className="font-bold text-[#25332d] truncate">{ts.title}</span>
                  <span className="shrink-0 text-[11px] font-bold text-[#304b3d] tabular-nums">
                    {ts.views} {isFa ? 'بازدید' : 'views'}
                  </span>
                </div>
              ))}
              {topStores.length === 0 && (
                <div className="text-[11px] text-[#64756d] py-6 text-center">
                  {isFa ? 'هنوز بازدید غرفه‌ای ثبت نشده است.' : 'No store views yet.'}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-[#eceee9] bg-[#fbfbf9] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-black text-[#25332d]">
              {isFa ? 'فهرست آخرین بازدیدکنندگان و صفحات دیده‌شده' : 'Recent Visitor Activity Log'}
            </span>
            <select
              value={visitorPageFilter}
              onChange={(e) => onChangeVisitorPageFilter(e.target.value)}
              className="min-h-8 rounded-lg border border-[#dce4db] bg-white px-2.5 text-[11px] font-bold text-[#25332d]"
            >
              <option value="all">{isFa ? 'همه بخش‌ها' : 'All Pages'}</option>
              {byPageType.map((pt) => (
                <option key={pt.pageType} value={pt.pageType}>
                  {pageTypeLabel(pt.pageType)} ({pt.count})
                </option>
              ))}
            </select>
          </div>

          <div className="overflow-x-auto max-h-72 overflow-y-auto">
            <table className="w-full text-[11px] text-right">
              <thead className="bg-[#f0f3ef] text-[#4c5e56] sticky top-0">
                <tr>
                  <th className="p-2 font-bold">{isFa ? 'زمان' : 'Time'}</th>
                  <th className="p-2 font-bold">{isFa ? 'بخش / عنوان' : 'Page / Title'}</th>
                  <th className="p-2 font-bold">{isFa ? 'مسیر URL' : 'Path'}</th>
                  <th className="p-2 font-bold">{isFa ? 'بازدیدکننده' : 'Visitor'}</th>
                  <th className="p-2 font-bold">{isFa ? 'دستگاه / مرورگر' : 'Device'}</th>
                  <th className="p-2 font-bold">{isFa ? 'مبدا' : 'Referrer'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eceee9] bg-white">
                {filteredRecentLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-[#fbfbf9]">
                    <td className="p-2 whitespace-nowrap text-[#64756d] tabular-nums">
                      {log.createdAt
                        ? new Date(log.createdAt).toLocaleString(isFa ? 'fa-IR' : 'en-US', {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : '-'}
                    </td>
                    <td className="p-2">
                      <span className="font-bold text-[#304b3d]">{pageTypeLabel(log.pageType)}</span>
                      {log.entityTitle && (
                        <span className="block text-[10px] text-[#64756d] truncate max-w-[180px]">
                          {log.entityTitle}
                        </span>
                      )}
                    </td>
                    <td className="p-2 font-mono text-[10px] text-[#4c5e56] max-w-[180px] truncate" dir="ltr">
                      {log.path}
                    </td>
                    <td className="p-2 whitespace-nowrap">
                      {log.userName ? (
                        <span className="font-bold text-[#25332d]">
                          {log.userName} ({log.userRole})
                        </span>
                      ) : (
                        <span className="text-[#64756d] font-mono">
                          {isFa ? 'میهمان' : 'Guest'} · {String(log.sessionId).slice(0, 10)}
                        </span>
                      )}
                    </td>
                    <td className="p-2 whitespace-nowrap text-[#4c5e56]">
                      {log.deviceType} · {log.osName} / {log.browserName}
                    </td>
                    <td className="p-2 font-mono text-[10px] text-[#64756d]">{log.referrerHost}</td>
                  </tr>
                ))}
                {filteredRecentLogs.length === 0 && (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-[#64756d]">
                      {isFa ? 'رکورد بازدیدی برای نمایش وجود ندارد.' : 'No visitor log entries yet.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Platform KPIs & Infrastructure */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
        <div className="md:col-span-7 rounded-2xl border border-[#dce4db] bg-white p-5 space-y-4">
          <div className="flex items-center gap-2 text-[#304b3d]">
            <TrendingUp className="w-5 h-5" />
            <h3 className="text-sm font-black text-[#25332d]">
              {isFa ? 'شاخص‌های کلیدی تعامل و بازدید' : 'Platform Engagement KPIs'}
            </h3>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="p-3.5 rounded-xl bg-[#f7f6f2] border border-[#dce4db] text-center">
              <span className="text-[11px] text-[#64756d] block">{isFa ? 'کل تعاملات' : 'Interactions'}</span>
              <div className="text-xl font-black text-[#25332d] mt-1 tabular-nums">{totalInteractions}</div>
            </div>
            <div className="p-3.5 rounded-xl bg-[#f7f6f2] border border-[#dce4db] text-center">
              <span className="text-[11px] text-[#64756d] block">{isFa ? 'تعداد محصولات' : 'Products'}</span>
              <div className="text-xl font-black text-[#304b3d] mt-1 tabular-nums">{products.length}</div>
            </div>
            <div className="p-3.5 rounded-xl bg-[#f7f6f2] border border-[#dce4db] text-center">
              <span className="text-[11px] text-[#64756d] block">{isFa ? 'فروشگاه‌های فعال' : 'Active Stores'}</span>
              <div className="text-xl font-black text-[#304b3d] mt-1 tabular-nums">{sellersList.length}</div>
            </div>
          </div>

          <div className="space-y-2 pt-2">
            <span className="text-xs font-bold text-[#4c5e56] block">
              {isFa ? 'هشتگ‌های پربازدید کاربران:' : 'Top User Hashtags:'}
            </span>
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {sortedTags.map(([tag, count]) => {
                const pct = Math.min(100, (count / (totalInteractions || 1)) * 100);
                return (
                  <div key={tag} className="space-y-1 rounded-xl border border-[#eceee9] bg-[#fbfbf9] p-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-[#25332d]">#{tag}</span>
                      <span className="text-[#64756d] tabular-nums">
                        {count} {isFa ? 'تعامل' : 'hits'}
                      </span>
                    </div>
                    <div className="w-full bg-[#e6ebe4] h-1.5 rounded-full overflow-hidden">
                      <div className="h-full bg-[#304b3d]" style={{ width: `${Math.max(8, pct)}%` }} />
                    </div>
                  </div>
                );
              })}
              {sortedTags.length === 0 && (
                <div className="text-xs text-[#64756d] text-center py-6">
                  {isFa ? 'هنوز تعاملی ثبت نشده است.' : 'No hashtag interactions logged yet.'}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="md:col-span-5 rounded-2xl border border-[#dce4db] bg-white p-5 space-y-4">
          <div className="flex items-center gap-2 text-[#304b3d]">
            <Database className="w-5 h-5" />
            <h3 className="text-sm font-black text-[#25332d]">
              {isFa ? 'زیرساخت PostgreSQL و فضای فایل محلی' : 'PostgreSQL & Local Media Infrastructure'}
            </h3>
          </div>

          <p className="text-xs text-[#64756d] leading-relaxed">
            {isFa
              ? 'احراز هویت، نشست‌ها، کاتالوگ، سفارش‌ها و کدهای OTP روی PostgreSQL و تصاویر باینری روی دیسک سرور (مسیر /media) نگهداری می‌شوند.'
              : 'Auth, sessions, catalog, orders, and OTP challenges run on PostgreSQL with binary media stored in /media (APP_DATA_DIR/uploads).'}
          </p>

          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="p-3 rounded-xl bg-[#f7f6f2] border border-[#dce4db]">
              <span className="text-[11px] text-[#64756d] block">{isFa ? 'مسیر ذخیره رسانه:' : 'Media Route:'}</span>
              <span className="font-bold text-[#25332d] font-mono">/media/uploads</span>
            </div>
            <div className="p-3 rounded-xl bg-[#f7f6f2] border border-[#dce4db]">
              <span className="text-[11px] text-[#64756d] block">
                {isFa ? 'تصاویر روی دیسک سرور:' : 'Local Media Items:'}
              </span>
              <span className="font-bold text-[#304b3d] tabular-nums">
                {products.filter((p) => p.imageUrl && p.imageUrl.startsWith('/media/')).length}{' '}
                {isFa ? 'تصویر' : 'items'}
              </span>
            </div>
          </div>

          <div className="space-y-1.5 font-mono text-[11px]">
            {['LOCAL_AUTH_MODE', 'VITE_LOCAL_AUTH', 'KAFPOOSH_DB_HOST', 'APP_DATA_DIR'].map((key) => (
              <div
                key={key}
                className="flex items-center justify-between p-2 bg-[#f7f6f2] border border-[#dce4db] rounded-xl"
              >
                <span className="text-[#25332d]">{key}</span>
                <button
                  type="button"
                  aria-label={isFa ? `کپی ${key}` : `Copy ${key}`}
                  onClick={() => onCopyEnvKey(key)}
                  className="p-1 rounded hover:bg-white text-[#4c5e56] cursor-pointer"
                >
                  {copiedId === key ? (
                    <Check className="w-3.5 h-3.5 text-[#285e3c]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Granular Product Stats */}
      <div className="rounded-2xl border border-[#dce4db] bg-white p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="text-sm font-black text-[#25332d] flex items-center gap-2">
            <Eye className="w-4 h-4 text-[#304b3d]" />
            <span>{isFa ? 'آمار بازدید و شبیه‌سازی به تفکیک کالا' : 'Per-Product Interaction Metrics'}</span>
          </h3>
          <input
            type="text"
            maxLength={INPUT_LIMITS.search}
            placeholder={isFa ? 'جستجوی محصول...' : 'Search product...'}
            value={productSearch}
            onChange={(e) =>
              onChangeProductSearch(sanitizeTypedInput(e.target.value, { maxLength: INPUT_LIMITS.search }))
            }
            className="min-h-9 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 text-xs text-[#25332d] w-full sm:w-64"
          />
        </div>

        <div className="space-y-2 max-h-[38vh] overflow-y-auto">
          {filteredProducts.map((prod) => {
            const stats = productVisits[prod.id] || { total: 0, click: 0, simulate: 0, favorite: 0 };
            return (
              <div
                key={prod.id}
                className="p-3 rounded-xl border border-[#dce4db] bg-[#fbfbf9] flex flex-col md:flex-row md:items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-lg overflow-hidden shrink-0 bg-[#f7f6f2] border border-[#dce4db] flex items-center justify-center">
                    {prod.imageUrl ? (
                      <img src={prod.imageUrl} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <ImageIcon className="w-4 h-4 text-[#84958c]" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#25332d] truncate">
                      {isFa ? prod.titleFa : prod.titleEn}
                    </div>
                    <span className="text-[11px] text-[#64756d]">
                      {prod.category} · {prod.material}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-2 text-center shrink-0 tabular-nums">
                  <div className="px-2.5 py-1.5 rounded-lg bg-white border border-[#dce4db]">
                    <span className="text-[10px] text-[#64756d] block">{isFa ? 'کل' : 'Total'}</span>
                    <span className="text-xs font-black text-[#25332d]">{stats.total}</span>
                  </div>
                  <div className="px-2.5 py-1.5 rounded-lg bg-white border border-[#dce4db]">
                    <span className="text-[10px] text-[#64756d] block">{isFa ? 'کلیک' : 'Clicks'}</span>
                    <span className="text-xs font-black text-[#304b3d]">{stats.click}</span>
                  </div>
                  <div className="px-2.5 py-1.5 rounded-lg bg-white border border-[#dce4db]">
                    <span className="text-[10px] text-[#64756d] block">{isFa ? 'شبیه‌سازی' : '3D'}</span>
                    <span className="text-xs font-black text-[#304b3d]">{stats.simulate}</span>
                  </div>
                  <div className="px-2.5 py-1.5 rounded-lg bg-white border border-[#dce4db]">
                    <span className="text-[10px] text-[#64756d] block">{isFa ? 'علاقه' : 'Favs'}</span>
                    <span className="text-xs font-black text-[#304b3d]">{stats.favorite}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
