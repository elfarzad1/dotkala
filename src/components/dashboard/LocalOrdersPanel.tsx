import React, { useEffect, useState } from 'react';
import { OrderRecord } from '../../types/database';
import { TicketPercent, RotateCcw, CheckCircle2, XCircle, Clock, CreditCard, MapPin } from 'lucide-react';
import { showAppToast } from '../common/Toast';
import { localAuthMode } from '../../lib/localAuth';
import { secureGetItem, secureSetItem } from '../../utils/secureStorage';

export function LocalOrdersPanel({ isFa, canManage = false }: { isFa: boolean; canManage?: boolean }) {
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'payments' | 'returns'>('all');
  const [adminNotes, setAdminNotes] = useState<Record<string, string>>({});
  const [paymentNotes, setPaymentNotes] = useState<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    if (localAuthMode) {
      fetch('/api/local-orders')
        .then((response) => (response.ok ? response.json() : Promise.reject(new Error('Orders unavailable'))))
        .then((data) => {
          if (active) setOrders(Array.isArray(data.orders) ? data.orders : []);
        })
        .catch(() => {
          if (active) setError(isFa ? 'دریافت سفارش‌ها ناموفق بود.' : 'Could not load orders.');
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    } else {
      secureGetItem<OrderRecord[]>('npv_orders', [])
        .then((stored) => {
          if (active) {
            setOrders(
              (Array.isArray(stored) ? stored : []).map((o) => ({
                ...o,
                items: Array.isArray(o.items) ? o.items : [],
              }))
            );
          }
        })
        .catch(() => {
          if (active) setError(isFa ? 'دریافت سفارش‌ها ناموفق بود.' : 'Could not load orders.');
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }
    return () => {
      active = false;
    };
  }, [isFa]);

  const updateStatus = async (id: string, status: string) => {
    setUpdatingId(id);
    setError('');
    try {
      if (localAuthMode) {
        const response = await fetch(`/api/local-orders/${encodeURIComponent(id)}/status`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || 'Status update failed');
        setOrders((current) => current.map((order) => (order.id === id ? { ...order, status } : order)));
      } else {
        const stored = await secureGetItem<OrderRecord[]>('npv_orders', []);
        const next = (Array.isArray(stored) ? stored : []).map((order) =>
          order.id === id ? { ...order, status } : order
        );
        await secureSetItem('npv_orders', next, 'persistent');
        setOrders(next.map((o) => ({ ...o, items: Array.isArray(o.items) ? o.items : [] })));
      }
      showAppToast({ type: 'success', title: isFa ? 'وضعیت سفارش بروزرسانی شد' : 'Order status updated' });
    } catch (err: any) {
      const msg = err?.message || (isFa ? 'تغییر وضعیت سفارش ناموفق بود.' : 'Could not update the order status.');
      setError(msg);
      showAppToast({ type: 'error', title: isFa ? 'تغییر وضعیت مجاز نیست' : 'Update failed', message: msg });
    } finally {
      setUpdatingId('');
    }
  };

  const handlePaymentDecision = async (id: string, decision: 'verified' | 'rejected') => {
    setUpdatingId(id);
    setError('');
    try {
      const adminNote = (paymentNotes[id] || '').trim();
      if (localAuthMode) {
        const response = await fetch(`/api/local-orders/${encodeURIComponent(id)}/payment-status`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ decision, adminNote }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || 'Payment review failed');
        setOrders((current) =>
          current.map((order) => (order.id === id ? { ...order, ...data.order } : order))
        );
      } else {
        const nowMs = Date.now();
        const stored = await secureGetItem<OrderRecord[]>('npv_orders', []);
        const next = (Array.isArray(stored) ? stored : []).map((order) => {
          if (order.id !== id) return order;
          return {
            ...order,
            payment_status: decision,
            status:
              decision === 'verified'
                ? (order.status === 'pending_payment' ? 'submitted' : order.status)
                : 'cancelled',
            payment_reviewed_at: nowMs,
            payment_admin_note: adminNote || null,
          };
        });
        await secureSetItem('npv_orders', next, 'persistent');
        setOrders(next.map((o) => ({ ...o, items: Array.isArray(o.items) ? o.items : [] })));
      }
      showAppToast({
        type: 'success',
        title:
          decision === 'verified'
            ? isFa
              ? 'پرداخت کارت‌به‌کارت تایید شد'
              : 'Payment verified'
            : isFa
            ? 'پرداخت رد شد و سفارش لغو گردید'
            : 'Payment rejected',
      });
    } catch (err: any) {
      showAppToast({
        type: 'error',
        title: isFa ? 'خطا در بررسی پرداخت' : 'Payment review failed',
        message: err?.message || '',
      });
    } finally {
      setUpdatingId('');
    }
  };

  const handleReturnDecision = async (id: string, decision: 'approved' | 'rejected') => {
    setUpdatingId(id);
    try {
      const adminNote = (adminNotes[id] || '').trim();
      if (localAuthMode) {
        const response = await fetch(`/api/local-orders/${encodeURIComponent(id)}/return-request`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ decision, adminNote }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || 'Failed');
        setOrders((current) =>
          current.map((order) => (order.id === id ? { ...order, ...data.order } : order))
        );
      } else {
        const nowMs = Date.now();
        const stored = await secureGetItem<OrderRecord[]>('npv_orders', []);
        const next = (Array.isArray(stored) ? stored : []).map((order) => {
          if (order.id !== id) return order;
          return {
            ...order,
            return_request_status: decision,
            return_admin_note: adminNote || null,
            return_resolved_at: nowMs,
            ...(decision === 'approved' && order.return_request_type === 'cancel' ? { status: 'cancelled' } : {}),
          };
        });
        await secureSetItem('npv_orders', next, 'persistent');
        setOrders(next.map((o) => ({ ...o, items: Array.isArray(o.items) ? o.items : [] })));
      }
      showAppToast({
        type: 'success',
        title:
          decision === 'approved'
            ? isFa
              ? 'درخواست تایید شد'
              : 'Request approved'
            : isFa
            ? 'درخواست رد شد'
            : 'Request rejected',
      });
    } catch (err: any) {
      showAppToast({
        type: 'error',
        title: isFa ? 'خطا در بررسی درخواست' : 'Review failed',
        message: err?.message || '',
      });
    } finally {
      setUpdatingId('');
    }
  };

  const labels: Record<string, string> = isFa
    ? {
        pending_payment: 'در انتظار تایید پرداخت',
        submitted: 'ثبت‌شده',
        processing: 'در حال بررسی',
        completed: 'تکمیل‌شده',
        cancelled: 'لغوشده',
      }
    : {
        pending_payment: 'Pending Payment',
        submitted: 'Submitted',
        processing: 'Processing',
        completed: 'Completed',
        cancelled: 'Cancelled',
      };

  const paymentStatusLabels: Record<string, { fa: string; en: string; cls: string }> = {
    pending_verification: {
      fa: 'در انتظار تایید رسید',
      en: 'Awaiting Receipt Review',
      cls: 'border-amber-200 bg-amber-50 text-amber-800',
    },
    verified: {
      fa: 'پرداخت تاییدشده',
      en: 'Payment Verified',
      cls: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    },
    rejected: {
      fa: 'پرداخت ردشده',
      en: 'Payment Rejected',
      cls: 'border-rose-200 bg-rose-50 text-rose-800',
    },
    cod_pending: {
      fa: 'پرداخت در محل',
      en: 'Cash on Delivery',
      cls: 'border-slate-200 bg-slate-50 text-slate-700',
    },
  };

  const pendingPaymentsCount = orders.filter(
    (o) => o.payment_status === 'pending_verification' && o.status !== 'cancelled'
  ).length;
  const pendingReturnsCount = orders.filter((o) => o.return_request_status === 'pending').length;
  const displayedOrders =
    filterMode === 'returns'
      ? orders.filter((o) => Boolean(o.return_request_status))
      : filterMode === 'payments'
      ? orders.filter((o) => o.payment_method === 'card_to_card' || o.payment_status === 'pending_verification')
      : orders;

  return (
    <section className="rounded-2xl border border-[#dce4db] bg-white p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-sm font-black text-[#25332d]">{isFa ? 'سفارش‌های ثبت‌شده' : 'Submitted orders'}</h3>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setFilterMode('all')}
            className={`min-h-8 rounded-xl border px-3 py-1 text-xs font-bold cursor-pointer tabular-nums ${
              filterMode === 'all'
                ? 'border-[#304b3d] bg-[#304b3d] text-white'
                : 'border-[#dce4db] bg-[#f7f6f2] text-[#4c5e56]'
            }`}
          >
            {isFa ? `همه (${orders.length.toLocaleString('fa-IR')})` : `All (${orders.length})`}
          </button>
          {canManage && (
            <button
              type="button"
              onClick={() => setFilterMode('payments')}
              className={`min-h-8 rounded-xl border px-3 py-1 text-xs font-bold cursor-pointer tabular-nums ${
                filterMode === 'payments'
                  ? 'border-[#304b3d] bg-[#304b3d] text-white'
                  : pendingPaymentsCount > 0
                  ? 'border-amber-200 bg-amber-50 text-amber-800'
                  : 'border-[#dce4db] bg-[#f7f6f2] text-[#4c5e56]'
              }`}
            >
              {isFa
                ? `تایید پرداخت کارت‌به‌کارت (${pendingPaymentsCount.toLocaleString('fa-IR')})`
                : `Payments (${pendingPaymentsCount} pending)`}
            </button>
          )}
          <button
            type="button"
            onClick={() => setFilterMode('returns')}
            className={`min-h-8 rounded-xl border px-3 py-1 text-xs font-bold cursor-pointer tabular-nums ${
              filterMode === 'returns'
                ? 'border-[#304b3d] bg-[#304b3d] text-white'
                : pendingReturnsCount > 0
                ? 'border-amber-200 bg-amber-50 text-amber-800'
                : 'border-[#dce4db] bg-[#f7f6f2] text-[#4c5e56]'
            }`}
          >
            {isFa
              ? `درخواست‌های مرجوعی/لغو (${pendingReturnsCount.toLocaleString('fa-IR')} جدید)`
              : `Returns/Cancels (${pendingReturnsCount} pending)`}
          </button>
        </div>
      </div>

      {loading && <p className="text-xs text-[#64756d]">{isFa ? 'در حال بارگذاری...' : 'Loading...'}</p>}
      {error && (
        <p role="alert" className="text-sm text-red-700 font-bold">
          {error}
        </p>
      )}
      {!loading && !error && displayedOrders.length === 0 && (
        <p className="text-xs text-[#64756d]">{isFa ? 'سفارشی ثبت نشده است.' : 'No orders yet.'}</p>
      )}

      {displayedOrders.map((order) => {
        const couponDiscount = Number(order.coupon_discount_amount || 0);
        const subtotal = Number(order.subtotal_amount || order.total_amount || 0);
        const payMeta = order.payment_status ? paymentStatusLabels[order.payment_status] : null;
        const hasCoords =
          typeof order.shipping_latitude === 'number' &&
          typeof order.shipping_longitude === 'number' &&
          Number.isFinite(order.shipping_latitude) &&
          Number.isFinite(order.shipping_longitude);

        return (
          <article key={order.id} className="rounded-xl border border-[#dce4db] p-4 text-xs sm:text-sm space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 font-bold">
                <span>
                  {isFa ? 'شماره فاکتور:' : 'Invoice:'} <span dir="ltr">{order.invoice_number}</span>
                </span>
                {payMeta && (
                  <span className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-bold ${payMeta.cls}`}>
                    <CreditCard className="w-3 h-3" />
                    <span>{isFa ? payMeta.fa : payMeta.en}</span>
                  </span>
                )}
              </div>
              {order.coupon_code && couponDiscount > 0 && (
                <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-800 tabular-nums">
                  <TicketPercent className="w-3.5 h-3.5" />
                  <span>
                    {order.coupon_code} (−{couponDiscount.toLocaleString(isFa ? 'fa-IR' : 'en-US')} {isFa ? 'تومان' : 'T'})
                  </span>
                </span>
              )}
            </div>
            <div>
              {order.customer_name} — <span dir="ltr">{order.customer_phone}</span>
            </div>
            <div className="text-xs text-[#4c5e56] space-y-1">
              <p>{order.shipping_address}</p>
              <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#55675d] tabular-nums">
                {order.shipping_postal_code && (
                  <span>{isFa ? `کد پستی: ${order.shipping_postal_code}` : `Postal: ${order.shipping_postal_code}`}</span>
                )}
                {hasCoords && (
                  <span className="inline-flex items-center gap-1 font-mono" dir="ltr">
                    <MapPin className="w-3 h-3 text-[#304b3d]" />
                    {Number(order.shipping_latitude).toFixed(5)}, {Number(order.shipping_longitude).toFixed(5)}
                  </span>
                )}
              </div>
            </div>
            <div className="text-xs text-[#73847b] tabular-nums">
              {new Date(Number(order.created_at)).toLocaleString(isFa ? 'fa-IR' : 'en-US')}
            </div>
            <div className="text-xs">
              {isFa ? 'وضعیت:' : 'Status:'}{' '}
              {canManage ? (
                <select
                  aria-label={isFa ? 'وضعیت سفارش' : 'Order status'}
                  value={order.status}
                  disabled={Boolean(updatingId)}
                  onChange={(event) => void updateStatus(order.id, event.target.value)}
                  className="rounded-lg border border-[#dce4db] p-1 text-xs"
                >
                  {Object.entries(labels).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              ) : (
                labels[order.status] || order.status
              )}
            </div>
            <ul className="space-y-1 text-xs text-[#25332d]">
              {order.items.map((item) => (
                <li key={item.id}>
                  {item.product_title}
                  {item.variant_label ? ` (${item.variant_label})` : ''} × {item.quantity} —{' '}
                  {Number(item.unit_price).toLocaleString(isFa ? 'fa-IR' : 'en-US')} {isFa ? 'تومان' : 'T'}
                </li>
              ))}
            </ul>
            <div className="font-bold text-xs sm:text-sm tabular-nums space-y-0.5">
              {couponDiscount > 0 && canManage && (
                <div className="text-[11px] font-normal text-[#64756d]">
                  {isFa ? 'جمع قبل از کد تخفیف:' : 'Subtotal:'} {subtotal.toLocaleString(isFa ? 'fa-IR' : 'en-US')}{' '}
                  {isFa ? 'تومان' : 'T'}
                </div>
              )}
              <div>
                {isFa ? 'جمع قابل پرداخت:' : 'Displayed total:'}{' '}
                {Number(order.total_amount).toLocaleString(isFa ? 'fa-IR' : 'en-US')} {isFa ? 'تومان' : 'T'}
              </div>
            </div>
            {order.notes && (
              <div className="text-xs text-[#64756d]" dir="auto">
                {order.notes}
              </div>
            )}

            {/* Card-to-card receipt review panel (Admin only) */}
            {canManage && order.payment_method === 'card_to_card' && (
              <div
                className={`rounded-xl border p-3 text-xs space-y-2 ${
                  order.payment_status === 'verified'
                    ? 'border-emerald-200 bg-emerald-50/70'
                    : order.payment_status === 'rejected'
                    ? 'border-rose-200 bg-rose-50/70'
                    : 'border-amber-200 bg-amber-50/70'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 font-black">
                  <span className="inline-flex items-center gap-1.5">
                    <CreditCard className="w-3.5 h-3.5" />
                    <span>{isFa ? 'بررسی رسید کارت‌به‌کارت' : 'Card-to-Card Receipt Review'}</span>
                  </span>
                  {order.receipt_number && (
                    <span className="font-mono bg-white border border-[#dce4db] rounded-md px-2 py-0.5 text-[11px]" dir="ltr">
                      #{order.receipt_number}
                    </span>
                  )}
                </div>
                {order.payment_admin_note && (
                  <p className="text-[#4c5e56]">
                    <strong>{isFa ? 'یادداشت تایید/رد: ' : 'Note: '}</strong>
                    {order.payment_admin_note}
                  </p>
                )}
                {order.payment_status === 'pending_verification' && order.status !== 'cancelled' && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <input
                      type="text"
                      value={paymentNotes[order.id] || ''}
                      onChange={(e) => setPaymentNotes((prev) => ({ ...prev, [order.id]: e.target.value }))}
                      placeholder={isFa ? 'توضیح ادمین درباره رسید (اختیاری)...' : 'Optional note...'}
                      className="flex-1 min-w-[180px] rounded-lg border border-[#dce4db] bg-white px-2.5 py-1.5 text-xs outline-none"
                    />
                    <button
                      type="button"
                      disabled={updatingId === order.id}
                      onClick={() => void handlePaymentDecision(order.id, 'verified')}
                      className="min-h-8 rounded-lg bg-emerald-700 px-3 py-1 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                    >
                      {isFa ? 'تایید رسید و ارسال به صف ثبت' : 'Verify Payment'}
                    </button>
                    <button
                      type="button"
                      disabled={updatingId === order.id}
                      onClick={() => void handlePaymentDecision(order.id, 'rejected')}
                      className="min-h-8 rounded-lg bg-rose-700 px-3 py-1 text-xs font-bold text-white hover:bg-rose-800 disabled:opacity-50 cursor-pointer"
                    >
                      {isFa ? 'رد رسید و لغو سفارش' : 'Reject Payment'}
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Buyer Return / Cancel Request Section */}
            {order.return_request_status && (
              <div
                className={`rounded-xl border p-3 text-xs space-y-2 ${
                  order.return_request_status === 'approved'
                    ? 'border-emerald-200 bg-emerald-50/70'
                    : order.return_request_status === 'rejected'
                    ? 'border-rose-200 bg-rose-50/70'
                    : 'border-amber-200 bg-amber-50/70'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 font-black">
                  <span className="inline-flex items-center gap-1.5">
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>
                      {order.return_request_type === 'cancel'
                        ? isFa
                          ? 'درخواست لغو خریدار'
                          : 'Buyer Cancellation Request'
                        : isFa
                        ? 'درخواست مرجوعی خریدار'
                        : 'Buyer Return Request'}
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    {order.return_request_status === 'approved' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                    ) : order.return_request_status === 'rejected' ? (
                      <XCircle className="w-3.5 h-3.5 text-rose-700" />
                    ) : (
                      <Clock className="w-3.5 h-3.5 text-amber-700" />
                    )}
                    <span>
                      {order.return_request_status === 'pending'
                        ? isFa
                          ? 'در انتظار بررسی'
                          : 'Pending'
                        : order.return_request_status === 'approved'
                        ? isFa
                          ? 'تاییدشده'
                          : 'Approved'
                        : isFa
                        ? 'ردشده'
                        : 'Rejected'}
                    </span>
                  </span>
                </div>

                {order.return_reason && (
                  <p className="text-[#25332d]">
                    <strong>{isFa ? 'دلیل خریدار: ' : 'Reason: '}</strong>
                    {order.return_reason}
                  </p>
                )}

                {order.return_admin_note && (
                  <p className="text-[#4c5e56]">
                    <strong>{isFa ? 'پاسخ ادمین: ' : 'Admin note: '}</strong>
                    {order.return_admin_note}
                  </p>
                )}

                {canManage && order.return_request_status === 'pending' && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <input
                      type="text"
                      value={adminNotes[order.id] || ''}
                      onChange={(e) => setAdminNotes((prev) => ({ ...prev, [order.id]: e.target.value }))}
                      placeholder={isFa ? 'توضیح ادمین برای خریدار (اختیاری)...' : 'Note for buyer (optional)...'}
                      className="flex-1 min-w-[180px] rounded-lg border border-[#dce4db] bg-white px-2.5 py-1.5 text-xs outline-none"
                    />
                    <button
                      type="button"
                      disabled={updatingId === order.id}
                      onClick={() => void handleReturnDecision(order.id, 'approved')}
                      className="min-h-8 rounded-lg bg-emerald-700 px-3 py-1 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                    >
                      {isFa ? 'تایید درخواست' : 'Approve'}
                    </button>
                    <button
                      type="button"
                      disabled={updatingId === order.id}
                      onClick={() => void handleReturnDecision(order.id, 'rejected')}
                      className="min-h-8 rounded-lg bg-rose-700 px-3 py-1 text-xs font-bold text-white hover:bg-rose-800 disabled:opacity-50 cursor-pointer"
                    >
                      {isFa ? 'رد درخواست' : 'Reject'}
                    </button>
                  </div>
                )}
              </div>
            )}
          </article>
        );
      })}
    </section>
  );
}
