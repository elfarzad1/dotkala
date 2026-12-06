export type ManagedOrderStatus = 'pending_payment' | 'submitted' | 'processing' | 'completed' | 'cancelled';
export type PaymentMethodType = 'cod' | 'card_to_card' | 'online';
export type PaymentStatusType = 'cod_pending' | 'pending_verification' | 'verified' | 'rejected';

const ALLOWED_ORDER_TRANSITIONS: Record<ManagedOrderStatus, ReadonlyArray<ManagedOrderStatus>> = {
  pending_payment: ['submitted', 'cancelled'],
  submitted: ['processing', 'cancelled'],
  processing: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
};

export function isKnownOrderStatus(status: unknown): status is ManagedOrderStatus {
  return (
    status === 'pending_payment' ||
    status === 'submitted' ||
    status === 'processing' ||
    status === 'completed' ||
    status === 'cancelled'
  );
}

export function canTransitionOrderStatus(fromRaw: unknown, toRaw: unknown): {
  allowed: boolean;
  error?: string;
} {
  if (!isKnownOrderStatus(fromRaw) || !isKnownOrderStatus(toRaw)) {
    return { allowed: false, error: 'وضعیت سفارش معتبر نیست.' };
  }
  if (fromRaw === toRaw) {
    return { allowed: true };
  }
  const allowedTargets = ALLOWED_ORDER_TRANSITIONS[fromRaw];
  if (!allowedTargets.includes(toRaw)) {
    if (fromRaw === 'completed' || fromRaw === 'cancelled') {
      return {
        allowed: false,
        error:
          fromRaw === 'completed'
            ? 'سفارش تکمیل‌شده قابل بازگشت به وضعیت‌های قبلی نیست.'
            : 'سفارش لغوشده قابل تغییر به وضعیت دیگر نیست.',
      };
    }
    return {
      allowed: false,
      error: `تغییر وضعیت از «${fromRaw}» به «${toRaw}» در چرخه سفارش مجاز نیست.`,
    };
  }
  return { allowed: true };
}

export function shouldReleaseCouponOnCancel(prevStatus: unknown, nextStatus: unknown): boolean {
  if (nextStatus !== 'cancelled') return false;
  return prevStatus === 'pending_payment' || prevStatus === 'submitted' || prevStatus === 'processing';
}

export function resolveInitialPaymentStatus(paymentMethod: PaymentMethodType): PaymentStatusType {
  if (paymentMethod === 'card_to_card') return 'pending_verification';
  return 'cod_pending';
}

export function formatReadableInvoiceNumber(seqValue: number | string, now = new Date()): string {
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const seqStr = String(seqValue).padStart(4, '0');
  return `DVX-${yy}${mm}-${seqStr}`;
}
