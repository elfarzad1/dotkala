import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { 
  UserProfile, 
  ProductItem, 
  UserInteraction, 
  UserRole, 
  ProductType,
  MagazineArticle,
  CategoryDefinition,
  CategoryFilterKey,
  StoreCollection,
  HeroSlide,
  SiteCmsSettings,
} from '../types/database';
import { localAuthMode, localAuthRequest } from '../lib/localAuth';
import { BUILTIN_MATERIALS } from '../data';
import { generateAutoTags } from '../utils/aiTagging';
import { deleteImageFromStorage } from '../utils/storageUploader';
import { logServerEvent } from '../utils/serverLogger';
import { getAuthHeaders } from '../utils/authHeaders';
import { secureGetItem, secureSetItem, purgeSensitiveClientStorage } from '../utils/secureStorage';
import {
  clearGuestFavorites,
  isValidProductId,
  loadGuestFavorites,
  mergeGuestAndAccountFavorites,
  saveGuestFavorites,
  toggleGuestFavoriteId,
} from '../utils/guestWishlist';
import { createSlug } from '../utils/seo';
import { DEFAULT_HERO_SLIDES } from '../utils/heroSlides';
import { DEFAULT_SITE_CMS_SETTINGS, mergeSiteCmsSettings } from '../utils/siteCms';
import decorRoomBeige from '../assets/images/decor_room_beige.webp';
import decorRoomIvory from '../assets/images/decor_room_ivory.webp';
import decorRoomTeal from '../assets/images/decor_room_teal.webp';
import {
  RENEWAL_WINDOW_MS,
  getEffectiveStockStatus,
  isProductPubliclyVisible,
} from '../utils/productVisibility';
import {
  allowedProductCategories,
  CORE_BASE_TYPES,
  DEFAULT_CATEGORIES,
  DEFAULT_CATEGORY_FILTERS,
  resolveBaseType,
  resolveCategoryDef,
} from '../utils/productCategories';
import { findDuplicateProductInStore } from '../utils/productTitleUniqueness';
import { showAppToast } from '../components/common/Toast';

interface AuthContextType {
  user: UserProfile | null;
  loading: boolean;
  isPreviewMode: boolean;
  serverStatus: 'connected' | 'error' | 'checking' | 'offline';
  serverLatency: number | null;
  checkServerConnection: () => Promise<boolean>;
  products: ProductItem[];
  allProducts: ProductItem[];
  interactions: UserInteraction[];
  categories: CategoryDefinition[];
  activeCategories: CategoryDefinition[];
  createCategory: (input: Omit<CategoryDefinition, 'id' | 'createdAt'> & { id?: string }) => Promise<CategoryDefinition>;
  updateCategory: (id: string, updates: Partial<CategoryDefinition>) => Promise<void>;
  deleteCategory: (id: string) => Promise<void>;
  storeCollections: StoreCollection[];
  createStoreCollection: (input: { nameFa: string; nameEn?: string; description?: string; sellerId?: string; discountPercent?: number | null; discountStartsAt?: number | null; discountEndsAt?: number | null }) => Promise<StoreCollection>;
  updateStoreCollection: (id: string, updates: Partial<StoreCollection>) => Promise<void>;
  deleteStoreCollection: (id: string) => Promise<void>;
  heroSlides: HeroSlide[];
  activeHeroSlides: HeroSlide[];
  createHeroSlide: (input: Omit<HeroSlide, 'id' | 'createdAt'> & { id?: string }) => Promise<HeroSlide>;
  updateHeroSlide: (id: string, updates: Partial<HeroSlide>) => Promise<void>;
  deleteHeroSlide: (id: string) => Promise<void>;
  siteSettings: SiteCmsSettings;
  updateSiteSettings: (updates: Partial<SiteCmsSettings>) => Promise<SiteCmsSettings>;
  brandFilter: string | null;
  clearBrandFilter: () => void;
  selectBrand: (brandName: string) => void;
  allUserProfiles: UserProfile[];
  updateSellerProfile: (updates: { companyLogo?: string; companySlogan?: string; companyDescription?: string; displayName?: string; displayNameEn?: string }) => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, displayName: string, role: UserRole, acceptedTerms?: boolean) => Promise<{
    requiresEmailVerification: boolean;
    email?: string;
    maskedEmail?: string;
    cooldownSeconds?: number;
    expiresInSeconds?: number;
    devCodeHint?: string;
  }>;
  verifyEmailActivation: (email: string, code: string) => Promise<void>;
  resendEmailActivation: (email: string) => Promise<{
    email: string;
    maskedEmail: string;
    cooldownSeconds: number;
    expiresInSeconds: number;
    devCodeHint?: string;
  }>;
  requestMobileOtp: (phone: string) => Promise<{
    phoneE164: string;
    phoneLocal: string;
    maskedPhone: string;
    cooldownSeconds: number;
    expiresInSeconds: number;
    isExistingUser: boolean;
    devCodeHint?: string;
  }>;
  verifyMobileOtp: (phone: string, code: string, displayName?: string, acceptedTerms?: boolean) => Promise<void>;
  requestEmailVerification: () => Promise<{
    email: string;
    maskedEmail: string;
    alreadyVerified?: boolean;
    cooldownSeconds: number;
    expiresInSeconds: number;
    devCodeHint?: string;
  }>;
  verifyEmailVerification: (code: string) => Promise<void>;
  requestEmailChange: (newEmail: string, currentPassword?: string) => Promise<{
    email: string;
    maskedEmail: string;
    cooldownSeconds: number;
    expiresInSeconds: number;
    devCodeHint?: string;
  }>;
  verifyEmailChange: (newEmail: string, code: string) => Promise<void>;
  hasPassword: boolean;
  adminEmailLocked: boolean;
  requestPasswordChangeCode: (currentPassword?: string) => Promise<{
    email: string;
    maskedEmail: string;
    cooldownSeconds: number;
    expiresInSeconds: number;
    devCodeHint?: string;
  }>;
  verifyPasswordChangeCode: (code: string, currentPassword: string | undefined, newPassword: string) => Promise<void>;
  requestPasswordRecovery: (email: string) => Promise<{
    email: string;
    maskedEmail: string;
    cooldownSeconds: number;
    expiresInSeconds: number;
    devCodeHint?: string;
  }>;
  verifyPasswordRecovery: (email: string, code: string, newPassword: string) => Promise<void>;
  signOut: () => Promise<void>;
  isAuthModalOpen: boolean;
  authModalNotice: string | null;
  openAuthModal: (notice?: string | null) => void;
  closeAuthModal: () => void;
  favorites: string[];
  toggleFavorite: (productId: string) => Promise<void>;
  addProduct: (product: Omit<ProductItem, 'id' | 'createdAt'> & { sellerId?: string; sellerName?: string; sellerNameEn?: string }) => Promise<void>;
  approveProduct: (productId: string) => Promise<void>;
  rejectProduct: (productId: string, reason: string) => Promise<void>;
  resubmitProduct: (productId: string) => Promise<void>;
  deleteProduct: (productId: string) => Promise<void>;
  updateProduct: (productId: string, updates: Partial<ProductItem>) => Promise<void>;
  trackInteraction: (productId: string, action: 'click' | 'favorite' | 'simulate') => Promise<void>;
  getRecommendations: () => ProductItem[];
  fetchUsers: () => Promise<UserProfile[]>;
  updateUserRole: (targetUid: string, newRole: UserRole) => Promise<void>;
  updateUserProfileAdmin: (targetUid: string, updates: Partial<UserProfile>) => Promise<void>;
  loadInteractions: (force?: boolean) => Promise<void>;
  refreshProducts: () => Promise<void>;
  refreshMagazineArticles: () => Promise<void>;
  magazineArticles: MagazineArticle[];
  addMagazineArticle: (article: MagazineArticle) => void;
  deleteMagazineArticle: (articleId: string) => void;
  generateAiArticle: (targetKeyword?: string, category?: string, options?: { storeName?: string; categoryName?: string; productNames?: string[] }) => Promise<MagazineArticle | null>;
}

export const INITIAL_MAGAZINE_ARTICLES: MagazineArticle[] = [
  {
    id: 'art-1',
    titleFa: 'راهنمای کامل انتخاب کاغذدیواری و پارکت با واقعیت افزوده (AR)',
    titleEn: 'Complete Guide to Wallpapers & Parquet with AR',
    slug: 'guide-wallpaper-parquet-ar',
    categoryFa: 'راهنمای چیدمان',
    readTimeFa: '۵ دقیقه مطالعه',
    targetKeywords: ['واقعیت افزوده دکوراسیون', 'تست آنلاین کاغذ دیواری', 'خط‌کش هوشمند AR', 'خرید پارکت پذیرایی'],
    seoScore: 99,
    estimatedMonthlyTraffic: 4200,
    summaryFa: 'چگونه قبل از خرید کاغذدیواری و پارکت، با دوربین گوشی طرح و بافت دقیق آن را روی دیوار و کف خانه شبیه‌سازی کنیم؟',
    contentFa: `انتخاب پوشش مناسب برای دیوار و کف یکی از حساس‌ترین مراحل دکوراسیون داخلی است. با توسعه فناوری واقعیت افزوده (AR) و شبیه‌ساز سه‌بعدی dotVisionX، دیگر نیازی به حدس زدن نتیجه یا نگرانی از عدم هماهنگی رنگ‌ها نیست.\n\n### ۱. اندازه‌گیری دقیق ابعاد با خط‌کش هوشمند AR\nشبیه‌ساز dotVisionX به شما اجازه می‌دهد ابعاد فیزیکی هر محصول را به سانتی‌متر تنظیم کنید و بافت کاغذدیواری یا کاشی را با بندکشی دقیق مشاهده نمایید.\n\n### ۲. تست نورپردازی روز، غروب و شب\nیکی از برتری‌های پلاتفرم dotVisionX، امکان تغییر نورپردازی محیط از روز به غروب و شب است تا تاثیر نور محیط روی جلوه بافت مشخص شود.\n\n### ۳. پرو آنلاین با دوربین موبایل\nبا کلیک روی گزینه AR، می‌توانید طرح مورد نظر را مستقیماً روی دیوار واقعی منزل خود قرار داده و تصویر آن را با دوستان و طراح دکوراسیون به اشتراک بگذارید.`,
    author: 'تیم تحریریه dotVisionX',
    publishedAt: '۱۴۰۳/۰۵/۱۵',
    coverImage: decorRoomIvory,
    isAiGenerated: false
  },
  {
    id: 'art-2',
    titleFa: 'چگونه فرش مناسب دکوراسیون پذیرایی را آنلاین پرو کنیم؟',
    titleEn: 'How to Online Try-On the Perfect Rug for Living Room',
    slug: 'try-on-rug-living-room',
    categoryFa: 'خرید هوشمند فرش',
    readTimeFa: '۴ دقیقه مطالعه',
    targetKeywords: ['شبیه‌ساز آنلاین فرش', 'پرو فرش دستباف', 'چیدمان پذیرایی', 'تست زیر پایه مبلمان'],
    seoScore: 97,
    estimatedMonthlyTraffic: 3800,
    summaryFa: 'تکنیک‌های سنجش ابعاد و رنگ فرش دستباف و ماشینی در سالن پذیرایی با شبیه‌ساز سه‌بعدی.',
    contentFa: `فرش به عنوان نقطه عطف دکوراسیون خانه‌های ایرانی محسوب می‌شود. تناسب ابعاد فرش با مبلمان و رنگ کف‌پوش اهمیت فوق‌العاده‌ای دارد.\n\n### تکنیک‌های کلیدی:\n• رعایت فاصله حداقل ۳۰ سانتی‌متری فرش از پایه‌های مبل جهت ایجاد تعادل بصری.\n• تست طرح‌های افشان و ترنج‌دار: فرش‌های ترنج‌دار مرکزیت بصری ایجاد می‌کنند و فرش‌های افشان محیط را بزرگتر نشان می‌دهند.\n• استفاده از پرو هوشمند dotVisionX: بدون جابجا کردن وسایل، فرش مورد نظر را زیر پایه مبلمان شبیه‌سازی کنید.`,
    author: 'تیم تحریریه dotVisionX',
    publishedAt: '۱۴۰۳/۰۵/۱۸',
    coverImage: decorRoomBeige,
    isAiGenerated: false
  },
  {
    id: 'art-3',
    titleFa: 'مزایای دیوارپوش بتن اکسپوز و سنگ اسلب در دکوراسیون مدرن',
    titleEn: 'Exposed Concrete & Slab Stone Wall Panels Benefits',
    slug: 'exposed-concrete-stone-slabs',
    categoryFa: 'معماری مدرن',
    readTimeFa: '۶ دقیقه مطالعه',
    targetKeywords: ['دیوارپوش بتن اکسپوز', 'سنگ اسلب مرمر', 'دکوراسیون لوکس مدرن', 'شبیه‌ساز آتلیه dotVisionX'],
    seoScore: 96,
    estimatedMonthlyTraffic: 2900,
    summaryFa: 'بررسی مقاومت، انعکاس نور و نحوه اجرای دیوارپوش‌های سنگی و بتنی با شبیه‌ساز سه بعدی.',
    contentFa: `دیوارپوش‌های بتن اکسپوز و اسلب‌های مرمر بزرگ، حس لوکس و مدرن به فضاهای اداری و مسکونی می‌بخشند.\n\n### ویژگی‌های برجسته:\n• طول عمر بالا و نگهداری آسان\n• قابلیت شبیه‌سازی رگه‌های سنگ و جلاپذیری صیقلی در آتلیه dotVisionX\n• قابلیت بندکشی اختصاصی و چیدمان پترن‌های متنوع`,
    author: 'تیم تحریریه dotVisionX',
    publishedAt: '۱۴۰۳/۰۵/۲۰',
    coverImage: decorRoomTeal,
    isAiGenerated: false
  }
];

export interface AuthSessionContextType {
  user: UserProfile | null;
  loading: boolean;
  isPreviewMode: boolean;
  hasPassword: boolean;
  adminEmailLocked: boolean;
  favorites: string[];
  favoriteIdSet: Set<string>;
  toggleFavorite: (productId: string) => Promise<void>;
  updateSellerProfile: AuthContextType['updateSellerProfile'];
  signIn: AuthContextType['signIn'];
  signUp: AuthContextType['signUp'];
  verifyEmailActivation: AuthContextType['verifyEmailActivation'];
  resendEmailActivation: AuthContextType['resendEmailActivation'];
  requestMobileOtp: AuthContextType['requestMobileOtp'];
  verifyMobileOtp: AuthContextType['verifyMobileOtp'];
  requestEmailVerification: AuthContextType['requestEmailVerification'];
  verifyEmailVerification: AuthContextType['verifyEmailVerification'];
  requestEmailChange: AuthContextType['requestEmailChange'];
  verifyEmailChange: AuthContextType['verifyEmailChange'];
  requestPasswordChangeCode: AuthContextType['requestPasswordChangeCode'];
  verifyPasswordChangeCode: AuthContextType['verifyPasswordChangeCode'];
  requestPasswordRecovery: AuthContextType['requestPasswordRecovery'];
  verifyPasswordRecovery: AuthContextType['verifyPasswordRecovery'];
  signOut: AuthContextType['signOut'];
}

export interface AuthModalContextType {
  isAuthModalOpen: boolean;
  authModalNotice: string | null;
  openAuthModal: (notice?: string | null) => void;
  closeAuthModal: () => void;
}

export interface ServerStatusContextType {
  serverStatus: 'connected' | 'error' | 'checking' | 'offline';
  serverLatency: number | null;
  checkServerConnection: () => Promise<boolean>;
}

export interface CatalogContextType {
  products: ProductItem[];
  allProducts: ProductItem[];
  productByIdMap: Map<string, ProductItem>;
  sellerByUidMap: Map<string, UserProfile>;
  suspendedSellerIdsSet: Set<string>;
  categories: CategoryDefinition[];
  activeCategories: CategoryDefinition[];
  createCategory: AuthContextType['createCategory'];
  updateCategory: AuthContextType['updateCategory'];
  deleteCategory: AuthContextType['deleteCategory'];
  storeCollections: StoreCollection[];
  createStoreCollection: AuthContextType['createStoreCollection'];
  updateStoreCollection: AuthContextType['updateStoreCollection'];
  deleteStoreCollection: AuthContextType['deleteStoreCollection'];
  heroSlides: HeroSlide[];
  activeHeroSlides: HeroSlide[];
  createHeroSlide: AuthContextType['createHeroSlide'];
  updateHeroSlide: AuthContextType['updateHeroSlide'];
  deleteHeroSlide: AuthContextType['deleteHeroSlide'];
  siteSettings: SiteCmsSettings;
  updateSiteSettings: AuthContextType['updateSiteSettings'];
  brandFilter: string | null;
  clearBrandFilter: () => void;
  selectBrand: (brandName: string) => void;
  allUserProfiles: UserProfile[];
  addProduct: AuthContextType['addProduct'];
  approveProduct: AuthContextType['approveProduct'];
  rejectProduct: AuthContextType['rejectProduct'];
  resubmitProduct: AuthContextType['resubmitProduct'];
  deleteProduct: AuthContextType['deleteProduct'];
  updateProduct: AuthContextType['updateProduct'];
  refreshProducts: () => Promise<void>;
  fetchUsers: AuthContextType['fetchUsers'];
  updateUserRole: AuthContextType['updateUserRole'];
  updateUserProfileAdmin: AuthContextType['updateUserProfileAdmin'];
}

export interface EngagementContextType {
  interactions: UserInteraction[];
  trackInteraction: AuthContextType['trackInteraction'];
  getRecommendations: () => ProductItem[];
  loadInteractions: (force?: boolean) => Promise<void>;
  magazineArticles: MagazineArticle[];
  refreshMagazineArticles: () => Promise<void>;
  addMagazineArticle: (article: MagazineArticle) => void;
  deleteMagazineArticle: (articleId: string) => void;
  generateAiArticle: AuthContextType['generateAiArticle'];
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);
const AuthSessionContext = createContext<AuthSessionContextType | undefined>(undefined);
const AuthModalContext = createContext<AuthModalContextType | undefined>(undefined);
const ServerStatusContext = createContext<ServerStatusContextType | undefined>(undefined);
const CatalogContext = createContext<CatalogContextType | undefined>(undefined);
const EngagementContext = createContext<EngagementContextType | undefined>(undefined);

// Safe helper for setting localStorage items without crashing on QuotaExceededError
export const safeLocalStorageSet = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    if (key === 'npv_demo_products') {
      try {
        const prods = JSON.parse(value);
        const sanitized = prods.map((p: any) => {
          if (p.imageUrl && p.imageUrl.startsWith('data:')) {
            return { ...p, imageUrl: '' };
          }
          return p;
        });
        localStorage.setItem(key, JSON.stringify(sanitized));
      } catch {
        // storage cleanup fallback ignored
      }
    }
  }
};

// Mapping helpers to/from PostgreSQL snake_case schema to TS camelCase models
const mapDbToUserProfile = (data: any): UserProfile => {
  return {
    uid: data.uid,
    email: data.email || '',
    displayName: data.display_name || '',
    displayNameEn: data.display_name_en || '',
    role: data.role || 'visitor',
    favorites: data.favorites || [],
    createdAt: Number(data.created_at || Date.now()),
    allowedCategories:
      (Array.isArray(data.allowed_categories) && data.allowed_categories.length > 0
        ? data.allowed_categories
        : undefined) ??
      data.custom_menu_config?.productCategoryAccess ??
      undefined,
    maxImageSizeMb:
      data.max_image_size_mb != null
        ? Number(data.max_image_size_mb)
        : (data.custom_menu_config?.maxImageSizeMb ?? undefined),
    uploadLimit: data.upload_limit,
    maxCollections: data.max_collections != null ? Number(data.max_collections) : undefined,
    membershipExpiresAt: data.membership_expires_at ? Number(data.membership_expires_at) : undefined,
    isSuspended: data.is_suspended,
    banReason: data.ban_reason || undefined,
    allowDirectChat: Boolean(data.allow_direct_chat),
    phoneNumber: data.phone_number || undefined,
    phoneVerified: Boolean(data.phone_verified),
    phoneVerifiedAt: data.phone_verified_at ? Number(data.phone_verified_at) : undefined,
    emailVerified: Boolean(data.email_verified),
    emailVerifiedAt: data.email_verified_at ? Number(data.email_verified_at) : undefined,
    location: data.location || undefined,
    companyLogo: data.company_logo,
    companySlogan: data.company_slogan,
    companyDescription: data.company_description,
    storeSortOrder: data.store_sort_order != null ? Number(data.store_sort_order) : 1000,
    customMenuConfig: data.custom_menu_config,
    defaultLanguage: data.default_language,
  };
};

const mapUserProfileToDb = (profile: Partial<UserProfile>): any => {
  const data: any = {};
  if (profile.uid !== undefined) data.uid = profile.uid;
  if (profile.email !== undefined) data.email = profile.email;
  if (profile.displayName !== undefined) data.display_name = profile.displayName;
  if (profile.displayNameEn !== undefined) data.display_name_en = profile.displayNameEn;
  if (profile.role !== undefined) data.role = profile.role;
  if (profile.favorites !== undefined) data.favorites = profile.favorites;
  if (profile.createdAt !== undefined) data.created_at = profile.createdAt;
  if (profile.allowedCategories !== undefined) data.allowed_categories = profile.allowedCategories;
  if (profile.maxImageSizeMb !== undefined) data.max_image_size_mb = profile.maxImageSizeMb;
  if (profile.uploadLimit !== undefined) data.upload_limit = profile.uploadLimit;
  if (profile.maxCollections !== undefined) data.max_collections = profile.maxCollections;
  if (Object.prototype.hasOwnProperty.call(profile, 'membershipExpiresAt')) data.membership_expires_at = profile.membershipExpiresAt ?? null;
  if (profile.isSuspended !== undefined) data.is_suspended = profile.isSuspended;
  if (Object.prototype.hasOwnProperty.call(profile, 'banReason')) data.ban_reason = profile.banReason?.trim() || null;
  if (profile.allowDirectChat !== undefined) data.allow_direct_chat = profile.allowDirectChat;
  if (profile.phoneNumber !== undefined) data.phone_number = profile.phoneNumber;
  if (profile.phoneVerified !== undefined) data.phone_verified = profile.phoneVerified;
  if (profile.phoneVerifiedAt !== undefined) data.phone_verified_at = profile.phoneVerifiedAt;
  if (profile.location !== undefined) data.location = profile.location;
  if (profile.companyLogo !== undefined) data.company_logo = profile.companyLogo;
  if (profile.companySlogan !== undefined) data.company_slogan = profile.companySlogan;
  if (profile.companyDescription !== undefined) data.company_description = profile.companyDescription;
  if (profile.storeSortOrder !== undefined) data.store_sort_order = profile.storeSortOrder;
  if (profile.customMenuConfig !== undefined) data.custom_menu_config = profile.customMenuConfig;
  if (profile.defaultLanguage !== undefined) data.default_language = profile.defaultLanguage;
  return data;
};

const formatBanErrorMessage = (profile: Pick<UserProfile, 'banReason'>): string =>
  profile.banReason?.trim()
    ? `حساب کاربری شما توسط مدیریت مسدود شده است. دلیل: ${profile.banReason.trim()}`
    : 'حساب کاربری شما توسط مدیریت مسدود شده است. برای پیگیری با پشتیبانی تماس بگیرید.';

const isUserBlockedFromSession = (profile: UserProfile): boolean =>
  Boolean(profile.isSuspended && (profile.role === 'visitor' || Boolean(profile.banReason?.trim())));

const syncChatPoliciesToServer = async (profiles: UserProfile[]) => {
  if (typeof window === 'undefined') return;
  try {
    const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
    const sellerDirectChatMap: Record<string, boolean> = {};
    const suspendedUsersMap: Record<string, { isSuspended: boolean; banReason?: string }> = {};
    for (const p of profiles) {
      if (p.role === 'seller') {
        sellerDirectChatMap[p.uid] = Boolean(p.allowDirectChat);
      }
      if (p.isSuspended) {
        suspendedUsersMap[p.uid] = {
          isSuspended: true,
          banReason: p.banReason || undefined,
        };
      }
    }
    await fetch('/api/chat/sync-policies', {
      method: 'POST',
      headers,
      body: JSON.stringify({ sellerDirectChatMap, suspendedUsersMap }),
    });
  } catch {
    // non-fatal sync fallback
  }
};

const mapDbToProductItem = (data: any): ProductItem => {
  return {
    id: data.id,
    sellerId: data.seller_id,
    sellerName: data.seller_name,
    sellerNameEn: data.seller_name_en || '',
    titleFa: data.title_fa,
    titleEn: data.title_en,
    descriptionFa: data.description_fa,
    descriptionEn: data.description_en,
    imageUrl: data.image_url,
    category: data.category,
    categorySlug: data.category_slug || data.category,
    collectionId: data.collection_id ?? null,
    tags: data.tags || [],
    color: data.color,
    material: data.material,
    createdAt: Number(data.created_at || Date.now()),
    approved: data.approved,
    moderationStatus:
      data.moderation_status === 'rejected'
        ? 'rejected'
        : data.moderation_status === 'pending'
        ? 'pending'
        : data.approved === false
        ? 'pending'
        : 'approved',
    rejectionReason: data.rejection_reason ?? null,
    arAspectRatio: data.ar_aspect_ratio != null && Number.isFinite(Number(data.ar_aspect_ratio)) ? Number(data.ar_aspect_ratio) : null,
    hasNudity: data.has_nudity,
    width: data.width ? Number(data.width) : undefined,
    height: data.height ? Number(data.height) : undefined,
    price: data.price == null ? null : Number(data.price),
    stockStatus:
      data.stock_status === 'out_of_stock_renewable' ||
      data.stock_status === 'out_of_stock_permanent'
        ? data.stock_status
        : 'in_stock',
    outOfStockAt: data.out_of_stock_at != null ? Number(data.out_of_stock_at) : null,
    renewalDeadlineAt: data.renewal_deadline_at != null ? Number(data.renewal_deadline_at) : null,
    discountPercent: data.discount_percent != null ? Number(data.discount_percent) : null,
    discountStartsAt: data.discount_starts_at != null ? Number(data.discount_starts_at) : null,
    discountEndsAt: data.discount_ends_at != null ? Number(data.discount_ends_at) : null,
    discountUpdatedAt: data.discount_updated_at != null ? Number(data.discount_updated_at) : null,
    unitLabelFa: data.unit_label_fa ?? null,
    unitLabelEn: data.unit_label_en ?? null,
    maxOrderQty: data.max_order_qty != null ? Number(data.max_order_qty) : null,
    sizeVariants: Array.isArray(data.size_variants) ? data.size_variants : [],
    salesCount: data.sales_count != null ? Number(data.sales_count) : 0,
    avgRating: data.avg_rating != null ? Number(data.avg_rating) : 0,
    reviewCount: data.review_count != null ? Number(data.review_count) : 0,
  };
};

const mapProductItemToDb = (product: Partial<ProductItem>): any => {
  const data: any = {};
  if (product.id !== undefined) data.id = product.id;
  if (product.sellerId !== undefined) data.seller_id = product.sellerId;
  if (product.sellerName !== undefined) data.seller_name = product.sellerName;
  if (product.sellerNameEn !== undefined) data.seller_name_en = product.sellerNameEn;
  if (product.titleFa !== undefined) data.title_fa = product.titleFa;
  if (product.titleEn !== undefined) data.title_en = product.titleEn;
  if (product.descriptionFa !== undefined) data.description_fa = product.descriptionFa;
  if (product.descriptionEn !== undefined) data.description_en = product.descriptionEn;
  if (product.imageUrl !== undefined) {
    if (typeof product.imageUrl === 'string' && (product.imageUrl.startsWith('data:') || product.imageUrl.length > 2000)) {
      data.image_url = '';
    } else {
      data.image_url = product.imageUrl;
    }
  }
  if (product.category !== undefined) data.category = product.category;
  if (product.categorySlug !== undefined) data.category_slug = product.categorySlug;
  if (Object.prototype.hasOwnProperty.call(product, 'collectionId')) {
    data.collection_id = product.collectionId ?? null;
  }
  if (product.tags !== undefined) data.tags = product.tags;
  if (product.color !== undefined) data.color = product.color;
  if (product.material !== undefined) data.material = product.material;
  if (product.createdAt !== undefined) data.created_at = product.createdAt;
  if (product.approved !== undefined) data.approved = product.approved;
  if (product.moderationStatus !== undefined) data.moderation_status = product.moderationStatus;
  if (Object.prototype.hasOwnProperty.call(product, 'rejectionReason')) {
    data.rejection_reason = product.rejectionReason ?? null;
  }
  if (Object.prototype.hasOwnProperty.call(product, 'arAspectRatio')) {
    data.ar_aspect_ratio = product.arAspectRatio ?? null;
  }
  if (product.price !== undefined) data.price = product.price;
  if (product.hasNudity !== undefined) data.has_nudity = product.hasNudity;
  if (product.width !== undefined) data.width = product.width;
  if (product.height !== undefined) data.height = product.height;
  if (product.stockStatus !== undefined) data.stock_status = product.stockStatus;
  if (Object.prototype.hasOwnProperty.call(product, 'outOfStockAt')) {
    data.out_of_stock_at = product.outOfStockAt ?? null;
  }
  if (Object.prototype.hasOwnProperty.call(product, 'renewalDeadlineAt')) {
    data.renewal_deadline_at = product.renewalDeadlineAt ?? null;
  }
  if (Object.prototype.hasOwnProperty.call(product, 'discountPercent')) {
    data.discount_percent = product.discountPercent ?? null;
  }
  if (Object.prototype.hasOwnProperty.call(product, 'discountStartsAt')) {
    data.discount_starts_at = product.discountStartsAt ?? null;
  }
  if (Object.prototype.hasOwnProperty.call(product, 'discountEndsAt')) {
    data.discount_ends_at = product.discountEndsAt ?? null;
  }
  if (Object.prototype.hasOwnProperty.call(product, 'discountUpdatedAt')) {
    data.discount_updated_at = product.discountUpdatedAt ?? null;
  }
  if (Object.prototype.hasOwnProperty.call(product, 'unitLabelFa')) {
    data.unit_label_fa = product.unitLabelFa?.trim() || null;
  }
  if (Object.prototype.hasOwnProperty.call(product, 'unitLabelEn')) {
    data.unit_label_en = product.unitLabelEn?.trim() || null;
  }
  if (Object.prototype.hasOwnProperty.call(product, 'maxOrderQty')) {
    data.max_order_qty = product.maxOrderQty ?? null;
  }
  if (Object.prototype.hasOwnProperty.call(product, 'sizeVariants')) {
    data.size_variants = Array.isArray(product.sizeVariants) ? product.sizeVariants : [];
  }
  return data;
};

const mapDbToHeroSlide = (data: any): HeroSlide => ({
  id: String(data.id),
  label: data.label || '',
  title: String(data.title || ''),
  description: data.description || '',
  actionLabel: String(data.action_label || 'مشاهده'),
  actionEnabled: data.action_enabled !== false,
  targetType:
    data.target_type === 'studio' ||
    data.target_type === 'premade-decor' ||
    data.target_type === 'url'
      ? data.target_type
      : 'category',
  targetValue: String(data.target_value || 'categories'),
  imageUrl: String(data.image_url || 'preset:beige'),
  overlayEnabled: data.overlay_enabled !== false,
  overlayColor: String(data.overlay_color || '#14271e'),
  sortOrder: Number(data.sort_order ?? 0),
  isActive: data.is_active !== false,
  createdAt: Number(data.created_at || Date.now()),
});

const mapHeroSlideToDb = (slide: Partial<HeroSlide>): any => {
  const data: any = {};
  if (slide.id !== undefined) data.id = slide.id;
  if (slide.label !== undefined) data.label = slide.label;
  if (slide.title !== undefined) data.title = slide.title;
  if (slide.description !== undefined) data.description = slide.description;
  if (slide.actionLabel !== undefined) data.action_label = slide.actionLabel;
  if (slide.actionEnabled !== undefined) data.action_enabled = slide.actionEnabled;
  if (slide.targetType !== undefined) data.target_type = slide.targetType;
  if (slide.targetValue !== undefined) data.target_value = slide.targetValue;
  if (slide.imageUrl !== undefined) data.image_url = slide.imageUrl;
  if (slide.overlayEnabled !== undefined) data.overlay_enabled = slide.overlayEnabled;
  if (slide.overlayColor !== undefined) data.overlay_color = slide.overlayColor;
  if (slide.sortOrder !== undefined) data.sort_order = slide.sortOrder;
  if (slide.isActive !== undefined) data.is_active = slide.isActive;
  if (slide.createdAt !== undefined) data.created_at = slide.createdAt;
  return data;
};

const mapDbToCategory = (data: any): CategoryDefinition => {
  const slug = String(data.slug || data.id || 'rug').trim();
  const fallback = DEFAULT_CATEGORIES.find(c => c.slug === slug);
  const filtersRaw = Array.isArray(data.filters_config)
    ? data.filters_config
    : (fallback?.filtersConfig || DEFAULT_CATEGORY_FILTERS);
  const hashtagsRaw = Array.isArray(data.hashtags)
    ? data.hashtags
    : (fallback?.hashtags || []);
  const materialsRaw = Array.isArray(data.materials_config)
    ? data.materials_config
    : (fallback?.materialsConfig || []);
  const aliasesRaw = Array.isArray(data.slug_aliases)
    ? data.slug_aliases.map((item: unknown) => String(item || '').trim().toLowerCase()).filter(Boolean)
    : [];

  return {
    id: String(data.id || slug),
    slug,
    slugAliases: aliasesRaw,
    nameFa: String(data.name_fa || fallback?.nameFa || slug),
    nameEn: String(data.name_en || fallback?.nameEn || slug),
    descriptionFa: data.description_fa ?? fallback?.descriptionFa ?? '',
    descriptionEn: data.description_en ?? fallback?.descriptionEn ?? '',
    baseType: resolveBaseType(data.base_type || slug, DEFAULT_CATEGORIES),
    filtersConfig: filtersRaw as CategoryFilterKey[],
    hashtags: hashtagsRaw,
    materialsConfig: materialsRaw,
    coverImage: data.cover_image ?? fallback?.coverImage,
    sortOrder: Number(data.sort_order ?? fallback?.sortOrder ?? 0),
    isActive: data.is_active !== false,
    priceInquiryOnly: Boolean(data.price_inquiry_only ?? fallback?.priceInquiryOnly ?? false),
    showLastPriceOnInquiry: Boolean(data.show_last_price_on_inquiry ?? fallback?.showLastPriceOnInquiry ?? false),
    unitLabelFa: data.unit_label_fa ?? fallback?.unitLabelFa,
    unitLabelEn: data.unit_label_en ?? fallback?.unitLabelEn,
    maxOrderQty: data.max_order_qty != null ? Number(data.max_order_qty) : (fallback?.maxOrderQty ?? null),
    hasSizeVariants: Boolean(data.has_size_variants ?? fallback?.hasSizeVariants ?? false),
    createdAt: Number(data.created_at || Date.now()),
  };
};

const mapCategoryToDb = (cat: Partial<CategoryDefinition>): any => {
  const data: any = {};
  if (cat.id !== undefined) data.id = cat.id;
  if (cat.slug !== undefined) data.slug = cat.slug;
  if (cat.slugAliases !== undefined) data.slug_aliases = cat.slugAliases;
  if (cat.nameFa !== undefined) data.name_fa = cat.nameFa;
  if (cat.nameEn !== undefined) data.name_en = cat.nameEn;
  if (cat.descriptionFa !== undefined) data.description_fa = cat.descriptionFa;
  if (cat.descriptionEn !== undefined) data.description_en = cat.descriptionEn;
  if (cat.baseType !== undefined) data.base_type = cat.baseType;
  if (cat.filtersConfig !== undefined) data.filters_config = cat.filtersConfig;
  if (cat.hashtags !== undefined) data.hashtags = cat.hashtags;
  if (cat.materialsConfig !== undefined) data.materials_config = cat.materialsConfig;
  if (cat.coverImage !== undefined) data.cover_image = cat.coverImage;
  if (cat.sortOrder !== undefined) data.sort_order = cat.sortOrder;
  if (cat.isActive !== undefined) data.is_active = cat.isActive;
  if (cat.priceInquiryOnly !== undefined) data.price_inquiry_only = Boolean(cat.priceInquiryOnly);
  if (cat.showLastPriceOnInquiry !== undefined) data.show_last_price_on_inquiry = Boolean(cat.showLastPriceOnInquiry);
  if (Object.prototype.hasOwnProperty.call(cat, 'unitLabelFa')) data.unit_label_fa = cat.unitLabelFa?.trim() || null;
  if (Object.prototype.hasOwnProperty.call(cat, 'unitLabelEn')) data.unit_label_en = cat.unitLabelEn?.trim() || null;
  if (Object.prototype.hasOwnProperty.call(cat, 'maxOrderQty')) data.max_order_qty = cat.maxOrderQty ?? null;
  if (cat.hasSizeVariants !== undefined) data.has_size_variants = Boolean(cat.hasSizeVariants);
  if (cat.createdAt !== undefined) data.created_at = cat.createdAt;
  return data;
};

async function localCategoryRequest(id?: string, category?: CategoryDefinition) {
  let response: Response;
  try {
    response = await fetch(`/api/local-catalog/categories${id ? `/${encodeURIComponent(id)}` : ''}`, category ? {
      method: 'PUT', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(mapCategoryToDb(category)),
    } : id ? { method: 'DELETE', credentials: 'same-origin' } : { credentials: 'same-origin' });
  } catch (err: any) {
    throw new Error(
      err?.message === 'Failed to fetch'
        ? 'خطای ارتباط شبکه با سرور دسته‌بندی‌ها؛ اتصال اینترنت یا وضعیت سرور را بررسی کنید.'
        : err?.message || 'خطا در ارتباط با دسته‌بندی‌ها'
    );
  }
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'خطا در ارتباط با دسته‌بندی‌ها');
  return result;
}

async function localCatalogRequest(path: string, method = 'GET', body?: Record<string, unknown>) {
  const retryDelaysMs = [700, 1800];
  let lastError: unknown;

  for (let attempt = 0; attempt <= retryDelaysMs.length; attempt++) {
    if (typeof window !== 'undefined' && typeof navigator !== 'undefined' && navigator.onLine === false) {
      await new Promise<void>((resolve) => {
        const finish = () => {
          window.removeEventListener('online', finish);
          clearTimeout(timer);
          resolve();
        };
        const timer = window.setTimeout(finish, 15_000);
        window.addEventListener('online', finish, { once: true });
      });
    }

    try {
      const response = await fetch(`/api/local-catalog/${path}`, {
        method,
        credentials: 'same-origin',
        cache: 'no-store',
        ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
      });
      const result = await response.json().catch(() => ({}));
      if (response.ok) return result;

      if ([502, 503, 504].includes(response.status) && attempt < retryDelaysMs.length) {
        lastError = new Error(result.error || 'خطا در ارتباط با پایگاه داده');
        await new Promise((r) => setTimeout(r, retryDelaysMs[attempt]));
        continue;
      }
      throw new Error(result.error || 'خطا در ارتباط با پایگاه داده');
    } catch (err: any) {
      const isNetworkErr = err instanceof TypeError || err?.message === 'Failed to fetch';
      if (isNetworkErr && attempt < retryDelaysMs.length) {
        lastError = err;
        await new Promise((r) => setTimeout(r, retryDelaysMs[attempt]));
        continue;
      }
      throw new Error(
        isNetworkErr
          ? 'خطای شبکه هنگام ثبت یا دریافت اطلاعات از سرور (Failed to fetch): اتصال موقتاً قطع شده، سرور در حال ری‌استارت است یا پراکسی سرور درخواست را مسدود کرده است.'
          : err?.message || 'خطا در ارتباط با پایگاه داده'
      );
    }
  }

  throw lastError instanceof Error ? lastError : new Error('خطا در ارتباط با پایگاه داده');
}

const mapDbToStoreCollection = (data: any): StoreCollection => ({
  id: String(data.id),
  sellerId: String(data.seller_id),
  nameFa: String(data.name_fa || ''),
  nameEn: data.name_en || '',
  slug: String(data.slug || ''),
  description: data.description || '',
  sortOrder: Number(data.sort_order ?? 0),
  discountPercent: data.discount_percent != null ? Number(data.discount_percent) : null,
  discountStartsAt: data.discount_starts_at != null ? Number(data.discount_starts_at) : null,
  discountEndsAt: data.discount_ends_at != null ? Number(data.discount_ends_at) : null,
  discountUpdatedAt: data.discount_updated_at != null ? Number(data.discount_updated_at) : null,
  createdAt: Number(data.created_at || Date.now()),
});

const mapStoreCollectionToDb = (col: Partial<StoreCollection>): any => {
  const data: any = {};
  if (col.id !== undefined) data.id = col.id;
  if (col.sellerId !== undefined) data.seller_id = col.sellerId;
  if (col.nameFa !== undefined) data.name_fa = col.nameFa;
  if (col.nameEn !== undefined) data.name_en = col.nameEn;
  if (col.slug !== undefined) data.slug = col.slug;
  if (col.description !== undefined) data.description = col.description;
  if (col.sortOrder !== undefined) data.sort_order = col.sortOrder;
  if (Object.prototype.hasOwnProperty.call(col, 'discountPercent')) data.discount_percent = col.discountPercent ?? null;
  if (Object.prototype.hasOwnProperty.call(col, 'discountStartsAt')) data.discount_starts_at = col.discountStartsAt ?? null;
  if (Object.prototype.hasOwnProperty.call(col, 'discountEndsAt')) data.discount_ends_at = col.discountEndsAt ?? null;
  if (Object.prototype.hasOwnProperty.call(col, 'discountUpdatedAt')) data.discount_updated_at = col.discountUpdatedAt ?? null;
  if (col.createdAt !== undefined) data.created_at = col.createdAt;
  return data;
};

const mapDbToUserInteraction = (data: any): UserInteraction => {
  return {
    id: data.id,
    userId: data.user_id,
    productId: data.product_id,
    productTitle: data.product_title,
    category: data.category,
    tags: data.tags || [],
    action: data.action,
    timestamp: Number(data.timestamp || Date.now()),
  };
};

// Generate initial products from built-in materials or dynamically loaded default seeds
const getSeedProducts = async (): Promise<ProductItem[]> => {
  if (BUILTIN_MATERIALS.length === 0) {
    const { getDefaultFallbackProducts } = await import('../data/fallbackProducts');
    return getDefaultFallbackProducts();
  }
  return BUILTIN_MATERIALS.map((mat) => {
    let category: ProductType = 'rug';
    if (mat.id.includes('wallpaper')) {
      category = 'wall-covering';
    } else if (mat.id.includes('tablo')) {
      category = 'table-rug';
    } else if (mat.id.includes('marble') || mat.id.includes('granite') || mat.id.includes('stone') || mat.id.includes('floor')) {
      category = 'floor-covering';
    }

    const tags = generateAutoTags(
      mat.nameFa,
      mat.nameEn,
      category,
      mat.baseColor,
      mat.type
    );

    return {
      id: mat.id,
      sellerId: 'system-preset',
      sellerName: 'dotVisionX Prime',
      titleFa: mat.nameFa,
      titleEn: mat.nameEn,
      descriptionFa: mat.descriptionFa,
      descriptionEn: mat.descriptionEn,
      imageUrl: mat.imageUrl || '',
      category,
      tags,
      color: mat.baseColor,
      material: mat.type,
      createdAt: Date.now() - 1000 * 60 * 60 * 24 * 5, // 5 days ago
    };
  });
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [hasPassword, setHasPassword] = useState<boolean>(false);
  const [adminEmailLocked, setAdminEmailLocked] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [isPreviewMode] = useState<boolean>(!localAuthMode);
  const [serverStatus, setServerStatus] = useState<'connected' | 'error' | 'checking' | 'offline'>('checking');
  const [serverLatency, setServerLatency] = useState<number | null>(null);

  const [magazineArticles, setMagazineArticles] = useState<MagazineArticle[]>(INITIAL_MAGAZINE_ARTICLES);

  const articlesLoadedRef = useRef<boolean>(false);

  // Lazy-load articles from server database when blog/SEO panels are opened
  const refreshMagazineArticles = useCallback(async () => {
    try {
      const res = await fetch('/api/articles?all=true');
      if (!res.ok) throw new Error('دریافت مقاله‌ها ناموفق بود.');
      const data = await res.json();
      if (data && Array.isArray(data.articles) && (localAuthMode || data.articles.length > 0)) {
        setMagazineArticles(data.articles);
      }
      articlesLoadedRef.current = true;
    } catch (err) {
      console.warn('Could not fetch articles from server:', err);
    }
  }, []);

  const addMagazineArticle = useCallback(async (article: MagazineArticle) => {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/articles', {
        method: 'POST',
        headers,
        body: JSON.stringify(article)
      });
      if (!res.ok) throw new Error('ذخیره مقاله ناموفق بود.');
      const data = await res.json();
      if (data && data.status === 'success') {
        refreshMagazineArticles();
      }
    } catch (e) {
      if (localAuthMode) throw e;
      console.warn('Failed to post article to server:', e);
    }
  }, [refreshMagazineArticles]);

  const deleteMagazineArticle = useCallback(async (articleId: string) => {
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(`/api/articles/${articleId}`, {
        method: 'DELETE',
        headers,
      });
      if (!res.ok) throw new Error('حذف مقاله ناموفق بود.');
      const data = await res.json();
      if (data && data.status === 'success') {
        refreshMagazineArticles();
      }
    } catch (e) {
      if (localAuthMode) throw e;
      console.warn('Failed to delete article on server:', e);
    }
  }, [refreshMagazineArticles]);

  const checkServerConnection = useCallback(async (): Promise<boolean> => {
    setServerStatus('checking');
    const start = performance.now();
    try {
      const res = await fetch('/api/health', { cache: 'no-store' });
      if (!res.ok) throw new Error('Health check failed');
      const end = performance.now();
      setServerStatus('connected');
      setServerLatency(Math.round(end - start));
      return true;
    } catch {
      setServerStatus('error');
      setServerLatency(null);
      return false;
    }
  }, []);

  const [rawProducts, setRawProductsInternal] = useState<ProductItem[]>([]);
  const rawProductsRef = useRef(rawProducts);
  rawProductsRef.current = rawProducts;
  const setRawProducts = useCallback((list: ProductItem[] | ((prev: ProductItem[]) => ProductItem[])) => {
    if (typeof list === 'function') {
      setRawProductsInternal((prev) => {
        const next = list(prev);
        const seen = new Set<string>();
        return next.filter((p) => {
          if (!p || !p.id) return false;
          if (seen.has(p.id)) return false;
          seen.add(p.id);
          return true;
        });
      });
    } else {
      const seen = new Set<string>();
      const filtered = list.filter((p) => {
        if (!p || !p.id) return false;
        if (seen.has(p.id)) return false;
        seen.add(p.id);
        return true;
      });
      setRawProductsInternal(filtered);
    }
  }, []);
  const [interactions, setInteractions] = useState<UserInteraction[]>([]);
  const interactionsLoadedRef = useRef<boolean>(false);
  const interactionsOwnerRef = useRef<string | null>(null);
  const productScopeRef = useRef<string>('public');
  const userRef = useRef<UserProfile | null>(null);
  userRef.current = user;
  const [allUserProfiles, setAllUserProfiles] = useState<UserProfile[]>([]);
  const [categories, setCategories] = useState<CategoryDefinition[]>(DEFAULT_CATEGORIES);
  const activeCategories = useMemo(
    () =>
      [...(categories.length > 0 ? categories : DEFAULT_CATEGORIES)]
        .filter(c => c.isActive)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [categories]
  );
  const [storeCollections, setStoreCollections] = useState<StoreCollection[]>([]);
  const [heroSlides, setHeroSlides] = useState<HeroSlide[]>(DEFAULT_HERO_SLIDES);
  const [siteSettings, setSiteSettings] = useState<SiteCmsSettings>(DEFAULT_SITE_CMS_SETTINGS);
  const activeHeroSlides = useMemo(
    () =>
      [...(heroSlides.length > 0 ? heroSlides : DEFAULT_HERO_SLIDES)]
        .filter(s => s.isActive)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [heroSlides]
  );

  const generateAiArticle = useCallback(async (
    targetKeyword?: string,
    category?: string,
    options?: { storeName?: string; categoryName?: string; productNames?: string[] }
  ): Promise<MagazineArticle | null> => {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const catalogContext = {
        stores: allUserProfiles
          .filter((u) => u.role === 'seller' && !u.isSuspended && u.displayName)
          .map((u) => u.displayName.trim())
          .slice(0, 15),
        categories: activeCategories.map((c) => c.nameFa).filter(Boolean).slice(0, 15),
        products: rawProductsRef.current
          .filter((p) => p.approved !== false && (p.stockStatus || 'in_stock') === 'in_stock')
          .map((p) => p.titleFa)
          .filter(Boolean)
          .slice(0, 20),
      };
      const res = await fetch('/api/generate-seo-article', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          targetKeyword,
          category,
          storeName: options?.storeName,
          categoryName: options?.categoryName,
          productNames: options?.productNames,
          catalogContext,
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || `خطای سرور (${res.status}) در تولید مقاله با Gemini.`);
      }
      if (data && data.article) {
        refreshMagazineArticles();
        return data.article;
      }
    } catch (err) {
      console.warn('Failed to generate AI article:', err);
      throw err;
    }
    return null;
  }, [refreshMagazineArticles, allUserProfiles, activeCategories]);

  // Auth Portal Modal States
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);
  const [authModalNotice, setAuthModalNotice] = useState<string | null>(null);

  const openAuthModal = useCallback((notice?: string | null) => {
    setAuthModalNotice(notice || null);
    setIsAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setIsAuthModalOpen(false);
    setAuthModalNotice(null);
  }, []);

  const [guestFavorites, setGuestFavorites] = useState<string[]>(() => loadGuestFavorites());
  const syncingGuestWishlistUidRef = useRef<string | null>(null);

  const favorites = useMemo(() => {
    return user ? user.favorites : guestFavorites;
  }, [user, guestFavorites]);

  const favoriteIdSet = useMemo(() => new Set(favorites), [favorites]);

  useEffect(() => {
    if (!user) {
      syncingGuestWishlistUidRef.current = null;
      return;
    }
    if (guestFavorites.length === 0 || rawProducts.length === 0) return;
    if (syncingGuestWishlistUidRef.current === user.uid) return;

    const validIds = new Set<string>(rawProducts.map((p) => String(p.id)));
    const { merged, addedCount } = mergeGuestAndAccountFavorites(user.favorites, guestFavorites, validIds);
    syncingGuestWishlistUidRef.current = user.uid;

    clearGuestFavorites();
    setGuestFavorites([]);

    if (addedCount === 0) return;

    if (localAuthMode) {
      void localAuthRequest(`users/${encodeURIComponent(user.uid)}/profile`, { favorites: merged })
        .then((result) => {
          if (result?.user) setUser(mapDbToUserProfile(result.user));
        })
        .catch(() => {
          // Keep UI responsive even if transient network error occurs
        });
    } else {
      const updatedUser = { ...user, favorites: merged };
      setUser(updatedUser);
      void secureSetItem('npv_demo_user', updatedUser, 'persistent');
      void secureGetItem<UserProfile[]>('npv_demo_users_list', []).then((previewUsers) => {
        const updatedList = previewUsers.map((u) => (u.uid === user.uid ? updatedUser : u));
        return secureSetItem('npv_demo_users_list', updatedList, 'persistent');
      });
    }
  }, [user, guestFavorites, rawProducts]);

  // Load public partner store profiles ONLY (non-PII view)
  const loadAllUserProfiles = useCallback(async (_previewMode: boolean, knownProducts?: ProductItem[]) => {
    let list: UserProfile[] = [];
    if (localAuthMode) {
      try {
        const result = await localCatalogRequest('sellers');
        list = result.sellers.map(mapDbToUserProfile);
      } catch (error) {
        console.warn('[dotVisionX data] Could not load local store profiles.', error);
      }
    } else {
      const previewUsers = await secureGetItem<UserProfile[]>('npv_demo_users_list', []);
      list = previewUsers.filter(u => u.role === 'seller');
    }

    // Auto-discover and register partner stores from product catalog
    const prods = knownProducts || rawProductsRef.current;
    const existingUids = new Set(list.map(u => u.uid));
    const existingNames = new Set(list.map(u => (u.displayName || '').toLowerCase().trim()));

    for (const p of prods) {
      const sId = p.sellerId || '';
      const sName = (p.sellerName || '').trim();
      if (!sName || sId === 'system-preset') continue;

      if (!existingUids.has(sId) && !existingNames.has(sName.toLowerCase())) {
        existingUids.add(sId);
        existingNames.add(sName.toLowerCase());
        list.push({
          uid: sId || `seller-${createSlug(sName)}`,
          email: '',
          displayName: sName,
          displayNameEn: p.sellerNameEn || '',
          role: 'seller',
          companyLogo: p.imageUrl || '',
          companySlogan: 'فروشگاه رسمی و همکار در پاساژ دکوراسیون dotVisionX',
          companyDescription: `تولیدکننده و ارائه‌دهنده انواع ${p.titleFa || 'محصولات دکوراسیون'} با کیفیت ممتاز، گارانتی اصالت و خدمات پس از فروش.`,
          favorites: [],
          createdAt: p.createdAt || Date.now(),
        });
      }
    }

    setAllUserProfiles(list);
    return list;
  }, []);

  const refreshProductsForProfile = useCallback(async (_activeProfile: UserProfile | null, _force = false) => {
    if (!localAuthMode) return;
    const response = await fetch('/api/local-catalog/products', { credentials: 'same-origin' });
    if (!response.ok) throw new Error('خطا در دریافت محصولات از پایگاه داده');
    const data = await response.json();
    productScopeRef.current = _activeProfile?.role === 'admin' ? 'admin' : _activeProfile?.role === 'seller' ? `seller:${_activeProfile.uid}` : 'public';
    setRawProducts(data.products.map(mapDbToProductItem));
    if (_activeProfile?.role === 'admin') {
      void fetch('/api/local-hero', { credentials: 'same-origin' })
        .then((res) => (res.ok ? res.json() : null))
        .then((heroData) => {
          if (heroData && Array.isArray(heroData.slides)) {
            setHeroSlides(heroData.slides.map(mapDbToHeroSlide));
          }
        })
        .catch(() => {});
    }
  }, [setRawProducts]);

  const refreshProducts = useCallback(async () => {
    await refreshProductsForProfile(userRef.current, true);
  }, [refreshProductsForProfile]);

  const loadInteractions = useCallback(async (force = false) => {
    const activeUser = userRef.current;
    const ownerKey = activeUser ? `${activeUser.role}:${activeUser.uid}` : 'guest';
    if (!force && interactionsLoadedRef.current && interactionsOwnerRef.current === ownerKey) {
      return;
    }

    if (localAuthMode) {
      if (!activeUser) setInteractions([]);
      else {
        try {
          const response = await fetch('/api/local-interactions', { credentials: 'same-origin' });
          if (!response.ok) throw new Error('Interactions unavailable');
          const result = await response.json();
          setInteractions(result.interactions.map(mapDbToUserInteraction));
        } catch { setInteractions([]); }
      }
      interactionsLoadedRef.current = true;
      interactionsOwnerRef.current = ownerKey;
      return;
    }

    try {
      const saved = await secureGetItem<UserInteraction[]>('npv_demo_interactions', []);
      setInteractions(saved);
    } catch {
      setInteractions([]);
    }
    interactionsLoadedRef.current = true;
    interactionsOwnerRef.current = ownerKey;
  }, []);

  const getInitialBrandFilter = (): string | null => {
    try {
      if (typeof window === 'undefined') return null;
      const path = window.location.pathname;
      const decoded = decodeURIComponent(path);
      const cleaned = decoded.replace(/^\/+|\/+$/g, '').trim();
      
      if (!cleaned || cleaned.toLowerCase() === 'index.html' || cleaned.startsWith('assets/')) {
        return null;
      }
      // If path has multiple segments (e.g. seller/product), do not treat raw path as brand filter string
      if (cleaned.includes('/')) {
        return null;
      }
      // Ignore standard core categories and system keywords
      const IGNORED_SYSTEM_ROUTES = [
        'decor',
        'rug', 
        'table-rug', 
        'wall-covering', 
        'floor-covering', 
        'rug-expo', 
        'premade-decor', 
        'final-selection-test', 
        'p', 
        'api', 
        'assets'
      ];
      if (IGNORED_SYSTEM_ROUTES.includes(cleaned.toLowerCase())) {
        return null;
      }
      return cleaned;
    } catch {
      return null;
    }
  };

  const [brandFilter, setBrandFilter] = useState<string | null>(getInitialBrandFilter());

  // Prevent dynamically created category slugs from being interpreted as a store brand filter
  useEffect(() => {
    if (brandFilter && categories.some(c => c.slug.toLowerCase() === brandFilter.toLowerCase())) {
      setBrandFilter(null);
    }
  }, [brandFilter, categories]);

  const clearBrandFilter = useCallback(() => {
    setBrandFilter(null);
  }, []);

  const selectBrand = useCallback((brandName: string) => {
    setBrandFilter(brandName);
  }, []);

  const matchedBrandProfile = useMemo(() => {
    if (!brandFilter || allUserProfiles.length === 0) return null;
    const cleanFilter = brandFilter.toLowerCase().trim();
    const slugFilter = createSlug(cleanFilter);
    const compactFilter = cleanFilter.replace(/[\s_-]+/g, '');
    return (
      allUserProfiles.find((u) => {
        const uName = (u.displayName || '').toLowerCase().trim();
        const uNameEn = (u.displayNameEn || '').toLowerCase().trim();
        const uId = (u.uid || '').toLowerCase().trim();
        return (
          uId === cleanFilter ||
          uName === cleanFilter ||
          (uNameEn && uNameEn === cleanFilter) ||
          createSlug(uName) === slugFilter ||
          (uNameEn && createSlug(uNameEn) === slugFilter) ||
          uName.replace(/[\s_-]+/g, '') === compactFilter ||
          (uNameEn && uNameEn.replace(/[\s_-]+/g, '') === compactFilter)
        );
      }) || null
    );
  }, [brandFilter, allUserProfiles]);

  const matchesBrand = useCallback((product: ProductItem, filter: string) => {
    if (!filter) return true;
    const cleanFilter = filter.toLowerCase().trim();
    const slugFilter = createSlug(cleanFilter);
    const compactFilter = cleanFilter.replace(/[\s_-]+/g, '');

    const sName = (product.sellerName || '').toLowerCase().trim();
    const sNameEn = (product.sellerNameEn || '').toLowerCase().trim();
    const sId = (product.sellerId || '').toLowerCase().trim();
    const sNameCompact = sName.replace(/[\s_-]+/g, '');
    const sNameEnCompact = sNameEn.replace(/[\s_-]+/g, '');

    // 1. Direct match on product seller properties
    if (sId && sId === cleanFilter) return true;
    if (sName === cleanFilter || (sNameEn && sNameEn === cleanFilter)) return true;
    if (createSlug(sName) === slugFilter || (sNameEn && createSlug(sNameEn) === slugFilter)) return true;
    if (sNameCompact === compactFilter || (sNameEn && sNameEnCompact === compactFilter)) return true;
    if (compactFilter.length > 2 && (sNameCompact.includes(compactFilter) || compactFilter.includes(sNameCompact))) return true;

    // 2. O(1) lookup against pre-resolved brand profile
    if (matchedBrandProfile) {
      if (product.sellerId && product.sellerId === matchedBrandProfile.uid) return true;
      const profName = (matchedBrandProfile.displayName || '').toLowerCase().trim();
      const profNameEn = (matchedBrandProfile.displayNameEn || '').toLowerCase().trim();
      if (sName === profName || (profNameEn && sNameEn === profNameEn)) return true;
      if (createSlug(sName) === createSlug(profName) || (profNameEn && sNameEn && createSlug(sNameEn) === createSlug(profNameEn))) return true;
    }

    return false;
  }, [matchedBrandProfile]);

  const suspendedSellerIdsSet = useMemo(
    () => new Set<string>(allUserProfiles.filter(u => u.role === 'seller' && u.isSuspended).map(u => String(u.uid))),
    [allUserProfiles]
  );

  const sellerByUidMap = useMemo(() => {
    const map = new Map<string, UserProfile>();
    for (const u of allUserProfiles) {
      if (u.uid) map.set(u.uid, u);
    }
    return map;
  }, [allUserProfiles]);

  const productByIdMap = useMemo(() => {
    const map = new Map<string, ProductItem>();
    for (const p of rawProducts) {
      if (p.id) map.set(p.id, p);
    }
    return map;
  }, [rawProducts]);

  const publicRawProducts = useMemo(() => {
    return rawProducts.filter(p => isProductPubliclyVisible(p, suspendedSellerIdsSet));
  }, [rawProducts, suspendedSellerIdsSet]);

  const products = useMemo(() => {
    if (!brandFilter) return publicRawProducts;
    return publicRawProducts.filter(p => matchesBrand(p, brandFilter));
  }, [publicRawProducts, brandFilter, matchesBrand]);

  // Initialize data from PostgreSQL API (localAuthMode) or local browser preview
  useEffect(() => {
    const checkAndEnforceMembership = (u: UserProfile): UserProfile => {
      if (u.role === 'seller' && u.membershipExpiresAt && u.membershipExpiresAt < Date.now() && !u.isSuspended) {
        return { ...u, isSuspended: true };
      }
      return u;
    };

    const initData = async () => {
      if (localAuthMode) {
        setRawProducts([]);
        void checkServerConnection();
        try {
          const [result, bootstrapRes] = await Promise.all([
            localAuthRequest('session'),
            fetch('/api/local-catalog/public-bootstrap', { credentials: 'same-origin' }).catch(() => null),
          ]);
          setAdminEmailLocked(Boolean(result.adminEmailLocked));
          const rawResolvedProfile = result.user ? checkAndEnforceMembership(mapDbToUserProfile(result.user)) : null;
          let activeProfile = rawResolvedProfile;
          if (rawResolvedProfile && isUserBlockedFromSession(rawResolvedProfile)) {
            await localAuthRequest('logout', {}).catch(() => {});
            setUser(null);
            setHasPassword(false);
            activeProfile = null;
            showAppToast({
              type: 'error',
              title: 'دسترسی مسدود شده است',
              message: formatBanErrorMessage(rawResolvedProfile),
            });
          } else {
            setUser(rawResolvedProfile);
            setHasPassword(Boolean(result.hasPassword));
          }

          let hydratedFromBootstrap = false;
          if (bootstrapRes && bootstrapRes.ok) {
            try {
              const bData = await bootstrapRes.json();
              if (bData && Array.isArray(bData.categories) && Array.isArray(bData.products)) {
                const saved = bData.categories.map(mapDbToCategory);
                setCategories([...saved, ...DEFAULT_CATEGORIES.filter(item => !saved.some((category: CategoryDefinition) => category.id === item.id || category.slug === item.slug))].sort((first, second) => first.sortOrder - second.sortOrder));
                setStoreCollections(Array.isArray(bData.collections) ? bData.collections.map(mapDbToStoreCollection) : []);
                if (Array.isArray(bData.slides)) {
                  setHeroSlides(bData.slides.map(mapDbToHeroSlide));
                }
                if (bData.siteSettings && typeof bData.siteSettings === 'object') {
                  setSiteSettings(mergeSiteCmsSettings(bData.siteSettings));
                }
                const mappedProducts = bData.products.map(mapDbToProductItem);
                setRawProducts(mappedProducts);
                productScopeRef.current = 'public';

                const sellerList: UserProfile[] = Array.isArray(bData.sellers) ? bData.sellers.map(mapDbToUserProfile) : [];
                const existingUids = new Set(sellerList.map(u => u.uid));
                const existingNames = new Set(sellerList.map(u => (u.displayName || '').toLowerCase().trim()));
                for (const p of mappedProducts) {
                  const sId = p.sellerId || '';
                  const sName = (p.sellerName || '').trim();
                  if (!sName || sId === 'system-preset') continue;
                  if (!existingUids.has(sId) && !existingNames.has(sName.toLowerCase())) {
                    existingUids.add(sId);
                    existingNames.add(sName.toLowerCase());
                    sellerList.push({
                      uid: sId || `seller-${createSlug(sName)}`,
                      email: '',
                      displayName: sName,
                      displayNameEn: p.sellerNameEn || '',
                      role: 'seller',
                      companyLogo: p.imageUrl || '',
                      companySlogan: 'فروشگاه رسمی و همکار در پاساژ دکوراسیون dotVisionX',
                      companyDescription: `تولیدکننده و ارائه‌دهنده انواع ${p.titleFa || 'محصولات دکوراسیون'} با کیفیت ممتاز، گارانتی اصالت و خدمات پس از فروش.`,
                      favorites: [],
                      createdAt: p.createdAt || Date.now(),
                    });
                  }
                }
                setAllUserProfiles(sellerList);
                hydratedFromBootstrap = true;

                if (activeProfile && (activeProfile.role === 'admin' || activeProfile.role === 'seller')) {
                  void refreshProductsForProfile(activeProfile, true).catch(() => {});
                }
              }
            } catch {
              hydratedFromBootstrap = false;
            }
          }

          if (!hydratedFromBootstrap) {
            try {
              const data = await localCategoryRequest();
              const saved = data.categories.map(mapDbToCategory);
              setCategories([...saved, ...DEFAULT_CATEGORIES.filter(item => !saved.some((category: CategoryDefinition) => category.id === item.id || category.slug === item.slug))].sort((first, second) => first.sortOrder - second.sortOrder));
            } catch {
              showAppToast({ type: 'error', title: 'خطا در اتصال', message: 'دریافت دسته‌بندی‌ها از پایگاه داده ناموفق بود.' });
            }
            try {
              const data = await localCatalogRequest('collections');
              setStoreCollections(data.collections.map(mapDbToStoreCollection));
            } catch {
              showAppToast({ type: 'error', title: 'خطا در اتصال', message: 'دریافت کالکشن‌ها از پایگاه داده ناموفق بود.' });
            }
            try {
              const response = await fetch('/api/local-hero');
              if (!response.ok) throw new Error('Slides unavailable');
              const data = await response.json();
              setHeroSlides(data.slides.map(mapDbToHeroSlide));
            } catch {
              showAppToast({ type: 'error', title: 'خطا در اتصال', message: 'دریافت اسلایدها از پایگاه داده ناموفق بود.' });
            }
            try {
              const settingsRes = await fetch('/api/site-settings');
              if (settingsRes.ok) {
                const sData = await settingsRes.json();
                if (sData?.settings) setSiteSettings(mergeSiteCmsSettings(sData.settings));
              }
            } catch {
              // fallback to defaults
            }
            await loadAllUserProfiles(false, []);
            await refreshProductsForProfile(activeProfile, true).catch(() => {
              showAppToast({ type: 'error', title: 'خطا در اتصال', message: 'دریافت محصولات از پایگاه داده ناموفق بود.' });
            });
          }
        } catch {
          setServerStatus('offline');
          setUser(null);
          showAppToast({ type: 'error', title: 'خطا در اتصال', message: 'اتصال به سرویس ورود برقرار نشد.' });
        } finally { setLoading(false); }
        return;
      }

      // Preview fallback when running without PostgreSQL localAuthMode
      void checkServerConnection();
      setLoading(false);

      const savedProducts = localStorage.getItem('npv_demo_products');
      const previewProducts = savedProducts ? JSON.parse(savedProducts) : await getSeedProducts();
      setRawProducts(previewProducts);
      if (!savedProducts) localStorage.setItem('npv_demo_products', JSON.stringify(previewProducts));

      const savedInteractions = await secureGetItem<UserInteraction[]>('npv_demo_interactions', []);
      if (savedInteractions.length > 0) {
        setInteractions(savedInteractions);
      }

      const parsedSaved = await secureGetItem<UserProfile | null>('npv_demo_user', null);
      if (parsedSaved) {
        const previewList = await secureGetItem<UserProfile[]>('npv_demo_users_list', []);
        const freshPreviewProfile = checkAndEnforceMembership(previewList.find(u => u.uid === parsedSaved.uid) || parsedSaved);
        if (isUserBlockedFromSession(freshPreviewProfile)) {
          localStorage.removeItem('npv_demo_user');
          setUser(null);
          showAppToast({
            type: 'error',
            title: 'حساب کاربری مسدود شده است',
            message: formatBanErrorMessage(freshPreviewProfile),
          });
        } else {
          setUser(freshPreviewProfile);
        }
      }

      try {
        const savedCats = localStorage.getItem('npv_demo_categories');
        if (savedCats) {
          const parsedCats = JSON.parse(savedCats) as CategoryDefinition[];
          if (Array.isArray(parsedCats) && parsedCats.length > 0) {
            setCategories(parsedCats);
          }
        } else {
          localStorage.setItem('npv_demo_categories', JSON.stringify(DEFAULT_CATEGORIES));
        }
        const savedCols = localStorage.getItem('npv_demo_collections');
        if (savedCols) {
          const parsedCols = JSON.parse(savedCols) as StoreCollection[];
          if (Array.isArray(parsedCols)) setStoreCollections(parsedCols);
        }
        const savedSlides = localStorage.getItem('npv_demo_hero_slides');
        if (savedSlides) {
          const parsedSlides = JSON.parse(savedSlides) as HeroSlide[];
          if (Array.isArray(parsedSlides) && parsedSlides.length > 0) {
            setHeroSlides(parsedSlides);
          }
        } else {
          localStorage.setItem('npv_demo_hero_slides', JSON.stringify(DEFAULT_HERO_SLIDES));
        }
        const savedSiteSettings = localStorage.getItem('npv_demo_site_settings');
        if (savedSiteSettings) {
          setSiteSettings(mergeSiteCmsSettings(JSON.parse(savedSiteSettings)));
        }
      } catch {
        // ignore local category/collection/hero/site storage read errors
      }

      await loadAllUserProfiles(true, previewProducts);
    };

    initData();
  }, [checkServerConnection, loadAllUserProfiles, refreshProductsForProfile, setRawProducts]);

  // SIGN IN
  const signIn = async (email: string, password: string) => {
    const loginEmail = email.trim().toLowerCase();

    if (localAuthMode) {
      const result = await localAuthRequest('login', { email: loginEmail, password });
      if (!result.user) throw new Error('Login failed.');
      const profile = mapDbToUserProfile(result.user);
      if (isUserBlockedFromSession(profile)) {
        await localAuthRequest('logout', {}).catch(() => {});
        setUser(null);
        throw new Error(formatBanErrorMessage(profile));
      }
      setUser(profile);
      setHasPassword(true);
      await refreshProductsForProfile(profile, true).catch(() => setRawProducts([]));
      await loadAllUserProfiles(false).catch(() => {});
      return;
    }

    const previewUsers = await secureGetItem<UserProfile[]>('npv_demo_users_list', []);
    const found = previewUsers.find(u => (u.email || '').trim().toLowerCase() === loginEmail);
    if (!found) {
      throw new Error('حساب کاربری با این ایمیل یافت نشد. لطفاً ابتدا ثبت‌نام کنید.');
    }
    const checked = found.role === 'seller' && found.membershipExpiresAt && found.membershipExpiresAt < Date.now() && !found.isSuspended
      ? { ...found, isSuspended: true }
      : found;
    if (isUserBlockedFromSession(checked)) {
      throw new Error(formatBanErrorMessage(checked));
    }
    setUser(checked);
    await secureSetItem('npv_demo_user', checked, 'persistent');
  };

  // SIGN UP (Sends activation email in PostgreSQL mode without logging in until verified)
  const signUp = async (email: string, password: string, displayName: string, _role: UserRole = 'visitor', acceptedTerms?: boolean) => {
    const targetEmail = email.trim().toLowerCase();
    const finalRole: UserRole = 'visitor';

    if (localAuthMode) {
      const result = await localAuthRequest('register', { email: targetEmail, password, displayName, role: finalRole, acceptedTerms });
      if (result.requiresEmailVerification) {
        return {
          requiresEmailVerification: true,
          email: String(result.email || targetEmail).trim().toLowerCase(),
          maskedEmail: String(result.maskedEmail || targetEmail),
          cooldownSeconds: Number(result.cooldownSeconds || 60),
          expiresInSeconds: Number(result.expiresInSeconds || 300),
          devCodeHint: typeof result.devCodeHint === 'string' ? result.devCodeHint : undefined,
        };
      }
      if (!result.user) throw new Error('Registration failed.');
      const profile = mapDbToUserProfile(result.user);
      setUser(profile);
      setHasPassword(true);
      await refreshProductsForProfile(profile, true).catch(() => setRawProducts([]));
      await loadAllUserProfiles(false).catch(() => {});
      return { requiresEmailVerification: false };
    }

    const previewUsers = await secureGetItem<UserProfile[]>('npv_demo_users_list', []);
    if (previewUsers.some(u => (u.email || '').trim().toLowerCase() === targetEmail)) {
      throw new Error('این ایمیل قبلا ثبت شده است.');
    }
    const newU: UserProfile = {
      uid: 'user-' + Math.random().toString(36).slice(2, 11),
      email: targetEmail,
      displayName,
      role: finalRole,
      favorites: [],
      createdAt: Date.now(),
    };
    previewUsers.push(newU);
    await secureSetItem('npv_demo_users_list', previewUsers, 'persistent');
    setUser(newU);
    await secureSetItem('npv_demo_user', newU, 'persistent');
    return { requiresEmailVerification: false };
  };

  // VERIFY SIGNUP EMAIL ACTIVATION CODE
  const verifyEmailActivation = async (targetEmail: string, code: string) => {
    const res = await fetch('/api/auth/email-activation/verify', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: targetEmail.trim().toLowerCase(), code }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || 'کد فعال‌سازی ایمیل نامعتبر یا منقضی شده است.');
    }
    if (!data.user) {
      throw new Error('اطلاعات حساب کاربری از سرور دریافت نشد.');
    }
    const profile = mapDbToUserProfile(data.user);
    if (isUserBlockedFromSession(profile)) {
      await localAuthRequest('logout', {}).catch(() => {});
      setUser(null);
      setHasPassword(false);
      throw new Error(formatBanErrorMessage(profile));
    }
    setUser(profile);
    setHasPassword(true);
    await refreshProductsForProfile(profile, true).catch(() => setRawProducts([]));
    await loadAllUserProfiles(false).catch(() => {});
  };

  // RESEND SIGNUP EMAIL ACTIVATION CODE
  const resendEmailActivation = async (targetEmail: string) => {
    const cleaned = targetEmail.trim().toLowerCase();
    const res = await fetch('/api/auth/email-activation/resend', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: cleaned }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || 'خطا در ارسال مجدد کد فعال‌سازی ایمیل.');
    }
    return {
      email: String(data.email || cleaned).trim().toLowerCase(),
      maskedEmail: String(data.maskedEmail || cleaned),
      cooldownSeconds: Number(data.cooldownSeconds || 60),
      expiresInSeconds: Number(data.expiresInSeconds || 300),
      devCodeHint: typeof data.devCodeHint === 'string' ? data.devCodeHint : undefined,
    };
  };

  // REQUEST MOBILE OTP
  const requestMobileOtp = async (phone: string) => {
    const res = await fetch('/api/auth/otp/request', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || 'خطا در ارسال کد تایید پیامکی.');
    }

    let isExisting = Boolean(data.isExistingUser);
    if (!isExisting && !localAuthMode) {
      try {
        const previewUsers = await secureGetItem<UserProfile[]>('npv_demo_users_list', []);
        const targetE164 = String(data.phoneE164 || '');
        const targetLocal = String(data.phoneLocal || '');
        isExisting = previewUsers.some(
          (u) =>
            Boolean(u.phoneNumber) &&
            (u.phoneNumber === targetE164 || u.phoneNumber === targetLocal)
        );
      } catch {
        // ignore storage read error
      }
    }

    return {
      phoneE164: String(data.phoneE164 || ''),
      phoneLocal: String(data.phoneLocal || ''),
      maskedPhone: String(data.maskedPhone || ''),
      cooldownSeconds: Number(data.cooldownSeconds || 60),
      expiresInSeconds: Number(data.expiresInSeconds || 120),
      isExistingUser: isExisting,
      devCodeHint: typeof data.devCodeHint === 'string' ? data.devCodeHint : undefined,
    };
  };

  // VERIFY MOBILE OTP & COMPLETE AUTH SESSION
  const verifyMobileOtp = async (phone: string, code: string, displayName?: string, acceptedTerms?: boolean) => {
    const res = await fetch('/api/auth/otp/verify', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        phone,
        code,
        displayName: displayName?.trim() || undefined,
        ...(acceptedTerms !== undefined ? { acceptedTerms } : {}),
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || 'کد تایید اشتباه یا منقضی شده است.');
    }

    if (localAuthMode || (data.mode === 'local' && data.user)) {
      if (!data.user) {
        throw new Error('اطلاعات حساب کاربری از سرور دریافت نشد.');
      }
      const profile = mapDbToUserProfile(data.user);
      if (isUserBlockedFromSession(profile)) {
        await localAuthRequest('logout', {}).catch(() => {});
        setUser(null);
        throw new Error(formatBanErrorMessage(profile));
      }
      setUser(profile);
      await refreshProductsForProfile(profile, true).catch(() => {});
      await loadAllUserProfiles(false).catch(() => {});
      return;
    }

    // Browser preview session fallback when PostgreSQL localAuthMode is off
    const previewUsers = await secureGetItem<UserProfile[]>('npv_demo_users_list', []);
    const matched = previewUsers.find(
      (u) =>
        (data.uid && u.uid === data.uid) ||
        u.phoneNumber === data.phoneE164 ||
        u.phoneNumber === data.phoneLocal
    );
    if (matched) {
      if (isUserBlockedFromSession(matched)) {
        throw new Error(formatBanErrorMessage(matched));
      }
      const updatedUser: UserProfile = {
        ...matched,
        displayName: matched.displayName?.trim() || data.displayName || displayName?.trim() || `کاربر ${String(data.phoneLocal || '').slice(-4)}`,
        phoneNumber: data.phoneE164 || matched.phoneNumber,
        phoneVerified: true,
        phoneVerifiedAt: Date.now(),
      };
      const updatedList = previewUsers.map((u) => (u.uid === updatedUser.uid ? updatedUser : u));
      await secureSetItem('npv_demo_users_list', updatedList, 'persistent');
      setUser(updatedUser);
      await secureSetItem('npv_demo_user', updatedUser, 'persistent');
    } else {
      const newMobileUser: UserProfile = {
        uid: data.uid || ('mobile-' + Math.random().toString(36).slice(2, 11)),
        email: '',
        displayName: (data.displayName || displayName?.trim() || `کاربر ${String(data.phoneLocal || '').slice(-4)}`).trim(),
        role: 'visitor',
        favorites: [],
        phoneNumber: data.phoneE164 || phone,
        phoneVerified: true,
        phoneVerifiedAt: Date.now(),
        createdAt: Date.now(),
      };
      previewUsers.push(newMobileUser);
      await secureSetItem('npv_demo_users_list', previewUsers, 'persistent');
      setUser(newMobileUser);
      await secureSetItem('npv_demo_user', newMobileUser, 'persistent');
    }
  };

  // EMAIL VERIFICATION (Authenticated)
  const requestEmailVerification = async () => {
    const res = await fetch('/api/auth/email-verification/request', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || 'خطا در ارسال کد تایید ایمیل.');
    }
    return {
      email: String(data.email || '').trim().toLowerCase(),
      maskedEmail: String(data.maskedEmail || ''),
      alreadyVerified: Boolean(data.alreadyVerified),
      cooldownSeconds: Number(data.cooldownSeconds || 60),
      expiresInSeconds: Number(data.expiresInSeconds || 300),
      devCodeHint: typeof data.devCodeHint === 'string' ? data.devCodeHint : undefined,
    };
  };

  const verifyEmailVerification = async (code: string) => {
    const res = await fetch('/api/auth/email-verification/verify', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || 'کد تایید ایمیل نامعتبر است.');
    }
    if (data.user) {
      setUser(mapDbToUserProfile(data.user));
    }
  };

  // CHANGE / BIND ACCOUNT EMAIL (Authenticated)
  const requestEmailChange = async (newEmail: string, currentPassword?: string) => {
    const res = await fetch('/api/auth/email-change/request', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        newEmail,
        ...(currentPassword !== undefined ? { currentPassword } : {}),
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || 'خطا در ارسال کد تایید ایمیل جدید.');
    }
    return {
      email: String(data.email || newEmail).trim().toLowerCase(),
      maskedEmail: String(data.maskedEmail || newEmail),
      cooldownSeconds: Number(data.cooldownSeconds || 60),
      expiresInSeconds: Number(data.expiresInSeconds || 300),
      devCodeHint: typeof data.devCodeHint === 'string' ? data.devCodeHint : undefined,
    };
  };

  const verifyEmailChange = async (newEmail: string, code: string) => {
    const res = await fetch('/api/auth/email-change/verify', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ newEmail, code }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || 'کد تایید تغییر ایمیل نامعتبر است.');
    }
    if (data.user) {
      setUser(mapDbToUserProfile(data.user));
    }
  };

  // CHANGE PASSWORD (Authenticated 2-Step Email Code Verification)
  const requestPasswordChangeCode = async (currentPassword?: string) => {
    if (!localAuthMode) {
      throw new Error('تغییر رمز عبور در حالت پیش‌نمایش فعال نیست.');
    }
    const res = await fetch('/api/auth/password-change/request', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...(currentPassword !== undefined ? { currentPassword } : {}),
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || 'خطا در ارسال کد تایید تغییر رمز عبور.');
    }
    return {
      email: String(data.email || '').trim().toLowerCase(),
      maskedEmail: String(data.maskedEmail || ''),
      cooldownSeconds: Number(data.cooldownSeconds || 60),
      expiresInSeconds: Number(data.expiresInSeconds || 300),
      devCodeHint: typeof data.devCodeHint === 'string' ? data.devCodeHint : undefined,
    };
  };

  const verifyPasswordChangeCode = async (
    code: string,
    currentPassword: string | undefined,
    newPassword: string
  ) => {
    if (!localAuthMode) {
      throw new Error('تغییر رمز عبور در حالت پیش‌نمایش فعال نیست.');
    }
    const res = await fetch('/api/auth/password-change/verify', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code,
        ...(currentPassword !== undefined ? { currentPassword } : {}),
        newPassword,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || 'کد تایید یا رمز عبور جدید نامعتبر است.');
    }
    if (data.user) {
      setUser(mapDbToUserProfile(data.user));
    }
    setHasPassword(true);
  };

  // EMAIL PASSWORD RECOVERY
  const requestPasswordRecovery = async (targetEmail: string) => {
    const res = await fetch('/api/auth/password-recovery/request', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: targetEmail }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || 'خطا در ارسال کد بازیابی رمز عبور.');
    }
    return {
      email: String(data.email || targetEmail).trim().toLowerCase(),
      maskedEmail: String(data.maskedEmail || targetEmail),
      cooldownSeconds: Number(data.cooldownSeconds || 60),
      expiresInSeconds: Number(data.expiresInSeconds || 300),
      devCodeHint: typeof data.devCodeHint === 'string' ? data.devCodeHint : undefined,
    };
  };

  const verifyPasswordRecovery = async (targetEmail: string, code: string, newPassword: string) => {
    const res = await fetch('/api/auth/password-recovery/verify', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: targetEmail, code, newPassword }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || 'کد بازیابی یا رمز عبور جدید نامعتبر است.');
    }
    if (!data.user) {
      throw new Error('اطلاعات حساب کاربری از سرور دریافت نشد.');
    }
    const profile = mapDbToUserProfile(data.user);
    if (isUserBlockedFromSession(profile)) {
      await localAuthRequest('logout', {}).catch(() => {});
      setUser(null);
      setHasPassword(false);
      throw new Error(formatBanErrorMessage(profile));
    }
    setUser(profile);
    setHasPassword(true);
    await refreshProductsForProfile(profile, true).catch(() => {});
    await loadAllUserProfiles(false).catch(() => {});
  };

  // FETCH USERS FOR ROLE MANAGEMENT
  const fetchUsers = useCallback(async (): Promise<UserProfile[]> => {
    if (localAuthMode) {
      const result = await localAuthRequest('users');
      return (result.users || []).map(mapDbToUserProfile);
    }
    return await secureGetItem<UserProfile[]>('npv_demo_users_list', []);
  }, []);

  // UPDATE USER ROLE (Admin exclusive)
  const updateUserRole = async (targetUid: string, newRole: UserRole) => {
    if (localAuthMode) {
      await localAuthRequest(`users/${encodeURIComponent(targetUid)}/role`, { role: newRole });
      await loadAllUserProfiles(false);
      return;
    }

    const previewUsers = await secureGetItem<UserProfile[]>('npv_demo_users_list', []);
    const targetUser = previewUsers.find(u => u.uid === targetUid);
    const adminCount = previewUsers.filter(u => u.role === 'admin').length;
    if (user && user.uid === targetUid && newRole !== 'admin') {
      throw new Error('نمی‌توانید نقش مدیر کل حساب جاری خودتان را تغییر دهید.');
    }
    if (targetUser?.role === 'admin' && newRole !== 'admin' && adminCount <= 1) {
      throw new Error('حداقل یک مدیر کل باید در سیستم باقی بماند.');
    }
    if (newRole === 'seller' && targetUser) {
      const fa = (targetUser.displayName || '').trim().toLowerCase();
      const en = (targetUser.displayNameEn || '').trim().toLowerCase();
      const dup = previewUsers.some(u => u.uid !== targetUid && (u.role === 'seller' || u.role === 'admin') && (
        (fa && ((u.displayName || '').trim().toLowerCase() === fa || (u.displayNameEn || '').trim().toLowerCase() === fa)) ||
        (en && ((u.displayName || '').trim().toLowerCase() === en || (u.displayNameEn || '').trim().toLowerCase() === en))
      ));
      if (dup) {
        throw new Error('این نام فروشگاه قبلاً ثبت شده است؛ ابتدا نام کاربر را به یک نام یکتا تغییر دهید.');
      }
    }

    const updatedList = previewUsers.map(u => {
      if (u.uid === targetUid) {
        return {
          ...u,
          role: newRole,
          ...(newRole === 'seller' && u.role !== 'seller'
            ? {
                ...(!u.membershipExpiresAt ? { membershipExpiresAt: Date.now() + 30 * 86400000 } : {}),
                ...(u.uploadLimit == null ? { uploadLimit: 10 } : {}),
              }
            : {}),
        };
      }
      return u;
    });
    await secureSetItem('npv_demo_users_list', updatedList, 'persistent');
    setAllUserProfiles(updatedList);

    if (user && user.uid === targetUid) {
      const updatedUser = { ...user, role: newRole };
      setUser(updatedUser);
      await secureSetItem('npv_demo_user', updatedUser, 'persistent');
    }
  };

  // UPDATE USER PROFILE FIELDS (Admin exclusive)
  const updateUserProfileAdmin = async (targetUid: string, updates: Partial<UserProfile>) => {
    const cleanUpdates: Partial<UserProfile> = { ...updates };
    if (typeof cleanUpdates.displayName === 'string') {
      cleanUpdates.displayName = cleanUpdates.displayName.trim();
    }
    if (typeof cleanUpdates.displayNameEn === 'string') {
      cleanUpdates.displayNameEn = cleanUpdates.displayNameEn.trim();
    }
    if (cleanUpdates.companyLogo && (cleanUpdates.companyLogo.startsWith('data:') || cleanUpdates.companyLogo.startsWith('blob:'))) {
      throw new Error('ذخیره‌سازی تصویر به صورت Base64 یا لینک موقت مجاز نیست؛ لطفاً تصویر را مستقیماً در استوریج آپلود کنید.');
    }

    if (localAuthMode) {
      const mapped = mapUserProfileToDb(cleanUpdates);
      delete mapped.role;
      const result = await localAuthRequest(`users/${encodeURIComponent(targetUid)}/profile`, mapped);
      const updatedProfile = mapDbToUserProfile(result.user);
      if (user?.uid === targetUid) setUser(updatedProfile);
      setAllUserProfiles(prev => prev.map(u => (u.uid === targetUid ? { ...u, ...updatedProfile } : u)));
      if (cleanUpdates.displayName !== undefined || cleanUpdates.displayNameEn !== undefined) {
        setRawProducts(prev =>
          prev.map(p =>
            p.sellerId === targetUid
              ? { ...p, sellerName: updatedProfile.displayName, sellerNameEn: updatedProfile.displayNameEn || '' }
              : p
          )
        );
      }
      await loadAllUserProfiles(false);
      if (cleanUpdates.displayName !== undefined || cleanUpdates.displayNameEn !== undefined) await refreshProductsForProfile(user, true);
      return;
    }

    const previewUsers = await secureGetItem<UserProfile[]>('npv_demo_users_list', []);
    const targetExisting = previewUsers.find(u => u.uid === targetUid);
    if ((cleanUpdates.displayName !== undefined || cleanUpdates.displayNameEn !== undefined) && (targetExisting?.role === 'seller' || targetExisting?.role === 'admin')) {
      const nextFa = (cleanUpdates.displayName ?? targetExisting?.displayName ?? '').trim().toLowerCase();
      const nextEn = (cleanUpdates.displayNameEn ?? targetExisting?.displayNameEn ?? '').trim().toLowerCase();
      const dup = previewUsers.some(u => u.uid !== targetUid && (u.role === 'seller' || u.role === 'admin') && (
        (nextFa && ((u.displayName || '').trim().toLowerCase() === nextFa || (u.displayNameEn || '').trim().toLowerCase() === nextFa)) ||
        (nextEn && ((u.displayName || '').trim().toLowerCase() === nextEn || (u.displayNameEn || '').trim().toLowerCase() === nextEn))
      ));
      if (dup) {
        throw new Error('این نام فروشگاه قبلاً ثبت شده است؛ لطفاً نام یکتایی انتخاب کنید.');
      }
    }
    const updatedList = previewUsers.map(u => {
      if (u.uid === targetUid) {
        if (user && user.uid === targetUid) {
          const { role, isSuspended, ...rest } = cleanUpdates;
          return { ...u, ...rest };
        }
        return { ...u, ...cleanUpdates };
      }
      return u;
    });
    await secureSetItem('npv_demo_users_list', updatedList, 'persistent');
    setAllUserProfiles(updatedList);
    syncChatPoliciesToServer(updatedList);

    if (user && user.uid === targetUid) {
      const updatedUser = { ...user, ...cleanUpdates };
      setUser(updatedUser);
      await secureSetItem('npv_demo_user', updatedUser, 'persistent');
    }

    if (cleanUpdates.displayName !== undefined || cleanUpdates.displayNameEn !== undefined) {
      const savedProducts = localStorage.getItem('npv_demo_products');
      const sourceProducts = savedProducts ? (JSON.parse(savedProducts) as ProductItem[]) : rawProductsRef.current;
      const updatedProducts = sourceProducts.map(p =>
        p.sellerId === targetUid
          ? {
              ...p,
              sellerName: cleanUpdates.displayName || p.sellerName,
              sellerNameEn: cleanUpdates.displayNameEn !== undefined ? cleanUpdates.displayNameEn : p.sellerNameEn
            }
          : p
      );
      localStorage.setItem('npv_demo_products', JSON.stringify(updatedProducts));
      setRawProducts(updatedProducts);
    }
  };

  // UPDATE SELLER PROFILE FIELDS (Store display name locked for sellers — only Admin may rename)
  const updateSellerProfile = async (updates: { companyLogo?: string; companySlogan?: string; companyDescription?: string; displayName?: string; displayNameEn?: string }) => {
    if (!user) throw new Error("شما وارد سیستم نشده‌اید!");
    
    const processedUpdates: { companyLogo?: string; companySlogan?: string; companyDescription?: string; displayName?: string; displayNameEn?: string } = {
      companyLogo: updates.companyLogo,
      companySlogan: updates.companySlogan,
      companyDescription: updates.companyDescription,
    };

    // Only admin can modify brand store names after account creation
    if (user.role === 'admin') {
      if (updates.displayName !== undefined) processedUpdates.displayName = updates.displayName;
      if (updates.displayNameEn !== undefined) processedUpdates.displayNameEn = updates.displayNameEn;
    }

    if (processedUpdates.companyLogo && (processedUpdates.companyLogo.startsWith('data:') || processedUpdates.companyLogo.startsWith('blob:'))) {
      throw new Error('ذخیره‌سازی لوگوی Base64 در پایگاه‌داده مجاز نیست. لطفاً فایل لوگو را مجدداً انتخاب و آپلود کنید.');
    }

    if (localAuthMode) {
      const result = await localAuthRequest(`users/${encodeURIComponent(user.uid)}/profile`, mapUserProfileToDb(processedUpdates));
      setUser(mapDbToUserProfile(result.user));
      await loadAllUserProfiles(false);
      return;
    }

    const previewUsers = await secureGetItem<UserProfile[]>('npv_demo_users_list', []);
    const updatedList = previewUsers.map(u => {
      if (u.uid === user.uid) {
        return { ...u, ...processedUpdates };
      }
      return u;
    });
    await secureSetItem('npv_demo_users_list', updatedList, 'persistent');
    setAllUserProfiles(updatedList);

    const updatedUser = { ...user, ...processedUpdates };
    setUser(updatedUser);
    await secureSetItem('npv_demo_user', updatedUser, 'persistent');
    
    if (user.role === 'admin' && (processedUpdates.displayName || processedUpdates.displayNameEn)) {
      const savedProducts = localStorage.getItem('npv_demo_products');
      if (savedProducts) {
        const productsArray = JSON.parse(savedProducts) as ProductItem[];
        const updatedProducts = productsArray.map(p => 
          p.sellerId === user.uid ? { 
            ...p, 
            sellerName: processedUpdates.displayName || p.sellerName,
            sellerNameEn: processedUpdates.displayNameEn !== undefined ? processedUpdates.displayNameEn : p.sellerNameEn
          } : p
        );
        localStorage.setItem('npv_demo_products', JSON.stringify(updatedProducts));
        setRawProducts(updatedProducts);
      }
    }
  };

  // SIGN OUT
  const signOut = async () => {
    if (localAuthMode) {
      await localAuthRequest('logout', {}).catch(() => {});
      setUser(null);
      setHasPassword(false);
      setInteractions([]);
      interactionsLoadedRef.current = false;
      interactionsOwnerRef.current = null;
      setRawProducts([]);
      await refreshProductsForProfile(null, true).catch(() => {});
      purgeSensitiveClientStorage({ preserveDemoUsersList: false });
      return;
    }
    setUser(null);
    setHasPassword(false);
    purgeSensitiveClientStorage({ preserveDemoUsersList: true });
  };

  // TOGGLE FAVORITE
  const toggleFavorite = async (productId: string) => {
    if (!isValidProductId(productId)) return;

    if (!user) {
      const existsInCatalog = rawProducts.some((p) => p.id === productId);
      const isAlreadyFav = guestFavorites.includes(productId);
      if (!isAlreadyFav && !existsInCatalog) return;
      const nextGuest = toggleGuestFavoriteId(guestFavorites, productId);
      setGuestFavorites(nextGuest);
      return;
    }

    const isFav = favorites.includes(productId);
    const updatedFavs = isFav 
      ? user.favorites.filter(id => id !== productId)
      : [...user.favorites, productId];

    if (localAuthMode) {
      const result = await localAuthRequest(`users/${encodeURIComponent(user.uid)}/profile`, { favorites: updatedFavs });
      setUser(mapDbToUserProfile(result.user));
      await trackInteraction(productId, 'favorite');
      return;
    }
    const updatedUser = { ...user, favorites: updatedFavs };
    setUser(updatedUser);

    await secureSetItem('npv_demo_user', updatedUser, 'persistent');
    const previewUsers = await secureGetItem<UserProfile[]>('npv_demo_users_list', []);
    const updatedList = previewUsers.map(u => u.uid === user.uid ? updatedUser : u);
    await secureSetItem('npv_demo_users_list', updatedList, 'persistent');

    const previewFavsKey = `npv_demo_user_favorites_${user.uid}`;
    let previewFavs = await secureGetItem<ProductItem[]>(previewFavsKey, []);
    if (isFav) {
      previewFavs = previewFavs.filter(p => p.id !== productId);
    } else {
      const productItem = rawProducts.find(p => p.id === productId);
      if (productItem) previewFavs.push(productItem);
    }
    await secureSetItem(previewFavsKey, previewFavs, 'persistent');

    await trackInteraction(productId, 'favorite');
  };

  // DYNAMIC CATEGORIES CRUD (Admin only)
  const createCategory = async (input: Omit<CategoryDefinition, 'id' | 'createdAt'> & { id?: string }): Promise<CategoryDefinition> => {
    if (user?.role !== 'admin') {
      throw new Error('فقط مدیر کل مجاز به ایجاد دسته‌بندی است.');
    }
    const cleanSlug = createSlug(input.slug || input.nameEn || input.nameFa) || `cat-${Date.now().toString(36)}`;
    if (categories.some(c => c.slug.toLowerCase() === cleanSlug.toLowerCase())) {
      throw new Error(`شناسه/اسلاگ «${cleanSlug}» قبلاً استفاده شده است. اسلاگ یکتا انتخاب کنید.`);
    }
    const nextCat: CategoryDefinition = {
      id: input.id || cleanSlug,
      slug: cleanSlug,
      nameFa: input.nameFa.trim(),
      nameEn: (input.nameEn || cleanSlug).trim(),
      descriptionFa: input.descriptionFa?.trim() || '',
      descriptionEn: input.descriptionEn?.trim() || '',
      baseType: resolveBaseType(input.baseType, categories),
      filtersConfig: input.filtersConfig ?? DEFAULT_CATEGORY_FILTERS,
      hashtags: Array.isArray(input.hashtags) ? input.hashtags : [],
      materialsConfig: Array.isArray(input.materialsConfig) ? input.materialsConfig : [],
      coverImage: input.coverImage || '',
      sortOrder: Number.isFinite(input.sortOrder) ? input.sortOrder : categories.length + 1,
      isActive: input.isActive !== false,
      priceInquiryOnly: Boolean(input.priceInquiryOnly),
      showLastPriceOnInquiry: Boolean(input.priceInquiryOnly && input.showLastPriceOnInquiry),
      unitLabelFa: input.unitLabelFa?.trim() || undefined,
      unitLabelEn: input.unitLabelEn?.trim() || undefined,
      maxOrderQty: input.maxOrderQty != null && Number.isFinite(Number(input.maxOrderQty)) ? Math.max(1, Math.floor(Number(input.maxOrderQty))) : null,
      hasSizeVariants: Boolean(input.hasSizeVariants),
      createdAt: Date.now(),
    };

    if (localAuthMode) {
      await localCategoryRequest(nextCat.id, nextCat);
    }

    const updated = [...categories, nextCat].sort((a, b) => a.sortOrder - b.sortOrder);
    setCategories(updated);
    if (!localAuthMode) {
      safeLocalStorageSet('npv_demo_categories', JSON.stringify(updated));
    }

    logServerEvent({
      category: 'admin',
      action: 'CATEGORY_CREATED',
      message: `ایجاد دسته‌بندی جدید «${nextCat.nameFa}» (${nextCat.slug} ← موتور ${nextCat.baseType})`,
      actorId: user?.uid,
      actorName: user?.displayName,
      actorRole: user?.role,
      targetId: nextCat.id,
      targetType: 'category',
      metadata: { slug: nextCat.slug, baseType: nextCat.baseType },
    });
    return nextCat;
  };

  const updateCategory = async (id: string, updates: Partial<CategoryDefinition>): Promise<void> => {
    if (user?.role !== 'admin') {
      throw new Error('فقط مدیر کل مجاز به ویرایش دسته‌بندی است.');
    }
    const existing = categories.find(c => c.id === id);
    if (!existing) throw new Error('دسته‌بندی مورد نظر یافت نشد.');

    const cleanUpdates: Partial<CategoryDefinition> = { ...updates };
    if (CORE_BASE_TYPES.includes(existing.id as any) && cleanUpdates.baseType && cleanUpdates.baseType !== existing.baseType) {
      cleanUpdates.baseType = existing.baseType;
    }
    if (cleanUpdates.slug !== undefined) {
      const nextSlug = createSlug(cleanUpdates.slug) || existing.slug;
      if (nextSlug !== existing.slug && categories.some(c => c.id !== id && c.slug.toLowerCase() === nextSlug.toLowerCase())) {
        throw new Error(`اسلاگ «${nextSlug}» قبلاً استفاده شده است.`);
      }
      cleanUpdates.slug = nextSlug;
    }

    if (localAuthMode) {
      await localCategoryRequest(id, { ...existing, ...cleanUpdates });
    }

    const updated = categories
      .map(c => (c.id === id ? { ...c, ...cleanUpdates } : c))
      .sort((a, b) => a.sortOrder - b.sortOrder);
    setCategories(updated);
    if (!localAuthMode) {
      safeLocalStorageSet('npv_demo_categories', JSON.stringify(updated));
    }

    if (cleanUpdates.slug && cleanUpdates.slug !== existing.slug) {
      const oldSlug = existing.slug;
      const newSlug = cleanUpdates.slug;
      const cascadedProducts = rawProductsRef.current.map(p =>
        (p.categorySlug || p.category) === oldSlug ? { ...p, categorySlug: newSlug } : p
      );
      setRawProducts(cascadedProducts);
      if (!localAuthMode) {
        safeLocalStorageSet('npv_demo_products', JSON.stringify(cascadedProducts));
      }
      const patchUserSlug = (u: UserProfile): UserProfile => {
        const nextAllowed = Array.isArray(u.allowedCategories)
          ? u.allowedCategories.map(s => (s === oldSlug ? newSlug : s))
          : u.allowedCategories;
        const nextMenuAccess = Array.isArray(u.customMenuConfig?.productCategoryAccess)
          ? u.customMenuConfig!.productCategoryAccess!.map(s => (s === oldSlug ? newSlug : s))
          : u.customMenuConfig?.productCategoryAccess;
        return {
          ...u,
          ...(nextAllowed !== undefined ? { allowedCategories: nextAllowed } : {}),
          ...(nextMenuAccess !== undefined
            ? { customMenuConfig: { ...u.customMenuConfig, productCategoryAccess: nextMenuAccess } }
            : {}),
        };
      };
      setAllUserProfiles(prev => prev.map(patchUserSlug));
      if (user) {
        setUser(patchUserSlug(user));
      }
      if (!localAuthMode) {
        const previewUsers = await secureGetItem<UserProfile[]>('npv_demo_users_list', []);
        await secureSetItem('npv_demo_users_list', previewUsers.map(patchUserSlug), 'persistent');
        if (user) await secureSetItem('npv_demo_user', patchUserSlug(user), 'persistent');
      }
    }

    logServerEvent({
      category: 'admin',
      action: 'CATEGORY_UPDATED',
      message: `به‌روزرسانی دسته‌بندی «${cleanUpdates.nameFa || existing.nameFa}» (${cleanUpdates.slug || existing.slug})`,
      actorId: user?.uid,
      actorName: user?.displayName,
      actorRole: user?.role,
      targetId: id,
      targetType: 'category',
      metadata: { updatedFields: Object.keys(cleanUpdates) },
    });
  };

  const deleteCategory = async (id: string): Promise<void> => {
    if (user?.role !== 'admin') {
      throw new Error('فقط مدیر کل مجاز به حذف دسته‌بندی است.');
    }
    const existing = categories.find(c => c.id === id);
    if (!existing) return;
    if (CORE_BASE_TYPES.includes(existing.id as any)) {
      throw new Error('۴ دسته‌بندی اصلی سیستم قابل حذف نیستند؛ می‌توانید نام، آدرس URL یا وضعیت نمایش آن‌ها را ویرایش کنید.');
    }
    const usedCount = rawProducts.filter(
      p => (p.categorySlug || p.category) === existing.slug
    ).length;
    if (usedCount > 0) {
      throw new Error(`این دسته‌بندی دارای ${usedCount} محصول است و ابتدا باید محصولات آن منتقل یا حذف شوند یا دسته را غیرفعال کنید.`);
    }

    if (localAuthMode) {
      await localCategoryRequest(id);
    }

    const updated = categories.filter(c => c.id !== id);
    setCategories(updated);
    if (!localAuthMode) {
      safeLocalStorageSet('npv_demo_categories', JSON.stringify(updated));
    }

    logServerEvent({
      level: 'warn',
      category: 'admin',
      action: 'CATEGORY_DELETED',
      message: `حذف دسته‌بندی «${existing.nameFa}» (${existing.slug})`,
      actorId: user?.uid,
      actorName: user?.displayName,
      actorRole: user?.role,
      targetId: id,
      targetType: 'category',
    });
  };

  // STORE COLLECTIONS CRUD (Default max 5 per seller)
  const createStoreCollection = async (input: {
    nameFa: string;
    nameEn?: string;
    description?: string;
    sellerId?: string;
    discountPercent?: number | null;
    discountStartsAt?: number | null;
    discountEndsAt?: number | null;
  }): Promise<StoreCollection> => {
    if (!user) throw new Error('لطفاً ابتدا وارد حساب کاربری شوید.');
    const targetSellerId = (user.role === 'admin' && input.sellerId) ? input.sellerId : user.uid;
    const ownerProfile = allUserProfiles.find(u => u.uid === targetSellerId) || (user.uid === targetSellerId ? user : undefined);
    const maxLimit = ownerProfile?.maxCollections ?? 5;
    const existingForSeller = storeCollections.filter(c => c.sellerId === targetSellerId);

    if (user.role !== 'admin' && existingForSeller.length >= maxLimit) {
      throw new Error(`شما به سقف مجاز ساخت کالکشن (${maxLimit} کالکشن) رسیده‌اید. برای افزایش سقف با مدیریت تماس بگیرید.`);
    }

    const cleanFa = input.nameFa.trim();
    if (!cleanFa) throw new Error('نام فارسی کالکشن الزامی است.');

    const baseSlug = createSlug(input.nameEn || cleanFa) || `col-${Date.now().toString(36)}`;
    let uniqueSlug = baseSlug;
    let counter = 2;
    while (existingForSeller.some(c => c.slug.toLowerCase() === uniqueSlug.toLowerCase())) {
      uniqueSlug = `${baseSlug}-${counter++}`;
    }

    const pct = input.discountPercent && input.discountPercent > 0 ? Math.min(99, Math.round(input.discountPercent)) : null;
    const nowTs = Date.now();
    const nextCol: StoreCollection = {
      id: `col-${nowTs.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      sellerId: targetSellerId,
      nameFa: cleanFa,
      nameEn: input.nameEn?.trim() || '',
      slug: uniqueSlug,
      description: input.description?.trim() || '',
      sortOrder: existingForSeller.length + 1,
      discountPercent: pct,
      discountStartsAt: pct ? (input.discountStartsAt ?? null) : null,
      discountEndsAt: pct ? (input.discountEndsAt ?? null) : null,
      discountUpdatedAt: pct ? nowTs : null,
      createdAt: nowTs,
    };

    if (localAuthMode) {
      const result = await localCatalogRequest('collections', 'POST', {
        sellerId: targetSellerId,
        name_fa: nextCol.nameFa,
        name_en: nextCol.nameEn,
        slug: nextCol.slug,
        description: nextCol.description,
        sort_order: nextCol.sortOrder,
        ...(pct ? {
          discount_percent: nextCol.discountPercent,
          discount_starts_at: nextCol.discountStartsAt,
          discount_ends_at: nextCol.discountEndsAt,
          discount_updated_at: nextCol.discountUpdatedAt,
        } : {}),
      });
      Object.assign(nextCol, mapDbToStoreCollection(result.collection));
    }

    const updated = [...storeCollections, nextCol].sort((a, b) => a.sortOrder - b.sortOrder);
    setStoreCollections(updated);
    if (!localAuthMode) {
      safeLocalStorageSet('npv_demo_collections', JSON.stringify(updated));
    }

    logServerEvent({
      category: 'catalog',
      action: 'STORE_COLLECTION_CREATED',
      message: `ایجاد کالکشن غرفه «${nextCol.nameFa}»`,
      actorId: user.uid,
      actorName: user.displayName,
      actorRole: user.role,
      targetId: nextCol.id,
      targetType: 'store_collection',
      metadata: { sellerId: targetSellerId, slug: nextCol.slug, discountPercent: nextCol.discountPercent },
    });
    return nextCol;
  };

  const updateStoreCollection = async (id: string, updates: Partial<StoreCollection>): Promise<void> => {
    if (!user) throw new Error('لطفاً ابتدا وارد حساب کاربری شوید.');
    const existing = storeCollections.find(c => c.id === id);
    if (!existing) throw new Error('کالکشن یافت نشد.');
    if (user.role !== 'admin' && existing.sellerId !== user.uid) {
      throw new Error('شما مجاز به ویرایش کالکشن فروشگاه دیگران نیستید.');
    }

    const cleanUpdates: Partial<StoreCollection> = {};
    if (updates.nameFa !== undefined) cleanUpdates.nameFa = updates.nameFa.trim();
    if (updates.nameEn !== undefined) cleanUpdates.nameEn = updates.nameEn.trim();
    if (updates.description !== undefined) cleanUpdates.description = updates.description.trim();
    if (updates.sortOrder !== undefined) cleanUpdates.sortOrder = updates.sortOrder;

    const touchedDiscount =
      Object.prototype.hasOwnProperty.call(updates, 'discountPercent') ||
      Object.prototype.hasOwnProperty.call(updates, 'discountStartsAt') ||
      Object.prototype.hasOwnProperty.call(updates, 'discountEndsAt');
    if (touchedDiscount) {
      const nextPct = updates.discountPercent !== undefined
        ? (updates.discountPercent && updates.discountPercent > 0 ? Math.min(99, Math.round(updates.discountPercent)) : null)
        : (existing.discountPercent ?? null);
      if (!nextPct) {
        cleanUpdates.discountPercent = null;
        cleanUpdates.discountStartsAt = null;
        cleanUpdates.discountEndsAt = null;
        cleanUpdates.discountUpdatedAt = null;
      } else {
        cleanUpdates.discountPercent = nextPct;
        cleanUpdates.discountStartsAt = updates.discountStartsAt !== undefined ? (updates.discountStartsAt ?? null) : (existing.discountStartsAt ?? null);
        cleanUpdates.discountEndsAt = updates.discountEndsAt !== undefined ? (updates.discountEndsAt ?? null) : (existing.discountEndsAt ?? null);
        cleanUpdates.discountUpdatedAt = updates.discountUpdatedAt ?? Date.now();
      }
    }

    let mergedCollection: StoreCollection = { ...existing, ...cleanUpdates };
    if (localAuthMode) {
      const result = await localCatalogRequest(`collections/${encodeURIComponent(id)}`, 'PUT', mapStoreCollectionToDb(cleanUpdates));
      if (result?.collection) {
        mergedCollection = mapDbToStoreCollection(result.collection);
      }
    }

    const updated = storeCollections.map(c => (c.id === id ? mergedCollection : c));
    setStoreCollections(updated);
    if (!localAuthMode) {
      safeLocalStorageSet('npv_demo_collections', JSON.stringify(updated));
    }

    logServerEvent({
      category: 'catalog',
      action: 'STORE_COLLECTION_UPDATED',
      message: `ویرایش کالکشن «${cleanUpdates.nameFa || existing.nameFa}»`,
      actorId: user.uid,
      actorName: user.displayName,
      actorRole: user.role,
      targetId: id,
      targetType: 'store_collection',
    });
  };

  const deleteStoreCollection = async (id: string): Promise<void> => {
    if (!user) throw new Error('لطفاً ابتدا وارد حساب کاربری شوید.');
    const existing = storeCollections.find(c => c.id === id);
    if (!existing) return;
    if (user.role !== 'admin' && existing.sellerId !== user.uid) {
      throw new Error('شما مجاز به حذف کالکشن فروشگاه دیگران نیستید.');
    }

    if (localAuthMode) {
      await localCatalogRequest(`collections/${encodeURIComponent(id)}`, 'DELETE');
    }

    const updatedCols = storeCollections.filter(c => c.id !== id);
    setStoreCollections(updatedCols);
    if (!localAuthMode) {
      safeLocalStorageSet('npv_demo_collections', JSON.stringify(updatedCols));
    }

    const updatedProducts = rawProducts.map(p => (p.collectionId === id ? { ...p, collectionId: null } : p));
    setRawProducts(updatedProducts);
    if (!localAuthMode) {
      safeLocalStorageSet('npv_demo_products', JSON.stringify(updatedProducts));
    }

    logServerEvent({
      level: 'warn',
      category: 'catalog',
      action: 'STORE_COLLECTION_DELETED',
      message: `حذف کالکشن غرفه «${existing.nameFa}»`,
      actorId: user.uid,
      actorName: user.displayName,
      actorRole: user.role,
      targetId: id,
      targetType: 'store_collection',
    });
  };

  // ADD NEW PRODUCT
  const addProduct = async (productData: Omit<ProductItem, 'id' | 'createdAt'> & { sellerId?: string; sellerName?: string; sellerNameEn?: string }) => {
    const requestedSlug = (productData.categorySlug || productData.category || 'rug').toLowerCase().trim();
    const resolvedDef = resolveCategoryDef(requestedSlug, categories);
    const normalizedSlug = resolvedDef?.slug || requestedSlug;
    const normalizedBaseCategory = resolveBaseType(normalizedSlug, categories);

    if (user && user.role === 'seller') {
      if (!allowedProductCategories(user, categories).includes(normalizedSlug)) {
        throw new Error('دسترسی ثبت محصول در این دسته برای شما فعال نیست.');
      }
      if (user.isSuspended) {
        throw new Error('حساب کاربری فروشنده شما مسدود یا منقضی شده است. لطفا با مدیریت تماس بگیرید.');
      }
      if (user.membershipExpiresAt && user.membershipExpiresAt < Date.now()) {
        throw new Error('زمان عضویت ویژه شما به اتمام رسیده و حساب کاربری مسدود شده است.');
      }
      
      const currentUploadCount = rawProducts.filter(p => p.sellerId === user.uid).length;
      const allowedLimit = user.uploadLimit ?? 10;
      if (currentUploadCount >= allowedLimit) {
        throw new Error(`شما به سقف مجاز آپلود (${allowedLimit} محصول) رسیده‌اید. جهت افزایش سقف با مدیریت هماهنگ کنید.`);
      }
    }

    const sellerId = productData.sellerId || user?.uid || 'anonymous-seller';
    const sellerName = productData.sellerName || user?.displayName || 'فروشنده همکار';
    const sellerNameEn = productData.sellerNameEn || user?.displayNameEn || '';
    const trimmedTitleFa = (productData.titleFa || '').trim();
    const trimmedTitleEn = (productData.titleEn || '').trim();

    const dupAdd = findDuplicateProductInStore(rawProducts, sellerId, trimmedTitleFa, trimmedTitleEn);
    if (dupAdd) {
      throw new Error(
        dupAdd.field === 'titleFa'
          ? `محصولی با نام فارسی «${trimmedTitleFa}» قبلاً در این فروشگاه ثبت شده است. لطفاً نام دیگری انتخاب کنید.`
          : `محصولی با نام انگلیسی «${trimmedTitleEn}» قبلاً در این فروشگاه ثبت شده است. لطفاً نام دیگری انتخاب کنید.`
      );
    }
    
    const isApproved = productData.approved !== undefined 
      ? productData.approved 
      : (user?.role === 'admin' ? true : false);

    const finalImageUrl = productData.imageUrl;
    if (!finalImageUrl || finalImageUrl.startsWith('data:') || finalImageUrl.startsWith('blob:')) {
      throw new Error('ذخیره تصویر به صورت Base64 یا لینک موقت مجاز نیست. تصویر باید مستقیماً در فضای ذخیره‌سازی سرور آپلود شده باشد.');
    }

    const newProduct: ProductItem = {
      ...productData,
      titleFa: trimmedTitleFa,
      titleEn: trimmedTitleEn,
      category: normalizedBaseCategory,
      categorySlug: normalizedSlug,
      collectionId: productData.collectionId ?? null,
      imageUrl: finalImageUrl,
      id: 'prod-' + Math.random().toString(36).substr(2, 9),
      sellerId,
      sellerName,
      sellerNameEn,
      tags: [...new Set(productData.tags || [])],
      createdAt: Date.now(),
      approved: isApproved,
      hasNudity: productData.hasNudity || false,
      stockStatus: productData.stockStatus || 'in_stock',
      outOfStockAt: productData.outOfStockAt ?? null,
      renewalDeadlineAt: productData.renewalDeadlineAt ?? null,
      sizeVariants: Array.isArray(productData.sizeVariants) ? productData.sizeVariants : [],
    };

    if (localAuthMode) {
      const mapped = mapProductItemToDb(newProduct);
      for (const key of ['id', 'seller_id', 'seller_name', 'seller_name_en', 'created_at', 'approved']) delete mapped[key];
      const result = await localCatalogRequest('products', 'POST', { ...mapped, sellerId });
      Object.assign(newProduct, mapDbToProductItem(result.product));
    }
    const updatedProducts = [newProduct, ...rawProducts];
    setRawProducts(updatedProducts);
    if (!localAuthMode) {
      safeLocalStorageSet('npv_demo_products', JSON.stringify(updatedProducts));
    }
    logServerEvent({
      category: 'catalog',
      action: 'PRODUCT_CREATED',
      message: `ثبت محصول جدید «${newProduct.titleFa || newProduct.titleEn}» (${newProduct.categorySlug || newProduct.category})`,
      actorId: user?.uid || sellerId,
      actorName: user?.displayName || sellerName,
      actorRole: user?.role || 'seller',
      targetId: newProduct.id,
      targetType: 'product',
      metadata: { approved: isApproved, category: newProduct.category, categorySlug: newProduct.categorySlug, collectionId: newProduct.collectionId || null },
    });
  };

  // APPROVE PENDING OR REJECTED PRODUCT
  const approveProduct = async (productId: string) => {
    let synced: ProductItem | null = null;
    if (localAuthMode) {
      const res = await localCatalogRequest(`products/${encodeURIComponent(productId)}`, 'PUT', {
        approved: true,
        moderation_status: 'approved',
        rejection_reason: null,
      });
      if (res?.product) synced = mapDbToProductItem(res.product);
    }
    const targetProd = rawProducts.find(p => p.id === productId);
    const updated = rawProducts.map(p =>
      p.id === productId
        ? (synced || { ...p, approved: true, moderationStatus: 'approved' as const, rejectionReason: null })
        : p
    );
    setRawProducts(updated);
    if (!localAuthMode) {
      safeLocalStorageSet('npv_demo_products', JSON.stringify(updated));
    }
    logServerEvent({
      category: 'admin',
      action: 'PRODUCT_APPROVED',
      message: `تایید و انتشار محصول «${targetProd?.titleFa || productId}»`,
      actorId: user?.uid,
      actorName: user?.displayName,
      actorRole: user?.role,
      targetId: productId,
      targetType: 'product',
    });
  };

  // REJECT PRODUCT WITH REASON (Admin)
  const rejectProduct = async (productId: string, reason: string) => {
    const cleanReason = reason.trim();
    if (cleanReason.length < 4) {
      throw new Error('دلیل رد محصول باید حداقل ۴ کاراکتر باشد.');
    }
    let synced: ProductItem | null = null;
    if (localAuthMode) {
      const res = await localCatalogRequest(`products/${encodeURIComponent(productId)}/reject`, 'POST', {
        reason: cleanReason,
      });
      if (res?.product) synced = mapDbToProductItem(res.product);
    }
    const targetProd = rawProducts.find(p => p.id === productId);
    const updated = rawProducts.map(p =>
      p.id === productId
        ? (synced || {
            ...p,
            approved: false,
            moderationStatus: 'rejected' as const,
            rejectionReason: cleanReason,
          })
        : p
    );
    setRawProducts(updated);
    if (!localAuthMode) {
      safeLocalStorageSet('npv_demo_products', JSON.stringify(updated));
    }
    logServerEvent({
      level: 'warn',
      category: 'admin',
      action: 'PRODUCT_REJECTED',
      message: `رد محصول «${targetProd?.titleFa || productId}» با دلیل: ${cleanReason}`,
      actorId: user?.uid,
      actorName: user?.displayName,
      actorRole: user?.role,
      targetId: productId,
      targetType: 'product',
    });
  };

  // RESUBMIT REJECTED PRODUCT FOR REVIEW (Seller / Admin)
  const resubmitProduct = async (productId: string) => {
    let synced: ProductItem | null = null;
    if (localAuthMode) {
      const res = await localCatalogRequest(`products/${encodeURIComponent(productId)}/resubmit`, 'POST', {});
      if (res?.product) synced = mapDbToProductItem(res.product);
    }
    const targetProd = rawProducts.find(p => p.id === productId);
    const updated = rawProducts.map(p =>
      p.id === productId
        ? (synced || {
            ...p,
            approved: false,
            moderationStatus: 'pending' as const,
            rejectionReason: null,
          })
        : p
    );
    setRawProducts(updated);
    if (!localAuthMode) {
      safeLocalStorageSet('npv_demo_products', JSON.stringify(updated));
    }
    logServerEvent({
      category: 'catalog',
      action: 'PRODUCT_RESUBMITTED',
      message: `ارسال مجدد محصول «${targetProd?.titleFa || productId}» برای بررسی مجدد`,
      actorId: user?.uid,
      actorName: user?.displayName,
      actorRole: user?.role,
      targetId: productId,
      targetType: 'product',
    });
  };

  // DELETE/REJECT PRODUCT
  const deleteProduct = async (productId: string) => {
    if (localAuthMode) await localCatalogRequest(`products/${encodeURIComponent(productId)}`, 'DELETE');
    const productToDelete = rawProducts.find(p => p.id === productId || p.pId === productId);
    const targetImageUrl = productToDelete?.imageUrl;

    const updated = rawProducts.filter(p => p.id !== productId && p.pId !== productId);
    setRawProducts(updated);
    if (!localAuthMode) {
      safeLocalStorageSet('npv_demo_products', JSON.stringify(updated));
    }

    if (user && user.favorites && user.favorites.includes(productId)) {
      const updatedFavs = user.favorites.filter(id => id !== productId);
      setUser({ ...user, favorites: updatedFavs });
      if (localAuthMode) {
        const result = await localAuthRequest(`users/${encodeURIComponent(user.uid)}/profile`, { favorites: updatedFavs });
        setUser(mapDbToUserProfile(result.user));
      } else {
        safeLocalStorageSet('npv_user', JSON.stringify({ ...user, favorites: updatedFavs }));
      }
    }

    const currentGuestFavs = loadGuestFavorites();
    if (currentGuestFavs.includes(productId)) {
      const nextGuestFavs = saveGuestFavorites(currentGuestFavs.filter((id) => id !== productId));
      setGuestFavorites(nextGuestFavs);
    }

    // Attempt removing stored media asset from local server storage if URL exists
    if (targetImageUrl && !targetImageUrl.startsWith('data:') && targetImageUrl.length > 5) {
      try {
        await deleteImageFromStorage(targetImageUrl);
      } catch {
        // storage delete ignored
      }
    }

    logServerEvent({
      level: 'warn',
      category: 'catalog',
      action: 'PRODUCT_DELETED',
      message: `حذف محصول «${productToDelete?.titleFa || productId}»`,
      actorId: user?.uid,
      actorName: user?.displayName,
      actorRole: user?.role,
      targetId: productId,
      targetType: 'product',
    });
  };

  // UPDATE EXISTING PRODUCT
  const updateProduct = async (productId: string, updates: Partial<ProductItem>) => {
    let finalUpdates = { ...updates };
    const existingProduct = rawProducts.find(p => p.id === productId || p.pId === productId);
    if (finalUpdates.titleFa !== undefined) finalUpdates.titleFa = finalUpdates.titleFa.trim();
    if (finalUpdates.titleEn !== undefined) finalUpdates.titleEn = finalUpdates.titleEn.trim();
    if (existingProduct && (finalUpdates.titleFa !== undefined || finalUpdates.titleEn !== undefined)) {
      const nextFa = finalUpdates.titleFa ?? existingProduct.titleFa;
      const nextEn = finalUpdates.titleEn ?? existingProduct.titleEn;
      const dupUpdate = findDuplicateProductInStore(
        rawProducts,
        existingProduct.sellerId,
        nextFa,
        nextEn,
        existingProduct.id
      );
      if (dupUpdate) {
        throw new Error(
          dupUpdate.field === 'titleFa'
            ? `محصول دیگری با نام فارسی «${nextFa}» در این فروشگاه وجود دارد. لطفاً نام دیگری انتخاب کنید.`
            : `محصول دیگری با نام انگلیسی «${nextEn}» در این فروشگاه وجود دارد. لطفاً نام دیگری انتخاب کنید.`
        );
      }
    }
    if (updates.categorySlug !== undefined || updates.category !== undefined) {
      const nextSlug = (updates.categorySlug || updates.category || existingProduct?.categorySlug || existingProduct?.category || 'rug').toLowerCase().trim();
      const resolvedDef = resolveCategoryDef(nextSlug, categories);
      const effectiveSlug = resolvedDef?.slug || nextSlug;
      const existingEffectiveSlug = existingProduct?.categorySlug || existingProduct?.category;
      if (user?.role === 'seller' && effectiveSlug !== existingEffectiveSlug && !allowedProductCategories(user, categories).includes(effectiveSlug)) {
        throw new Error('دسترسی ثبت محصول در این دسته برای شما فعال نیست.');
      }
      finalUpdates.categorySlug = effectiveSlug;
      finalUpdates.category = resolveBaseType(effectiveSlug, categories);
    }

    if (
      user?.role === 'seller' &&
      existingProduct &&
      existingProduct.approved !== false &&
      finalUpdates.imageUrl !== undefined &&
      finalUpdates.imageUrl !== existingProduct.imageUrl
    ) {
      throw new Error('پس از تایید محصول توسط مدیرکل، تغییر تصویر محصول توسط فروشنده مجاز نیست.');
    }

    if (finalUpdates.imageUrl !== undefined && (!finalUpdates.imageUrl || finalUpdates.imageUrl.startsWith('data:') || finalUpdates.imageUrl.startsWith('blob:'))) {
      throw new Error('ذخیره تصویر به صورت Base64 یا لینک موقت مجاز نیست. بروزرسانی لغو شد.');
    }

    if (finalUpdates.price !== undefined && finalUpdates.price !== null) {
      const numericPrice = Number(finalUpdates.price);
      if (!Number.isSafeInteger(numericPrice) || numericPrice < 0) {
        throw new Error('مبلغ قیمت باید یک عدد صحیح غیرمنفی به تومان باشد.');
      }
      finalUpdates.price = numericPrice;
    }

    const touchedDiscount =
      Object.prototype.hasOwnProperty.call(updates, 'discountPercent') ||
      Object.prototype.hasOwnProperty.call(updates, 'discountStartsAt') ||
      Object.prototype.hasOwnProperty.call(updates, 'discountEndsAt');
    if (touchedDiscount) {
      const nextPct = updates.discountPercent !== undefined
        ? (updates.discountPercent && updates.discountPercent > 0 ? Math.min(99, Math.round(updates.discountPercent)) : null)
        : (existingProduct?.discountPercent ?? null);
      if (!nextPct) {
        finalUpdates.discountPercent = null;
        finalUpdates.discountStartsAt = null;
        finalUpdates.discountEndsAt = null;
        finalUpdates.discountUpdatedAt = null;
      } else {
        finalUpdates.discountPercent = nextPct;
        finalUpdates.discountStartsAt = updates.discountStartsAt !== undefined ? (updates.discountStartsAt ?? null) : (existingProduct?.discountStartsAt ?? null);
        finalUpdates.discountEndsAt = updates.discountEndsAt !== undefined ? (updates.discountEndsAt ?? null) : (existingProduct?.discountEndsAt ?? null);
        finalUpdates.discountUpdatedAt = updates.discountUpdatedAt ?? Date.now();
      }
    }

    // Stock lifecycle rules
    const prevStockStatus = getEffectiveStockStatus(existingProduct);
    if (updates.stockStatus !== undefined) {
      const nextStockStatus = getEffectiveStockStatus({ stockStatus: updates.stockStatus });
      finalUpdates.stockStatus = nextStockStatus;

      if (prevStockStatus !== 'in_stock' && nextStockStatus === 'in_stock') {
        const confirmedPrice = finalUpdates.price;
        if (
          confirmedPrice === undefined ||
          confirmedPrice === null ||
          !Number.isSafeInteger(Number(confirmedPrice)) ||
          Number(confirmedPrice) < 0
        ) {
          throw new Error(
            'برای بازگرداندن محصول ناموجود به حالت «موجود»، وارد کردن و تایید قیمت جدید معتبر الزامی است.'
          );
        }
        finalUpdates.outOfStockAt = null;
        finalUpdates.renewalDeadlineAt = null;
      } else if (nextStockStatus === 'out_of_stock_renewable') {
        const nowTs = Date.now();
        const oosTs = updates.outOfStockAt ?? existingProduct?.outOfStockAt ?? nowTs;
        finalUpdates.outOfStockAt = oosTs;
        finalUpdates.renewalDeadlineAt =
          updates.renewalDeadlineAt ?? nowTs + RENEWAL_WINDOW_MS;
      } else if (nextStockStatus === 'out_of_stock_permanent') {
        finalUpdates.outOfStockAt = updates.outOfStockAt ?? Date.now();
        finalUpdates.renewalDeadlineAt = null;
      } else {
        finalUpdates.outOfStockAt = null;
        finalUpdates.renewalDeadlineAt = null;
      }
    }

    let syncedProduct: ProductItem | null = null;
    if (localAuthMode) {
      const mapped = mapProductItemToDb(finalUpdates);
      for (const key of ['id', 'seller_id', 'seller_name', 'seller_name_en', 'created_at']) delete mapped[key];
      const result = await localCatalogRequest(`products/${encodeURIComponent(productId)}`, 'PUT', mapped);
      if (result?.product) {
        syncedProduct = mapDbToProductItem(result.product);
      }
    }

    // Clean up old image from local storage if image URL was changed
    if (
      existingProduct?.imageUrl &&
      finalUpdates.imageUrl &&
      existingProduct.imageUrl !== finalUpdates.imageUrl &&
      !existingProduct.imageUrl.startsWith('data:')
    ) {
      deleteImageFromStorage(existingProduct.imageUrl).catch(() => {});
    }

    const sellerResubmittedFallback =
      user?.role === 'seller' && existingProduct?.moderationStatus === 'rejected'
        ? { approved: false, moderationStatus: 'pending' as const, rejectionReason: null }
        : {};
    const updated = rawProducts.map(p =>
      p.pId === productId || p.id === productId
        ? (syncedProduct || { ...p, ...finalUpdates, ...sellerResubmittedFallback })
        : p
    );
    setRawProducts(updated);
    if (!localAuthMode) {
      safeLocalStorageSet('npv_demo_products', JSON.stringify(updated));
    }

    const isStockChange = updates.stockStatus !== undefined;
    const isPriceOnlyChange = !isStockChange && Object.keys(updates).length === 1 && updates.price !== undefined;

    logServerEvent({
      category: 'catalog',
      action: isStockChange
        ? 'PRODUCT_STOCK_UPDATED'
        : isPriceOnlyChange
        ? 'PRODUCT_PRICE_UPDATED'
        : 'PRODUCT_UPDATED',
      message: isStockChange
        ? `تغییر وضعیت موجودی محصول «${finalUpdates.titleFa || existingProduct?.titleFa || productId}» به ${finalUpdates.stockStatus}`
        : isPriceOnlyChange
        ? `ویرایش سریع قیمت محصول «${existingProduct?.titleFa || productId}» به ${finalUpdates.price ?? 'استعلامی'}`
        : `ویرایش مشخصات محصول «${finalUpdates.titleFa || existingProduct?.titleFa || productId}»`,
      actorId: user?.uid,
      actorName: user?.displayName,
      actorRole: user?.role,
      targetId: productId,
      targetType: 'product',
      metadata: {
        updatedFields: Object.keys(finalUpdates),
        ...(isStockChange ? { stockStatus: finalUpdates.stockStatus, renewalDeadlineAt: finalUpdates.renewalDeadlineAt } : {}),
        ...(finalUpdates.price !== undefined ? { price: finalUpdates.price } : {}),
      },
    });
  };

  // DYNAMIC HERO SLIDES CRUD (Admin only)
  const createHeroSlide = async (
    input: Omit<HeroSlide, 'id' | 'createdAt'> & { id?: string }
  ): Promise<HeroSlide> => {
    if (user?.role !== 'admin') {
      throw new Error('فقط مدیر کل مجاز به مدیریت بنرها و اسلایدرها است.');
    }
    if (!input.title.trim()) {
      throw new Error('عنوان اسلاید الزامی است.');
    }
    if (!input.imageUrl || input.imageUrl.startsWith('data:') || input.imageUrl.startsWith('blob:')) {
      throw new Error('تصویر بنر باید در فضای ذخیره‌سازی یا از پیش‌فرض معتبر ذخیره شود (بدون Base64).');
    }

    const nextSlide: HeroSlide = {
      id: input.id || `slide-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      label: input.label?.trim() || '',
      title: input.title.trim(),
      description: input.description?.trim() || '',
      actionLabel: input.actionLabel?.trim() || 'مشاهده',
      actionEnabled: input.actionEnabled !== false,
      targetType: input.targetType || 'category',
      targetValue: input.targetValue?.trim() || 'categories',
      imageUrl: input.imageUrl.trim(),
      overlayEnabled: input.overlayEnabled !== false,
      overlayColor: input.overlayColor?.trim() || '#14271e',
      sortOrder: Number.isFinite(input.sortOrder) ? Number(input.sortOrder) : heroSlides.length + 1,
      isActive: input.isActive !== false,
      createdAt: Date.now(),
    };

    if (localAuthMode) {
      const response = await fetch(`/api/local-hero/${encodeURIComponent(nextSlide.id)}`, { method: 'PUT', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(mapHeroSlideToDb(nextSlide)) });
      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData?.error || 'ذخیره اسلاید ناموفق بود.');
      }
    }

    const updated = [...heroSlides, nextSlide].sort((a, b) => a.sortOrder - b.sortOrder);
    setHeroSlides(updated);
    if (!localAuthMode) {
      safeLocalStorageSet('npv_demo_hero_slides', JSON.stringify(updated));
    }

    logServerEvent({
      category: 'admin',
      action: 'HERO_SLIDE_CREATED',
      message: `ایجاد اسلاید جدید «${nextSlide.title}»`,
      actorId: user.uid,
      actorName: user.displayName,
      actorRole: user.role,
      targetId: nextSlide.id,
      targetType: 'hero_slide',
    });
    return nextSlide;
  };

  const updateHeroSlide = async (id: string, updates: Partial<HeroSlide>): Promise<void> => {
    if (user?.role !== 'admin') {
      throw new Error('فقط مدیر کل مجاز به ویرایش اسلایدرها است.');
    }
    const existing = heroSlides.find(s => s.id === id);
    if (!existing) throw new Error('اسلاید مورد نظر یافت نشد.');

    if (updates.imageUrl !== undefined && (!updates.imageUrl || updates.imageUrl.startsWith('data:') || updates.imageUrl.startsWith('blob:'))) {
      throw new Error('ذخیره تصویر بنر به صورت Base64 یا لینک موقت مجاز نیست.');
    }

    const mergedSlide: HeroSlide = {
      ...existing,
      ...updates,
      label: updates.label !== undefined ? updates.label.trim() : existing.label,
      title: updates.title !== undefined ? updates.title.trim() : existing.title,
      description: updates.description !== undefined ? updates.description.trim() : existing.description,
      actionLabel: updates.actionLabel !== undefined ? updates.actionLabel.trim() : existing.actionLabel,
      targetValue: updates.targetValue !== undefined ? updates.targetValue.trim() : existing.targetValue,
    };

    if (localAuthMode) {
      const response = await fetch(`/api/local-hero/${encodeURIComponent(id)}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(mapHeroSlideToDb(mergedSlide)) });
      if (!response.ok) throw new Error('ویرایش اسلاید ناموفق بود.');
    }

    const updated = heroSlides
      .map(s => (s.id === id ? mergedSlide : s))
      .sort((a, b) => a.sortOrder - b.sortOrder);
    setHeroSlides(updated);
    if (!localAuthMode) {
      safeLocalStorageSet('npv_demo_hero_slides', JSON.stringify(updated));
    }

    logServerEvent({
      category: 'admin',
      action: 'HERO_SLIDE_UPDATED',
      message: `ویرایش اسلاید «${mergedSlide.title}»`,
      actorId: user.uid,
      actorName: user.displayName,
      actorRole: user.role,
      targetId: id,
      targetType: 'hero_slide',
      metadata: { updatedFields: Object.keys(updates) },
    });
  };

  const deleteHeroSlide = async (id: string): Promise<void> => {
    if (user?.role !== 'admin') {
      throw new Error('فقط مدیر کل مجاز به حذف اسلایدرها است.');
    }
    const existing = heroSlides.find(s => s.id === id);
    if (!existing) return;

    if (localAuthMode) {
      const response = await fetch(`/api/local-hero/${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (!response.ok) throw new Error('حذف اسلاید ناموفق بود.');
    }

    if (existing.imageUrl && (existing.imageUrl.startsWith('http') || (localAuthMode && existing.imageUrl.startsWith('/media/')))) {
      deleteImageFromStorage(existing.imageUrl).catch(() => {});
    }

    const updated = heroSlides.filter(s => s.id !== id);
    setHeroSlides(updated);
    if (!localAuthMode) {
      safeLocalStorageSet('npv_demo_hero_slides', JSON.stringify(updated));
    }

    logServerEvent({
      level: 'warn',
      category: 'admin',
      action: 'HERO_SLIDE_DELETED',
      message: `حذف اسلاید «${existing.title}»`,
      actorId: user.uid,
      actorName: user.displayName,
      actorRole: user.role,
      targetId: id,
      targetType: 'hero_slide',
    });
  };

  const updateSiteSettings = async (updates: Partial<SiteCmsSettings>): Promise<SiteCmsSettings> => {
    if (user?.role !== 'admin') {
      throw new Error('فقط مدیر کل اجازه ویرایش تنظیمات عمومی و صفحات سایت را دارد.');
    }
    const merged = mergeSiteCmsSettings({
      ...siteSettings,
      ...updates,
      updatedAt: Date.now(),
    });
    if (merged.logoUrl && (merged.logoUrl.startsWith('data:') || merged.logoUrl.startsWith('blob:'))) {
      throw new Error('لوگوی سایت باید از طریق آپلود فایل سرور ذخیره شود.');
    }

    let saved = merged;
    if (localAuthMode) {
      const response = await fetch('/api/site-settings', {
        method: 'PUT',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(merged),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(result?.error || 'ذخیره تنظیمات سایت ناموفق بود.');
      }
      if (result?.settings) {
        saved = mergeSiteCmsSettings(result.settings);
      }
    } else {
      safeLocalStorageSet('npv_demo_site_settings', JSON.stringify(saved));
    }

    setSiteSettings(saved);
    logServerEvent({
      category: 'admin',
      action: 'SITE_SETTINGS_UPDATED',
      message: 'تنظیمات عمومی، لوگو و صفحات سایت به‌روزرسانی شد',
      actorId: user.uid,
      actorName: user.displayName,
      actorRole: user.role,
      targetId: 'default',
      targetType: 'site_settings',
    });
    return saved;
  };

  // TRACK USER INTERESTS
  const trackInteraction = async (productId: string, action: 'click' | 'favorite' | 'simulate') => {
    const targetProduct = products.find(p => p.id === productId);
    if (!targetProduct) return;

    const interaction: UserInteraction = {
      id: 'int-' + Math.random().toString(36).substr(2, 9),
      userId: user?.uid || null,
      productId,
      productTitle: targetProduct.titleFa,
      category: targetProduct.category,
      tags: targetProduct.tags,
      action,
      timestamp: Date.now()
    };

    const updatedInteractions = [interaction, ...interactions];
    setInteractions(updatedInteractions);
    if (!localAuthMode) {
      void secureSetItem('npv_demo_interactions', updatedInteractions, 'persistent');
    }

    if (localAuthMode) {
      await fetch('/api/local-interactions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ productId, action }) }).catch(() => {});
    }
  };

  // AI RECOMMENDATION ENGINE
  const getRecommendations = useCallback(() => {
    if (products.length === 0) return [];

    const tagWeights: { [tag: string]: number } = {};
    const categoryWeights: { [cat: string]: number } = {};

    const userInteractions = interactions.filter(i => !user || i.userId === user.uid);

    userInteractions.forEach(inter => {
      let weight = 1;
      if (inter.action === 'favorite') weight = 5;
      if (inter.action === 'simulate') weight = 3;
      if (inter.action === 'click') weight = 1.5;

      inter.tags.forEach(tag => {
        tagWeights[tag] = (tagWeights[tag] || 0) + weight;
      });

      categoryWeights[inter.category] = (categoryWeights[inter.category] || 0) + weight * 2;
    });

    if (user && user.favorites.length > 0) {
      user.favorites.forEach(favId => {
        const favProd = productByIdMap.get(favId);
        if (favProd) {
          favProd.tags.forEach(tag => {
            tagWeights[tag] = (tagWeights[tag] || 0) + 10;
          });
          categoryWeights[favProd.category] = (categoryWeights[favProd.category] || 0) + 15;
        }
      });
    }

    const userFavSet = user ? new Set(user.favorites) : null;
    const nowTs = Date.now();
    const scoredProducts = products.map(product => {
      let score = 0;

      product.tags.forEach(tag => {
        if (tagWeights[tag]) {
          score += tagWeights[tag];
        }
      });

      if (categoryWeights[product.category]) {
        score += categoryWeights[product.category];
      }

      const ageInDays = (nowTs - product.createdAt) / (1000 * 60 * 60 * 24);
      const recencyBonus = Math.max(0, 10 - ageInDays) * 0.5;
      score += recencyBonus;

      if (userFavSet?.has(product.id)) {
        score -= 20;
      }

      return { product, score };
    });

    return scoredProducts
      .sort((a, b) => b.score - a.score)
      .map(item => item.product)
      .slice(0, 6);
  }, [products, productByIdMap, interactions, user]);

  // Keep referentially permanent wrappers for async handlers so slice context memos never re-render consumers unnecessarily
  const actionsImplRef = useRef({
    checkServerConnection,
    createCategory,
    updateCategory,
    deleteCategory,
    createStoreCollection,
    updateStoreCollection,
    deleteStoreCollection,
    createHeroSlide,
    updateHeroSlide,
    deleteHeroSlide,
    updateSiteSettings,
    clearBrandFilter,
    selectBrand,
    updateSellerProfile,
    signIn,
    signUp,
    verifyEmailActivation,
    resendEmailActivation,
    requestMobileOtp,
    verifyMobileOtp,
    requestEmailVerification,
    verifyEmailVerification,
    requestEmailChange,
    verifyEmailChange,
    requestPasswordChangeCode,
    verifyPasswordChangeCode,
    requestPasswordRecovery,
    verifyPasswordRecovery,
    signOut,
    openAuthModal,
    closeAuthModal,
    toggleFavorite,
    addProduct,
    approveProduct,
    rejectProduct,
    resubmitProduct,
    deleteProduct,
    updateProduct,
    trackInteraction,
    getRecommendations,
    fetchUsers,
    updateUserRole,
    updateUserProfileAdmin,
    loadInteractions,
    refreshProducts,
    refreshMagazineArticles,
    addMagazineArticle,
    deleteMagazineArticle,
    generateAiArticle,
  });

  actionsImplRef.current = {
    checkServerConnection,
    createCategory,
    updateCategory,
    deleteCategory,
    createStoreCollection,
    updateStoreCollection,
    deleteStoreCollection,
    createHeroSlide,
    updateHeroSlide,
    deleteHeroSlide,
    updateSiteSettings,
    clearBrandFilter,
    selectBrand,
    updateSellerProfile,
    signIn,
    signUp,
    verifyEmailActivation,
    resendEmailActivation,
    requestMobileOtp,
    verifyMobileOtp,
    requestEmailVerification,
    verifyEmailVerification,
    requestEmailChange,
    verifyEmailChange,
    requestPasswordChangeCode,
    verifyPasswordChangeCode,
    requestPasswordRecovery,
    verifyPasswordRecovery,
    signOut,
    openAuthModal,
    closeAuthModal,
    toggleFavorite,
    addProduct,
    approveProduct,
    rejectProduct,
    resubmitProduct,
    deleteProduct,
    updateProduct,
    trackInteraction,
    getRecommendations,
    fetchUsers,
    updateUserRole,
    updateUserProfileAdmin,
    loadInteractions,
    refreshProducts,
    refreshMagazineArticles,
    addMagazineArticle,
    deleteMagazineArticle,
    generateAiArticle,
  };

  const stableActions = useMemo(() => ({
    checkServerConnection: () => actionsImplRef.current.checkServerConnection(),
    createCategory: (...args: Parameters<AuthContextType['createCategory']>) => actionsImplRef.current.createCategory(...args),
    updateCategory: (...args: Parameters<AuthContextType['updateCategory']>) => actionsImplRef.current.updateCategory(...args),
    deleteCategory: (...args: Parameters<AuthContextType['deleteCategory']>) => actionsImplRef.current.deleteCategory(...args),
    createStoreCollection: (...args: Parameters<AuthContextType['createStoreCollection']>) => actionsImplRef.current.createStoreCollection(...args),
    updateStoreCollection: (...args: Parameters<AuthContextType['updateStoreCollection']>) => actionsImplRef.current.updateStoreCollection(...args),
    deleteStoreCollection: (...args: Parameters<AuthContextType['deleteStoreCollection']>) => actionsImplRef.current.deleteStoreCollection(...args),
    createHeroSlide: (...args: Parameters<AuthContextType['createHeroSlide']>) => actionsImplRef.current.createHeroSlide(...args),
    updateHeroSlide: (...args: Parameters<AuthContextType['updateHeroSlide']>) => actionsImplRef.current.updateHeroSlide(...args),
    deleteHeroSlide: (...args: Parameters<AuthContextType['deleteHeroSlide']>) => actionsImplRef.current.deleteHeroSlide(...args),
    updateSiteSettings: (...args: Parameters<AuthContextType['updateSiteSettings']>) => actionsImplRef.current.updateSiteSettings(...args),
    clearBrandFilter: () => actionsImplRef.current.clearBrandFilter(),
    selectBrand: (...args: Parameters<AuthContextType['selectBrand']>) => actionsImplRef.current.selectBrand(...args),
    updateSellerProfile: (...args: Parameters<AuthContextType['updateSellerProfile']>) => actionsImplRef.current.updateSellerProfile(...args),
    signIn: (...args: Parameters<AuthContextType['signIn']>) => actionsImplRef.current.signIn(...args),
    signUp: (...args: Parameters<AuthContextType['signUp']>) => actionsImplRef.current.signUp(...args),
    verifyEmailActivation: (...args: Parameters<AuthContextType['verifyEmailActivation']>) => actionsImplRef.current.verifyEmailActivation(...args),
    resendEmailActivation: (...args: Parameters<AuthContextType['resendEmailActivation']>) => actionsImplRef.current.resendEmailActivation(...args),
    requestMobileOtp: (...args: Parameters<AuthContextType['requestMobileOtp']>) => actionsImplRef.current.requestMobileOtp(...args),
    verifyMobileOtp: (...args: Parameters<AuthContextType['verifyMobileOtp']>) => actionsImplRef.current.verifyMobileOtp(...args),
    requestEmailVerification: () => actionsImplRef.current.requestEmailVerification(),
    verifyEmailVerification: (...args: Parameters<AuthContextType['verifyEmailVerification']>) => actionsImplRef.current.verifyEmailVerification(...args),
    requestEmailChange: (...args: Parameters<AuthContextType['requestEmailChange']>) => actionsImplRef.current.requestEmailChange(...args),
    verifyEmailChange: (...args: Parameters<AuthContextType['verifyEmailChange']>) => actionsImplRef.current.verifyEmailChange(...args),
    requestPasswordChangeCode: (...args: Parameters<AuthContextType['requestPasswordChangeCode']>) => actionsImplRef.current.requestPasswordChangeCode(...args),
    verifyPasswordChangeCode: (...args: Parameters<AuthContextType['verifyPasswordChangeCode']>) => actionsImplRef.current.verifyPasswordChangeCode(...args),
    requestPasswordRecovery: (...args: Parameters<AuthContextType['requestPasswordRecovery']>) => actionsImplRef.current.requestPasswordRecovery(...args),
    verifyPasswordRecovery: (...args: Parameters<AuthContextType['verifyPasswordRecovery']>) => actionsImplRef.current.verifyPasswordRecovery(...args),
    signOut: () => actionsImplRef.current.signOut(),
    openAuthModal: (...args: Parameters<AuthContextType['openAuthModal']>) => actionsImplRef.current.openAuthModal(...args),
    closeAuthModal: () => actionsImplRef.current.closeAuthModal(),
    toggleFavorite: (...args: Parameters<AuthContextType['toggleFavorite']>) => actionsImplRef.current.toggleFavorite(...args),
    addProduct: (...args: Parameters<AuthContextType['addProduct']>) => actionsImplRef.current.addProduct(...args),
    approveProduct: (...args: Parameters<AuthContextType['approveProduct']>) => actionsImplRef.current.approveProduct(...args),
    rejectProduct: (...args: Parameters<AuthContextType['rejectProduct']>) => actionsImplRef.current.rejectProduct(...args),
    resubmitProduct: (...args: Parameters<AuthContextType['resubmitProduct']>) => actionsImplRef.current.resubmitProduct(...args),
    deleteProduct: (...args: Parameters<AuthContextType['deleteProduct']>) => actionsImplRef.current.deleteProduct(...args),
    updateProduct: (...args: Parameters<AuthContextType['updateProduct']>) => actionsImplRef.current.updateProduct(...args),
    trackInteraction: (...args: Parameters<AuthContextType['trackInteraction']>) => actionsImplRef.current.trackInteraction(...args),
    getRecommendations: () => actionsImplRef.current.getRecommendations(),
    fetchUsers: () => actionsImplRef.current.fetchUsers(),
    updateUserRole: (...args: Parameters<AuthContextType['updateUserRole']>) => actionsImplRef.current.updateUserRole(...args),
    updateUserProfileAdmin: (...args: Parameters<AuthContextType['updateUserProfileAdmin']>) => actionsImplRef.current.updateUserProfileAdmin(...args),
    loadInteractions: (...args: Parameters<AuthContextType['loadInteractions']>) => actionsImplRef.current.loadInteractions(...args),
    refreshProducts: () => actionsImplRef.current.refreshProducts(),
    refreshMagazineArticles: () => actionsImplRef.current.refreshMagazineArticles(),
    addMagazineArticle: (...args: Parameters<AuthContextType['addMagazineArticle']>) => actionsImplRef.current.addMagazineArticle(...args),
    deleteMagazineArticle: (...args: Parameters<AuthContextType['deleteMagazineArticle']>) => actionsImplRef.current.deleteMagazineArticle(...args),
    generateAiArticle: (...args: Parameters<AuthContextType['generateAiArticle']>) => actionsImplRef.current.generateAiArticle(...args),
  }), []);

  const serverStatusValue = useMemo<ServerStatusContextType>(() => ({
    serverStatus,
    serverLatency,
    checkServerConnection: stableActions.checkServerConnection,
  }), [serverStatus, serverLatency, stableActions]);

  const authModalValue = useMemo<AuthModalContextType>(() => ({
    isAuthModalOpen,
    authModalNotice,
    openAuthModal: stableActions.openAuthModal,
    closeAuthModal: stableActions.closeAuthModal,
  }), [isAuthModalOpen, authModalNotice, stableActions]);

  const authSessionValue = useMemo<AuthSessionContextType>(() => ({
    user,
    loading,
    isPreviewMode,
    hasPassword,
    adminEmailLocked,
    favorites,
    favoriteIdSet,
    toggleFavorite: stableActions.toggleFavorite,
    updateSellerProfile: stableActions.updateSellerProfile,
    signIn: stableActions.signIn,
    signUp: stableActions.signUp,
    verifyEmailActivation: stableActions.verifyEmailActivation,
    resendEmailActivation: stableActions.resendEmailActivation,
    requestMobileOtp: stableActions.requestMobileOtp,
    verifyMobileOtp: stableActions.verifyMobileOtp,
    requestEmailVerification: stableActions.requestEmailVerification,
    verifyEmailVerification: stableActions.verifyEmailVerification,
    requestEmailChange: stableActions.requestEmailChange,
    verifyEmailChange: stableActions.verifyEmailChange,
    requestPasswordChangeCode: stableActions.requestPasswordChangeCode,
    verifyPasswordChangeCode: stableActions.verifyPasswordChangeCode,
    requestPasswordRecovery: stableActions.requestPasswordRecovery,
    verifyPasswordRecovery: stableActions.verifyPasswordRecovery,
    signOut: stableActions.signOut,
  }), [user, loading, isPreviewMode, hasPassword, adminEmailLocked, favorites, favoriteIdSet, stableActions]);

  const catalogValue = useMemo<CatalogContextType>(() => ({
    products,
    allProducts: rawProducts,
    productByIdMap,
    sellerByUidMap,
    suspendedSellerIdsSet,
    categories,
    activeCategories,
    createCategory: stableActions.createCategory,
    updateCategory: stableActions.updateCategory,
    deleteCategory: stableActions.deleteCategory,
    storeCollections,
    createStoreCollection: stableActions.createStoreCollection,
    updateStoreCollection: stableActions.updateStoreCollection,
    deleteStoreCollection: stableActions.deleteStoreCollection,
    heroSlides,
    activeHeroSlides,
    createHeroSlide: stableActions.createHeroSlide,
    updateHeroSlide: stableActions.updateHeroSlide,
    deleteHeroSlide: stableActions.deleteHeroSlide,
    siteSettings,
    updateSiteSettings: stableActions.updateSiteSettings,
    brandFilter,
    clearBrandFilter: stableActions.clearBrandFilter,
    selectBrand: stableActions.selectBrand,
    allUserProfiles,
    addProduct: stableActions.addProduct,
    approveProduct: stableActions.approveProduct,
    rejectProduct: stableActions.rejectProduct,
    resubmitProduct: stableActions.resubmitProduct,
    deleteProduct: stableActions.deleteProduct,
    updateProduct: stableActions.updateProduct,
    refreshProducts: stableActions.refreshProducts,
    fetchUsers: stableActions.fetchUsers,
    updateUserRole: stableActions.updateUserRole,
    updateUserProfileAdmin: stableActions.updateUserProfileAdmin,
  }), [
    products,
    rawProducts,
    productByIdMap,
    sellerByUidMap,
    suspendedSellerIdsSet,
    categories,
    activeCategories,
    storeCollections,
    heroSlides,
    activeHeroSlides,
    siteSettings,
    brandFilter,
    allUserProfiles,
    stableActions,
  ]);

  const engagementValue = useMemo<EngagementContextType>(() => ({
    interactions,
    trackInteraction: stableActions.trackInteraction,
    getRecommendations: stableActions.getRecommendations,
    loadInteractions: stableActions.loadInteractions,
    magazineArticles,
    refreshMagazineArticles: stableActions.refreshMagazineArticles,
    addMagazineArticle: stableActions.addMagazineArticle,
    deleteMagazineArticle: stableActions.deleteMagazineArticle,
    generateAiArticle: stableActions.generateAiArticle,
  }), [interactions, magazineArticles, stableActions]);

  const combinedAuthValue = useMemo<AuthContextType>(() => ({
    ...authSessionValue,
    ...authModalValue,
    ...serverStatusValue,
    ...catalogValue,
    ...engagementValue,
  }), [authSessionValue, authModalValue, serverStatusValue, catalogValue, engagementValue]);

  return (
    <ServerStatusContext.Provider value={serverStatusValue}>
      <AuthModalContext.Provider value={authModalValue}>
        <AuthSessionContext.Provider value={authSessionValue}>
          <CatalogContext.Provider value={catalogValue}>
            <EngagementContext.Provider value={engagementValue}>
              <AuthContext.Provider value={combinedAuthValue}>
                {children}
              </AuthContext.Provider>
            </EngagementContext.Provider>
          </CatalogContext.Provider>
        </AuthSessionContext.Provider>
      </AuthModalContext.Provider>
    </ServerStatusContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export const useOptionalAuth = () => {
  return useContext(AuthContext);
};

export const useAuthSession = () => {
  const context = useContext(AuthSessionContext);
  if (context === undefined) {
    throw new Error('useAuthSession must be used within an AuthProvider');
  }
  return context;
};

export const useAuthModal = () => {
  const context = useContext(AuthModalContext);
  if (context === undefined) {
    throw new Error('useAuthModal must be used within an AuthProvider');
  }
  return context;
};

export const useServerStatus = () => {
  const context = useContext(ServerStatusContext);
  if (context === undefined) {
    throw new Error('useServerStatus must be used within an AuthProvider');
  }
  return context;
};

export const useCatalog = () => {
  const context = useContext(CatalogContext);
  if (context === undefined) {
    throw new Error('useCatalog must be used within an AuthProvider');
  }
  return context;
};

export const useEngagement = () => {
  const context = useContext(EngagementContext);
  if (context === undefined) {
    throw new Error('useEngagement must be used within an AuthProvider');
  }
  return context;
};

