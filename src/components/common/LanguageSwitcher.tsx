import { Globe } from 'lucide-react';
import { useLanguage } from '../../contexts/LanguageContext';

interface LanguageSwitcherProps {
  variant?: 'light' | 'dark' | 'crimson';
  compact?: boolean;
  className?: string;
}

export default function LanguageSwitcher({
  variant = 'light',
  compact = false,
  className = '',
}: LanguageSwitcherProps) {
  const { language, setLanguage } = useLanguage();
  const isFa = language === 'fa';
  const nextLang = isFa ? 'en' : 'fa';

  const variantClasses =
    variant === 'dark'
      ? 'border-white/20 bg-white/10 text-white hover:bg-white/20'
      : variant === 'crimson'
      ? 'border-[#e3dcd9] bg-white text-[#1e2a24] hover:border-[#c81e1e] hover:text-[#c81e1e]'
      : 'border-[#dce4db] bg-white text-[#304b3d] hover:bg-[#edf2eb]';

  return (
    <button
      type="button"
      onClick={() => setLanguage(nextLang)}
      aria-label={isFa ? 'Switch language to English' : 'تغییر زبان به فارسی'}
      title={isFa ? 'Switch to English' : 'تغییر به فارسی'}
      data-testid="language-switcher"
      className={`inline-flex h-9 sm:h-10 shrink-0 items-center justify-center gap-1.5 rounded-full border px-2.5 sm:px-3 text-xs font-bold transition active:scale-95 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#304b3d] ${variantClasses} ${className}`}
    >
      <Globe size={14} className="shrink-0" aria-hidden="true" />
      <span className="tracking-wide">
        {compact ? (isFa ? 'EN' : 'فا') : isFa ? 'English' : 'فارسی'}
      </span>
    </button>
  );
}
