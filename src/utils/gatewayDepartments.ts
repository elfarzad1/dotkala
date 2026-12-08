import {
  Dumbbell,
  Gem,
  Palette,
} from 'lucide-react';

export type VerticalId =
  | 'dotkala'
  | 'art-gallery'
  | 'sport'
  | 'ar-jewelry';

export interface DotkalaSubCategory {
  slug: string;
  title: string;
  titleEn: string;
  subtitle: string;
  subtitleEn: string;
  path: string;
}

export interface DepartmentSpec {
  id: Exclude<VerticalId, 'dotkala'>;
  name: string;
  nameEn: string;
  english: string;
  icon: typeof Dumbbell;
  statusLabel: string;
  statusLabelEn: string;
  accentHex: string;
  tintBg: string;
  activeBorderHex: string;
  tagline: string;
  taglineEn: string;
  summary: string;
  summaryEn: string;
  subPages: {
    title: string;
    titleEn: string;
    detail: string;
    detailEn: string;
  }[];
  architectureNote: string;
  architectureNoteEn: string;
}

export const DOTKALA_SUBCATEGORIES: DotkalaSubCategory[] = [
  {
    slug: 'rug',
    title: 'فرش و قالیچه',
    titleEn: 'Rugs & Carpets',
    subtitle: 'دستباف، ماشینی و مدرن',
    subtitleEn: 'Hand-knotted, woven & modern',
    path: '/dotkala/dotvisionx/rug',
  },
  {
    slug: 'floor-covering',
    title: 'کف‌پوش',
    titleEn: 'Floor Coverings',
    subtitle: 'پارکت، لمینت و سرامیک',
    subtitleEn: 'Parquet, laminate & ceramic tiles',
    path: '/dotkala/dotvisionx/floor-covering',
  },
  {
    slug: 'wall-covering',
    title: 'دیوارپوش',
    titleEn: 'Wall Coverings',
    subtitle: 'کاغذدیواری، سنگ و پنل',
    subtitleEn: 'Wallpaper, decorative stone & panels',
    path: '/dotkala/dotvisionx/wall-covering',
  },
  {
    slug: 'table-rug',
    title: 'تابلوفرش و دیوارکوب',
    titleEn: 'Tableau Rugs & Wall Art',
    subtitle: 'آثار یکپارچه و قابی',
    subtitleEn: 'Framed woven art & wall centerpieces',
    path: '/dotkala/dotvisionx/table-rug',
  },
];

export const UPCOMING_DEPARTMENTS: DepartmentSpec[] = [
  {
    id: 'art-gallery',
    name: 'گالری هنر',
    nameEn: 'Art Gallery',
    english: 'ART GALLERY',
    icon: Palette,
    statusLabel: 'آماده افتتاح',
    statusLabelEn: 'Launch Ready',
    accentHex: '#c81e1e',
    tintBg: '#fdf4f4',
    activeBorderHex: '#f1b8b8',
    tagline: 'نمایش آثار نقاشی، مجسمه و کلکسیون با شبیه‌ساز نور گالری',
    taglineEn: 'Fine paintings, sculptures, and collector editions with gallery lighting',
    summary:
      'بررسی مقیاس واقعی اثر روی دیوار منزل، انتخاب قاب و پاسپارتو و خرید مستقیم از گالری هنرمندان.',
    summaryEn:
      'Preview true artwork proportions on your wall, customize frames and matting, and collect directly from artist studios.',
    subPages: [
      {
        title: 'پرو تابلو روی دیوار خانه',
        titleEn: 'Wall Scale Preview',
        detail: 'تنظیم فاصله، ارتفاع و تناسب مبل',
        detailEn: 'Adjust height, spacing, and sofa proportions',
      },
      {
        title: 'شبیه‌ساز قاب و پاسپارتو',
        titleEn: 'Frame & Matting Studio',
        detail: 'انواع قاب چوبی، فلزی و مینیمال',
        detailEn: 'Wood, brushed metal, and gallery minimalist frames',
      },
      {
        title: 'آثار حجمی و مجسمه‌ها',
        titleEn: 'Sculpture & 3D Works',
        detail: 'نمایش زاویه‌دار در نورپردازی گالری',
        detailEn: 'Multi-angle inspection in curated lighting',
      },
      {
        title: 'غرفه‌های اختصاصی هنرمندان',
        titleEn: 'Artist Exhibitions',
        detail: 'گواهی اصالت دیجیتال هر اثر',
        detailEn: 'Verified provenance with each original work',
      },
    ],
    architectureNote: 'کد هسته تکمیل‌شده · پنل نمایشگاه‌دار',
    architectureNoteEn: 'Core Engine Complete · Exhibitor Portal',
  },
  {
    id: 'sport',
    name: 'دنیای ورزش',
    nameEn: 'Sport & Gear',
    english: 'SPORT',
    icon: Dumbbell,
    statusLabel: 'به‌زودی',
    statusLabelEn: 'Coming Soon',
    accentHex: '#0f766e',
    tintBg: '#f0f7f5',
    activeBorderHex: '#99d5cb',
    tagline: 'تجهیزات باشگاهی، کف‌پوش تخصصی و چیدمان فضای تمرین',
    taglineEn: 'Training equipment, shock-absorbing flooring, and gym layout planner',
    summary:
      'بررسی دقیق ابعاد تجهیزات بدنسازی و هوازی در متراژ اتاق یا باشگاه به همراه انتخاب کف‌پوش ضربه‌گیر.',
    summaryEn:
      'Check exact equipment footprint inside your home gym or club alongside acoustic and impact-resistant floor mats.',
    subPages: [
      {
        title: 'دستگاه‌های تمرینی ۳D',
        titleEn: '3D Training Gear',
        detail: 'جانمایی ابعاد واقعی در پلان اتاق',
        detailEn: 'True-to-scale footprint placement in your room',
      },
      {
        title: 'کف‌پوش و تاتامی ورزشی',
        titleEn: 'Gym Flooring & Mats',
        detail: 'مقایسه متریال، ضخامت و رنگ‌بندی',
        detailEn: 'Compare rubber density, thickness, and finishes',
      },
      {
        title: 'ست‌های تمرین خانگی',
        titleEn: 'Compact Home Bundles',
        detail: 'پکیج‌های متناسب با فضاهای کوچک',
        detailEn: 'Space-efficient sets tailored for apartments',
      },
      {
        title: 'مشاوره تجهیز باشگاه',
        titleEn: 'Club Outfitting',
        detail: 'کاتالوگ مستقیم و مشخصات فنی',
        detailEn: 'Direct catalog and technical specifications',
      },
    ],
    architectureNote: 'دپارتمان مستقل · پایگاه‌داده مجزا',
    architectureNoteEn: 'Dedicated Vertical · Isolated Catalog',
  },
  {
    id: 'ar-jewelry',
    name: 'جواهرات AR',
    nameEn: 'AR Jewelry',
    english: 'AR JEWELRY',
    icon: Gem,
    statusLabel: 'به‌زودی',
    statusLabelEn: 'Coming Soon',
    accentHex: '#b45309',
    tintBg: '#fbf6ef',
    activeBorderHex: '#ead0a8',
    tagline: 'پرو واقعیت افزوده زیورآلات با شبیه‌سازی نور فلز و سنگ',
    taglineEn: 'Augmented reality jewelry try-on with realistic metal & gemstone reflections',
    summary:
      'آزمایش آنلاین انگشتر، دستبند و ساعت روی دست، تغییر آلیاژ طلا و محاسبه دقیق سایز.',
    summaryEn:
      'Virtually try on rings, bracelets, and watches on your wrist, switch gold alloys, and verify exact ring sizing.',
    subPages: [
      {
        title: 'پرو واقعیت افزوده روی دست',
        titleEn: 'Live Hand Try-On',
        detail: 'تطبیق مقیاس واقعی با دوربین',
        detailEn: 'Real-scale optical alignment via camera',
      },
      {
        title: 'تغییر آلیاژ طلا و سنگ',
        titleEn: 'Alloy & Stone Switcher',
        detail: 'طلای زرد، سفید، رزگلد و برلیان',
        detailEn: 'Yellow gold, platinum, rose gold & diamonds',
      },
      {
        title: 'سایزیاب دقیق انگشتر',
        titleEn: 'Digital Ring Sizer',
        detail: 'کالیبراسیون آنلاین پیش از سفارش',
        detailEn: 'Pre-order millimeter calibration tool',
      },
      {
        title: 'گالری‌های تاییدشده جواهر',
        titleEn: 'Verified Jewellers',
        detail: 'شناسنامه اصالت و فاکتور معتبر',
        detailEn: 'Certified hallmarks and official invoices',
      },
    ],
    architectureNote: 'دپارتمان مستقل · غرفه‌های تاییدشده',
    architectureNoteEn: 'Dedicated Vertical · Verified Boutiques',
  },
];

export function stepSlideIndex(current: number, delta: 1 | -1, total: number): number {
  if (!Number.isFinite(total) || total <= 1) return 0;
  const safeCurrent = ((Math.trunc(current) % total) + total) % total;
  return (safeCurrent + delta + total) % total;
}

export function getVisibleUpcomingDepartments(): DepartmentSpec[] {
  return UPCOMING_DEPARTMENTS;
}

export function resolveActiveDepartmentId(requestedId: VerticalId): VerticalId {
  const validIds: VerticalId[] = ['dotkala', 'art-gallery', 'sport', 'ar-jewelry'];
  return validIds.includes(requestedId) ? requestedId : 'dotkala';
}
