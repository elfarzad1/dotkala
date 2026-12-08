import React, { useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { localAuthMode } from '../lib/localAuth';
import { Mail, CheckCircle2, ShieldAlert, Lock, RefreshCw, ArrowRight, ShieldCheck } from 'lucide-react';
import { INPUT_LIMITS, sanitizeTypedInput } from '../utils/inputSanitizer';

interface AccountEmailFormProps {
  language: 'fa' | 'en';
}

export default function AccountEmailForm({ language }: AccountEmailFormProps) {
  const {
    user,
    hasPassword,
    adminEmailLocked,
    requestEmailVerification,
    verifyEmailVerification,
    requestEmailChange,
    verifyEmailChange,
  } = useAuth();

  const isFa = language === 'fa';

  const [verifyStep, setVerifyStep] = useState<'idle' | 'code'>('idle');
  const [verifyCode, setVerifyCode] = useState('');
  const [verifyCooldown, setVerifyCooldown] = useState(0);
  const [verifyDevHint, setVerifyDevHint] = useState<string | null>(null);

  const [showChangeForm, setShowChangeForm] = useState(false);
  const [changeStep, setChangeStep] = useState<'input' | 'code'>('input');
  const [newEmail, setNewEmail] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [changeCode, setChangeCode] = useState('');
  const [changeMaskedEmail, setChangeMaskedEmail] = useState('');
  const [changeCooldown, setChangeCooldown] = useState(0);
  const [changeDevHint, setChangeDevHint] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    if (verifyCooldown <= 0) return;
    const t = setInterval(() => setVerifyCooldown((p) => (p > 0 ? p - 1 : 0)), 1000);
    return () => clearInterval(t);
  }, [verifyCooldown]);

  useEffect(() => {
    if (changeCooldown <= 0) return;
    const t = setInterval(() => setChangeCooldown((p) => (p > 0 ? p - 1 : 0)), 1000);
    return () => clearInterval(t);
  }, [changeCooldown]);

  if (!user) return null;

  const toAsciiDigits = (str: string) =>
    str
      .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
      .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660));

  const formatCountdown = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  };

  const hasUsableEmail = Boolean(user.email && !user.email.endsWith('@otp.npv.local'));
  const isAdminLocked = user.role === 'admin' && adminEmailLocked;

  const handleRequestVerify = async () => {
    setError(null);
    setSuccessMessage(null);
    setLoading(true);
    try {
      const res = await requestEmailVerification();
      if (res.alreadyVerified) {
        setSuccessMessage(isFa ? 'ایمیل شما از قبل تایید شده است.' : 'Your email is already verified.');
        setVerifyStep('idle');
        return;
      }
      setVerifyCooldown(res.cooldownSeconds || 60);
      setVerifyDevHint(res.devCodeHint || null);
      setVerifyCode('');
      setVerifyStep('code');
    } catch (err: any) {
      setError(err?.message || (isFa ? 'خطا در ارسال کد تایید ایمیل.' : 'Failed to send verification code.'));
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);
    const digits = toAsciiDigits(verifyCode).replace(/\D/g, '');
    if (digits.length !== 6) {
      setError(isFa ? 'کد ۶ رقمی تایید ایمیل را کامل وارد کنید.' : 'Enter the 6-digit verification code.');
      return;
    }
    setLoading(true);
    try {
      await verifyEmailVerification(digits);
      setVerifyStep('idle');
      setVerifyCode('');
      setVerifyDevHint(null);
      setSuccessMessage(isFa ? 'آدرس ایمیل شما با موفقیت تایید شد.' : 'Your email address has been verified.');
    } catch (err: any) {
      setError(err?.message || (isFa ? 'تایید ایمیل ناموفق بود.' : 'Email verification failed.'));
    } finally {
      setLoading(false);
    }
  };

  const handleRequestEmailChange = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setError(null);
    setSuccessMessage(null);
    const cleaned = newEmail.trim().toLowerCase();
    if (!cleaned) {
      setError(isFa ? 'لطفاً آدرس ایمیل جدید را وارد کنید.' : 'Please enter the new email address.');
      return;
    }
    if (hasPassword && !currentPassword) {
      setError(isFa ? 'برای تغییر ایمیل، رمز عبور فعلی الزامی است.' : 'Current password is required to change email.');
      return;
    }
    setLoading(true);
    try {
      const res = await requestEmailChange(cleaned, hasPassword ? currentPassword : undefined);
      setChangeMaskedEmail(res.maskedEmail || cleaned);
      setChangeCooldown(res.cooldownSeconds || 60);
      setChangeDevHint(res.devCodeHint || null);
      setChangeCode('');
      setChangeStep('code');
    } catch (err: any) {
      setError(err?.message || (isFa ? 'خطا در ارسال کد تایید ایمیل جدید.' : 'Failed to send email change code.'));
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyEmailChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);
    const digits = toAsciiDigits(changeCode).replace(/\D/g, '');
    if (digits.length !== 6) {
      setError(isFa ? 'کد ۶ رقمی ارسال‌شده به ایمیل جدید را وارد کنید.' : 'Enter the 6-digit code sent to the new email.');
      return;
    }
    setLoading(true);
    try {
      await verifyEmailChange(newEmail.trim().toLowerCase(), digits);
      setShowChangeForm(false);
      setChangeStep('input');
      setNewEmail('');
      setCurrentPassword('');
      setChangeCode('');
      setChangeDevHint(null);
      setSuccessMessage(isFa ? 'ایمیل حساب شما با موفقیت تغییر یافت و تایید شد.' : 'Your account email has been updated and verified.');
    } catch (err: any) {
      setError(err?.message || (isFa ? 'تغییر ایمیل ناموفق بود.' : 'Failed to change email.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-3" dir={isFa ? 'rtl' : 'ltr'}>
      {error && (
        <div role="alert" className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
          {error}
        </div>
      )}

      {successMessage && (
        <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      <div className="rounded-xl bg-white border border-[#dce4db] p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Mail className="w-4 h-4 text-[#304b3d] shrink-0" />
            <div className="min-w-0">
              <div className="text-[11px] font-bold text-[#5d6c64]">
                {isFa ? 'ایمیل حساب کاربری' : 'Account Email'}
              </div>
              <div className="text-xs font-mono font-bold text-[#25332d] truncate" dir="ltr">
                {hasUsableEmail ? user.email : isFa ? 'ثبت نشده' : 'Not set'}
              </div>
            </div>
          </div>

          {hasUsableEmail && (
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold border ${
                user.emailVerified
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-amber-50 text-amber-800 border-amber-200'
              }`}
            >
              {user.emailVerified ? (
                <>
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>{isFa ? 'تایید شده' : 'Verified'}</span>
                </>
              ) : (
                <>
                  <ShieldAlert className="w-3.5 h-3.5" />
                  <span>{isFa ? 'تایید نشده' : 'Unverified'}</span>
                </>
              )}
            </span>
          )}
        </div>

        {!localAuthMode ? (
          <p className="text-[11px] text-[#5d6c64]">
            {isFa
              ? 'تایید و تغییر ایمیل در حالت اتصال به پایگاه داده PostgreSQL و سرویس ایمیل فعال می‌شود.'
              : 'Email verification and change require PostgreSQL deployment mode.'}
          </p>
        ) : (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {hasUsableEmail && !user.emailVerified && verifyStep === 'idle' && (
              <button
                type="button"
                disabled={loading}
                onClick={handleRequestVerify}
                className="px-3 py-1.5 rounded-lg bg-[#304b3d] hover:bg-[#405f4d] text-white text-[11px] font-bold transition-colors disabled:opacity-50 cursor-pointer"
              >
                {isFa ? 'ارسال کد تایید ایمیل' : 'Send Verification Email'}
              </button>
            )}

            {!isAdminLocked && (
              <button
                type="button"
                onClick={() => {
                  setShowChangeForm((v) => !v);
                  setChangeStep('input');
                  setError(null);
                  setSuccessMessage(null);
                }}
                className="px-3 py-1.5 rounded-lg bg-[#eef2ed] hover:bg-[#e1e9df] text-[#25332d] border border-[#dce4db] text-[11px] font-bold transition-colors cursor-pointer"
              >
                {showChangeForm
                  ? isFa ? 'انصراف' : 'Cancel'
                  : hasUsableEmail
                    ? isFa ? 'تغییر آدرس ایمیل' : 'Change Email'
                    : isFa ? 'افزودن ایمیل به حساب' : 'Add Email'}
              </button>
            )}
          </div>
        )}

        {localAuthMode && verifyStep === 'code' && (
          <form onSubmit={handleConfirmVerify} className="space-y-2.5 pt-2 border-t border-[#edf2ea]">
            {verifyDevHint && (
              <div className="p-2 rounded-lg bg-amber-50 border border-amber-300 text-amber-900 text-[11px] flex items-center justify-between gap-2">
                <span>{isFa ? 'کد آزمایشی (Dev Mode):' : 'Dev Verification Code:'}</span>
                <span className="font-mono font-black tracking-widest bg-white px-2 py-0.5 rounded border border-amber-200" dir="ltr">
                  {verifyDevHint}
                </span>
              </div>
            )}
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-[#3a4a42] block">
                {isFa ? 'کد ۶ رقمی تایید ایمیل' : '6-Digit Email Verification Code'}
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                dir="ltr"
                value={verifyCode}
                onChange={(e) => setVerifyCode(toAsciiDigits(e.target.value).replace(/\D/g, '').slice(0, 6))}
                placeholder="— — — — — —"
                className="w-full bg-[#f7f6f2] border border-[#dce4db] rounded-xl py-2 px-3 text-center text-base font-mono font-black tracking-[0.4em] text-[#25332d] focus:outline-none focus:border-[#304b3d]"
                required
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              <button
                type="submit"
                disabled={loading}
                className="px-4 py-2 rounded-xl bg-[#304b3d] hover:bg-[#405f4d] text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
              >
                {isFa ? 'تایید ایمیل' : 'Verify Email'}
              </button>
              <button
                type="button"
                disabled={verifyCooldown > 0 || loading}
                onClick={handleRequestVerify}
                className="flex items-center gap-1 text-[11px] font-bold text-[#304b3d] disabled:opacity-40 cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                <span>
                  {verifyCooldown > 0
                    ? formatCountdown(verifyCooldown)
                    : isFa ? 'ارسال مجدد' : 'Resend'}
                </span>
              </button>
            </div>
          </form>
        )}

        {localAuthMode && showChangeForm && !isAdminLocked && (
          <div className="pt-2 border-t border-[#edf2ea]">
            {changeStep === 'input' ? (
              <form onSubmit={handleRequestEmailChange} className="space-y-2.5">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-[#3a4a42] block">
                    {isFa ? 'آدرس ایمیل جدید' : 'New Email Address'}
                  </label>
                  <div className="relative">
                    <Mail className={`absolute top-2.5 ${isFa ? 'right-3' : 'left-3'} w-4 h-4 text-[#6d7e75]`} />
                    <input
                      type="email"
                      maxLength={INPUT_LIMITS.email}
                      value={newEmail}
                      onChange={(e) => setNewEmail(sanitizeTypedInput(e.target.value, INPUT_LIMITS.email))}
                      placeholder="name@example.com"
                      dir="ltr"
                      required
                      className={`w-full bg-[#f7f6f2] border border-[#dce4db] rounded-xl py-2 ${isFa ? 'pr-9 pl-3' : 'pl-9 pr-3'} text-xs text-[#25332d] focus:outline-none focus:border-[#304b3d] focus:ring-2 focus:ring-[#304b3d]/15`}
                    />
                  </div>
                </div>

                {hasPassword && (
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-[#3a4a42] block">
                      {isFa ? 'رمز عبور فعلی (برای تایید هویت)' : 'Current Password'}
                    </label>
                    <div className="relative">
                      <Lock className={`absolute top-2.5 ${isFa ? 'right-3' : 'left-3'} w-4 h-4 text-[#6d7e75]`} />
                      <input
                        type="password"
                        maxLength={128}
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value.slice(0, 128))}
                        placeholder="••••••••"
                        dir="ltr"
                        required
                        className={`w-full bg-[#f7f6f2] border border-[#dce4db] rounded-xl py-2 ${isFa ? 'pr-9 pl-3' : 'pl-9 pr-3'} text-xs text-[#25332d] focus:outline-none focus:border-[#304b3d] focus:ring-2 focus:ring-[#304b3d]/15`}
                      />
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2 rounded-xl bg-[#304b3d] hover:bg-[#405f4d] text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                >
                  {isFa ? 'ارسال کد تایید به ایمیل جدید' : 'Send Code to New Email'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyEmailChange} className="space-y-2.5">
                <div className="flex items-center justify-between text-[11px] bg-[#f7f6f2] rounded-xl px-3 py-2 border border-[#dce4db]">
                  <span className="font-mono font-bold text-[#25332d]" dir="ltr">
                    {changeMaskedEmail || newEmail}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setChangeStep('input');
                      setChangeCode('');
                    }}
                    className="flex items-center gap-1 font-bold text-[#304b3d] hover:underline cursor-pointer"
                  >
                    <ArrowRight className="w-3 h-3" />
                    <span>{isFa ? 'ویرایش' : 'Edit'}</span>
                  </button>
                </div>

                {changeDevHint && (
                  <div className="p-2 rounded-lg bg-amber-50 border border-amber-300 text-amber-900 text-[11px] flex items-center justify-between gap-2">
                    <span>{isFa ? 'کد آزمایشی (Dev Mode):' : 'Dev Code:'}</span>
                    <span className="font-mono font-black tracking-widest bg-white px-2 py-0.5 rounded border border-amber-200" dir="ltr">
                      {changeDevHint}
                    </span>
                  </div>
                )}

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-[#3a4a42] block">
                    {isFa ? 'کد تایید ۶ رقمی ایمیل جدید' : '6-Digit Confirmation Code'}
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    dir="ltr"
                    value={changeCode}
                    onChange={(e) => setChangeCode(toAsciiDigits(e.target.value).replace(/\D/g, '').slice(0, 6))}
                    placeholder="— — — — — —"
                    className="w-full bg-[#f7f6f2] border border-[#dce4db] rounded-xl py-2 px-3 text-center text-base font-mono font-black tracking-[0.4em] text-[#25332d] focus:outline-none focus:border-[#304b3d]"
                    required
                  />
                </div>

                <div className="flex items-center justify-between gap-2">
                  <button
                    type="submit"
                    disabled={loading}
                    className="px-4 py-2 rounded-xl bg-[#304b3d] hover:bg-[#405f4d] text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                  >
                    {isFa ? 'تایید و ذخیره ایمیل جدید' : 'Confirm New Email'}
                  </button>
                  <button
                    type="button"
                    disabled={changeCooldown > 0 || loading}
                    onClick={() => handleRequestEmailChange()}
                    className="flex items-center gap-1 text-[11px] font-bold text-[#304b3d] disabled:opacity-40 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>
                      {changeCooldown > 0
                        ? formatCountdown(changeCooldown)
                        : isFa ? 'ارسال مجدد' : 'Resend'}
                    </span>
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
