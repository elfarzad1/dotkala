export interface SmsPhoneTarget {
  e164: string;
  local: string;
  masked: string;
}

export interface SmsDispatchResult {
  delivered: boolean;
  devMode: boolean;
}

export type OrderSmsEventType =
  | 'order_created'
  | 'payment_verified'
  | 'payment_rejected'
  | 'order_status_updated';

function isOtpDevModeEnabled(): boolean {
  return process.env.OTP_DEV_MODE === 'true' || process.env.NODE_ENV !== 'production';
}

export function normalizeIranPhoneForSms(rawInput: string): SmsPhoneTarget | null {
  if (!rawInput || typeof rawInput !== 'string') return null;
  const ascii = rawInput
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\s\-().]+/g, '')
    .trim();
  let local = ascii;
  if (local.startsWith('+98')) local = `0${local.slice(3)}`;
  else if (local.startsWith('0098')) local = `0${local.slice(4)}`;
  else if (local.startsWith('98') && local.length === 12) local = `0${local.slice(2)}`;
  if (!/^09\d{9}$/.test(local)) return null;
  const e164 = `+98${local.slice(1)}`;
  const masked = `${local.slice(0, 4)}***${local.slice(-4)}`;
  return { e164, local, masked };
}

export async function dispatchSmsOtp(
  phone: SmsPhoneTarget,
  code: string
): Promise<SmsDispatchResult> {
  const smsApiKey = (process.env.SMS_API_KEY || '').trim();
  const smsProvider = (process.env.SMS_PROVIDER || 'kavenegar').trim().toLowerCase();
  const smsTemplate = (process.env.SMS_TEMPLATE || '').trim();
  const smsApiUrl = (process.env.SMS_API_URL || '').trim();

  if (!smsApiKey) {
    if (!isOtpDevModeEnabled()) {
      throw new Error('سرویس ارسال پیامک (SMS_API_KEY) روی سرور پیکربندی نشده است.');
    }
    console.warn(`[OTP DEV MODE] SMS_API_KEY not configured. Simulated OTP prepared for ${phone.masked}.`);
    return { delivered: false, devMode: true };
  }

  if (smsProvider === 'kavenegar') {
    const endpoint = smsTemplate
      ? `https://api.kavenegar.com/v1/${encodeURIComponent(smsApiKey)}/verify/lookup.json`
      : `https://api.kavenegar.com/v1/${encodeURIComponent(smsApiKey)}/sms/send.json`;
    const params = new URLSearchParams();
    params.set('receptor', phone.local);
    if (smsTemplate) {
      params.set('token', code);
      params.set('template', smsTemplate);
    } else {
      params.set('message', `کد تایید ورود شما در dotVisionX: ${code}`);
      if (process.env.SMS_SENDER) params.set('sender', process.env.SMS_SENDER.trim());
    }
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString(),
      signal: AbortSignal.timeout(10_000),
    });
    if (!resp.ok) {
      throw new Error(`خطای درگاه پیامک کاوه‌نگار (${resp.status})`);
    }
    return { delivered: true, devMode: false };
  }

  if (smsProvider === 'smsir') {
    const resp = await fetch(smsApiUrl || 'https://api.sms.ir/v1/send/verify', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-KEY': smsApiKey,
      },
      body: JSON.stringify({
        mobile: phone.local,
        templateId: smsTemplate ? Number(smsTemplate) || smsTemplate : 100000,
        parameters: [{ name: 'CODE', value: code }],
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!resp.ok) {
      throw new Error(`خطای درگاه پیامک SMS.ir (${resp.status})`);
    }
    return { delivered: true, devMode: false };
  }

  if (!smsApiUrl) {
    throw new Error('آدرس وب‌هوک ارسال پیامک (SMS_API_URL) تنظیم نشده است.');
  }
  const resp = await fetch(smsApiUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${smsApiKey}`,
    },
    body: JSON.stringify({
      phoneE164: phone.e164,
      phoneLocal: phone.local,
      code,
      template: smsTemplate || undefined,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!resp.ok) {
    throw new Error(`خطا در ارسال پیامک (${resp.status})`);
  }
  return { delivered: true, devMode: false };
}

export async function dispatchOrderNotificationSms(input: {
  rawPhone: string;
  event: OrderSmsEventType;
  invoiceNumber: string;
  statusLabel?: string;
}): Promise<SmsDispatchResult> {
  const phone = normalizeIranPhoneForSms(input.rawPhone);
  if (!phone) return { delivered: false, devMode: false };

  const smsApiKey = (process.env.SMS_API_KEY || '').trim();
  const smsProvider = (process.env.SMS_PROVIDER || 'kavenegar').trim().toLowerCase();
  const smsApiUrl = (process.env.SMS_API_URL || '').trim();

  let message = '';
  switch (input.event) {
    case 'order_created':
      message = `سفارش شما با شماره فاکتور ${input.invoiceNumber} در dotVisionX ثبت شد.`;
      break;
    case 'payment_verified':
      message = `پرداخت کارت‌به‌کارت سفارش ${input.invoiceNumber} تایید شد و در نوبت پردازش قرار گرفت.`;
      break;
    case 'payment_rejected':
      message = `پرداخت سفارش ${input.invoiceNumber} تایید نشد. لطفاً جزئیات را در پنل کاربری بررسی کنید.`;
      break;
    case 'order_status_updated':
      message = `وضعیت سفارش ${input.invoiceNumber} به «${input.statusLabel || 'بروزرسانی'}» تغییر یافت.`;
      break;
  }

  if (!smsApiKey) {
    if (isOtpDevModeEnabled()) {
      console.warn(`[SMS DEV MODE:${input.event}] Order ${input.invoiceNumber} -> ${phone.masked}`);
      return { delivered: false, devMode: true };
    }
    return { delivered: false, devMode: false };
  }

  if (smsProvider === 'kavenegar') {
    const params = new URLSearchParams();
    params.set('receptor', phone.local);
    params.set('message', message);
    if (process.env.SMS_SENDER) params.set('sender', process.env.SMS_SENDER.trim());
    const resp = await fetch(`https://api.kavenegar.com/v1/${encodeURIComponent(smsApiKey)}/sms/send.json`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString(),
      signal: AbortSignal.timeout(10_000),
    });
    if (!resp.ok) throw new Error(`Kavenegar SMS error (${resp.status})`);
    return { delivered: true, devMode: false };
  }

  if (smsApiUrl) {
    const resp = await fetch(smsApiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${smsApiKey}`,
      },
      body: JSON.stringify({
        phoneE164: phone.e164,
        phoneLocal: phone.local,
        event: input.event,
        invoiceNumber: input.invoiceNumber,
        message,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!resp.ok) throw new Error(`SMS webhook error (${resp.status})`);
    return { delivered: true, devMode: false };
  }

  return { delivered: false, devMode: false };
}
