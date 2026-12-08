import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { showAppToast, requestAppConfirm } from './common/Toast';
import { 
  Sparkles, 
  ChevronLeft, 
  ChevronRight, 
  Globe, 
  Layout, 
  Maximize2, 
  Copy, 
  Upload, 
  Check, 
  Plus, 
  Trash2, 
  Image as ImageIcon,
  Clock,
  Settings,
  Edit,
  Smartphone,
  AlertCircle,
  FolderHeart,
  Save,
  Grid,
  Heart
} from 'lucide-react';
import { FlooringMaterial, Language } from '../types';
import { RUG_MATERIALS } from '../data';
import { useAuth } from '../contexts/AuthContext';
import { ensureModelViewer } from '../utils/modelViewerLoader';
import { resolveSiteBrandLogo } from '../utils/siteCms';
import decorRoomBeige from '../assets/images/decor_room_beige.webp';
import decorRoomCream from '../assets/images/decor_room_cream.webp';

interface SmartExhibition {
  id: string;
  nameFa: string;
  nameEn: string;
  descriptionFa: string;
  descriptionEn: string;
  coverUrl: string;
  glbUrl: string;
  usdzUrl: string;
  includedRugs: string[]; // IDs of rugs included
}

interface RugExpoViewerProps {
  onBack: () => void;
  language: Language;
  setLanguage: React.Dispatch<React.SetStateAction<Language>>;
  theme: 'light' | 'dark';
  setTheme: React.Dispatch<React.SetStateAction<'light' | 'dark'>>;
  initialExpoId?: string;
}

const DEFAULT_EXHIBITIONS: SmartExhibition[] = [
  {
    id: 'expo_golden',
    nameFa: 'نمایشگاه طلایی',
    nameEn: 'Golden Expo',
    descriptionFa: 'نمایشگاه طلایی مجلل با جلوه سه‌بعدی و شبیه‌سازی واقعیت افزوده فرش آریا.',
    descriptionEn: 'Curated Golden Expo showcasing the exquisite design of the premium rug in high-fidelity 3D and standalone mobile AR.',
    coverUrl: decorRoomBeige,
    glbUrl: '/ar-expo-rug.glb',
    usdzUrl: '/ar-expo-rug.usdz',
    includedRugs: ['rug_tabriz_silk', 'rug_isfahan_azure', 'rug_qashqai_tribal']
  }
];

export default function RugExpoViewer({
  onBack,
  language,
  setLanguage,
  theme,
  setTheme,
  initialExpoId
}: RugExpoViewerProps) {
  const isFa = language === 'fa';
  const isLight = theme === 'light';

  let authContext: any = null;
  try {
    authContext = useAuth();
  } catch (err) {
    // Auth context wrapper boundary fallback
  }

  // 1. STATE & STORAGE
  const [exhibitions, setExhibitions] = useState<SmartExhibition[]>(() => {
    const saved = localStorage.getItem('npv_smart_exhibitions');
    let loaded: SmartExhibition[] = [];
    if (saved) {
      try {
        loaded = JSON.parse(saved);
      } catch {
        // Ignore parse error
      }
    }

    const defaultGolden = DEFAULT_EXHIBITIONS.find(e => e.id === 'expo_golden')!;
    if (loaded.length > 0) {
      const hasGolden = loaded.some(e => e.id === 'expo_golden');
      if (!hasGolden) {
        // Prepend Golden Expo to preserve it at the top
        loaded = [defaultGolden, ...loaded];
      } else {
        // Always enforce the local correct paths for Golden Expo
        loaded = loaded.map(e => e.id === 'expo_golden' ? {
          ...e,
          glbUrl: '/ar-expo-rug.glb',
          usdzUrl: '/ar-expo-rug.usdz'
        } : {
          ...e,
          glbUrl: e.glbUrl === '/AR%20Expo%20Rug.glb' || e.glbUrl === '/AR Expo Rug.glb' ? '/ar-expo-rug.glb' : e.glbUrl,
          usdzUrl: e.usdzUrl === '/AR%20Expo%20Rug.usdz' || e.usdzUrl === '/AR Expo Rug.usdz' ? '/ar-expo-rug.usdz' : e.usdzUrl,
        });
      }
      // Filter out deleted exhibitions from cached local storage list
      loaded = loaded.filter(e => e.id !== 'expo_royal_isfahan' && e.id !== 'expo_nomadic_heritage');
      return loaded;
    }
    return DEFAULT_EXHIBITIONS;
  });

  const [selectedExpoId, setSelectedExpoId] = useState<string>(() => {
    if (initialExpoId) {
      return initialExpoId;
    }
    const saved = localStorage.getItem('npv_smart_exhibitions');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed.length > 0) {
          const hasGolden = parsed.some((e: any) => e.id === 'expo_golden');
          if (hasGolden) {
            return 'expo_golden';
          }
          return parsed[0].id;
        }
      } catch {}
    }
    return 'expo_golden';
  });

  const [isAdminMode, setIsAdminMode] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const [isInIframe, setIsInIframe] = useState<boolean>(false);
  const [isApple, setIsApple] = useState<boolean>(false);

  const favorites = authContext?.favorites || [];

  const toggleFavorite = async (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    try {
      await authContext?.toggleFavorite(id);
    } catch {
      // Favorite toggle error
    }
  };

  // Admin Form State
  const [formId, setFormId] = useState<string>('');
  const [formNameFa, setFormNameFa] = useState<string>('');
  const [formNameEn, setFormNameEn] = useState<string>('');
  const [formDescFa, setFormDescFa] = useState<string>('');
  const [formDescEn, setFormDescEn] = useState<string>('');
  const [formCoverUrl, setFormCoverUrl] = useState<string>('');
  const [formGlbUrl, setFormGlbUrl] = useState<string>('');
  const [formUsdzUrl, setFormUsdzUrl] = useState<string>('');
  const [formIncludedRugs, setFormIncludedRugs] = useState<string[]>([]);

  // Refs
  const modelViewerRef = useRef<any>(null);

  // Save to localStorage
  useEffect(() => {
    try {
      localStorage.setItem('npv_smart_exhibitions', JSON.stringify(exhibitions));
    } catch {
      // localStorage quota limit reached
    }
  }, [exhibitions]);

  const [modelViewerReady, setModelViewerReady] = useState(false);

  // Detect Device OS, Iframe Context, and lazily register <model-viewer>
  useEffect(() => {
    let active = true;
    ensureModelViewer()
      .then(() => {
        if (active) setModelViewerReady(true);
      })
      .catch(() => {
        if (active) setModelViewerReady(true);
      });
    if (typeof window !== 'undefined') {
      setIsInIframe(window.self !== window.top);
      const userAgent = navigator.userAgent || navigator.vendor || (window as any).opera;
      const isiOS = /iPad|iPhone|iPod/.test(userAgent) && !(window as any).MSStream;
      const isMac = /Macintosh/.test(userAgent) && 'ontouchend' in document;
      setIsApple(isiOS || isMac);
    }
    return () => {
      active = false;
    };
  }, []);

  const handleCopyLink = () => {
    if (typeof window !== 'undefined') {
      navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleExpoAction = (expo: SmartExhibition, e: React.MouseEvent) => {
    e.stopPropagation(); // Stop click from propagating to the parent div selection
    
    if (isApple) {
      // iOS / Apple: trigger direct USDZ viewing in Quick Look
      const link = document.createElement('a');
      link.setAttribute('rel', 'ar');
      link.setAttribute('href', expo.usdzUrl);
      
      // Some versions of iOS need an img inside to trigger AR natively
      const img = document.createElement('img');
      img.src = expo.coverUrl;
      img.alt = expo.nameEn;
      img.style.display = 'none';
      link.appendChild(img);
      
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } else {
      // Android / Other: direct download of GLB file
      const link = document.createElement('a');
      link.setAttribute('href', expo.glbUrl);
      link.setAttribute('download', `${expo.nameEn}.glb`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
  };

  // Get currently active exhibition
  const activeExpo = exhibitions.find(e => e.id === selectedExpoId) || exhibitions[0] || DEFAULT_EXHIBITIONS[0];

  // Map included rugs
  const activeRugs = RUG_MATERIALS.filter(rug => activeExpo.includedRugs.includes(rug.id));

  // Trigger AR View
  const startARSession = () => {
    if (modelViewerRef.current) {
      try {
        modelViewerRef.current.activateAR();
      } catch {
        showAppToast({
          type: 'warning',
          title: isFa ? 'عدم پشتیبانی واقعیت افزوده' : 'WebXR not supported',
          message: isFa
            ? 'دستگاه شما از واقعیت افزوده وب پشتیبانی نمی‌کند یا دسترسی به دوربین مسدود شده است.'
            : 'Your device does not support WebXR or access was blocked.',
        });
      }
    }
  };

  // Admin Form Handlers
  const handleEditExhibition = (expo: SmartExhibition) => {
    setFormId(expo.id);
    setFormNameFa(expo.nameFa);
    setFormNameEn(expo.nameEn);
    setFormDescFa(expo.descriptionFa);
    setFormDescEn(expo.descriptionEn);
    setFormCoverUrl(expo.coverUrl);
    setFormGlbUrl(expo.glbUrl);
    setFormUsdzUrl(expo.usdzUrl);
    setFormIncludedRugs(expo.includedRugs);
  };

  const handleSaveExhibition = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formNameFa || !formNameEn || !formGlbUrl || !formUsdzUrl) {
      showAppToast({
        type: 'warning',
        title: isFa ? 'فیلدهای اجباری ناقص است' : 'Missing required fields',
        message: isFa ? 'لطفاً تمامی فیلدهای اجباری را پر کنید.' : 'Please fill all required fields.',
      });
      return;
    }

    if (formId) {
      // Update existing
      setExhibitions(prev => prev.map(item => item.id === formId ? {
        ...item,
        nameFa: formNameFa,
        nameEn: formNameEn,
        descriptionFa: formDescFa,
        descriptionEn: formDescEn,
        coverUrl: formCoverUrl || decorRoomCream,
        glbUrl: formGlbUrl,
        usdzUrl: formUsdzUrl,
        includedRugs: formIncludedRugs
      } : item));
    } else {
      // Create new
      const newExpo: SmartExhibition = {
        id: `expo_${Date.now()}`,
        nameFa: formNameFa,
        nameEn: formNameEn,
        descriptionFa: formDescFa,
        descriptionEn: formDescEn,
        coverUrl: formCoverUrl || decorRoomCream,
        glbUrl: formGlbUrl,
        usdzUrl: formUsdzUrl,
        includedRugs: formIncludedRugs
      };
      setExhibitions(prev => [...prev, newExpo]);
      setSelectedExpoId(newExpo.id);
    }

    // Reset Form
    setFormId('');
    setFormNameFa('');
    setFormNameEn('');
    setFormDescFa('');
    setFormDescEn('');
    setFormCoverUrl('');
    setFormGlbUrl('');
    setFormUsdzUrl('');
    setFormIncludedRugs([]);
    showAppToast({
      type: 'success',
      title: isFa ? 'نمایشگاه با موفقیت ذخیره شد' : 'Exhibition saved successfully!',
    });
  };

  const handleDeleteExhibition = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const ok = await requestAppConfirm({
      title: isFa ? 'حذف نمایشگاه' : 'Delete Exhibition',
      message: isFa ? 'آیا از حذف این نمایشگاه مطمئن هستید؟' : 'Are you sure you want to delete this exhibition?',
      isDanger: true,
      isFa,
    });
    if (ok) {
      const remaining = exhibitions.filter(item => item.id !== id);
      setExhibitions(remaining);
      if (selectedExpoId === id && remaining.length > 0) {
        setSelectedExpoId(remaining[0].id);
      }
      showAppToast({
        type: 'success',
        title: isFa ? 'نمایشگاه حذف شد' : 'Exhibition deleted',
      });
    }
  };

  const handleToggleRugSelection = (rugId: string) => {
    setFormIncludedRugs(prev => 
      prev.includes(rugId) ? prev.filter(id => id !== rugId) : [...prev, rugId]
    );
  };

  const resetToDefaultExhibitions = async () => {
    const ok = await requestAppConfirm({
      title: isFa ? 'بازنشانی نمایشگاه‌ها' : 'Reset Exhibitions',
      message: isFa ? 'آیا مایلید تمام نمایشگاه‌ها به حالت پیش‌فرض برگردند؟' : 'Reset all exhibitions to default?',
      isDanger: true,
      isFa,
    });
    if (ok) {
      setExhibitions(DEFAULT_EXHIBITIONS);
      setSelectedExpoId(DEFAULT_EXHIBITIONS[0].id);
      showAppToast({
        type: 'info',
        title: isFa ? 'نمایشگاه‌ها به حالت پیش‌فرض بازگشتند' : 'Reset to default exhibitions',
      });
    }
  };

  return (
    <div dir={isFa ? 'rtl' : 'ltr'} className={`w-full h-[100dvh] flex flex-col ${isLight ? 'bg-[#f7f9f5] text-[#243b30]' : 'bg-[#111c16] text-[#f0f5ef]'} font-sans overflow-hidden relative`}>
      
      {/* 1. HEADER */}
      <header className={`px-3 sm:px-5 py-3 flex flex-wrap gap-2 items-center justify-between border-b shrink-0 z-[50] backdrop-blur-md transition-colors duration-300 ${
        isLight ? 'border-[#dce7dc] bg-[#f7f9f5]/95 text-[#243b30]' : 'border-white/10 bg-[#111c16]/95 text-white'
      }`}>
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className={`flex min-h-11 items-center gap-1.5 py-1.5 px-3 rounded-xl border text-xs font-bold transition cursor-pointer active:scale-95 ${
              isLight ? 'bg-slate-200/50 hover:bg-slate-200/80 border-slate-300 text-slate-700' : 'bg-white/5 hover:bg-white/10 border-white/10 text-gray-300'
            }`}
          >
            {isFa ? (
              <>
                <ChevronRight className="w-3.5 h-3.5 text-cyan-500" />
                <span>بازگشت به منو</span>
              </>
            ) : (
              <>
                <ChevronLeft className="w-3.5 h-3.5 text-cyan-500" />
                <span>Back</span>
              </>
            )}
          </button>
          <div className="flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-[#75987e]" />
            <h1 className="text-xs sm:text-sm font-black tracking-tight">
              {isFa ? 'نمایشگاه فرش' : 'Rug exhibition'}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Admin Mode Toggle */}
          <button
            onClick={() => setIsAdminMode(prev => !prev)}
            className={`flex min-h-11 items-center gap-1 px-3 py-1.5 border rounded-xl text-xs font-bold transition cursor-pointer active:scale-95 ${
              isAdminMode 
                ? 'bg-cyan-500 text-black border-cyan-400 shadow-[0_0_10px_rgba(34,211,238,0.3)]' 
                : isLight 
                  ? 'bg-slate-200/50 hover:bg-slate-200/80 border-slate-300 text-slate-700' 
                  : 'bg-white/5 hover:bg-white/10 border-white/10 text-gray-300'
            }`}
          >
            <Settings className="w-3.5 h-3.5" />
            <span>{isFa ? (isAdminMode ? 'خروج از پنل ادمین' : 'پنل مدیریت ادمین') : (isAdminMode ? 'Exit Admin' : 'Admin Panel')}</span>
          </button>

          <button
            onClick={() => setLanguage(prev => prev === 'fa' ? 'en' : 'fa')}
            className={`flex min-h-11 items-center gap-1.5 px-3 py-1.5 border rounded-xl text-xs font-bold transition cursor-pointer active:scale-95 ${
              isLight ? 'bg-slate-200/50 hover:bg-slate-200/80 border-slate-300 text-slate-700' : 'bg-white/5 hover:bg-white/10 border-white/10 text-gray-300'
            }`}
          >
            <Globe className="w-3 h-3 text-cyan-500" />
            <span>{isFa ? 'English' : 'فارسی'}</span>
          </button>
        </div>
      </header>

      {/* Main Grid Content */}
      <div className="flex-1 flex flex-col md:flex-row overflow-y-auto md:overflow-hidden">
        
        {/* LEFT: 3D Previewer / AR Camera Panel */}
        <div className={`w-full h-[52dvh] min-h-[320px] md:h-full md:flex-1 relative overflow-hidden flex flex-col items-center justify-center shrink-0 border-b md:border-b-0 ${
          isFa ? 'md:border-l' : 'md:border-r'
        } ${isLight ? 'border-[#dce7dc] bg-[#e8efe6]' : 'border-white/10 bg-[#1b3024]'}`}>

          {/* Iframe Sandbox Helper */}
          {isInIframe && (
            <div className={`absolute top-16 left-4 right-4 p-3.5 rounded-2xl backdrop-blur-xl text-center z-[60] space-y-2.5 max-w-sm mx-auto shadow-2xl border ${
              isLight 
                ? 'bg-amber-50/90 border-amber-300 text-amber-900 shadow-md' 
                : 'bg-amber-500/10 border-amber-500/20 text-amber-200'
            }`}>
              <p className="text-[11px] leading-relaxed font-bold font-sans">
                {isFa 
                  ? '⚠️ برای باز شدن دوربین و اجرای واقعیت افزوده روی سطح اتاق، لطفاً برنامه را در مرورگر مستقل گوشی باز کنید.'
                  : '⚠️ Camera access is sandboxed inside the iframe. Please open this app directly in a mobile web browser.'}
              </p>
              <button
                onClick={handleCopyLink}
                className="w-full py-1.5 px-3 bg-amber-400 hover:bg-amber-500 text-black text-[10px] font-black rounded-xl transition active:scale-95 flex items-center justify-center gap-1.5 cursor-pointer shadow-lg"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{copied ? (isFa ? 'کپی شد!' : 'Link Copied!') : (isFa ? 'کپی لینک مستقیم برنامه برای موبایل' : 'Copy Direct Mobile Link')}</span>
              </button>
            </div>
          )}

          {activeExpo ? (
            <div className="w-full h-full relative flex items-center justify-center">
              {/* Actual 3D Model Viewer rendering the pre-configured models */}
              {modelViewerReady ? (
                React.createElement('model-viewer', {
                  ref: modelViewerRef,
                  src: activeExpo.glbUrl,
                  'ios-src': activeExpo.usdzUrl,
                  ar: true,
                  'ar-modes': 'quick-look webxr scene-viewer',
                  'ar-placement': 'floor',
                  'camera-controls': true,
                  'touch-action': 'none',
                  autoplay: true,
                  alt: activeExpo.nameEn,
                  loading: 'eager',
                  exposure: '1.35',             // Higher exposure for extreme vibrancy
                  'tone-mapping': 'commerce',   // Commerce tone mapper for non-washed out high-saturation colors
                  'shadow-intensity': '1',      // Ground the model beautifully with contact shadows
                  'environment-image': 'neutral', // Professional neutral studio lighting to keep colors bright & saturated
                  style: { width: '100%', height: '100%', outline: 'none' }
                }, (
                  <div className={`absolute top-4 left-4 right-4 border p-3.5 rounded-2xl backdrop-blur-md text-center pointer-events-none space-y-1 ${
                    isLight ? 'bg-white/80 border-slate-200 shadow-lg' : 'bg-black/60 border-white/10'
                  }`}>
                    <h3 className="text-xs font-black flex items-center justify-center gap-1">
                      <Layout className="w-3.5 h-3.5 text-cyan-500" />
                      {isFa ? activeExpo.nameFa : activeExpo.nameEn}
                    </h3>
                    <p className="text-[10px] text-gray-400 font-medium">
                      {isFa 
                        ? 'مدل انیمیشن‌دار بلندر بارگذاری شده و آماده نمایش سه‌بعدی و AR است.' 
                        : 'Baked Blender animation loaded and ready for 3D & AR simulation.'}
                    </p>
                  </div>
                ))
              ) : (
                <div className="flex flex-col items-center justify-center gap-3 text-xs text-slate-400" role="status">
                  <div className="w-8 h-8 border-2 border-cyan-500 border-t-transparent rounded-full animate-spin" />
                  <span>{isFa ? 'در حال بارگذاری نمایشگر سه‌بعدی...' : 'Loading 3D viewer...'}</span>
                </div>
              )}

              {/* Device OS Detection Status Overlay */}
              <div className="absolute bottom-3 left-3 right-3 sm:bottom-6 sm:left-6 sm:right-6 flex flex-col gap-2 pointer-events-none">
                <div className={`hidden sm:flex p-4 rounded-2xl backdrop-blur-xl border flex-col gap-2.5 ${
                  isLight ? 'bg-white/90 border-slate-200 shadow-xl' : 'bg-black/80 border-white/10'
                }`}>
                  <div className="flex justify-between items-center">
                    <div className="flex items-center gap-2">
                      <Smartphone className="w-3.5 h-3.5 text-cyan-400" />
                      <span className="text-[10px] font-black">
                        {isFa ? 'سیستم عامل شما:' : 'Detected System:'}
                      </span>
                    </div>
                    <span className={`text-[10px] font-black px-2.5 py-0.5 rounded-full ${
                      isApple ? 'bg-amber-500/20 text-amber-400' : 'bg-cyan-500/20 text-cyan-400'
                    }`}>
                      {isApple ? 'iOS (Apple) 🍏' : 'Android / WebGL 🤖'}
                    </span>
                  </div>

                  <div className="text-[11px] leading-relaxed font-bold">
                    {isApple 
                      ? (isFa 
                        ? 'فرمت رندر واقعیت افزوده: USDZ متحرک اختصاصی اپل (بدون افت فریم)' 
                        : 'AR Format: Apple-optimized USDZ animated loop (maximum stability)')
                      : (isFa 
                        ? 'فرمت رندر واقعیت افزوده: GLB انیمیشن‌دار (مخصوص اندروید و وب)' 
                        : 'AR Format: GLB animated sequence (for Android Scene Viewer)')}
                  </div>

                  <div className="text-[9px] text-gray-400 leading-relaxed font-medium">
                    {isFa 
                      ? 'مدل‌ها به صورت فیزیکال، با ابعاد واقعی، جزئیات بافت ابریشمی و انعکاس نور رندر شده‌اند.'
                      : 'All models are set to real world scales, with fine silk normal textures and custom reflectivity.'}
                  </div>
                </div>

                {/* Instant AR Launch Action */}
                <button
                  onClick={startARSession}
                  className="min-h-12 w-full py-3 px-4 bg-[#304b3d] hover:bg-[#405f4d] text-white text-sm font-bold rounded-2xl transition active:scale-95 flex items-center justify-center gap-2 cursor-pointer shadow-lg pointer-events-auto"
                >
                  <Maximize2 className="w-4 h-4" />
                  <span>{isFa ? 'مشاهده واقعیت افزوده روی سطح اتاق (AR)' : 'Launch Realtime Floor AR'}</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="text-center p-6 space-y-4 max-w-sm">
              <div className="w-16 h-16 rounded-full bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center mx-auto text-cyan-400">
                <ImageIcon className="w-8 h-8 animate-pulse" />
              </div>
              <h2 className="text-sm font-black">
                {isFa ? 'نمایشگاهی یافت نشد' : 'No Exhibition Selected'}
              </h2>
            </div>
          )}
        </div>

        {/* RIGHT: Exhibition Controller and Catalog / Admin Editor */}
        <div className={`w-full md:w-[420px] shrink-0 md:h-full md:overflow-y-auto flex flex-col p-4 sm:p-6 space-y-6 ${
          isLight ? 'bg-[#f7f9f5]' : 'bg-[#111c16]'
        }`}>
          
          <AnimatePresence mode="wait">
            {!isAdminMode ? (
              // ==================== USER CATALOG VIEW ====================
              <motion.div
                key="catalog-view"
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -15 }}
                transition={{ duration: 0.2 }}
                className="space-y-6"
              >
                {/* Header Description */}
                <div className="space-y-2">
                  <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-cyan-500/10 border border-cyan-500/25 text-[9px] font-black text-cyan-400">
                    <Grid className="w-3 h-3" />
                    <span>{isFa ? 'کاتالوگ اختصاصی نمایشگاه‌های dotVisionX' : 'dotVisionX OFFICIAL SMART SHOWROOMS'}</span>
                  </div>
                  <h2 className="text-xl font-black tracking-tight">
                    {isFa ? 'لیست نمایشگاه‌های هوشمند آماده' : 'Choose pre-designed Smart Showroom'}
                  </h2>
                  <p className="text-sm text-gray-500 dark:text-gray-400 leading-7">
                    {isFa 
                      ? 'نمایشگاه را انتخاب کنید و با لمس تصویر، مدل سه‌بعدی را از زاویه‌های مختلف ببینید.'
                      : 'Select an exhibition and drag the preview to explore its 3D model.'}
                  </p>
                </div>

                {/* EXHIBITIONS LIST */}
                <div className="space-y-3">
                  <h3 className="text-xs font-black">
                    {isFa ? 'نمایشگاه‌های در دسترس' : 'Available Collections'}
                  </h3>
                  
                  <div className="space-y-3 md:max-h-[350px] md:overflow-y-auto">
                    {exhibitions.map((expo) => {
                      const isSelected = expo.id === selectedExpoId;
                      return (
                        <div
                          key={expo.id}
                          onClick={() => setSelectedExpoId(expo.id)}
                          onKeyDown={(event) => {
                            if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) {
                              event.preventDefault();
                              setSelectedExpoId(expo.id);
                            }
                          }}
                          role="button"
                          tabIndex={0}
                          aria-pressed={isSelected}
                          className={`group relative flex flex-col p-3.5 rounded-2xl border transition-all duration-300 cursor-pointer ${
                            isSelected 
                              ? isLight 
                                ? 'bg-cyan-50/50 border-cyan-300' 
                                : 'bg-cyan-950/10 border-cyan-500/50 shadow-[0_0_15px_rgba(34,211,238,0.1)]'
                              : isLight 
                                ? 'bg-slate-50 border-slate-200 hover:border-slate-300' 
                                : 'bg-white/5 border-white/5 hover:border-white/15'
                          }`}
                        >
                          <div className="flex gap-4">
                            {/* Cover image */}
                            <div className="w-16 h-16 rounded-xl overflow-hidden shrink-0 border border-white/10 relative">
                              <img src={expo.coverUrl} alt={expo.nameEn} className="w-full h-full object-cover" />
                              
                              {/* Favorite Button */}
                              <button
                                onClick={(e) => toggleFavorite(expo.id, e)}
                                className="absolute top-1 left-1 p-1 rounded-full bg-black/55 hover:bg-black/85 transition z-10"
                                title={isFa ? 'افزودن به علاقه‌مندی‌ها' : 'Add to Favorites'}
                              >
                                <Heart className={`w-2.5 h-2.5 ${favorites.includes(expo.id) ? 'fill-red-500 text-red-500' : 'text-slate-300'}`} />
                              </button>

                              {isSelected && (
                                <div className="absolute inset-0 bg-cyan-500/10 flex items-center justify-center">
                                  <div className="w-5 h-5 rounded-full bg-cyan-500 text-black flex items-center justify-center">
                                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                                  </div>
                                </div>
                              )}
                            </div>

                            <div className="flex-1 text-start">
                              <h4 className="text-sm font-black flex items-center justify-between">
                                <span>{isFa ? expo.nameFa : expo.nameEn}</span>
                              </h4>
                              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 line-clamp-2 leading-6">
                                {isFa ? expo.descriptionFa : expo.descriptionEn}
                              </p>
                            </div>
                          </div>

                          {/* Direct Platform-Specific Action Button */}
                          <button
                            onClick={(e) => handleExpoAction(expo, e)}
                            className={`mt-2.5 min-h-11 w-full py-2.5 px-3 rounded-xl text-xs font-bold transition-all active:scale-95 flex items-center justify-center gap-1.5 cursor-pointer ${
                              isSelected
                                ? 'bg-[#304b3d] hover:bg-[#405f4d] text-white shadow-md'
                                : isLight
                                  ? 'bg-slate-200 hover:bg-slate-300 text-slate-800'
                                  : 'bg-white/10 hover:bg-white/20 text-white'
                            }`}
                          >
                            {isApple ? (
                              <>
                                <Smartphone className="w-3.5 h-3.5 text-amber-500" />
                                <span>{isFa ? 'ورود به واقعیت افزوده (USDZ)' : 'View iOS AR (USDZ)'}</span>
                              </>
                            ) : (
                              <>
                                <Upload className="w-3.5 h-3.5 rotate-180 text-cyan-400" />
                                <span>{isFa ? 'دریافت فایل سه‌بعدی (GLB)' : 'Download GLB Model'}</span>
                              </>
                            )}
                          </button>

                          {/* Footer details of cards */}
                          <div className="mt-3 pt-2.5 border-t border-dashed border-gray-500/10 flex items-center justify-between text-[8px] font-black">
                            <span className="text-gray-400">
                              {isFa ? `شامل ${expo.includedRugs.length} فرش نفیس` : `Includes ${expo.includedRugs.length} Premium Rugs`}
                            </span>
                            <div className="flex gap-2">
                              <span className="bg-cyan-500/10 text-cyan-400 px-2 py-0.5 rounded-full">GLB 🤖</span>
                              <span className="bg-amber-500/10 text-amber-400 px-2 py-0.5 rounded-full">USDZ 🍏</span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>



                {/* EXPO FOOTER COMPOSER INFO */}
                <div className={`p-4 rounded-2xl border flex items-center justify-between ${
                  isLight ? 'bg-amber-50/40 border-amber-300/60' : 'bg-amber-950/5 border-amber-500/20'
                }`}>
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl overflow-hidden bg-white flex items-center justify-center border border-amber-500/20">
                      <img src={resolveSiteBrandLogo(authContext?.siteSettings)} alt="Brand Logo" className="w-full h-full object-contain" />
                    </div>
                    <div className="text-left">
                      <span className="text-[8px] font-extrabold uppercase tracking-widest text-amber-500">
                        {isFa ? 'اصالت برند و متریال هوشمند' : 'OFFICIAL BRAND SIGNATURE'}
                      </span>
                      <h4 className="text-xs font-black mt-0.5">
                        {isFa
                          ? `لوگو و هویت بصری ${authContext?.siteSettings?.brandNameFa || 'dotVisionX'}`
                          : `${authContext?.siteSettings?.brandNameEn || 'dotVisionX'} Brand Signature`}
                      </h4>
                    </div>
                  </div>
                  <div className="text-[9px] font-black text-amber-500 bg-amber-500/15 px-2.5 py-0.5 rounded-full">
                    {isFa ? '🔒 درج خودکار' : '🔒 Auto-baked'}
                  </div>
                </div>

              </motion.div>
            ) : (
              // ==================== ADMIN PANEL EDIT VIEW ====================
              <motion.div
                key="admin-view"
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -15 }}
                transition={{ duration: 0.2 }}
                className="space-y-6"
              >
                <div className="space-y-2">
                  <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-red-500/15 border border-red-500/25 text-[9px] font-black text-red-400">
                    <Settings className="w-3 h-3" />
                    <span>{isFa ? 'پنل مدیریت ادمین - آپلود خروجی بلندر' : 'ADMIN CONTROL PANEL & BLENDER EXPORTS'}</span>
                  </div>
                  <h2 className="text-sm font-black tracking-tight">
                    {isFa ? 'مدیریت فایل‌های سه بعدی سهام نمایشگاه' : 'Configure Custom GLB & USDZ Models'}
                  </h2>
                  <p className="text-[10px] text-gray-400 leading-relaxed">
                    {isFa 
                      ? 'مدل‌های طراحی شده در بلندر (با انیمیشن‌های بیک شده نرم) را خروجی گرفته و آدرس آنها را وارد کنید تا مستقیماً روی دیوایس هر کاربر لود شود.' 
                      : 'Output customized 3D animated showroom files from Blender, upload them to your host, and paste their URLs below for direct, native routing.'}
                  </p>
                </div>

                {/* FORM */}
                <form onSubmit={handleSaveExhibition} className="space-y-4 p-4 rounded-2xl border border-gray-500/10 bg-gray-500/5">
                  <h3 className="text-xs font-black flex items-center justify-between">
                    <span>{formId ? (isFa ? 'ویرایش نمایشگاه' : 'Edit Showroom') : (isFa ? 'ایجاد نمایشگاه هوشمند جدید' : 'Create New Showroom')}</span>
                    {formId && (
                      <button 
                        type="button"
                        onClick={() => {
                          setFormId('');
                          setFormNameFa('');
                          setFormNameEn('');
                          setFormDescFa('');
                          setFormDescEn('');
                          setFormCoverUrl('');
                          setFormGlbUrl('');
                          setFormUsdzUrl('');
                          setFormIncludedRugs([]);
                        }}
                        className="text-[9px] font-black text-red-400 hover:underline"
                      >
                        {isFa ? 'لغو ویرایش' : 'Cancel Edit'}
                      </button>
                    )}
                  </h3>

                  {/* Title Fa & En */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-[9px] font-bold text-gray-400">{isFa ? 'عنوان فارسی (اجباری)' : 'Persian Title (Req)'}</label>
                      <input 
                        type="text"
                        value={formNameFa}
                        onChange={(e) => setFormNameFa(e.target.value)}
                        placeholder="مثلا: نمایشگاه کلاسیک ترنج"
                        className="w-full text-xs p-2 rounded-xl bg-slate-100 dark:bg-zinc-800 border border-gray-500/20 focus:border-cyan-500 outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[9px] font-bold text-gray-400">{isFa ? 'عنوان انگلیسی (اجباری)' : 'English Title (Req)'}</label>
                      <input 
                        type="text"
                        value={formNameEn}
                        onChange={(e) => setFormNameEn(e.target.value)}
                        placeholder="e.g. Medallion Classic Expo"
                        className="w-full text-xs p-2 rounded-xl bg-slate-100 dark:bg-zinc-800 border border-gray-500/20 focus:border-cyan-500 outline-none"
                      />
                    </div>
                  </div>

                  {/* Description Fa & En */}
                  <div className="space-y-2">
                    <div className="space-y-1">
                      <label className="text-[9px] font-bold text-gray-400">{isFa ? 'توضیحات فارسی' : 'Persian Description'}</label>
                      <textarea 
                        rows={2}
                        value={formDescFa}
                        onChange={(e) => setFormDescFa(e.target.value)}
                        placeholder="توضیحاتی برای کاربر درباره طرح‌های موجود..."
                        className="w-full text-xs p-2 rounded-xl bg-slate-100 dark:bg-zinc-800 border border-gray-500/20 focus:border-cyan-500 outline-none resize-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[9px] font-bold text-gray-400">{isFa ? 'توضیحات انگلیسی' : 'English Description'}</label>
                      <textarea 
                        rows={2}
                        value={formDescEn}
                        onChange={(e) => setFormDescEn(e.target.value)}
                        placeholder="Showroom detail description..."
                        className="w-full text-xs p-2 rounded-xl bg-slate-100 dark:bg-zinc-800 border border-gray-500/20 focus:border-cyan-500 outline-none resize-none"
                      />
                    </div>
                  </div>

                  {/* Cover Image URL */}
                  <div className="space-y-1">
                    <label className="text-[9px] font-bold text-gray-400">{isFa ? 'آدرس تصویر کاور (URL)' : 'Cover Image URL'}</label>
                    <input 
                      type="url"
                      value={formCoverUrl}
                      onChange={(e) => setFormCoverUrl(e.target.value)}
                      placeholder="https://example.com/cover.webp"
                      className="w-full text-xs p-2 rounded-xl bg-slate-100 dark:bg-zinc-800 border border-gray-500/20 focus:border-cyan-500 outline-none"
                    />
                  </div>

                  {/* Model URLs */}
                  <div className="space-y-1.5 p-3 rounded-xl bg-amber-500/5 border border-amber-500/10 space-y-3">
                    <div className="flex items-center gap-1.5 text-[9px] font-black text-amber-500">
                      <AlertCircle className="w-3.5 h-3.5" />
                      <span>{isFa ? 'تنظیم فایل‌های سه بعدی اختصاصی:' : '3D Models Mapping:'}</span>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[9px] font-bold text-gray-300">{isFa ? 'آدرس فایل GLB اندروید/وب (اجباری)' : 'Android / Web GLB URL (Req)'}</label>
                      <input 
                        type="url"
                        value={formGlbUrl}
                        onChange={(e) => setFormGlbUrl(e.target.value)}
                        placeholder="https://yourserver.com/models/expo.glb"
                        className="w-full text-xs p-2 rounded-xl bg-slate-100 dark:bg-zinc-800 border border-gray-500/20 focus:border-cyan-500 outline-none font-mono text-[10px]"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[9px] font-bold text-gray-300">{isFa ? 'آدرس فایل USDZ اپل/آیفون (اجباری)' : 'iOS / Apple USDZ URL (Req)'}</label>
                      <input 
                        type="url"
                        value={formUsdzUrl}
                        onChange={(e) => setFormUsdzUrl(e.target.value)}
                        placeholder="https://yourserver.com/models/expo.usdz"
                        className="w-full text-xs p-2 rounded-xl bg-slate-100 dark:bg-zinc-800 border border-gray-500/20 focus:border-cyan-500 outline-none font-mono text-[10px]"
                      />
                    </div>
                  </div>

                  {/* Which Rugs to Select */}
                  <div className="space-y-1.5">
                    <label className="text-[9px] font-bold text-gray-400">{isFa ? 'انتخاب فرش‌های موجود در این پکیج:' : 'Select Included Rugs in this Package:'}</label>
                    <div className="grid grid-cols-1 gap-1.5 max-h-[120px] overflow-y-auto pr-1">
                      {RUG_MATERIALS.map(rug => {
                        const isChecked = formIncludedRugs.includes(rug.id);
                        return (
                          <div 
                            key={rug.id}
                            onClick={() => handleToggleRugSelection(rug.id)}
                            className="flex items-center justify-between p-2 rounded-xl bg-white/5 border border-white/5 hover:border-white/10 cursor-pointer text-[10px] font-bold"
                          >
                            <div className="flex items-center gap-2">
                              <div className="w-6 h-6 rounded overflow-hidden">
                                <img src={rug.imageUrl} alt={rug.nameEn} className="w-full h-full object-cover" />
                              </div>
                              <span>{isFa ? rug.nameFa : rug.nameEn}</span>
                            </div>
                            <div className={`w-4 h-4 rounded border flex items-center justify-center ${
                              isChecked ? 'bg-cyan-500 border-cyan-500 text-black' : 'border-gray-500/45'
                            }`}>
                              {isChecked && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Save Action */}
                  <button
                    type="submit"
                    className="w-full py-2.5 bg-cyan-500 hover:bg-cyan-400 text-black text-xs font-black rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer shadow-md"
                  >
                    <Save className="w-4 h-4" />
                    <span>{formId ? (isFa ? 'بروزرسانی نمایشگاه' : 'Update Showroom') : (isFa ? 'ذخیره و ثبت نمایشگاه' : 'Save Exhibition')}</span>
                  </button>
                </form>

                {/* EXISTING EXPO LISTINGS IN ADMIN PANEL */}
                <div className="space-y-3">
                  <div className="flex justify-between items-center">
                    <h3 className="text-xs font-black">
                      {isFa ? 'نمایشگاه‌های تعریف شده' : 'Defined Showrooms'}
                    </h3>
                    <button
                      type="button"
                      onClick={resetToDefaultExhibitions}
                      className="text-[9px] font-black text-amber-500 hover:underline cursor-pointer"
                    >
                      {isFa ? 'بازنشانی پیش‌فرض‌ها' : 'Reset to Defaults'}
                    </button>
                  </div>

                  <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1">
                    {exhibitions.map((expo) => (
                      <div 
                        key={expo.id}
                        className="p-3 rounded-xl bg-white/5 border border-white/5 flex items-center justify-between gap-4"
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-lg overflow-hidden shrink-0 border border-white/10">
                            <img src={expo.coverUrl} alt={expo.nameEn} className="w-full h-full object-cover" />
                          </div>
                          <div className="text-left">
                            <h4 className="text-[11px] font-black">{isFa ? expo.nameFa : expo.nameEn}</h4>
                            <p className="text-[9px] text-gray-400 truncate max-w-[180px]">GLB: {expo.glbUrl}</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleEditExhibition(expo)}
                            className="p-1.5 rounded-full hover:bg-cyan-500/20 text-cyan-400 transition cursor-pointer"
                            title={isFa ? 'ویرایش' : 'Edit'}
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => handleDeleteExhibition(expo.id, e)}
                            className="p-1.5 rounded-full hover:bg-red-500/20 text-red-400 transition cursor-pointer"
                            title={isFa ? 'حذف' : 'Delete'}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

              </motion.div>
            )}
          </AnimatePresence>

        </div>
      </div>
    </div>
  );
}
