import React, { useState, useEffect } from 'react';
import { useAuth, useCatalog } from '../contexts/AuthContext';
import { localAuthMode } from '../lib/localAuth';
import ChangePasswordForm from './ChangePasswordForm';
import AccountEmailForm from './AccountEmailForm';
import { resolveSiteBrandLogo } from '../utils/siteCms';
import { INPUT_LIMITS, sanitizeTypedInput, hasDisruptivePattern } from '../utils/inputSanitizer';
import {
  User,
  Mail,
  Lock,
  Shield,
  X,
  LogOut,
  FolderHeart,
  Store,
  UserCheck,
  Smartphone,
  KeyRound,
  RefreshCw,
  ArrowRight,
  CheckCircle2,
  FileText,
  Eye,
  EyeOff,
  UserPlus,
  LogIn,
  ChevronDown
} from 'lucide-react';
import { motion } from 'motion/react';

// Temporarily disable Mobile OTP login so users authenticate via Email only.
// Flip to `true` to restore the Mobile OTP login tab and SMS flow.
const ENABLE_MOBILE_OTP_LOGIN = false;

interface AuthPortalProps {
  onClose: () => void;
  language: 'fa' | 'en';
  noticeMessage?: string | null;
}

export default function AuthPortal({ onClose, language, noticeMessage }: AuthPortalProps) {
  const {
    user,
    signIn,
    signUp,
    verifyEmailActivation,
    resendEmailActivation,
    requestMobileOtp,
    verifyMobileOtp,
    requestPasswordRecovery,
    verifyPasswordRecovery,
    signOut,
  } = useAuth();
  const { siteSettings } = useCatalog();
  const brandName = (language === 'fa' ? siteSettings.brandNameFa : siteSettings.brandNameEn) || 'dotVisionX';
  const [authMethod, setAuthMethod] = useState<'phone' | 'email'>(
    ENABLE_MOBILE_OTP_LOGIN ? 'phone' : 'email'
  );
  const [emailSubMode, setEmailSubMode] = useState<'password' | 'recovery'>('password');
  const [isSignUp, setIsSignUp] = useState(false);
  const [showChangePassword, setShowChangePassword] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showRecoveryPassword, setShowRecoveryPassword] = useState(false);
  const [signOutConfirm, setSignOutConfirm] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  // Email + Password fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');

  // Email account activation verification state
  const [activationPending, setActivationPending] = useState(false);
  const [activationEmail, setActivationEmail] = useState('');
  const [activationMaskedEmail, setActivationMaskedEmail] = useState('');
  const [activationCode, setActivationCode] = useState('');
  const [activationResendSeconds, setActivationResendSeconds] = useState(0);
  const [activationDevCodeHint, setActivationDevCodeHint] = useState<string | null>(null);

  // Password recovery state
  const [recoveryStep, setRecoveryStep] = useState<'input' | 'verify'>('input');
  const [recoveryNormalizedEmail, setRecoveryNormalizedEmail] = useState('');
  const [recoveryMaskedEmail, setRecoveryMaskedEmail] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [recoveryNewPassword, setRecoveryNewPassword] = useState('');
  const [recoveryConfirmPassword, setRecoveryConfirmPassword] = useState('');
  const [recoveryResendSeconds, setRecoveryResendSeconds] = useState(0);
  const [recoveryDevCodeHint, setRecoveryDevCodeHint] = useState<string | null>(null);

  // Mobile OTP state
  const [phoneStep, setPhoneStep] = useState<'input' | 'verify'>('input');
  const [phoneInput, setPhoneInput] = useState('');
  const [normalizedPhoneLocal, setNormalizedPhoneLocal] = useState('');
  const [maskedPhone, setMaskedPhone] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpDisplayName, setOtpDisplayName] = useState('');
  const [isExistingOtpUser, setIsExistingOtpUser] = useState(true);
  const [resendSeconds, setResendSeconds] = useState(0);
  const [devCodeHint, setDevCodeHint] = useState<string | null>(null);

  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [showTermsModal, setShowTermsModal] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const isFa = language === 'fa';

  useEffect(() => {
    if (resendSeconds <= 0) return;
    const timer = setInterval(() => {
      setResendSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendSeconds]);

  useEffect(() => {
    if (recoveryResendSeconds <= 0) return;
    const timer = setInterval(() => {
      setRecoveryResendSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [recoveryResendSeconds]);

  useEffect(() => {
    if (activationResendSeconds <= 0) return;
    const timer = setInterval(() => {
      setActivationResendSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [activationResendSeconds]);

  useEffect(() => {
    if (!user) {
      setPhoneStep('input');
      setOtpCode('');
      setOtpDisplayName('');
      setDevCodeHint(null);
      setRecoveryStep('input');
      setRecoveryCode('');
      setRecoveryNewPassword('');
      setRecoveryConfirmPassword('');
      setRecoveryDevCodeHint(null);
      setActivationPending(false);
      setActivationCode('');
      setActivationDevCodeHint(null);
      setShowChangePassword(false);
      setSignOutConfirm(false);
      setSigningOut(false);
    }
  }, [user]);

  const formatCountdown = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  };

  const toAsciiDigits = (str: string) =>
    str
      .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
      .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660));

  const getFriendlyErrorMessage = (rawError: string): { farsi: string; english: string } => {
    const lower = rawError.toLowerCase();

    if (lower.includes('invalid login credentials') || lower.includes('invalid credentials')) {
      return {
        farsi: 'ایمیل یا رمز عبور اشتباه است. لطفاً اطلاعات ورود خود را بررسی کنید.',
        english: 'Invalid login credentials. Please check your email or password.'
      };
    }
    if (lower.includes('email not confirmed')) {
      return {
        farsi: 'ایمیل شما هنوز تأیید نشده است. لطفاً صندوق ورودی ایمیل خود را برای لینک فعال‌سازی بررسی کنید.',
        english: 'Email is not confirmed yet. Please check your inbox for the activation link.'
      };
    }
    if (lower.includes('user not found')) {
      return {
        farsi: 'کاربری با این آدرس ایمیل یافت نشد.',
        english: 'No user found with this email address.'
      };
    }
    if (lower.includes('password must contain at least 8') || lower.includes('password must contain at least 12')) {
      return {
        farsi: 'رمز عبور باید حداقل ۸ نویسه داشته باشد.',
        english: 'Password must contain at least 8 characters.'
      };
    }
    if (lower.includes('password is too short')) {
      return {
        farsi: 'رمز عبور بسیار کوتاه است. حداقل باید شامل ۶ کاراکتر باشد.',
        english: 'Password is too short. It must be at least 6 characters long.'
      };
    }
    if (lower.includes('email already in use') || lower.includes('user already exists') || lower.includes('already registered')) {
      return {
        farsi: 'این ایمیل قبلاً ثبت نام شده است. لطفاً به حساب خود وارد شوید.',
        english: 'This email is already registered. Please sign in instead.'
      };
    }
    if (lower.includes('invalid email')) {
      return {
        farsi: 'فرمت آدرس ایمیل وارد شده معتبر نمی‌باشد.',
        english: 'The email address format is invalid.'
      };
    }
    if (lower.includes('network') || lower.includes('failed to fetch')) {
      return {
        farsi: 'خطا در اتصال به شبکه. لطفاً اتصال اینترنت خود را بررسی کنید.',
        english: 'Network connection error. Please check your internet connection.'
      };
    }
    if (lower.includes('rate limit') || lower.includes('too many requests')) {
      return {
        farsi: 'تعداد درخواست‌ها بیش از حد مجاز است. لطفاً کمی بعد مجدداً تلاش کنید.',
        english: 'Too many requests. Please wait a few minutes before trying again.'
      };
    }

    return {
      farsi: rawError,
      english: rawError
    };
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (isSignUp && !acceptedTerms) {
      setError(
        isFa
          ? 'مطالعه و تایید قوانین و مقررات dotVisionX برای ثبت‌نام الزامی است.'
          : 'You must read and accept the dotVisionX Terms & Rules to register.'
      );
      return;
    }
    setLoading(true);

    try {
      if (isSignUp) {
        if (!displayName.trim()) {
          throw new Error(isFa ? 'نام و نام خانوادگی اجباری است' : 'Display name is required');
        }
        if (hasDisruptivePattern(displayName) || hasDisruptivePattern(email)) {
          throw new Error(isFa ? 'کاراکترهای غیرمجاز در فرم ثبت‌نام وجود دارد.' : 'Invalid characters detected in registration fields.');
        }
        const regResult = await signUp(
          sanitizeTypedInput(email, INPUT_LIMITS.email),
          password,
          sanitizeTypedInput(displayName, INPUT_LIMITS.name).trim(),
          'visitor',
          true
        );
        if (regResult.requiresEmailVerification) {
          setActivationEmail(regResult.email || email.trim().toLowerCase());
          setActivationMaskedEmail(regResult.maskedEmail || email.trim().toLowerCase());
          setActivationResendSeconds(regResult.cooldownSeconds || 60);
          setActivationDevCodeHint(regResult.devCodeHint || null);
          setActivationCode('');
          setActivationPending(true);
          return;
        }
      } else {
        try {
          await signIn(email, password);
        } catch (loginErr: any) {
          if (loginErr?.code === 'EMAIL_NOT_VERIFIED') {
            const targetEmail = String(loginErr.email || email).trim().toLowerCase();
            setActivationEmail(targetEmail);
            setActivationMaskedEmail(targetEmail);
            setActivationResendSeconds(0);
            setActivationDevCodeHint(null);
            setActivationCode('');
            setActivationPending(true);
            setError(
              isFa
                ? 'حساب شما هنوز فعال نشده است. کد ۶ رقمی ارسال‌شده به ایمیلتان را وارد کنید یا درخواست ارسال مجدد دهید.'
                : 'Your account is not active yet. Enter the 6-digit code sent to your email or resend a new code.'
            );
            return;
          }
          throw loginErr;
        }
      }
      onClose();
    } catch (err: any) {
      setError(err.message || (isFa ? 'عملیات ناموفق بود. مجدداً تلاش کنید.' : 'Action failed. Please try again.'));
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyEmailActivation = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const digits = toAsciiDigits(activationCode).replace(/\D/g, '');
    if (digits.length !== 6) {
      setError(isFa ? 'لطفاً کد ۶ رقمی فعال‌سازی ایمیل را کامل وارد کنید.' : 'Please enter the 6-digit activation code.');
      return;
    }
    setLoading(true);
    try {
      await verifyEmailActivation(activationEmail || email.trim().toLowerCase(), digits);
      setActivationPending(false);
      setActivationCode('');
      setActivationDevCodeHint(null);
      onClose();
    } catch (err: any) {
      setError(err?.message || (isFa ? 'کد فعال‌سازی نامعتبر است.' : 'Invalid activation code.'));
    } finally {
      setLoading(false);
    }
  };

  const handleResendEmailActivation = async () => {
    setError(null);
    const targetEmail = (activationEmail || email).trim().toLowerCase();
    if (!targetEmail) return;
    setLoading(true);
    try {
      const res = await resendEmailActivation(targetEmail);
      setActivationEmail(res.email || targetEmail);
      setActivationMaskedEmail(res.maskedEmail || targetEmail);
      setActivationResendSeconds(res.cooldownSeconds || 60);
      setActivationDevCodeHint(res.devCodeHint || null);
      setActivationCode('');
    } catch (err: any) {
      setError(err?.message || (isFa ? 'خطا در ارسال مجدد کد فعال‌سازی.' : 'Failed to resend activation code.'));
    } finally {
      setLoading(false);
    }
  };

  const handleRequestOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setError(null);
    const cleanedPhone = toAsciiDigits(phoneInput).trim();
    if (!cleanedPhone) {
      setError(isFa ? 'لطفاً شماره موبایل خود را وارد کنید.' : 'Please enter your mobile number.');
      return;
    }

    setLoading(true);
    try {
      const result = await requestMobileOtp(cleanedPhone);
      setNormalizedPhoneLocal(result.phoneLocal || cleanedPhone);
      setMaskedPhone(result.maskedPhone || cleanedPhone);
      setIsExistingOtpUser(result.isExistingUser);
      setResendSeconds(result.cooldownSeconds || 60);
      setDevCodeHint(result.devCodeHint || null);
      setOtpCode('');
      setPhoneStep('verify');
    } catch (err: any) {
      setError(err.message || (isFa ? 'خطا در ارسال کد تایید.' : 'Failed to send verification code.'));
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const digits = toAsciiDigits(otpCode).replace(/\D/g, '');
    if (digits.length !== 6) {
      setError(isFa ? 'لطفاً کد ۶ رقمی ارسال‌شده را کامل وارد کنید.' : 'Please enter the 6-digit verification code.');
      return;
    }
    if (!isExistingOtpUser && !acceptedTerms) {
      setError(
        isFa
          ? 'مطالعه و تایید قوانین و مقررات dotVisionX برای ثبت‌نام الزامی است.'
          : 'You must read and accept the dotVisionX Terms & Rules to register.'
      );
      return;
    }

    setLoading(true);
    try {
      await verifyMobileOtp(
        normalizedPhoneLocal || toAsciiDigits(phoneInput).trim(),
        digits,
        !isExistingOtpUser ? otpDisplayName.trim() : undefined,
        !isExistingOtpUser ? true : undefined
      );
      onClose();
    } catch (err: any) {
      setError(err.message || (isFa ? 'کد تایید نامعتبر است.' : 'Invalid verification code.'));
    } finally {
      setLoading(false);
    }
  };

  const handleRequestPasswordRecovery = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setError(null);
    const cleanedEmail = email.trim().toLowerCase();
    if (!cleanedEmail) {
      setError(isFa ? 'لطفاً آدرس ایمیل حساب خود را وارد کنید.' : 'Please enter your account email address.');
      return;
    }

    setLoading(true);
    try {
      const result = await requestPasswordRecovery(cleanedEmail);
      setRecoveryNormalizedEmail(result.email || cleanedEmail);
      setRecoveryMaskedEmail(result.maskedEmail || cleanedEmail);
      setRecoveryResendSeconds(result.cooldownSeconds || 60);
      setRecoveryDevCodeHint(result.devCodeHint || null);
      setRecoveryCode('');
      setRecoveryNewPassword('');
      setRecoveryConfirmPassword('');
      setRecoveryStep('verify');
    } catch (err: any) {
      setError(err.message || (isFa ? 'خطا در ارسال کد بازیابی رمز عبور.' : 'Failed to send password recovery code.'));
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyPasswordRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const digits = toAsciiDigits(recoveryCode).replace(/\D/g, '');
    if (digits.length !== 6) {
      setError(isFa ? 'لطفاً کد ۶ رقمی ارسال‌شده به ایمیل را وارد کنید.' : 'Please enter the 6-digit recovery code.');
      return;
    }
    if (recoveryNewPassword.length < 8) {
      setError(isFa ? 'رمز عبور جدید باید حداقل ۸ نویسه داشته باشد.' : 'Password must contain at least 8 characters.');
      return;
    }
    if (recoveryNewPassword !== recoveryConfirmPassword) {
      setError(isFa ? 'تکرار رمز عبور جدید با رمز عبور جدید مطابقت ندارد.' : 'New password confirmation does not match.');
      return;
    }

    setLoading(true);
    try {
      await verifyPasswordRecovery(
        recoveryNormalizedEmail || email.trim().toLowerCase(),
        digits,
        recoveryNewPassword
      );
      onClose();
    } catch (err: any) {
      setError(err.message || (isFa ? 'بازیابی رمز عبور ناموفق بود.' : 'Password recovery failed.'));
    } finally {
      setLoading(false);
    }
  };

  const visibleEmail =
    user?.email && !user.email.endsWith('@otp.npv.local') ? user.email : null;

  const activeAuthMethod = ENABLE_MOBILE_OTP_LOGIN ? authMethod : 'email';

  const handleConfirmSignOut = async () => {
    setError(null);
    setSigningOut(true);
    try {
      await signOut();
      setSignOutConfirm(false);
      onClose();
    } catch (err: any) {
      setError(
        err?.message ||
          (isFa ? 'خطا در خروج از حساب کاربری. لطفاً دوباره تلاش کنید.' : 'Could not sign out. Please try again.')
      );
    } finally {
      setSigningOut(false);
    }
  };

  const userInitial = (user?.displayName || visibleEmail || 'U').trim().charAt(0).toUpperCase();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-md">
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 12 }}
        className="npv-dialog relative w-full max-w-md max-h-[92dvh] overflow-y-auto bg-[#f7f6f2] border border-[#dce4db] rounded-3xl shadow-2xl text-[#25332d] p-5 sm:p-7"
        dir={isFa ? 'rtl' : 'ltr'}
      >
        {/* Subtle Ambient Glow */}
        <div className="absolute -top-12 -right-12 w-40 h-40 bg-[#304b3d]/10 blur-3xl rounded-full pointer-events-none" />
        <div className="absolute -bottom-12 -left-12 w-40 h-40 bg-[#8a6f42]/10 blur-3xl rounded-full pointer-events-none" />

        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          aria-label={isFa ? 'بستن' : 'Close'}
          className={`absolute top-4 ${isFa ? 'left-4' : 'right-4'} flex h-10 w-10 items-center justify-center rounded-full bg-white border border-[#dce4db] text-[#304b3d] hover:bg-[#eef2ed] transition-all cursor-pointer`}
        >
          <X className="w-4 h-4" />
        </button>

        {/* Header */}
        <div className="text-center space-y-1.5 mb-5 pt-1">
          <div className="mx-auto mb-2.5 flex h-14 w-14 items-center justify-center rounded-2xl bg-white border border-[#dce4db] p-1 shadow-sm">
            <img
              src={resolveSiteBrandLogo(siteSettings)}
              alt={brandName}
              referrerPolicy="no-referrer"
              className="h-full w-full rounded-xl object-cover"
            />
          </div>
          <h2 className="text-xl sm:text-[22px] font-black tracking-tight text-[#25332d]">
            {user
              ? (isFa ? 'حساب کاربری و پروفایل' : 'Account & Profile')
              : activeAuthMethod === 'phone'
              ? (isFa ? 'ورود سریع با شماره موبایل' : 'Mobile OTP Login')
              : emailSubMode === 'recovery'
              ? (isFa ? 'بازیابی رمز عبور' : 'Reset Password')
              : activationPending
              ? (isFa ? 'تایید ایمیل و فعال‌سازی حساب' : 'Activate Your Account')
              : isSignUp
              ? (isFa ? 'ساخت حساب کاربری جدید' : 'Create New Account')
              : (isFa ? 'ورود به حساب کاربری' : `Sign In to ${brandName}`)}
          </h2>
          <p className="text-xs text-[#5d6c64] leading-relaxed">
            {user
              ? (isFa ? `خوش آمدید، ${user.displayName}` : `Welcome back, ${user.displayName}`)
              : activeAuthMethod === 'phone'
              ? (isFa ? 'احراز هویت امن برای مشتریان، فروشندگان و مدیریت' : 'Secure access for Customers, Sellers, and Admins')
              : emailSubMode === 'recovery'
              ? (isFa ? 'کد تایید بازیابی به آدرس ایمیل ثبت‌شده ارسال می‌شود' : 'Receive a 6-digit recovery code to reset your password')
              : activationPending
              ? (isFa ? 'کد ۶ رقمی ارسال‌شده به ایمیلتان را برای فعال‌سازی وارد کنید' : 'Enter the 6-digit code sent to your inbox to activate')
              : isSignUp
              ? (isFa ? 'برای ثبت سفارش، گفتگو با فروشگاه‌ها و پیگیری خرید عضو شوید' : 'Register to track orders, chat with stores, and save favorites')
              : (isFa ? 'با آدرس ایمیل و رمز عبور وارد حساب خود شوید' : 'Enter your email and password to continue')}
          </p>
        </div>

        {noticeMessage && !user && (
          <div className="p-3.5 mb-4 text-xs bg-amber-500/10 border border-amber-500/30 text-amber-900 rounded-2xl flex items-start gap-3 leading-relaxed font-medium">
            <FolderHeart className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <span className="font-bold text-amber-800 block">
                {isFa ? 'نیازمند ورود به حساب کاربری:' : 'Sign In Required:'}
              </span>
              <p>{noticeMessage}</p>
            </div>
          </div>
        )}

        {error && (() => {
          const mapped = getFriendlyErrorMessage(error);
          return (
            <div className={`p-3.5 mb-4 text-xs bg-rose-500/10 border border-rose-500/25 rounded-2xl space-y-2 ${isFa ? 'text-right' : 'text-left'}`} dir={isFa ? 'rtl' : 'ltr'}>
              <div className="flex items-start gap-2 text-rose-800 font-bold leading-relaxed">
                <span className="shrink-0">⚠️</span>
                <span>{isFa ? mapped.farsi : mapped.english}</span>
              </div>
              {isFa && mapped.english !== mapped.farsi && (
                <div className="pt-1.5 border-t border-rose-500/15 text-[10px] text-rose-700/75 font-mono tracking-tight text-left" dir="ltr">
                  <span className="font-semibold">System Error:</span> {error}
                </div>
              )}
            </div>
          );
        })()}

        {/* Logged In View */}
        {user ? (
          <div className="space-y-4">
            {/* Identity Summary Card */}
            <div className="p-4 rounded-2xl bg-white border border-[#dce4db] shadow-sm space-y-3.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#304b3d] text-white font-black text-base shadow-sm">
                    {userInitial}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm sm:text-base font-black text-[#25332d] truncate">
                      {user.displayName}
                    </p>
                    <p className="text-[11px] font-semibold text-emerald-700 flex items-center gap-1 mt-0.5">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>{isFa ? 'حساب کاربری فعال' : 'Active Session'}</span>
                    </p>
                  </div>
                </div>

                <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 ${
                  user.role === 'admin' ? 'bg-rose-500/10 text-rose-700 border border-rose-500/20' :
                  user.role === 'seller' ? 'bg-amber-500/10 text-amber-800 border border-amber-500/20' :
                  'bg-emerald-500/10 text-[#304b3d] border border-emerald-600/20'
                }`}>
                  {user.role === 'admin' ? <Shield className="w-3.5 h-3.5" /> :
                   user.role === 'seller' ? <Store className="w-3.5 h-3.5" /> :
                   <UserCheck className="w-3.5 h-3.5" />}
                  {user.role === 'admin' ? (isFa ? 'ادمین سیستم' : 'Admin') :
                   user.role === 'seller' ? (isFa ? 'فروشنده' : 'Seller') :
                   (isFa ? 'خریدار / کاربر' : 'Visitor')}
                </span>
              </div>

              {(visibleEmail || user.phoneNumber) && (
                <div className="rounded-xl bg-[#f7f6f2] border border-[#e6ece4] p-3 space-y-2">
                  {visibleEmail && (
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="flex items-center gap-1.5 text-[#5d6c64] shrink-0">
                        <Mail className="w-3.5 h-3.5 text-[#304b3d]" />
                        <span>{isFa ? 'ایمیل:' : 'Email:'}</span>
                      </span>
                      <span className="font-mono font-semibold text-[#25332d] truncate" dir="ltr">
                        {visibleEmail}
                      </span>
                    </div>
                  )}
                  {user.phoneNumber && (
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="flex items-center gap-1.5 text-[#5d6c64] shrink-0">
                        <Smartphone className="w-3.5 h-3.5 text-[#304b3d]" />
                        <span>{isFa ? 'موبایل:' : 'Mobile:'}</span>
                      </span>
                      <div className="flex items-center gap-1.5" dir="ltr">
                        <span className="font-mono font-semibold text-[#25332d]">{user.phoneNumber}</span>
                        {user.phoneVerified && (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" aria-label="Verified" />
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Security & Email Settings Accordion */}
            <div className="rounded-2xl bg-white border border-[#dce4db] overflow-hidden shadow-sm">
              <button
                type="button"
                onClick={() => setShowChangePassword((prev) => !prev)}
                className="w-full flex items-center justify-between px-4 py-3.5 text-xs font-bold text-[#25332d] hover:bg-[#f7f6f2] transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-[#304b3d]" />
                  <span>{isFa ? 'تنظیمات ایمیل، تغییر رمز و امنیت' : 'Email, Password & Security'}</span>
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-[#5d6c64] transition-transform duration-200 ${
                    showChangePassword ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {showChangePassword && (
                <div className="px-4 pb-4 pt-3 border-t border-[#dce4db] space-y-4">
                  <AccountEmailForm language={language} />
                  <ChangePasswordForm language={language} />
                </div>
              )}
            </div>

            {/* Actions & Safe Sign Out Flow */}
            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="w-full min-h-11 px-4 py-3 rounded-xl bg-[#304b3d] hover:bg-[#243b2f] text-white transition-all font-bold text-xs sm:text-sm shadow-sm cursor-pointer"
              >
                {isFa ? 'ادامه بازدید از فروشگاه' : 'Continue Browsing'}
              </button>

              {!signOutConfirm ? (
                <button
                  type="button"
                  data-testid="auth-signout-trigger"
                  onClick={() => setSignOutConfirm(true)}
                  className="w-full min-h-11 flex items-center justify-center gap-2 px-4 py-3 rounded-xl border-2 border-rose-200 bg-rose-50/75 text-rose-700 hover:bg-rose-100 hover:border-rose-300 transition-all font-bold text-xs sm:text-sm cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>{isFa ? 'خروج از حساب کاربری' : 'Sign Out of Account'}</span>
                </button>
              ) : (
                <div className="rounded-2xl border-2 border-rose-200 bg-rose-50 p-3.5 space-y-3">
                  <p className="text-xs font-bold text-rose-900 leading-relaxed text-center">
                    {isFa
                      ? 'آیا مطمئن هستید که می‌خواهید از حساب کاربری خود خارج شوید؟'
                      : 'Are you sure you want to sign out of your account?'}
                  </p>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      data-testid="auth-signout-confirm"
                      disabled={signingOut}
                      onClick={handleConfirmSignOut}
                      className="min-h-10 flex items-center justify-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs transition-all disabled:opacity-60 cursor-pointer"
                    >
                      {signingOut ? (
                        <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      ) : (
                        <>
                          <LogOut className="w-3.5 h-3.5" />
                          <span>{isFa ? 'بله، خروج' : 'Yes, Sign Out'}</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={signingOut}
                      onClick={() => setSignOutConfirm(false)}
                      className="min-h-10 rounded-xl bg-white border border-[#dce4db] text-[#25332d] hover:bg-[#eef2ed] font-bold text-xs transition-all cursor-pointer"
                    >
                      {isFa ? 'انصراف' : 'Cancel'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          /* Authentication Forms */
          <div className="space-y-4">
            {/* Auth Method Switcher: Mobile OTP vs Email (hidden temporarily when ENABLE_MOBILE_OTP_LOGIN is false) */}
            {ENABLE_MOBILE_OTP_LOGIN && (
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#eae9e3] border border-[#dce4db] rounded-2xl">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMethod('phone');
                    setError(null);
                  }}
                  className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-bold transition-all ${
                    authMethod === 'phone'
                      ? 'bg-[#304b3d] text-white shadow-sm'
                      : 'text-[#4e5e56] hover:text-[#25332d]'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>{isFa ? 'ورود با موبایل (OTP)' : 'Mobile OTP'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMethod('email');
                    setError(null);
                  }}
                  className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-bold transition-all ${
                    authMethod === 'email'
                      ? 'bg-[#304b3d] text-white shadow-sm'
                      : 'text-[#4e5e56] hover:text-[#25332d]'
                  }`}
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>{isFa ? 'ایمیل و رمز عبور' : 'Email & Password'}</span>
                </button>
              </div>
            )}

            {activeAuthMethod === 'phone' ? (
              phoneStep === 'input' ? (
                <form onSubmit={handleRequestOtp} className="space-y-3.5">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-[#3a4a42] block">
                      {isFa ? 'شماره موبایل' : 'Mobile Number'}
                    </label>
                    <div className="relative">
                      <Smartphone className={`absolute top-3.5 ${isFa ? 'right-3' : 'left-3'} w-4 h-4 text-[#6d7e75]`} />
                      <input
                        type="tel"
                        inputMode="tel"
                        dir="ltr"
                        maxLength={INPUT_LIMITS.phone}
                        value={phoneInput}
                        onChange={(e) => setPhoneInput(sanitizeTypedInput(e.target.value, INPUT_LIMITS.phone))}
                        placeholder="09123456789"
                        className={`w-full bg-white border border-[#dce4db] rounded-xl py-2.5 ${isFa ? 'pr-9 pl-4' : 'pl-9 pr-4'} text-sm font-mono text-[#25332d] placeholder:text-slate-400 focus:outline-none focus:border-[#304b3d] focus:ring-2 focus:ring-[#304b3d]/15 transition-all`}
                        required
                      />
                    </div>
                    <p className="text-[11px] text-[#5d6c64]">
                      {isFa
                        ? 'کد تایید ۶ رقمی یک‌بارمصرف به شماره موبایل شما پیامک می‌شود.'
                        : 'A 6-digit one-time verification code will be sent via SMS.'}
                    </p>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full min-h-12 py-3 rounded-xl bg-[#304b3d] hover:bg-[#405f4d] text-white font-bold text-sm transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {loading ? (
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    ) : (
                      <>
                        <KeyRound className="w-4 h-4" />
                        <span>{isFa ? 'دریافت کد تایید پیامکی' : 'Send Verification Code'}</span>
                      </>
                    )}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleVerifyOtpSubmit} className="space-y-3.5">
                  <div className="flex items-center justify-between p-3 rounded-2xl bg-white border border-[#dce4db] text-xs">
                    <div className="space-y-0.5">
                      <span className="text-[#5d6c64] block text-[11px]">
                        {isFa ? 'کد تایید ارسال شد به:' : 'Verification code sent to:'}
                      </span>
                      <span className="font-mono font-bold text-[#25332d]" dir="ltr">
                        {maskedPhone || normalizedPhoneLocal}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setPhoneStep('input');
                        setOtpCode('');
                        setError(null);
                      }}
                      className="flex items-center gap-1 text-xs font-bold text-[#304b3d] hover:underline"
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                      <span>{isFa ? 'ویرایش شماره' : 'Change'}</span>
                    </button>
                  </div>

                  {devCodeHint && (
                    <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-[11px] flex items-center justify-between gap-2">
                      <span>
                        {isFa ? 'کد آزمایشی پیش‌نمایش (بدون پنل پیامک):' : 'Preview Test OTP Code:'}
                      </span>
                      <span className="font-mono font-black text-sm tracking-widest bg-white px-2 py-0.5 rounded border border-amber-200" dir="ltr">
                        {devCodeHint}
                      </span>
                    </div>
                  )}

                  {!isExistingOtpUser && (
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-[#3a4a42] block">
                        {isFa
                          ? 'نام و نام خانوادگی (اختیاری - فقط برای اولین ورود)'
                          : 'Full Name (Optional - First time only)'}
                      </label>
                      <div className="relative">
                        <User className={`absolute top-3.5 ${isFa ? 'right-3' : 'left-3'} w-4 h-4 text-[#6d7e75]`} />
                        <input
                          type="text"
                          maxLength={INPUT_LIMITS.name}
                          value={otpDisplayName}
                          onChange={(e) => setOtpDisplayName(sanitizeTypedInput(e.target.value, INPUT_LIMITS.name))}
                          placeholder={isFa ? 'علی رضایی (برای ورودهای بعدی ذخیره می‌شود)' : 'Full Name (saved for future logins)'}
                          className={`w-full bg-white border border-[#dce4db] rounded-xl py-2.5 ${isFa ? 'pr-9 pl-4 text-right' : 'pl-9 pr-4 text-left'} text-sm text-[#25332d] placeholder:text-slate-400 focus:outline-none focus:border-[#304b3d] focus:ring-2 focus:ring-[#304b3d]/15`}
                        />
                      </div>
                    </div>
                  )}

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-[#3a4a42] block">
                      {isFa ? 'کد تایید ۶ رقمی' : '6-Digit Verification Code'}
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      dir="ltr"
                      value={otpCode}
                      onChange={(e) => setOtpCode(toAsciiDigits(e.target.value).replace(/\D/g, '').slice(0, 6))}
                      placeholder="— — — — — —"
                      className="w-full bg-white border border-[#dce4db] rounded-xl py-3 px-4 text-center text-lg font-mono font-black tracking-[0.45em] text-[#25332d] placeholder:text-slate-300 focus:outline-none focus:border-[#304b3d] focus:ring-2 focus:ring-[#304b3d]/15 transition-all"
                      required
                    />
                  </div>

                  {!isExistingOtpUser && (
                    <div className="rounded-xl border border-[#dce4db] bg-white p-3 space-y-2">
                      <label className="flex items-start gap-2.5 text-xs text-[#25332d] cursor-pointer leading-5">
                        <input
                          type="checkbox"
                          checked={acceptedTerms}
                          onChange={(e) => setAcceptedTerms(e.target.checked)}
                          className="mt-0.5 h-4 w-4 shrink-0 accent-[#304b3d] rounded cursor-pointer"
                        />
                        <span>
                          {isFa
                            ? 'قوانین و مقررات را مطالعه کردم و با زدن این تیک موافقت خود را با قوانین اعلام می‌دارم.'
                            : 'I have read the Terms & Rules and accept them by checking this box.'}
                        </span>
                      </label>
                      <button
                        type="button"
                        onClick={() => setShowTermsModal(true)}
                        className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#304b3d] hover:underline cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>{isFa ? 'مشاهده قوانین و مقررات dotVisionX' : 'View dotVisionX Terms & Rules'}</span>
                      </button>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={loading || (!isExistingOtpUser && !acceptedTerms)}
                    className="w-full min-h-12 py-3 rounded-xl bg-[#304b3d] hover:bg-[#405f4d] text-white font-bold text-sm transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {loading ? (
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    ) : (
                      <>
                        <Shield className="w-4 h-4" />
                        <span>{isFa ? 'تایید کد و ورود به حساب' : 'Verify & Sign In'}</span>
                      </>
                    )}
                  </button>

                  <div className="flex items-center justify-between pt-1 text-xs">
                    <span className="text-[#5d6c64]">
                      {resendSeconds > 0
                        ? (isFa ? `ارسال مجدد تا ${formatCountdown(resendSeconds)}` : `Resend in ${formatCountdown(resendSeconds)}`)
                        : (isFa ? 'کد را دریافت نکردید؟' : 'Did not receive the code?')}
                    </span>
                    <button
                      type="button"
                      disabled={resendSeconds > 0 || loading}
                      onClick={() => handleRequestOtp()}
                      className="flex items-center gap-1 font-bold text-[#304b3d] disabled:opacity-40 hover:underline"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>{isFa ? 'ارسال مجدد کد' : 'Resend Code'}</span>
                    </button>
                  </div>
                </form>
              )
            ) : (
              /* Email Tab: Password Login/Signup OR Password Recovery */
              <div className="space-y-4">
                {!activationPending && emailSubMode === 'password' && (
                  <div
                    role="tablist"
                    aria-label={isFa ? 'انتخاب ورود یا ساخت حساب' : 'Sign in or Sign up'}
                    className="grid grid-cols-2 gap-1.5 p-1.5 bg-[#eae9e3] border border-[#dce4db] rounded-2xl"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={!isSignUp}
                      onClick={() => {
                        setIsSignUp(false);
                        setError(null);
                      }}
                      className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-black transition-all cursor-pointer ${
                        !isSignUp
                          ? 'bg-[#304b3d] text-white shadow-sm'
                          : 'text-[#3c4d44] hover:bg-white/60 hover:text-[#25332d]'
                      }`}
                    >
                      <LogIn className="w-4 h-4 shrink-0" />
                      <span>{isFa ? 'ورود به حساب' : 'Sign In'}</span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={isSignUp}
                      onClick={() => {
                        setIsSignUp(true);
                        setError(null);
                      }}
                      className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-black transition-all cursor-pointer ${
                        isSignUp
                          ? 'bg-[#304b3d] text-white shadow-sm'
                          : 'text-[#3c4d44] border border-[#c5d3c6] bg-white/75 hover:bg-white hover:border-[#304b3d]'
                      }`}
                    >
                      <UserPlus className="w-4 h-4 shrink-0" />
                      <span>{isFa ? 'ساخت حساب کاربری' : 'Create Account'}</span>
                    </button>
                  </div>
                )}

                {emailSubMode === 'recovery' ? (
                  recoveryStep === 'input' ? (
                    <form onSubmit={handleRequestPasswordRecovery} className="space-y-3.5">
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-[#3a4a42] block">
                          {isFa ? 'ایمیل حساب کاربری جهت بازیابی رمز' : 'Account Email for Recovery'}
                        </label>
                        <div className="relative">
                          <Mail className={`absolute top-3.5 ${isFa ? 'right-3' : 'left-3'} w-4 h-4 text-[#6d7e75]`} />
                          <input
                            type="email"
                            maxLength={INPUT_LIMITS.email}
                            value={email}
                            onChange={(e) => setEmail(sanitizeTypedInput(e.target.value, INPUT_LIMITS.email))}
                            placeholder="user@gmail.com"
                            dir="ltr"
                            className={`w-full bg-white border border-[#dce4db] rounded-xl py-2.5 ${isFa ? 'pr-9 pl-4' : 'pl-9 pr-4'} text-sm text-[#25332d] placeholder:text-slate-400 focus:outline-none focus:border-[#304b3d] focus:ring-2 focus:ring-[#304b3d]/15`}
                            required
                          />
                        </div>
                        <p className="text-[11px] text-[#5d6c64]">
                          {isFa
                            ? 'کد ۶ رقمی بازیابی به ایمیل ثبت‌شده ارسال می‌شود تا رمز عبور جدید تنظیم کنید.'
                            : 'A 6-digit recovery code will be sent to your registered email.'}
                        </p>
                      </div>

                      <button
                        type="submit"
                        disabled={loading}
                        className="w-full min-h-12 py-3 rounded-xl bg-[#304b3d] hover:bg-[#405f4d] text-white font-bold text-sm transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                      >
                        {loading ? (
                          <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        ) : (
                          <>
                            <KeyRound className="w-4 h-4" />
                            <span>{isFa ? 'ارسال کد بازیابی رمز عبور' : 'Send Recovery Code'}</span>
                          </>
                        )}
                      </button>

                      <div className="text-center">
                        <button
                          type="button"
                          onClick={() => {
                            setEmailSubMode('password');
                            setError(null);
                          }}
                          className="text-xs font-semibold text-[#5d6c64] hover:text-[#304b3d]"
                        >
                          {isFa ? 'بازگشت به ورود با رمز عبور' : 'Back to Password Login'}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <form onSubmit={handleVerifyPasswordRecovery} className="space-y-3">
                      <div className="flex items-center justify-between p-3 rounded-2xl bg-white border border-[#dce4db] text-xs">
                        <div className="space-y-0.5">
                          <span className="text-[#5d6c64] block text-[11px]">
                            {isFa ? 'کد بازیابی ارسال شد به:' : 'Recovery code sent to:'}
                          </span>
                          <span className="font-mono font-bold text-[#25332d]" dir="ltr">
                            {recoveryMaskedEmail || recoveryNormalizedEmail}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setRecoveryStep('input');
                            setRecoveryCode('');
                            setError(null);
                          }}
                          className="flex items-center gap-1 text-xs font-bold text-[#304b3d] hover:underline"
                        >
                          <ArrowRight className="w-3.5 h-3.5" />
                          <span>{isFa ? 'تغییر ایمیل' : 'Change'}</span>
                        </button>
                      </div>

                      {recoveryDevCodeHint && (
                        <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-[11px] flex items-center justify-between gap-2">
                          <span>
                            {isFa ? 'کد آزمایشی بازیابی (Dev Mode):' : 'Preview Recovery Code:'}
                          </span>
                          <span className="font-mono font-black text-sm tracking-widest bg-white px-2 py-0.5 rounded border border-amber-200" dir="ltr">
                            {recoveryDevCodeHint}
                          </span>
                        </div>
                      )}

                      <div className="space-y-1">
                        <label className="text-xs font-bold text-[#3a4a42] block">
                          {isFa ? 'کد بازیابی ۶ رقمی' : '6-Digit Recovery Code'}
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          autoComplete="one-time-code"
                          maxLength={6}
                          dir="ltr"
                          value={recoveryCode}
                          onChange={(e) =>
                            setRecoveryCode(toAsciiDigits(e.target.value).replace(/\D/g, '').slice(0, 6))
                          }
                          placeholder="— — — — — —"
                          className="w-full bg-white border border-[#dce4db] rounded-xl py-2.5 px-4 text-center text-lg font-mono font-black tracking-[0.45em] text-[#25332d] placeholder:text-slate-300 focus:outline-none focus:border-[#304b3d]"
                          required
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-xs font-bold text-[#3a4a42] block">
                          {isFa ? 'رمز عبور جدید (حداقل ۸ کاراکتر)' : 'New Password (min 8 characters)'}
                        </label>
                        <div className="relative">
                          <Lock className={`absolute top-3.5 ${isFa ? 'right-3' : 'left-3'} w-4 h-4 text-[#6d7e75]`} />
                          <input
                            type={showRecoveryPassword ? 'text' : 'password'}
                            minLength={8}
                            maxLength={128}
                            value={recoveryNewPassword}
                            onChange={(e) => setRecoveryNewPassword(e.target.value.slice(0, 128))}
                            placeholder="••••••••"
                            dir="ltr"
                            className="w-full bg-white border border-[#dce4db] rounded-xl py-2.5 pr-10 pl-10 text-sm text-[#25332d] focus:outline-none focus:border-[#304b3d] focus:ring-2 focus:ring-[#304b3d]/15"
                            required
                          />
                          <button
                            type="button"
                            onClick={() => setShowRecoveryPassword((prev) => !prev)}
                            aria-label={showRecoveryPassword ? (isFa ? 'مخفی کردن رمز' : 'Hide password') : (isFa ? 'نمایش رمز' : 'Show password')}
                            className={`absolute top-2.5 ${isFa ? 'left-2.5' : 'right-2.5'} p-1 text-[#6d7e75] hover:text-[#25332d] cursor-pointer`}
                          >
                            {showRecoveryPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label className="text-xs font-bold text-[#3a4a42] block">
                          {isFa ? 'تکرار رمز عبور جدید' : 'Confirm New Password'}
                        </label>
                        <div className="relative">
                          <Lock className={`absolute top-3.5 ${isFa ? 'right-3' : 'left-3'} w-4 h-4 text-[#6d7e75]`} />
                          <input
                            type={showRecoveryPassword ? 'text' : 'password'}
                            minLength={8}
                            maxLength={128}
                            value={recoveryConfirmPassword}
                            onChange={(e) => setRecoveryConfirmPassword(e.target.value.slice(0, 128))}
                            placeholder="••••••••"
                            dir="ltr"
                            className="w-full bg-white border border-[#dce4db] rounded-xl py-2.5 pr-10 pl-10 text-sm text-[#25332d] focus:outline-none focus:border-[#304b3d] focus:ring-2 focus:ring-[#304b3d]/15"
                            required
                          />
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={loading}
                        className="w-full min-h-12 py-3 rounded-xl bg-[#304b3d] hover:bg-[#405f4d] text-white font-bold text-sm transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                      >
                        {loading ? (
                          <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        ) : (
                          <>
                            <Shield className="w-4 h-4" />
                            <span>{isFa ? 'تغییر رمز عبور و ورود به حساب' : 'Reset Password & Sign In'}</span>
                          </>
                        )}
                      </button>

                      <div className="flex items-center justify-between pt-1 text-xs">
                        <span className="text-[#5d6c64]">
                          {recoveryResendSeconds > 0
                            ? (isFa ? `ارسال مجدد تا ${formatCountdown(recoveryResendSeconds)}` : `Resend in ${formatCountdown(recoveryResendSeconds)}`)
                            : (isFa ? 'کد را دریافت نکردید؟' : 'Did not receive the code?')}
                        </span>
                        <button
                          type="button"
                          disabled={recoveryResendSeconds > 0 || loading}
                          onClick={() => handleRequestPasswordRecovery()}
                          className="flex items-center gap-1 font-bold text-[#304b3d] disabled:opacity-40 hover:underline"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>{isFa ? 'ارسال مجدد کد' : 'Resend Code'}</span>
                        </button>
                      </div>
                    </form>
                  )
                ) : activationPending ? (
                  <form onSubmit={handleVerifyEmailActivation} className="space-y-3.5">
                    <div className="flex items-center justify-between p-3 rounded-2xl bg-white border border-[#dce4db] text-xs">
                      <div className="space-y-0.5">
                        <span className="text-[#5d6c64] block text-[11px]">
                          {isFa ? 'کد فعال‌سازی حساب ارسال شد به:' : 'Activation code sent to:'}
                        </span>
                        <span className="font-mono font-bold text-[#25332d]" dir="ltr">
                          {activationMaskedEmail || activationEmail}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setActivationPending(false);
                          setActivationCode('');
                          setActivationDevCodeHint(null);
                          setError(null);
                        }}
                        className="flex items-center gap-1 text-xs font-bold text-[#304b3d] hover:underline"
                      >
                        <ArrowRight className="w-3.5 h-3.5" />
                        <span>{isFa ? 'تغییر ایمیل' : 'Change'}</span>
                      </button>
                    </div>

                    <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-900">
                      {isFa
                        ? 'تا پیش از تایید کد ۶ رقمی ارسال‌شده به ایمیل، حساب شما فعال نخواهد شد و امکان ورود وجود ندارد.'
                        : 'Your account remains inactive until you enter the 6-digit verification code sent to your email.'}
                    </p>

                    {activationDevCodeHint && (
                      <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-[11px] flex items-center justify-between gap-2">
                        <span>
                          {isFa ? 'کد آزمایشی فعال‌سازی (Dev Mode):' : 'Preview Activation Code:'}
                        </span>
                        <span className="font-mono font-black text-sm tracking-widest bg-white px-2 py-0.5 rounded border border-amber-200" dir="ltr">
                          {activationDevCodeHint}
                        </span>
                      </div>
                    )}

                    <div className="space-y-1">
                      <label className="text-xs font-bold text-[#3a4a42] block">
                        {isFa ? 'کد فعال‌سازی ۶ رقمی' : '6-Digit Activation Code'}
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        dir="ltr"
                        value={activationCode}
                        onChange={(e) =>
                          setActivationCode(toAsciiDigits(e.target.value).replace(/\D/g, '').slice(0, 6))
                        }
                        placeholder="— — — — — —"
                        className="w-full bg-white border border-[#dce4db] rounded-xl py-3 px-4 text-center text-lg font-mono font-black tracking-[0.45em] text-[#25332d] placeholder:text-slate-300 focus:outline-none focus:border-[#304b3d]"
                        required
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full min-h-12 py-3 rounded-xl bg-[#304b3d] hover:bg-[#405f4d] text-white font-bold text-sm transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      {loading ? (
                        <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      ) : (
                        <>
                          <CheckCircle2 className="w-4 h-4" />
                          <span>{isFa ? 'تایید کد و فعال‌سازی حساب' : 'Verify & Activate Account'}</span>
                        </>
                      )}
                    </button>

                    <div className="flex items-center justify-between pt-1 text-xs">
                      <span className="text-[#5d6c64]">
                        {activationResendSeconds > 0
                          ? (isFa ? `ارسال مجدد تا ${formatCountdown(activationResendSeconds)}` : `Resend in ${formatCountdown(activationResendSeconds)}`)
                          : (isFa ? 'ایمیل را دریافت نکردید؟' : 'Did not receive the email?')}
                      </span>
                      <button
                        type="button"
                        disabled={activationResendSeconds > 0 || loading}
                        onClick={handleResendEmailActivation}
                        className="flex items-center gap-1 font-bold text-[#304b3d] disabled:opacity-40 hover:underline"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>{isFa ? 'ارسال مجدد کد' : 'Resend Code'}</span>
                      </button>
                    </div>
                  </form>
                ) : (
                  <>
                    <form
                      onSubmit={handleEmailSubmit}
                      className="rounded-2xl bg-white border border-[#dce4db] p-4 sm:p-5 shadow-sm space-y-3.5"
                    >
                      {isSignUp && (
                        <div className="space-y-1.5">
                          <label className="text-xs font-bold text-[#3a4a42] block">
                            {isFa ? 'نام و نام خانوادگی' : 'Full Name'}
                          </label>
                          <div className="relative">
                            <User className={`absolute top-3.5 ${isFa ? 'right-3' : 'left-3'} w-4 h-4 text-[#6d7e75]`} />
                            <input
                              type="text"
                              autoComplete="name"
                              maxLength={INPUT_LIMITS.name}
                              value={displayName}
                              onChange={(e) => setDisplayName(sanitizeTypedInput(e.target.value, INPUT_LIMITS.name))}
                              placeholder={isFa ? 'علی رضایی' : 'John Doe'}
                              className={`w-full bg-[#fafaf8] border border-[#dce4db] rounded-xl py-2.5 ${isFa ? 'pr-9 pl-4 text-right' : 'pl-9 pr-4 text-left'} text-sm text-[#25332d] placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-[#304b3d] focus:ring-2 focus:ring-[#304b3d]/15 transition-all`}
                            />
                          </div>
                        </div>
                      )}

                      {isSignUp && localAuthMode && (
                        <p className="rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 py-2 text-[11px] font-medium text-[#54655d] leading-relaxed">
                          {isFa
                            ? 'پس از ثبت‌نام، کد فعال‌سازی ۶ رقمی به ایمیل شما ارسال می‌شود و حساب پس از تایید ایمیل فعال خواهد شد.'
                            : 'After registration, a 6-digit activation code is sent to your email. Your account activates once verified.'}
                        </p>
                      )}

                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-[#3a4a42] block">
                          {isFa ? 'آدرس ایمیل' : 'Email Address'}
                        </label>
                        <div className="relative">
                          <Mail className={`absolute top-3.5 ${isFa ? 'right-3' : 'left-3'} w-4 h-4 text-[#6d7e75]`} />
                          <input
                            type="text"
                            inputMode="email"
                            autoComplete="email"
                            maxLength={INPUT_LIMITS.email}
                            value={email}
                            onChange={(e) => setEmail(sanitizeTypedInput(e.target.value, INPUT_LIMITS.email))}
                            placeholder="user@dotvisionx.com"
                            dir="ltr"
                            className={`w-full bg-[#fafaf8] border border-[#dce4db] rounded-xl py-2.5 ${isFa ? 'pr-9 pl-4' : 'pl-9 pr-4'} text-sm text-[#25332d] placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-[#304b3d] focus:ring-2 focus:ring-[#304b3d]/15 transition-all`}
                            required
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <label className="text-xs font-bold text-[#3a4a42]">
                            {isFa ? 'رمز عبور' : 'Password'}
                          </label>
                          {!isSignUp ? (
                            <button
                              type="button"
                              onClick={() => {
                                setEmailSubMode('recovery');
                                setRecoveryStep('input');
                                setError(null);
                              }}
                              className="text-[11px] font-bold text-[#304b3d] hover:underline cursor-pointer"
                            >
                              {isFa ? 'فراموشی رمز عبور؟' : 'Forgot password?'}
                            </button>
                          ) : (
                            <span className="text-[11px] font-medium text-[#64756d]">
                              {isFa ? 'حداقل ۸ کاراکتر' : 'Min 8 characters'}
                            </span>
                          )}
                        </div>
                        <div className="relative">
                          <Lock className={`absolute top-3.5 ${isFa ? 'right-3' : 'left-3'} w-4 h-4 text-[#6d7e75]`} />
                          <input
                            type={showPassword ? 'text' : 'password'}
                            autoComplete={isSignUp ? 'new-password' : 'current-password'}
                            minLength={localAuthMode && isSignUp ? 8 : undefined}
                            maxLength={128}
                            value={password}
                            onChange={(e) => setPassword(e.target.value.slice(0, 128))}
                            placeholder="••••••••"
                            dir="ltr"
                            className="w-full bg-[#fafaf8] border border-[#dce4db] rounded-xl py-2.5 pr-10 pl-10 text-sm text-[#25332d] placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-[#304b3d] focus:ring-2 focus:ring-[#304b3d]/15 transition-all"
                            required
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((prev) => !prev)}
                            aria-label={showPassword ? (isFa ? 'مخفی کردن رمز عبور' : 'Hide password') : (isFa ? 'نمایش رمز عبور' : 'Show password')}
                            className={`absolute top-2.5 ${isFa ? 'left-2.5' : 'right-2.5'} p-1 text-[#6d7e75] hover:text-[#25332d] cursor-pointer`}
                          >
                            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>

                      {isSignUp && (
                        <div className="rounded-xl border border-[#dce4db] bg-[#f7f6f2] p-3 space-y-2">
                          <label className="flex items-start gap-2.5 text-xs text-[#25332d] cursor-pointer leading-5">
                            <input
                              type="checkbox"
                              checked={acceptedTerms}
                              onChange={(e) => setAcceptedTerms(e.target.checked)}
                              className="mt-0.5 h-4 w-4 shrink-0 accent-[#304b3d] rounded cursor-pointer"
                            />
                            <span>
                              {isFa
                                ? 'قوانین و مقررات را مطالعه کردم و با زدن این تیک موافقت خود را با قوانین اعلام می‌دارم.'
                                : 'I have read the Terms & Rules and accept them by checking this box.'}
                            </span>
                          </label>
                          <button
                            type="button"
                            onClick={() => setShowTermsModal(true)}
                            className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#304b3d] hover:underline cursor-pointer"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            <span>{isFa ? 'مشاهده قوانین و مقررات dotVisionX' : 'View dotVisionX Terms & Rules'}</span>
                          </button>
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={loading || (isSignUp && !acceptedTerms)}
                        className="w-full min-h-12 py-3 rounded-xl bg-[#304b3d] hover:bg-[#243b2f] text-white font-black text-sm shadow-sm transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                      >
                        {loading ? (
                          <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        ) : isSignUp ? (
                          <>
                            <UserPlus className="w-4 h-4" />
                            <span>
                              {localAuthMode
                                ? (isFa ? 'ساخت حساب و ارسال کد تایید ایمیل' : 'Create Account & Send Verification')
                                : (isFa ? 'تکمیل ساخت حساب کاربری' : 'Complete Account Registration')}
                            </span>
                          </>
                        ) : (
                          <>
                            <LogIn className="w-4 h-4" />
                            <span>{isFa ? 'ورود با ایمیل' : 'Sign In with Email'}</span>
                          </>
                        )}
                      </button>
                    </form>

                    {/* Prominent, Bold, Bordered Create Account / Back to Sign In Box */}
                    {!isSignUp ? (
                      <button
                        type="button"
                        data-testid="auth-create-account-cta"
                        onClick={() => {
                          setIsSignUp(true);
                          setActivationPending(false);
                          setError(null);
                        }}
                        className="group w-full rounded-2xl border-2 border-[#304b3d] bg-[#ebf2ec] hover:bg-[#dfebe2] px-4 py-4 text-start shadow-sm transition-all cursor-pointer active:scale-[0.99]"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#304b3d] text-white shadow-sm group-hover:scale-105 transition-transform">
                              <UserPlus className="w-5 h-5" />
                            </span>
                            <div className="min-w-0">
                              <span className="block text-sm sm:text-base font-black text-[#1f3328]">
                                {isFa ? 'ساخت حساب کاربری' : 'Create Account'}
                              </span>
                              <span className="mt-0.5 block text-[11px] sm:text-xs font-semibold text-[#485d52]">
                                {isFa
                                  ? 'هنوز حساب ندارید؟ ثبت‌نام رایگان و سریع'
                                  : "Don't have an account? Register free"}
                              </span>
                            </div>
                          </div>
                          <span className="shrink-0 rounded-xl border border-[#304b3d]/40 bg-white px-3 py-1.5 text-xs font-black text-[#304b3d] group-hover:bg-[#304b3d] group-hover:text-white transition-colors">
                            {isFa ? 'ثبت‌نام' : 'Sign Up'}
                          </span>
                        </div>
                      </button>
                    ) : (
                      <button
                        type="button"
                        data-testid="auth-back-to-signin-cta"
                        onClick={() => {
                          setIsSignUp(false);
                          setActivationPending(false);
                          setError(null);
                        }}
                        className="w-full rounded-2xl border-2 border-[#c7d4ca] bg-white hover:border-[#304b3d] hover:bg-[#f4f8f5] px-4 py-3.5 flex items-center justify-between gap-3 text-xs sm:text-sm font-black text-[#25332d] transition-all cursor-pointer"
                      >
                        <span>
                          {isFa ? 'قبلاً حساب کاربری ساخته‌اید؟' : 'Already have an account?'}
                        </span>
                        <span className="rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 py-1 text-xs font-black text-[#304b3d]">
                          {isFa ? 'ورود به حساب' : 'Sign In'}
                        </span>
                      </button>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </motion.div>

      {showTermsModal && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
          dir={isFa ? 'rtl' : 'ltr'}
          onClick={() => setShowTermsModal(false)}
        >
          <div
            className="w-full max-w-lg max-h-[82dvh] overflow-y-auto rounded-3xl bg-white border border-[#dce4db] p-5 sm:p-6 shadow-2xl text-[#25332d] space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#edf2ea] pb-3">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-[#304b3d]" />
                <h3 className="text-base font-black">
                  {isFa ? 'قوانین و مقررات استفاده از پلتفرم dotVisionX' : 'dotVisionX Platform Terms & Rules'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowTermsModal(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-[#f4f6f3] text-[#304b3d] hover:bg-[#e5ebe3] cursor-pointer"
                aria-label={isFa ? 'بستن' : 'Close'}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs leading-6 text-[#43534b]">
              {isFa ? (
                <>
                  <p>
                    ۱. <strong>کاربری و اصالت اطلاعات:</strong> ثبت نام در پلتفرم dotVisionX به معنای پذیرش مسئولیت صحت اطلاعات واردشده (نام، شماره تماس، ایمیل و نشانی) در فرآیند استعلام قیمت و ثبت سفارش است.
                  </p>
                  <p>
                    ۲. <strong>حریم خصوصی و امنیت حساب:</strong> اطلاعات تماس و پیام‌های پشتیبانی و چت با فروشندگان با استانداردهای امنیتی نگهداری شده و صرفاً در جهت انجام سفارش و پشتیبانی استفاده می‌شود.
                  </p>
                  <p>
                    ۳. <strong>نمایش سه‌بعدی و واقعیت افزوده (AR):</strong> شبیه‌ساز dotVisionX برای کمک به تصمیم‌گیری دقیق‌تر ابعاد و رنگ طراحی شده است؛ اختلاف جزئی نور و کالیبراسیون نمایشگر ممکن است با نمونه فیزیکی متفاوت باشد و ملاک نهایی مشخصات فنی ثبت‌شده توسط فروشگاه است.
                  </p>
                  <p>
                    ۴. <strong>رفتار حرفه‌ای در گفتگو و ثبت نظر:</strong> ارسال هرگونه محتوای توهین‌آمیز، تبلیغات غیرمرتبط یا فایل‌های غیرمجاز در چت و بخش نظرات ممنوع بوده و می‌تواند منجر به تعلیق حساب کاربری شود.
                  </p>
                </>
              ) : (
                <>
                  <p>
                    1. <strong>Account & Data Accuracy:</strong> Registering on dotVisionX confirms that your provided contact and delivery information is accurate for inquiries and order processing.
                  </p>
                  <p>
                    2. <strong>Privacy & Security:</strong> Account credentials, chats, and attachments are stored securely and used solely for marketplace support and order fulfillment.
                  </p>
                  <p>
                    3. <strong>3D & AR Visualization:</strong> dotVisionX provides scale-accurate AR previews; slight variations in ambient lighting and display calibration may occur relative to physical materials.
                  </p>
                  <p>
                    4. <strong>Acceptable Conduct:</strong> Abusive behavior, spam, or unauthorized uploads in chat or reviews are prohibited and may result in account suspension.
                  </p>
                </>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#edf2ea]">
              <button
                type="button"
                onClick={() => {
                  setAcceptedTerms(true);
                  setShowTermsModal(false);
                }}
                className="rounded-xl bg-[#304b3d] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#405f4d] cursor-pointer"
              >
                {isFa ? 'موافقم و تایید می‌کنم' : 'Accept & Close'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
