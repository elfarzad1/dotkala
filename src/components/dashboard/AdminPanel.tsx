import React, { useState, useRef, useEffect } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import {
  ALL_CATEGORY_FILTERS,
  BASE_TYPE_LABELS,
  CORE_BASE_TYPES,
  DEFAULT_CATEGORY_FILTERS,
  allowedProductCategories,
  getBaseTypeDefaultUnit,
  getEffectiveProductCategorySlug,
  resolveBaseType,
  resolveCategoryDef,
  resolveProductOrderingRules,
} from '../../utils/productCategories';
import { getMaterialsForCategory, getPredefinedTags } from '../../utils/hashtagHelper';
import {
  BaseProductType,
  CategoryDefinition,
  CategoryFilterKey,
  CategoryHashtagOption,
  CategoryMaterialOption,
  ProductType,
  ProductItem,
  ProductSizeVariant,
  UserInteraction,
  UserRole,
  UserProfile,
  HeroSlide,
  HeroSlideTargetType,
} from '../../types/database';
import { uploadImageToStorage, uploadImageWithDetails } from '../../utils/storageUploader';
import {
  HERO_PRESET_IMAGES,
  resolveHeroSlideImage,
  buildHeroGradientOverlay,
} from '../../utils/heroSlides';
import {
  RENEWAL_WINDOW_MS,
  getEffectiveStockStatus,
  getRenewalRemainingDays,
  isRenewableExpired,
} from '../../utils/productVisibility';
import {
  getDiscountScheduleState,
  normalizeDiscountPercent,
  resolveEffectiveDiscount,
} from '../../utils/discount';
import { fetchServerLogs, clearServerLogs, ServerLogEntry } from '../../utils/serverLogger';
import ConfirmDeleteModal from './ConfirmDeleteModal';
import EditProductModal from './EditProductModal';
import AdminSeoPanel from './AdminSeoPanel';
import ContactMessagesPanel from '../ContactMessagesPanel';
import ReviewManagementPanel from '../ReviewManagementPanel';
import { showAppToast, requestAppConfirm } from '../common/Toast';
import { useContactMessages } from '../../contexts/ContactMessagesContext';

import { LocalOrdersPanel } from './LocalOrdersPanel';
import CouponManagementPanel from './CouponManagementPanel';
import QuestionsManagementPanel from './QuestionsManagementPanel';
import { secureGetItem } from '../../utils/secureStorage';
import { localAuthMode } from '../../lib/localAuth';
import type { ProductQuestion } from '../../types/database';
import {
  TrendingUp,
  Search,
  Settings,
  Sliders,
  Layers,
  Shield,
  Upload,
  HardDrive,
  Check,
  CheckCircle2,
  Copy,
  Image as ImageIcon,
  Eye,
  UserCheck,
  User,
  Users,
  Phone,
  MapPin,
  ShoppingBag,
  Send,
  Unlock,
  Ban,
  Clock,
  ChevronUp,
  ChevronDown,
  Edit,
  Trash2,
  AlertTriangle,
  RefreshCw,
  Terminal,
  MessageSquare,
  Store,
  Mail,
  FolderKanban,
  Plus,
  X,
  Package,
  Sparkles,
  Download,
  FileArchive,
  Database,
  BarChart3,
  FileSpreadsheet,
  Percent,
  Globe,
  TicketPercent,
  HelpCircle,
} from 'lucide-react';

export type AdminManagementSection = 'operations' | 'catalog';

interface AdminPanelProps {
  isFa: boolean;
  products: ProductItem[];
  interactions: UserInteraction[];
  onLaunch: (category: ProductType, presetId: string) => void;
  onOpenProduct?: (product: ProductItem) => void;
  fetchUsers?: () => Promise<UserProfile[]>;
  updateUserRole?: (targetUid: string, newRole: UserRole) => Promise<void>;
  updateUserProfileAdmin?: (targetUid: string, updates: Partial<UserProfile>) => Promise<void>;
  section?: AdminManagementSection;
  onSectionChange?: (section: AdminManagementSection) => void;
}

export default function AdminPanel({
  isFa,
  products,
  interactions,
  onLaunch,
  onOpenProduct,
  fetchUsers,
  updateUserRole,
  updateUserProfileAdmin,
  section,
  onSectionChange,
}: AdminPanelProps) {
  const {
    user: currentAdmin,
    categories,
    createCategory,
    updateCategory,
    deleteCategory,
    storeCollections,
    heroSlides,
    createHeroSlide,
    updateHeroSlide,
    deleteHeroSlide,
    approveProduct,
    rejectProduct,
    deleteProduct,
    addProduct,
    updateProduct,
    loadInteractions,
    generateAiArticle,
  } = useAuth();
  const { unreadCount, unreadAdminChatCount, sendAdminDirectMessage } = useContactMessages();

  const [internalSection, setInternalSection] = useState<AdminManagementSection>('operations');
  const activeSection = section ?? internalSection;
  const setActiveSection = (next: AdminManagementSection) => {
    setInternalSection(next);
    onSectionChange?.(next);
  };

  // Sub-tabs per section
  const [opsSubTab, setOpsSubTab] = useState<
    'users' | 'sellers' | 'customers' | 'messages' | 'reviews' | 'orders' | 'coupons' | 'questions'
  >('sellers');
  const [pendingQuestionsCount, setPendingQuestionsCount] = useState(0);
  const [selectedAdminChatThreadId, setSelectedAdminChatThreadId] = useState<string | null>(null);
  const [catalogSubTab, setCatalogSubTab] = useState<
    'oversight' | 'analytics' | 'moderation' | 'catalog' | 'stock' | 'categories' | 'banners' | 'upload' | 'seo' | 'maintenance' | 'logs'
  >('moderation');
  const [oversightStoreQuery, setOversightStoreQuery] = useState('');

  // Server Audit Logs state
  const [serverLogs, setServerLogs] = useState<ServerLogEntry[]>([]);
  const [logsTotal, setLogsTotal] = useState(0);
  const [logsLoading, setLogsLoading] = useState(false);
  const [logCategoryFilter, setLogCategoryFilter] = useState<string>('all');
  const [logLevelFilter, setLogLevelFilter] = useState<string>('all');
  const [logSearchQuery, setLogSearchQuery] = useState('');
  const [readinessData, setReadinessData] = useState<any | null>(null);
  const [readinessLoading, setReadinessLoading] = useState(false);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [usersList, setUsersList] = useState<UserProfile[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);

  // Seller editing & menu customization states
  const [companySearchQuery, setCompanySearchQuery] = useState('');
  const [expandedSellerUid, setExpandedSellerUid] = useState<string | null>(null);
  const [sellerNameDrafts, setSellerNameDrafts] = useState<
    Record<string, { displayName: string; displayNameEn: string }>
  >({});
  const [savingSellerNameUid, setSavingSellerNameUid] = useState<string | null>(null);
  const [sellerCategoryAccess, setSellerCategoryAccess] = useState<Record<string, ProductType[]>>({});
  const [savingMenuUid, setSavingMenuUid] = useState<string | null>(null);

  // Catalog & moderation states
  const [adminEditingProduct, setAdminEditingProduct] = useState<ProductItem | null>(null);
  const [adminDeletingProductConfirm, setAdminDeletingProductConfirm] = useState<ProductItem | null>(null);
  const [isAdminDeletingProduct, setIsAdminDeletingProduct] = useState(false);
  const [moderationQueueView, setModerationQueueView] = useState<'pending' | 'rejected'>('pending');
  const [rejectTargetProduct, setRejectTargetProduct] = useState<ProductItem | null>(null);
  const [rejectReasonDraft, setRejectReasonDraft] = useState('');
  const [rejectSaving, setRejectSaving] = useState(false);

  // Visitor analytics states
  const [visitorDays, setVisitorDays] = useState<1 | 7 | 30 | 90>(7);
  const [visitorAnalytics, setVisitorAnalytics] = useState<any | null>(null);
  const [visitorLoading, setVisitorLoading] = useState(false);
  const [visitorError, setVisitorError] = useState<string | null>(null);
  const [visitorPageFilter, setVisitorPageFilter] = useState<string>('all');

  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState<'all' | 'visitor' | 'seller' | 'suspended'>('all');
  const [roleUpdatingUid, setRoleUpdatingUid] = useState<string | null>(null);
  const [customerSearch, setCustomerSearch] = useState('');
  const [customerStatusFilter, setCustomerStatusFilter] = useState<'all' | 'active' | 'banned'>('all');
  const [ordersByUserId, setOrdersByUserId] = useState<Record<string, { count: number; totalAmount: number }>>({});
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [banTargetCustomer, setBanTargetCustomer] = useState<UserProfile | null>(null);
  const [banReasonDraft, setBanReasonDraft] = useState('');
  const [banSaving, setBanSaving] = useState(false);
  const [directMsgCustomer, setDirectMsgCustomer] = useState<UserProfile | null>(null);
  const [directMsgDraft, setDirectMsgDraft] = useState('');
  const [sendingDirectMsg, setSendingDirectMsg] = useState(false);

  const [productSearch, setProductSearch] = useState('');
  const [catalogPage, setCatalogPage] = useState(1);

  // Dynamic Category CRUD states
  const [catEditorMode, setCatEditorMode] = useState<'closed' | 'create' | 'edit'>('closed');
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [catSlug, setCatSlug] = useState('');
  const [catNameFa, setCatNameFa] = useState('');
  const [catNameEn, setCatNameEn] = useState('');
  const [catDescFa, setCatDescFa] = useState('');
  const [catDescEn, setCatDescEn] = useState('');
  const [catBaseType, setCatBaseType] = useState<BaseProductType>('rug');
  const [catFilters, setCatFilters] = useState<CategoryFilterKey[]>(DEFAULT_CATEGORY_FILTERS);
  const [catMaterials, setCatMaterials] = useState<CategoryMaterialOption[]>([]);
  const [catHashtags, setCatHashtags] = useState<CategoryHashtagOption[]>([]);
  const [catSortOrder, setCatSortOrder] = useState<number>(10);
  const [catIsActive, setCatIsActive] = useState<boolean>(true);
  const [catPriceInquiryOnly, setCatPriceInquiryOnly] = useState<boolean>(false);
  const [catShowLastPriceOnInquiry, setCatShowLastPriceOnInquiry] = useState<boolean>(false);
  const [catUnitLabelFa, setCatUnitLabelFa] = useState<string>('تخته');
  const [catUnitLabelEn, setCatUnitLabelEn] = useState<string>('Piece');
  const [catMaxOrderQty, setCatMaxOrderQty] = useState<string>('');
  const [catHasSizeVariants, setCatHasSizeVariants] = useState<boolean>(false);
  const [catSaving, setCatSaving] = useState<boolean>(false);
  const [newMatValue, setNewMatValue] = useState('');
  const [newMatFa, setNewMatFa] = useState('');
  const [newMatEn, setNewMatEn] = useState('');
  const [newTagFa, setNewTagFa] = useState('');
  const [newTagEn, setNewTagEn] = useState('');

  // Phase 4: Stock review & expired renewable queue states
  const [stockFilter, setStockFilter] = useState<'all' | 'expired' | 'renewable' | 'permanent'>('all');
  const [stockActionId, setStockActionId] = useState<string | null>(null);
  const [adminRestockTarget, setAdminRestockTarget] = useState<ProductItem | null>(null);
  const [adminRestockPrice, setAdminRestockPrice] = useState('');
  const [adminRestockSubmitting, setAdminRestockSubmitting] = useState(false);

  // Phase 4: Dynamic Hero Slides & Per-Banner Gradient Manager states
  const [bannerEditorMode, setBannerEditorMode] = useState<'closed' | 'create' | 'edit'>('closed');
  const [editingBannerId, setEditingBannerId] = useState<string | null>(null);
  const [bannerLabel, setBannerLabel] = useState('');
  const [bannerTitle, setBannerTitle] = useState('');
  const [bannerDescription, setBannerDescription] = useState('');
  const [bannerActionLabel, setBannerActionLabel] = useState('دیدن دسته‌بندی‌ها');
  const [bannerTargetType, setBannerTargetType] = useState<HeroSlideTargetType>('category');
  const [bannerTargetValue, setBannerTargetValue] = useState('categories');
  const [bannerImageUrl, setBannerImageUrl] = useState('preset:beige');
  const [bannerSelectedFile, setBannerSelectedFile] = useState<File | null>(null);
  const [bannerPreviewUrl, setBannerPreviewUrl] = useState<string | null>(null);
  const [bannerOverlayEnabled, setBannerOverlayEnabled] = useState(true);
  const [bannerOverlayColor, setBannerOverlayColor] = useState('#14271e');
  const [bannerSortOrder, setBannerSortOrder] = useState<number>(1);
  const [bannerIsActive, setBannerIsActive] = useState(true);
  const [bannerSaving, setBannerSaving] = useState(false);
  const bannerFileInputRef = useRef<HTMLInputElement>(null);

  // Admin Direct Upload states
  const [adminTitleFa, setAdminTitleFa] = useState('');
  const [adminPrice, setAdminPrice] = useState('');
  const [adminTitleEn, setAdminTitleEn] = useState('');
  const [adminDescFa, setAdminDescFa] = useState('');
  const [adminDescEn, setAdminDescEn] = useState('');
  const initialAdminCat = (categories[0]?.slug || 'rug') as ProductType;
  const [adminCategory, setAdminCategory] = useState<ProductType>(initialAdminCat);
  const [adminCollectionId, setAdminCollectionId] = useState<string>('');
  const [adminMaterial, setAdminMaterial] = useState(
    () => getMaterialsForCategory(initialAdminCat, categories)[0]?.value || 'carpet'
  );
  const [adminUnitLabelFa, setAdminUnitLabelFa] = useState('');
  const [adminUnitLabelEn, setAdminUnitLabelEn] = useState('');
  const [adminMaxOrderQty, setAdminMaxOrderQty] = useState('');
  const [adminSizeVariants, setAdminSizeVariants] = useState<ProductSizeVariant[]>([]);
  const [adminColor, setAdminColor] = useState('#880d1e');
  const [adminSellerId, setAdminSellerId] = useState('system-preset');
  const [adminImageUrl, setAdminImageUrl] = useState('');
  const [adminUploadedImage, setAdminUploadedImage] = useState<string | null>(null);
  const resolveAdminTagLabel = (tag: { en: string; fa: string }) =>
    (isFa ? tag.fa?.trim() || tag.en?.trim() : tag.en?.trim() || tag.fa?.trim()) || '';
  const [adminSelectedTags, setAdminSelectedTags] = useState<string[]>([]);
  const [adminSubmitting, setAdminSubmitting] = useState(false);
  const [adminSelectedFile, setAdminSelectedFile] = useState<File | null>(null);
  const adminFileInputRef = useRef<HTMLInputElement>(null);

  // Full Server ZIP Backup state
  const [backupExporting, setBackupExporting] = useState(false);

  useEffect(() => {
    let active = true;
    const loadPendingQuestionsCount = async () => {
      try {
        if (localAuthMode) {
          const res = await fetch('/api/local-questions/manage', { credentials: 'include' });
          if (!res.ok) return;
          const data = await res.json();
          const list = Array.isArray(data.questions) ? data.questions : [];
          if (active) {
            setPendingQuestionsCount(
              list.filter((q: ProductQuestion) => (q.moderationStatus || 'pending') === 'pending').length
            );
          }
        } else {
          const list = await secureGetItem<ProductQuestion[]>('npv_product_questions', []);
          if (active) {
            const safeList = Array.isArray(list) ? list : [];
            setPendingQuestionsCount(
              safeList.filter((q) => (q.moderationStatus || 'pending') === 'pending').length
            );
          }
        }
      } catch {
        // Non-blocking badge count fetch
      }
    };

    void loadPendingQuestionsCount();
    const onQuestionsUpdated = () => {
      void loadPendingQuestionsCount();
    };
    window.addEventListener('npv-questions-updated', onQuestionsUpdated);
    return () => {
      active = false;
      window.removeEventListener('npv-questions-updated', onQuestionsUpdated);
    };
  }, [opsSubTab]);

  useEffect(() => {
    return () => {
      if (bannerPreviewUrl && bannerPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(bannerPreviewUrl);
      }
    };
  }, [bannerPreviewUrl]);

  useEffect(() => {
    if (categories.length > 0 && !categories.some((c) => c.slug === adminCategory)) {
      setAdminCategory(categories[0].slug as ProductType);
    }
  }, [categories, adminCategory]);

  const loadVisitorAnalytics = async (days: 1 | 7 | 30 | 90 = visitorDays) => {
    setVisitorLoading(true);
    setVisitorError(null);
    try {
      const res = await fetch(`/api/admin/visitor-analytics?days=${days}`, {
        credentials: 'include',
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody?.error || 'خطا در دریافت آمار بازدیدکنندگان');
      }
      const data = await res.json();
      setVisitorAnalytics(data);
    } catch (err: any) {
      setVisitorError(err?.message || (isFa ? 'خطا در دریافت آمار بازدیدکنندگان' : 'Failed to load visitor analytics'));
    } finally {
      setVisitorLoading(false);
    }
  };

  useEffect(() => {
    if (activeSection === 'catalog' && catalogSubTab === 'analytics') {
      void loadVisitorAnalytics(visitorDays);
    }
  }, [activeSection, catalogSubTab, visitorDays]);

  const adminMaterials = getMaterialsForCategory(adminCategory, categories);
  const activeAdminMaterial = adminMaterials.some((m) => m.value === adminMaterial)
    ? adminMaterial
    : (adminMaterials[0]?.value || adminMaterial);
  const predefinedTags = getPredefinedTags(adminCategory, activeAdminMaterial, categories);
  const adminTagSyncKey = `${adminCategory}::${activeAdminMaterial}::${isFa}::${predefinedTags
    .map((t) => `${t.fa}|${t.en}`)
    .join('||')}`;
  const lastAdminTagSyncKeyRef = useRef<string>('');
  const selectedAdminSellerCollections = storeCollections
    .filter((c) => c.sellerId === adminSellerId)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  useEffect(() => {
    if (activeAdminMaterial !== adminMaterial) {
      setAdminMaterial(activeAdminMaterial);
    }
    if (lastAdminTagSyncKeyRef.current !== adminTagSyncKey) {
      lastAdminTagSyncKeyRef.current = adminTagSyncKey;
      setAdminSelectedTags(
        predefinedTags
          .slice(0, 4)
          .map(resolveAdminTagLabel)
          .filter(Boolean)
      );
    }
  }, [activeAdminMaterial, adminMaterial, adminTagSyncKey, predefinedTags, isFa]);

  const triggerFeedback = (msg: string, isError = false) => {
    showAppToast({
      type: isError ? 'error' : 'success',
      title: msg,
    });
  };

  const loadUsersData = async () => {
    if (!fetchUsers) return;
    setUsersLoading(true);
    try {
      const list = await fetchUsers();
      setUsersList(list);
    } catch {
      // handled silently
    } finally {
      setUsersLoading(false);
    }
  };

  useEffect(() => {
    loadUsersData();
    loadInteractions();
  }, [fetchUsers, loadInteractions]);

  const loadCustomerOrders = async () => {
    setOrdersLoading(true);
    try {
      const seenOrderIds = new Set<string>();
      const statsMap: Record<string, { count: number; totalAmount: number }> = {};

      const accumulateOrder = (order: { id?: string; user_id?: string | null; total_amount?: number | string | null }) => {
        if (!order.user_id) return;
        if (order.id) {
          if (seenOrderIds.has(order.id)) return;
          seenOrderIds.add(order.id);
        }
        const uid = String(order.user_id);
        const amount = Number(order.total_amount) || 0;
        if (!statsMap[uid]) {
          statsMap[uid] = { count: 0, totalAmount: 0 };
        }
        statsMap[uid].count += 1;
        statsMap[uid].totalAmount += amount;
      };

      if (import.meta.env.VITE_LOCAL_AUTH === 'true') {
        const response = await fetch('/api/local-orders/customer-stats');
        if (!response.ok) throw new Error('دریافت آمار سفارش‌ها ناموفق بود.');
        const result = await response.json();
        for (const row of result.stats) statsMap[row.user_id] = { count: Number(row.count), totalAmount: Number(row.total_amount) };
      } else {
        const localOrders = await secureGetItem<any[]>('npv_orders', []);
        if (Array.isArray(localOrders)) {
          localOrders.forEach(accumulateOrder);
        }
      }

      setOrdersByUserId(statsMap);
    } finally {
      setOrdersLoading(false);
    }
  };

  useEffect(() => {
    if (activeSection === 'operations' && opsSubTab === 'customers') {
      loadCustomerOrders();
    }
  }, [activeSection, opsSubTab]);

  const handleCheckSecurityReadiness = async () => {
    setReadinessLoading(true);
    try {
      const res = await fetch('/api/admin/security-readiness', {
        credentials: 'same-origin',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'خطا در بررسی وضعیت امنیتی');
      setReadinessData(data);
    } catch (err: any) {
      triggerFeedback(err?.message || 'خطا در بررسی آمادگی امنیت و مهاجرت.', true);
    } finally {
      setReadinessLoading(false);
    }
  };

  const handleDownloadFullBackup = async () => {
    setBackupExporting(true);
    try {
      const res = await fetch('/api/admin/backup/export', {
        method: 'POST',
        credentials: 'same-origin',
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData?.error || `Server returned ${res.status}`);
      }
      const blob = await res.blob();
      const disposition = res.headers.get('Content-Disposition') || '';
      const filenameMatch = disposition.match(/filename="?([^"]+)"?/i);
      const filename =
        filenameMatch?.[1] || `dotvisionx-postgres-snapshot-${new Date().toISOString().slice(0, 10)}.zip`;

      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);

      triggerFeedback(
        isFa
          ? 'فایل اسنپ‌شات ZIP (دیتابیس PostgreSQL + فایل‌های /media) با موفقیت دانلود شد.'
          : 'Full PostgreSQL & media ZIP snapshot downloaded successfully.'
      );
    } catch (err: any) {
      triggerFeedback(
        err?.message || (isFa ? 'خطا در تهیه بکاپ کامل سرور.' : 'Backup export failed.'),
        true
      );
    } finally {
      setBackupExporting(false);
    }
  };

  const loadServerLogsData = async () => {
    setLogsLoading(true);
    try {
      const res = await fetchServerLogs({
        category: logCategoryFilter,
        level: logLevelFilter,
        search: logSearchQuery.trim(),
        limit: 200,
      });
      setServerLogs(res.logs);
      setLogsTotal(res.total);
    } catch {
      // handled silently
    } finally {
      setLogsLoading(false);
    }
  };

  useEffect(() => {
    if (activeSection === 'catalog' && catalogSubTab === 'logs') {
      loadServerLogsData();
    }
  }, [activeSection, catalogSubTab, logCategoryFilter, logLevelFilter]);

  const handleSaveSellerStoreName = async (seller: UserProfile) => {
    if (!updateUserProfileAdmin) return;
    const draft = sellerNameDrafts[seller.uid] || {
      displayName: seller.displayName || '',
      displayNameEn: seller.displayNameEn || '',
    };

    if (!draft.displayName.trim()) {
      triggerFeedback(isFa ? 'نام فارسی فروشگاه نمی‌تواند خالی باشد.' : 'Store name cannot be empty.', true);
      return;
    }
    if (draft.displayNameEn.trim() && !/^[a-zA-Z0-9][a-zA-Z0-9 .&'_-]*$/.test(draft.displayNameEn.trim())) {
      triggerFeedback(
        isFa ? 'نام انگلیسی فروشگاه باید با حروف لاتین وارد شود.' : 'English store name must use Latin characters.',
        true
      );
      return;
    }

    const nextFa = draft.displayName.trim();
    const nextEn = draft.displayNameEn.trim();
    setSavingSellerNameUid(seller.uid);
    try {
      await updateUserProfileAdmin(seller.uid, {
        displayName: nextFa,
        displayNameEn: nextEn,
      });
      setUsersList((prev) =>
        prev.map((u) =>
          u.uid === seller.uid ? { ...u, displayName: nextFa, displayNameEn: nextEn } : u
        )
      );
      setSellerNameDrafts((prev) => {
        const next = { ...prev };
        delete next[seller.uid];
        return next;
      });
      triggerFeedback(
        isFa
          ? `نام فروشگاه «${nextFa}» به‌روزرسانی و روی تمام محصولات این غرفه اعمال شد.`
          : `Store name "${nextFa}" updated and propagated to products.`
      );
      await loadUsersData();
    } catch (err: any) {
      triggerFeedback(err.message || (isFa ? 'خطا در ویرایش نام فروشگاه' : 'Failed to update store name'), true);
    } finally {
      setSavingSellerNameUid(null);
    }
  };

  const handleSaveSellerCategories = async (seller: UserProfile) => {
    if (!updateUserProfileAdmin) return;
    const categoriesToSave = sellerCategoryAccess[seller.uid] ?? allowedProductCategories(seller, categories);
    setSavingMenuUid(seller.uid);
    try {
      await updateUserProfileAdmin(seller.uid, {
        allowedCategories: categoriesToSave,
      });
      triggerFeedback(
        isFa
          ? `دسترسی دسته‌بندی‌های غرفه «${seller.displayName || seller.email}» ذخیره شد.`
          : `Category access saved for "${seller.displayName || seller.email}".`
      );
      await loadUsersData();
      setSellerCategoryAccess((prev) => {
        const next = { ...prev };
        delete next[seller.uid];
        return next;
      });
    } catch (err: any) {
      triggerFeedback(err.message || 'Error saving store category access', true);
    } finally {
      setSavingMenuUid(null);
    }
  };

  const handleToggleAdminTag = (tag: string) => {
    setAdminSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const setAdminPreviewObjectUrl = (file: File) => {
    setAdminUploadedImage((prev) => {
      if (prev && prev.startsWith('blob:')) {
        URL.revokeObjectURL(prev);
      }
      return URL.createObjectURL(file);
    });
  };

  useEffect(() => {
    return () => {
      if (adminUploadedImage && adminUploadedImage.startsWith('blob:')) {
        URL.revokeObjectURL(adminUploadedImage);
      }
    };
  }, [adminUploadedImage]);

  const handleAdminFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAdminSelectedFile(file);
    setAdminPreviewObjectUrl(file);
    triggerFeedback(isFa ? 'پیش‌نمایش تصویر ایجاد شد.' : 'Image preview created.');
  };

  const handleAdminDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    setAdminSelectedFile(file);
    setAdminPreviewObjectUrl(file);
    triggerFeedback(isFa ? 'پیش‌نمایش تصویر ایجاد شد.' : 'Image preview created.');
  };

  const handleAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminTitleFa || !adminTitleEn || (!adminImageUrl && !adminSelectedFile)) {
      triggerFeedback(isFa ? 'لطفاً عناوین فارسی و انگلیسی و تصویر را وارد کنید.' : 'Please provide titles and image.', true);
      return;
    }
    setAdminSubmitting(true);
    try {
      let finalUrl = adminImageUrl;
      if (adminSelectedFile) {
        finalUrl = await uploadImageToStorage(adminSelectedFile, adminTitleEn || adminTitleFa || 'admin-product');
      }

      let sellerName = 'dotVisionX Prime';
      let sellerNameEn = 'dotVisionX Prime';
      if (adminSellerId !== 'system-preset') {
        const found = usersList.find((u) => u.uid === adminSellerId);
        if (found) {
          sellerName = found.displayName || found.email || 'Seller Account';
          sellerNameEn = found.displayNameEn || found.displayName || 'Seller';
        }
      }

      const parsedMaxOrderQty =
        adminMaxOrderQty.trim() === ''
          ? null
          : Number.isSafeInteger(Number(adminMaxOrderQty)) && Number(adminMaxOrderQty) >= 1
          ? Number(adminMaxOrderQty)
          : undefined;
      if (parsedMaxOrderQty === undefined) {
        triggerFeedback(
          isFa ? 'سقف سفارش اختصاصی باید خالی یا عدد صحیح مثبت باشد.' : 'Max order qty must be positive integer.',
          true
        );
        setAdminSubmitting(false);
        return;
      }

      const cleanedAdminVariants: ProductSizeVariant[] = [];
      for (let idx = 0; idx < adminSizeVariants.length; idx++) {
        const v = adminSizeVariants[idx];
        const lbl = (v.label || '').trim();
        const wCm = Number(v.widthCm);
        const hCm = Number(v.heightCm);
        const vPrice = Number(v.price);
        if (!lbl && !v.widthCm && !v.heightCm && !v.price) continue;
        if (!lbl || !Number.isFinite(wCm) || wCm <= 0 || !Number.isFinite(hCm) || hCm <= 0) {
          triggerFeedback(
            isFa ? `مشخصات ردیف سایز ${idx + 1} را کامل وارد کنید.` : `Complete size row ${idx + 1}.`,
            true
          );
          setAdminSubmitting(false);
          return;
        }
        cleanedAdminVariants.push({
          id: v.id || `var-${Date.now()}-${idx}`,
          label: lbl,
          widthCm: wCm,
          heightCm: hCm,
          price: Number.isFinite(vPrice) && vPrice >= 0 ? Math.round(vPrice) : 0,
        });
      }

      const derivedAdminPrice =
        adminPrice !== ''
          ? Number(adminPrice)
          : cleanedAdminVariants.length > 0
          ? cleanedAdminVariants[0].price
          : null;

      await addProduct({
        titleFa: adminTitleFa,
        price: derivedAdminPrice,
        titleEn: adminTitleEn,
        descriptionFa: adminDescFa,
        descriptionEn: adminDescEn,
        imageUrl: finalUrl,
        category: resolveBaseType(adminCategory, categories) as ProductType,
        categorySlug: adminCategory,
        collectionId: adminCollectionId || null,
        material: adminMaterial,
        color: adminColor,
        tags: adminSelectedTags,
        unitLabelFa: adminUnitLabelFa.trim() || null,
        unitLabelEn: adminUnitLabelEn.trim() || null,
        maxOrderQty: parsedMaxOrderQty,
        sizeVariants: cleanedAdminVariants,
        sellerId: adminSellerId,
        sellerName,
        sellerNameEn,
        approved: true,
        hasNudity: false,
      });

      setAdminTitleFa('');
      setAdminPrice('');
      setAdminTitleEn('');
      setAdminDescFa('');
      setAdminDescEn('');
      setAdminCollectionId('');
      setAdminImageUrl('');
      setAdminUploadedImage(null);
      setAdminSelectedFile(null);
      setAdminSelectedTags([]);
      setAdminUnitLabelFa('');
      setAdminUnitLabelEn('');
      setAdminMaxOrderQty('');
      setAdminSizeVariants([]);
      triggerFeedback(isFa ? 'محصول با موفقیت منتشر شد.' : 'Product published successfully.');
    } catch (err: any) {
      triggerFeedback(err.message || 'Error uploading product', true);
    } finally {
      setAdminSubmitting(false);
    }
  };

  const openCreateCategoryForm = () => {
    const baseMats = getMaterialsForCategory('rug');
    const baseTags = getPredefinedTags('rug', baseMats[0]?.value || 'carpet').slice(0, 6);
    const defaultUnit = getBaseTypeDefaultUnit('rug');
    setEditingCatId(null);
    setCatSlug('');
    setCatNameFa('');
    setCatNameEn('');
    setCatDescFa('');
    setCatDescEn('');
    setCatBaseType('rug');
    setCatFilters([...DEFAULT_CATEGORY_FILTERS]);
    setCatMaterials(baseMats);
    setCatHashtags(baseTags);
    setCatSortOrder(categories.length + 1);
    setCatIsActive(true);
    setCatPriceInquiryOnly(false);
    setCatShowLastPriceOnInquiry(false);
    setCatUnitLabelFa(defaultUnit.unitFa);
    setCatUnitLabelEn(defaultUnit.unitEn);
    setCatMaxOrderQty(defaultUnit.defaultMaxQty != null ? String(defaultUnit.defaultMaxQty) : '');
    setCatHasSizeVariants(false);
    setNewMatValue('');
    setNewMatFa('');
    setNewMatEn('');
    setNewTagFa('');
    setNewTagEn('');
    setCatEditorMode('create');
  };

  const openEditCategoryForm = (cat: CategoryDefinition) => {
    const defaultUnit = getBaseTypeDefaultUnit(cat.baseType);
    setEditingCatId(cat.id);
    setCatSlug(cat.slug);
    setCatNameFa(cat.nameFa);
    setCatNameEn(cat.nameEn);
    setCatDescFa(cat.descriptionFa || '');
    setCatDescEn(cat.descriptionEn || '');
    setCatBaseType(cat.baseType);
    setCatFilters([...(cat.filtersConfig || DEFAULT_CATEGORY_FILTERS)]);
    setCatMaterials([...(cat.materialsConfig || [])]);
    setCatHashtags([...(cat.hashtags || [])]);
    setCatSortOrder(cat.sortOrder ?? 1);
    setCatIsActive(cat.isActive);
    setCatPriceInquiryOnly(Boolean(cat.priceInquiryOnly));
    setCatShowLastPriceOnInquiry(Boolean(cat.priceInquiryOnly && cat.showLastPriceOnInquiry));
    setCatUnitLabelFa(cat.unitLabelFa || defaultUnit.unitFa);
    setCatUnitLabelEn(cat.unitLabelEn || defaultUnit.unitEn);
    setCatMaxOrderQty(cat.maxOrderQty != null ? String(cat.maxOrderQty) : '');
    setCatHasSizeVariants(Boolean(cat.hasSizeVariants));
    setNewMatValue('');
    setNewMatFa('');
    setNewMatEn('');
    setNewTagFa('');
    setNewTagEn('');
    setCatEditorMode('edit');
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedSlug = (catSlug || catNameEn)
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '');
    if (!catNameFa.trim() || !catNameEn.trim() || !cleanedSlug) {
      triggerFeedback(
        isFa ? 'عنوان فارسی، انگلیسی و شناسه URL دسته الزامی است.' : 'Persian/English names and slug are required.',
        true
      );
      return;
    }
    const parsedMaxQty =
      catMaxOrderQty.trim() === ''
        ? null
        : Number.isSafeInteger(Number(catMaxOrderQty)) && Number(catMaxOrderQty) >= 1
        ? Number(catMaxOrderQty)
        : undefined;
    if (parsedMaxQty === undefined) {
      triggerFeedback(
        isFa ? 'سقف تعداد سفارش باید خالی یا عدد صحیح مثبت باشد.' : 'Max order qty must be positive.',
        true
      );
      return;
    }

    setCatSaving(true);
    try {
      const unitFa = catUnitLabelFa.trim() || getBaseTypeDefaultUnit(catBaseType).unitFa;
      const unitEn = catUnitLabelEn.trim() || getBaseTypeDefaultUnit(catBaseType).unitEn;
      const showLastPrice = catPriceInquiryOnly ? catShowLastPriceOnInquiry : false;

      if (catEditorMode === 'create') {
        await createCategory({
          slug: cleanedSlug,
          nameFa: catNameFa.trim(),
          nameEn: catNameEn.trim(),
          descriptionFa: catDescFa.trim() || undefined,
          descriptionEn: catDescEn.trim() || undefined,
          baseType: catBaseType,
          filtersConfig: catFilters,
          hashtags: catHashtags,
          materialsConfig: catMaterials.length > 0 ? catMaterials : getMaterialsForCategory(catBaseType),
          sortOrder: Number(catSortOrder) || categories.length + 1,
          isActive: catIsActive,
          priceInquiryOnly: catPriceInquiryOnly,
          showLastPriceOnInquiry: showLastPrice,
          unitLabelFa: unitFa,
          unitLabelEn: unitEn,
          maxOrderQty: parsedMaxQty,
          hasSizeVariants: catHasSizeVariants,
        });
        triggerFeedback(isFa ? `دسته «${catNameFa.trim()}» ایجاد شد.` : `Category "${catNameEn.trim()}" created.`);
      } else if (catEditorMode === 'edit' && editingCatId) {
        await updateCategory(editingCatId, {
          slug: cleanedSlug,
          nameFa: catNameFa.trim(),
          nameEn: catNameEn.trim(),
          descriptionFa: catDescFa.trim(),
          descriptionEn: catDescEn.trim(),
          baseType: catBaseType,
          filtersConfig: catFilters,
          hashtags: catHashtags,
          materialsConfig: catMaterials,
          sortOrder: Number(catSortOrder) || 1,
          isActive: catIsActive,
          priceInquiryOnly: catPriceInquiryOnly,
          showLastPriceOnInquiry: showLastPrice,
          unitLabelFa: unitFa,
          unitLabelEn: unitEn,
          maxOrderQty: parsedMaxQty,
          hasSizeVariants: catHasSizeVariants,
        });
        triggerFeedback(isFa ? `تنظیمات دسته «${catNameFa.trim()}» ذخیره شد.` : `Category "${catNameEn.trim()}" updated.`);
      }
      setCatEditorMode('closed');
      setEditingCatId(null);
    } catch (err: any) {
      triggerFeedback(err?.message || (isFa ? 'خطا در ذخیره دسته‌بندی' : 'Failed to save category'), true);
    } finally {
      setCatSaving(false);
    }
  };

  const handleCopy = (envVar: string) => {
    navigator.clipboard.writeText(envVar);
    setCopiedId(envVar);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleRoleChange = async (targetUid: string, newRole: UserRole) => {
    if (!updateUserRole) return;
    if (newRole !== 'visitor' && newRole !== 'seller') return;
    const targetUser = usersList.find((item) => item.uid === targetUid);
    if (targetUser && targetUser.role === newRole) return;
    if (targetUser && targetUser.role === 'seller' && newRole === 'visitor') {
      const confirmed = await requestAppConfirm({
        title: isFa ? 'تغییر نقش فروشنده به کاربر عادی' : 'Demote Seller to Regular User',
        message: isFa
          ? `آیا مطمئن هستید نقش «${targetUser.displayName || targetUser.email}» از فروشنده به کاربر عادی تغییر یابد؟`
          : `Demote "${targetUser.displayName || targetUser.email}" from seller to regular visitor?`,
        confirmLabel: isFa ? 'تایید تغییر نقش' : 'Confirm Demotion',
        cancelLabel: isFa ? 'انصراف' : 'Cancel',
        isDanger: true,
        isFa,
      });
      if (!confirmed) return;
    }
    setRoleUpdatingUid(targetUid);
    try {
      await updateUserRole(targetUid, newRole);
      triggerFeedback(
        isFa
          ? newRole === 'seller'
            ? 'حساب با موفقیت به فروشنده ارتقا یافت.'
            : 'نقش کاربر به کاربر عادی تغییر یافت.'
          : 'User role updated.'
      );
      await loadUsersData();
    } catch (err: any) {
      triggerFeedback(err.message || (isFa ? 'خطا در تغییر نقش کاربر' : 'Error changing role'), true);
    } finally {
      setRoleUpdatingUid(null);
    }
  };

  const handleUpdateSellerConfig = async (targetUid: string, updates: Partial<UserProfile>) => {
    if (!updateUserProfileAdmin) return;
    try {
      await updateUserProfileAdmin(targetUid, updates);
      triggerFeedback(isFa ? 'تنظیمات فروشنده ذخیره شد.' : 'Seller settings updated.');
      loadUsersData();
    } catch (err: any) {
      triggerFeedback(err.message || (isFa ? 'خطا در ثبت تغییرات' : 'Error updating settings'), true);
    }
  };

  const handleConfirmBanCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!updateUserProfileAdmin || !banTargetCustomer) return;
    setBanSaving(true);
    try {
      await updateUserProfileAdmin(banTargetCustomer.uid, {
        isSuspended: true,
        banReason: banReasonDraft.trim(),
      });
      triggerFeedback(
        isFa
          ? `حساب مشتری «${banTargetCustomer.displayName || banTargetCustomer.email}» مسدود شد.`
          : `Customer "${banTargetCustomer.displayName || banTargetCustomer.email}" banned.`
      );
      setBanTargetCustomer(null);
      setBanReasonDraft('');
      await loadUsersData();
    } catch (err: any) {
      triggerFeedback(err?.message || (isFa ? 'خطا در مسدودسازی مشتری' : 'Failed to ban customer'), true);
    } finally {
      setBanSaving(false);
    }
  };

  const handleUnbanCustomer = async (customer: UserProfile) => {
    if (!updateUserProfileAdmin) return;
    const confirmed = await requestAppConfirm({
      title: isFa ? 'رفع مسدودیت حساب مشتری' : 'Unban Customer Account',
      message: isFa
        ? `آیا مطمئن هستید مسدودیت حساب «${customer.displayName || customer.email}» برداشته شود؟`
        : `Restore access for "${customer.displayName || customer.email}"?`,
      confirmLabel: isFa ? 'تایید و رفع مسدودیت' : 'Unban Account',
      cancelLabel: isFa ? 'انصراف' : 'Cancel',
      isFa,
    });
    if (!confirmed) return;

    try {
      await updateUserProfileAdmin(customer.uid, {
        isSuspended: false,
        banReason: '',
      });
      triggerFeedback(
        isFa
          ? `مسدودیت «${customer.displayName || customer.email}» با موفقیت رفع شد.`
          : `Account "${customer.displayName || customer.email}" unbanned.`
      );
      await loadUsersData();
    } catch (err: any) {
      triggerFeedback(err?.message || (isFa ? 'خطا در رفع مسدودیت' : 'Failed to unban customer'), true);
    }
  };

  const handleSendDirectMessageToCustomer = async (e: React.FormEvent, openThreadAfter = false) => {
    e.preventDefault();
    if (!directMsgCustomer || !directMsgDraft.trim()) return;
    setSendingDirectMsg(true);
    try {
      const targetUid = directMsgCustomer.uid;
      const ok = await sendAdminDirectMessage({
        targetUserId: targetUid,
        targetUserName: directMsgCustomer.displayName || directMsgCustomer.email,
        targetUserEmail: directMsgCustomer.email,
        text: directMsgDraft.trim(),
      });
      if (ok) {
        triggerFeedback(
          isFa
            ? `پیام مستقیم برای «${directMsgCustomer.displayName || directMsgCustomer.email}» ارسال شد.`
            : 'Direct message sent to customer.'
        );
        setDirectMsgCustomer(null);
        setDirectMsgDraft('');
        if (openThreadAfter) {
          setSelectedAdminChatThreadId(targetUid);
          setOpsSubTab('messages');
        }
      } else {
        triggerFeedback(isFa ? 'ارسال پیام انجام نشد.' : 'Failed to send direct message.', true);
      }
    } finally {
      setSendingDirectMsg(false);
    }
  };

  const getRemainingDays = (timestamp: number | undefined) => {
    if (!timestamp) return null;
    const diff = timestamp - Date.now();
    if (diff <= 0) return 0;
    return Math.ceil(diff / (1000 * 60 * 60 * 24));
  };

  const formatDate = (timestamp: number | undefined) => {
    if (!timestamp) return isFa ? 'نامحدود (دائمی)' : 'Lifetime';
    const date = new Date(timestamp);
    return isFa ? date.toLocaleDateString('fa-IR') : date.toLocaleDateString();
  };

  const totalInteractions = interactions.length;
  const sellersList = usersList
    .filter((u) => u.role === 'seller')
    .sort((a, b) => (a.storeSortOrder ?? 1000) - (b.storeSortOrder ?? 1000));
  const customersList = usersList.filter((u) => u.role === 'visitor');
  const pendingProducts = products.filter(
    (p) => p.approved === false && p.moderationStatus !== 'rejected'
  );
  const rejectedProducts = products.filter((p) => p.moderationStatus === 'rejected');

  const outOfStockProducts = products
    .filter((p) => getEffectiveStockStatus(p) !== 'in_stock')
    .sort((a, b) => {
      const aExp = isRenewableExpired(a) ? 0 : getEffectiveStockStatus(a) === 'out_of_stock_renewable' ? 1 : 2;
      const bExp = isRenewableExpired(b) ? 0 : getEffectiveStockStatus(b) === 'out_of_stock_renewable' ? 1 : 2;
      if (aExp !== bExp) return aExp - bExp;
      return (b.outOfStockAt || b.createdAt) - (a.outOfStockAt || a.createdAt);
    });
  const expiredRenewableProducts = outOfStockProducts.filter((p) => isRenewableExpired(p));
  const filteredOutOfStockProducts = outOfStockProducts.filter((p) => {
    const status = getEffectiveStockStatus(p);
    if (stockFilter === 'expired') return isRenewableExpired(p);
    if (stockFilter === 'renewable') return status === 'out_of_stock_renewable' && !isRenewableExpired(p);
    if (stockFilter === 'permanent') return status === 'out_of_stock_permanent';
    return true;
  });

  const handleAdminExtendRenewal = async (prod: ProductItem) => {
    setStockActionId(prod.id);
    try {
      await updateProduct(prod.id, {
        stockStatus: 'out_of_stock_renewable',
        renewalDeadlineAt: Date.now() + RENEWAL_WINDOW_MS,
      });
      triggerFeedback(
        isFa
          ? `مهلت ۳۰ روزه «${prod.titleFa}» مجدداً تمدید شد.`
          : `30-day renewal window extended for "${prod.titleEn}".`
      );
    } catch (err: any) {
      triggerFeedback(err?.message || (isFa ? 'خطا در تمدید مهلت' : 'Failed to extend renewal'), true);
    } finally {
      setStockActionId(null);
    }
  };

  const handleAdminConfirmRestock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminRestockTarget) return;
    const isInquiryRestock = resolveProductOrderingRules(adminRestockTarget, categories).priceInquiryOnly;
    const trimmed = adminRestockPrice.trim();
    if (!isInquiryRestock && (!trimmed || !/^\d+$/.test(trimmed))) {
      triggerFeedback(
        isFa
          ? 'برای بازگرداندن کالا به حالت موجود، ثبت قیمت عددی معتبر (تومان) الزامی است.'
          : 'A valid non-negative integer price is required to restock.',
        true
      );
      return;
    }
    let nextPrice: number | null = null;
    if (trimmed) {
      if (!/^\d+$/.test(trimmed)) {
        triggerFeedback(isFa ? 'مبلغ قیمت باید عدد صحیح باشد.' : 'Invalid price.', true);
        return;
      }
      nextPrice = Number(trimmed);
      if (!Number.isSafeInteger(nextPrice) || nextPrice < 0) {
        triggerFeedback(isFa ? 'مبلغ قیمت معتبر نیست.' : 'Invalid price.', true);
        return;
      }
    }

    setAdminRestockSubmitting(true);
    try {
      await updateProduct(adminRestockTarget.id, {
        stockStatus: 'in_stock',
        ...(nextPrice !== null ? { price: nextPrice } : isInquiryRestock ? { price: null } : {}),
      });
      triggerFeedback(
        nextPrice !== null
          ? isFa
            ? `محصول «${adminRestockTarget.titleFa}» با قیمت جدید ${nextPrice.toLocaleString('fa-IR')} تومان موجود شد.`
            : `"${adminRestockTarget.titleEn}" restocked at ${nextPrice.toLocaleString('en-US')} Tomans.`
          : isFa
          ? `محصول «${adminRestockTarget.titleFa}» در حالت استعلام قیمت موجود شد.`
          : `"${adminRestockTarget.titleEn}" restocked (Price Inquiry mode).`
      );
      setAdminRestockTarget(null);
      setAdminRestockPrice('');
    } catch (err: any) {
      triggerFeedback(err?.message || (isFa ? 'خطا در موجود کردن محصول' : 'Failed to restock'), true);
    } finally {
      setAdminRestockSubmitting(false);
    }
  };

  const openCreateBannerForm = () => {
    if (bannerPreviewUrl && bannerPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(bannerPreviewUrl);
    }
    setEditingBannerId(null);
    setBannerLabel('پاساژ دکوراسیون dotVisionX');
    setBannerTitle('');
    setBannerDescription('');
    setBannerActionLabel('مشاهده');
    setBannerTargetType('category');
    setBannerTargetValue('categories');
    setBannerImageUrl('preset:beige');
    setBannerSelectedFile(null);
    setBannerPreviewUrl(null);
    setBannerOverlayEnabled(true);
    setBannerOverlayColor('#14271e');
    setBannerSortOrder(heroSlides.length + 1);
    setBannerIsActive(true);
    setBannerEditorMode('create');
  };

  const openEditBannerForm = (slide: HeroSlide) => {
    if (bannerPreviewUrl && bannerPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(bannerPreviewUrl);
    }
    setEditingBannerId(slide.id);
    setBannerLabel(slide.label || '');
    setBannerTitle(slide.title);
    setBannerDescription(slide.description || '');
    setBannerActionLabel(slide.actionLabel || 'مشاهده');
    setBannerTargetType(slide.targetType || 'category');
    setBannerTargetValue(slide.targetValue || 'categories');
    setBannerImageUrl(slide.imageUrl || 'preset:beige');
    setBannerSelectedFile(null);
    setBannerPreviewUrl(null);
    setBannerOverlayEnabled(slide.overlayEnabled !== false);
    setBannerOverlayColor(slide.overlayColor || '#14271e');
    setBannerSortOrder(slide.sortOrder ?? 1);
    setBannerIsActive(slide.isActive !== false);
    setBannerEditorMode('edit');
  };

  const handleBannerFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (bannerPreviewUrl && bannerPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(bannerPreviewUrl);
    }
    setBannerSelectedFile(file);
    setBannerPreviewUrl(URL.createObjectURL(file));
    e.target.value = '';
  };

  const handleSaveBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bannerTitle.trim()) {
      triggerFeedback(isFa ? 'عنوان بنر نمی‌تواند خالی باشد.' : 'Banner title is required.', true);
      return;
    }

    setBannerSaving(true);
    try {
      let finalImage = bannerImageUrl.trim();
      if (bannerSelectedFile) {
        const uploadRes = await uploadImageWithDetails(
          bannerSelectedFile,
          `hero-banner-${bannerSortOrder || 1}`
        );
        finalImage = uploadRes.url;
      }

      if (!finalImage || finalImage.startsWith('data:') || finalImage.startsWith('blob:')) {
        triggerFeedback(
          isFa ? 'لطفاً تصویر بنر را آپلود کنید یا از گالری پیش‌فرض انتخاب نمایید.' : 'Please select or upload a banner image.',
          true
        );
        return;
      }

      const payload = {
        label: bannerLabel.trim(),
        title: bannerTitle.trim(),
        description: bannerDescription.trim(),
        actionLabel: bannerActionLabel.trim() || 'مشاهده',
        targetType: bannerTargetType,
        targetValue:
          bannerTargetType === 'studio'
            ? 'studio'
            : bannerTargetType === 'premade-decor'
            ? 'premade-decor'
            : bannerTargetValue.trim() || 'categories',
        imageUrl: finalImage,
        overlayEnabled: bannerOverlayEnabled,
        overlayColor: bannerOverlayColor || '#14271e',
        sortOrder: Number(bannerSortOrder) || 1,
        isActive: bannerIsActive,
      };

      if (bannerEditorMode === 'create') {
        await createHeroSlide(payload);
        triggerFeedback(isFa ? 'اسلاید جدید بنر با موفقیت ثبت شد.' : 'Hero slide created.');
      } else if (bannerEditorMode === 'edit' && editingBannerId) {
        await updateHeroSlide(editingBannerId, payload);
        triggerFeedback(isFa ? 'اسلاید بنر بروزرسانی شد.' : 'Hero slide updated.');
      }

      if (bannerPreviewUrl && bannerPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(bannerPreviewUrl);
      }
      setBannerSelectedFile(null);
      setBannerPreviewUrl(null);
      setBannerEditorMode('closed');
      setEditingBannerId(null);
    } catch (err: any) {
      triggerFeedback(err?.message || (isFa ? 'خطا در ذخیره اسلاید بنر' : 'Failed to save hero slide'), true);
    } finally {
      setBannerSaving(false);
    }
  };

  const tagCounts: Record<string, number> = {};
  interactions.forEach((inter) => {
    (inter.tags || []).forEach((t) => {
      tagCounts[t] = (tagCounts[t] || 0) + 1;
    });
  });
  const sortedTags = Object.entries(tagCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10);

  const productVisits: Record<string, { total: number; click: number; simulate: number; favorite: number }> = {};
  interactions.forEach((inter) => {
    if (!productVisits[inter.productId]) {
      productVisits[inter.productId] = { total: 0, click: 0, simulate: 0, favorite: 0 };
    }
    productVisits[inter.productId].total++;
    if (inter.action === 'click') productVisits[inter.productId].click++;
    if (inter.action === 'simulate') productVisits[inter.productId].simulate++;
    if (inter.action === 'favorite') productVisits[inter.productId].favorite++;
  });

  const filteredUsers = usersList.filter((u) => {
    if (userRoleFilter === 'suspended' && !u.isSuspended) return false;
    if (userRoleFilter === 'visitor' && u.role !== 'visitor') return false;
    if (userRoleFilter === 'seller' && u.role !== 'seller') return false;
    const term = userSearch.trim().toLowerCase();
    if (!term) return true;
    return (
      (u.displayName || '').toLowerCase().includes(term) ||
      (u.displayNameEn || '').toLowerCase().includes(term) ||
      (u.email || '').toLowerCase().includes(term) ||
      (u.phoneNumber || '').toLowerCase().includes(term) ||
      (u.location || '').toLowerCase().includes(term) ||
      (u.uid || '').toLowerCase().includes(term) ||
      (u.role || '').toLowerCase().includes(term)
    );
  });

  const filteredProducts = products.filter((p) => {
    const term = productSearch.toLowerCase();
    return (
      (p.titleFa || '').toLowerCase().includes(term) ||
      (p.titleEn || '').toLowerCase().includes(term) ||
      (p.material || '').toLowerCase().includes(term) ||
      (p.category || '').toLowerCase().includes(term) ||
      (p.sellerName || '').toLowerCase().includes(term)
    );
  });
  const catalogPageCount = Math.max(1, Math.ceil(filteredProducts.length / 20));
  const currentCatalogPage = Math.min(catalogPage, catalogPageCount);

  return (
    <div className="space-y-5 text-[#25332d]" dir={isFa ? 'rtl' : 'ltr'}>
      {/* Standalone 2-Section Selector when rendered directly without parent shell */}
      {!section && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => setActiveSection('operations')}
            className={`flex items-center justify-between rounded-2xl border p-4 text-start transition-colors cursor-pointer ${
              activeSection === 'operations'
                ? 'border-[#304b3d] bg-[#304b3d] text-white'
                : 'border-[#dce4db] bg-white text-[#25332d] hover:border-[#91ad98]'
            }`}
          >
            <div>
              <div className="text-sm font-black">
                {isFa ? 'بخش ۱: کاربران، فروشگاه‌ها و نظارت ارتباطات' : 'Section 1: Stores, Users & Comms Oversight'}
              </div>
              <div className={`text-xs mt-0.5 tabular-nums ${activeSection === 'operations' ? 'text-white/80' : 'text-[#64756d]'}`}>
                {isFa
                  ? 'ویرایش نام و تنظیمات فروشگاه‌ها، نقش کاربران، چت‌ها و نظرات'
                  : 'Store settings & names, user roles, chat control & reviews'}
              </div>
            </div>
            <Store className="w-5 h-5 shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => setActiveSection('catalog')}
            className={`flex items-center justify-between rounded-2xl border p-4 text-start transition-colors cursor-pointer ${
              activeSection === 'catalog'
                ? 'border-[#304b3d] bg-[#304b3d] text-white'
                : 'border-[#dce4db] bg-white text-[#25332d] hover:border-[#91ad98]'
            }`}
          >
            <div>
              <div className="text-sm font-black">
                {isFa ? 'بخش ۲: کاتالوگ، تایید محتوا و تحلیل سامانه' : 'Section 2: Catalog, Moderation & Analytics'}
              </div>
              <div className={`text-xs mt-0.5 tabular-nums ${activeSection === 'catalog' ? 'text-white/80' : 'text-[#64756d]'}`}>
                {isFa
                  ? `آمار سامانه، صف تایید (${pendingProducts.length})، مدیریت کالا و پایگاه‌داده`
                  : `KPIs, approval queue (${pendingProducts.length}), catalog & DB tools`}
              </div>
            </div>
            <Layers className="w-5 h-5 shrink-0" />
          </button>
        </div>
      )}

      {/* ================================================================= */}
      {/* SECTION 1: USERS, STORES, CHAT OVERSIGHT & REVIEWS                */}
      {/* ================================================================= */}
      {activeSection === 'operations' && (
        <div className="space-y-5">
          {/* Segmented Sub-navigation */}
          <nav
            aria-label={isFa ? 'زیربخش‌های عملیات و ارتباطات' : 'Operations sub-navigation'}
            className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-[#dce4db] bg-white p-2"
          >
            <button
              type="button"
              onClick={() => setOpsSubTab('orders')}
              className={`min-h-10 flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                opsSubTab === 'orders' ? 'bg-[#304b3d] text-white' : 'text-[#4c5e56] hover:bg-[#f7f6f2] hover:text-[#25332d]'
              }`}
            >
              <span>{isFa ? 'سفارش‌ها و مرجوعی' : 'Orders & Returns'}</span>
            </button>
            <button
              type="button"
              onClick={() => setOpsSubTab('sellers')}
              className={`min-h-10 flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                opsSubTab === 'sellers' ? 'bg-[#304b3d] text-white' : 'text-[#4c5e56] hover:bg-[#f7f6f2] hover:text-[#25332d]'
              }`}
            >
              <Store className="w-4 h-4" />
              <span>{isFa ? `فروشگاه‌ها و غرفه‌ها (${sellersList.length})` : `Partner Stores (${sellersList.length})`}</span>
            </button>

            <button
              type="button"
              onClick={() => setOpsSubTab('customers')}
              className={`min-h-10 flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                opsSubTab === 'customers' ? 'bg-[#304b3d] text-white' : 'text-[#4c5e56] hover:bg-[#f7f6f2] hover:text-[#25332d]'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>{isFa ? `مشتریان و خریداران (${customersList.length})` : `Customers (${customersList.length})`}</span>
            </button>

            <button
              type="button"
              onClick={() => setOpsSubTab('users')}
              className={`min-h-10 flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                opsSubTab === 'users' ? 'bg-[#304b3d] text-white' : 'text-[#4c5e56] hover:bg-[#f7f6f2] hover:text-[#25332d]'
              }`}
            >
              <UserCheck className="w-4 h-4" />
              <span>{isFa ? `کاربران و نقش‌ها (${usersList.length})` : `Users & Roles (${usersList.length})`}</span>
            </button>

            <button
              type="button"
              onClick={() => setOpsSubTab('messages')}
              className={`min-h-10 flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                opsSubTab === 'messages' ? 'bg-[#304b3d] text-white' : 'text-[#4c5e56] hover:bg-[#f7f6f2] hover:text-[#25332d]'
              }`}
            >
              <Mail className="w-4 h-4" />
              <span>
                {isFa ? 'چت‌ها، پیام‌ها و کنترل ارتباطات' : 'Chats & Routing Control'}
                {unreadCount + unreadAdminChatCount > 0 && ` (${unreadCount + unreadAdminChatCount})`}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setOpsSubTab('reviews')}
              className={`min-h-10 flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                opsSubTab === 'reviews' ? 'bg-[#304b3d] text-white' : 'text-[#4c5e56] hover:bg-[#f7f6f2] hover:text-[#25332d]'
              }`}
            >
              <MessageSquare className="w-4 h-4" />
              <span>{isFa ? 'مدیریت و پالایش نظرات' : 'Reviews Moderation'}</span>
            </button>

            <button
              type="button"
              onClick={() => setOpsSubTab('coupons')}
              className={`min-h-10 flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                opsSubTab === 'coupons' ? 'bg-[#304b3d] text-white' : 'text-[#4c5e56] hover:bg-[#f7f6f2] hover:text-[#25332d]'
              }`}
            >
              <TicketPercent className="w-4 h-4" />
              <span>{isFa ? 'کدهای تخفیف و کوپن' : 'Coupons'}</span>
            </button>

            <button
              type="button"
              onClick={() => setOpsSubTab('questions')}
              className={`min-h-10 flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                opsSubTab === 'questions' ? 'bg-[#304b3d] text-white' : 'text-[#4c5e56] hover:bg-[#f7f6f2] hover:text-[#25332d]'
              }`}
            >
              <HelpCircle className="w-4 h-4" />
              <span>
                {isFa ? 'پرسش و پاسخ خریداران' : 'Product Q&A'}
                {pendingQuestionsCount > 0 && (
                  isFa
                    ? ` (${pendingQuestionsCount.toLocaleString('fa-IR')} جدید)`
                    : ` (${pendingQuestionsCount} new)`
                )}
              </span>
            </button>
          </nav>

          {opsSubTab === 'orders' && <LocalOrdersPanel isFa={isFa} canManage />}
          {opsSubTab === 'coupons' && <CouponManagementPanel isFa={isFa} />}
          {opsSubTab === 'questions' && (
            <QuestionsManagementPanel
              isFa={isFa}
              onPendingCountChange={setPendingQuestionsCount}
              onOpenChatThread={(uid) => {
                setSelectedAdminChatThreadId(uid);
                setOpsSubTab('messages');
              }}
            />
          )}

          {/* SUB-TAB 1A: SELLERS HUB (STORE RENAMING + LIMITS + MENU CUSTOMIZATION) */}
          {opsSubTab === 'sellers' && (
            <div className="rounded-2xl border border-[#dce4db] bg-white p-5 space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-[#eceee9]">
                <div>
                  <h3 className="text-sm font-black text-[#25332d] flex items-center gap-2">
                    <Settings className="w-4 h-4 text-[#304b3d]" />
                    <span>
                      {isFa
                        ? 'مدیریت نام فروشگاه‌ها، اشتراک، سقف آپلود و دسترسی غرفه‌ها'
                        : 'Store Names, Memberships, Quotas & Access'}
                    </span>
                  </h3>
                  <p className="text-xs text-[#64756d] mt-0.5">
                    {isFa
                      ? 'ویرایش نام فارسی و انگلیسی هر فروشگاه فقط در این بخش برای مدیر کل فعال است و خودکار روی کالاهای فروشگاه اعمال می‌شود.'
                      : 'Only Admin can rename partner stores here; changes automatically sync to their products.'}
                  </p>
                </div>

                <div className="relative w-full md:w-72">
                  <Search className="w-4 h-4 text-[#73847b] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    placeholder={isFa ? 'جستجوی نام فروشگاه یا ایمیل...' : 'Search store or email...'}
                    value={companySearchQuery}
                    onChange={(e) => setCompanySearchQuery(e.target.value)}
                    className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-[#f7f6f2] pr-9 pl-3 py-2 text-xs text-[#25332d] placeholder:text-[#84958c] focus:outline-none focus:border-[#304b3d]"
                  />
                </div>
              </div>

              <div className="space-y-3">
                {(() => {
                  const filteredSellers = sellersList.filter((s) => {
                    const q = companySearchQuery.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      (s.displayName || '').toLowerCase().includes(q) ||
                      (s.displayNameEn || '').toLowerCase().includes(q) ||
                      (s.email || '').toLowerCase().includes(q)
                    );
                  });

                  if (filteredSellers.length === 0) {
                    return (
                      <div className="py-12 text-center text-xs text-[#64756d] border border-dashed border-[#dce4db] rounded-2xl">
                        {isFa ? 'فروشنده‌ای با این مشخصات یافت نشد.' : 'No matching sellers found.'}
                      </div>
                    );
                  }

                  return filteredSellers.map((sel) => {
                    const sellerProducts = products.filter((p) => p.sellerId === sel.uid);
                    const currentUploadLimit = sel.uploadLimit ?? 10;
                    const remainingDays = getRemainingDays(sel.membershipExpiresAt);
                    const isExpired = sel.membershipExpiresAt ? sel.membershipExpiresAt < Date.now() : false;
                    const isExpanded = expandedSellerUid === sel.uid;
                    const nameDraft = sellerNameDrafts[sel.uid] || {
                      displayName: sel.displayName || '',
                      displayNameEn: sel.displayNameEn || '',
                    };

                    return (
                      <div
                        key={sel.uid}
                        className={`rounded-2xl border p-4 space-y-4 transition-colors ${
                          isExpired || sel.isSuspended
                            ? 'border-rose-200 bg-rose-50/40'
                            : 'border-[#dce4db] bg-[#fbfbf9]'
                        }`}
                      >
                        {/* Header Info */}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#eceee9]">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="h-10 min-w-[40px] max-w-[100px] px-2 rounded-xl bg-[#edf2eb] border border-[#dce4db] text-[#304b3d] flex items-center justify-center font-black text-sm shrink-0 overflow-hidden">
                              {sel.companyLogo &&
                              (sel.companyLogo.startsWith('http') || sel.companyLogo.startsWith('data:')) ? (
                                <img src={sel.companyLogo} alt="" className="max-h-full max-w-full object-contain" />
                              ) : (
                                <span>{sel.displayName ? sel.displayName.charAt(0).toUpperCase() : 'S'}</span>
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                <span className="font-black text-[#25332d]">{sel.displayName || sel.email}</span>
                                {isExpired && (
                                  <span className="text-[11px] font-bold text-rose-700">
                                    · {isFa ? 'عضویت منقضی' : 'Expired'}
                                  </span>
                                )}
                                {sel.isSuspended && (
                                  <span className="text-[11px] font-bold text-rose-700">
                                    · {isFa ? 'مسدود' : 'Suspended'}
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-[#64756d] font-mono mt-0.5 truncate">
                                {sel.email} · {sellerProducts.length} {isFa ? 'کالا' : 'items'}
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleUpdateSellerConfig(sel.uid, { isSuspended: !sel.isSuspended })}
                              className={`min-h-9 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors flex items-center gap-1.5 cursor-pointer ${
                                sel.isSuspended
                                  ? 'border-[#bdd1c3] bg-[#edf5ef] text-[#285e3c]'
                                  : 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                              }`}
                            >
                              {sel.isSuspended ? <Unlock className="w-3.5 h-3.5" /> : <Ban className="w-3.5 h-3.5" />}
                              <span>
                                {sel.isSuspended
                                  ? isFa
                                    ? 'رفع مسدودیت'
                                    : 'Unsuspend'
                                  : isFa
                                  ? 'مسدودسازی غرفه'
                                  : 'Suspend'}
                              </span>
                            </button>

                            <button
                              type="button"
                              onClick={() => setExpandedSellerUid(isExpanded ? null : sel.uid)}
                              className="min-h-9 px-3 py-1.5 rounded-xl border border-[#dce4db] bg-white text-xs font-bold text-[#25332d] hover:border-[#304b3d] flex items-center gap-1.5 cursor-pointer"
                            >
                              <Sliders className="w-3.5 h-3.5 text-[#304b3d]" />
                              <span>{isFa ? 'نام و دسته‌بندی غرفه' : 'Store Name & Access'}</span>
                              {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                            </button>
                          </div>
                        </div>

                        {/* Upload Limits, Collection Quota, Image Cap & Subscription Expiration */}
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                          <div className="p-3 rounded-xl bg-white border border-[#dce4db] space-y-2">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-bold text-[#4c5e56]">{isFa ? 'سقف ثبت محصول' : 'Product Quota'}</span>
                              <span className="font-black text-[#304b3d] tabular-nums">
                                {sellerProducts.length} / {currentUploadLimit}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 pt-1">
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateSellerConfig(sel.uid, { uploadLimit: Math.max(1, currentUploadLimit - 1) })
                                }
                                className="px-2.5 py-1 rounded-lg bg-[#f7f6f2] border border-[#dce4db] text-xs font-bold hover:border-[#304b3d] cursor-pointer tabular-nums"
                              >
                                -1
                              </button>
                              <button
                                type="button"
                                onClick={() => handleUpdateSellerConfig(sel.uid, { uploadLimit: currentUploadLimit + 1 })}
                                className="px-2.5 py-1 rounded-lg bg-[#f7f6f2] border border-[#dce4db] text-xs font-bold hover:border-[#304b3d] cursor-pointer tabular-nums"
                              >
                                +1
                              </button>
                              <button
                                type="button"
                                onClick={() => handleUpdateSellerConfig(sel.uid, { uploadLimit: currentUploadLimit + 5 })}
                                className="px-2.5 py-1 rounded-lg bg-[#f7f6f2] border border-[#dce4db] text-xs font-bold hover:border-[#304b3d] cursor-pointer tabular-nums"
                              >
                                +5
                              </button>
                              <button
                                type="button"
                                onClick={() => handleUpdateSellerConfig(sel.uid, { uploadLimit: 10 })}
                                className="px-2.5 py-1 rounded-lg bg-[#edf2eb] border border-[#dce4db] text-xs font-bold text-[#304b3d] ms-auto cursor-pointer tabular-nums"
                              >
                                {isFa ? 'پیش‌فرض ۱۰' : 'Default 10'}
                              </button>
                            </div>
                          </div>

                          {(() => {
                            const sellerColCount = storeCollections.filter((c) => c.sellerId === sel.uid).length;
                            const currentMaxCols = sel.maxCollections ?? 5;
                            return (
                              <div className="p-3 rounded-xl bg-white border border-[#dce4db] space-y-2">
                                <div className="flex items-center justify-between text-xs">
                                  <span className="font-bold text-[#4c5e56]">{isFa ? 'سقف ساخت کالکشن' : 'Collection Quota'}</span>
                                  <span className="font-black text-[#304b3d] tabular-nums">
                                    {sellerColCount} / {currentMaxCols}
                                  </span>
                                </div>
                                <div className="flex items-center gap-1.5 pt-1">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleUpdateSellerConfig(sel.uid, { maxCollections: Math.max(1, currentMaxCols - 1) })
                                    }
                                    className="px-2.5 py-1 rounded-lg bg-[#f7f6f2] border border-[#dce4db] text-xs font-bold hover:border-[#304b3d] cursor-pointer tabular-nums"
                                  >
                                    -1
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleUpdateSellerConfig(sel.uid, { maxCollections: currentMaxCols + 1 })}
                                    className="px-2.5 py-1 rounded-lg bg-[#f7f6f2] border border-[#dce4db] text-xs font-bold hover:border-[#304b3d] cursor-pointer tabular-nums"
                                  >
                                    +1
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleUpdateSellerConfig(sel.uid, { maxCollections: 5 })}
                                    className="px-2.5 py-1 rounded-lg bg-[#edf2eb] border border-[#dce4db] text-xs font-bold text-[#304b3d] ms-auto cursor-pointer tabular-nums"
                                  >
                                    {isFa ? 'پیش‌فرض ۵' : 'Default 5'}
                                  </button>
                                </div>
                              </div>
                            );
                          })()}

                          <label className="p-3 rounded-xl bg-white border border-[#dce4db] block space-y-1.5">
                            <span className="text-xs font-bold text-[#4c5e56] block">
                              {isFa ? 'حداکثر حجم هر تصویر (مگابایت)' : 'Max Image Size (MB)'}
                            </span>
                            <input
                              key={`${sel.uid}-${sel.maxImageSizeMb ?? 2.5}`}
                              type="number"
                              min="0.1"
                              step="0.1"
                              defaultValue={sel.maxImageSizeMb ?? 2.5}
                              className="w-full min-h-9 rounded-lg border border-[#dce4db] bg-[#f7f6f2] px-3 text-xs font-bold text-[#25332d] tabular-nums"
                              onBlur={(event) => {
                                const value = Number(event.target.value);
                                if (Number.isFinite(value) && value > 0 && value !== (sel.maxImageSizeMb ?? 2.5)) {
                                  handleUpdateSellerConfig(sel.uid, {
                                    maxImageSizeMb: value,
                                  });
                                }
                              }}
                            />
                          </label>

                          <label className="p-3 rounded-xl bg-white border border-[#dce4db] block space-y-1.5">
                            <span className="text-xs font-bold text-[#4c5e56] block">
                              {isFa ? 'اولویت ترتیب نمایش فروشگاه' : 'Storefront Display Order'}
                            </span>
                            <input
                              key={`${sel.uid}-sort-${sel.storeSortOrder ?? 1000}`}
                              type="number"
                              min="1"
                              step="1"
                              defaultValue={sel.storeSortOrder ?? 1000}
                              className="w-full min-h-9 rounded-lg border border-[#dce4db] bg-[#f7f6f2] px-3 text-xs font-bold text-[#25332d] tabular-nums"
                              onBlur={(event) => {
                                const value = Math.round(Number(event.target.value));
                                if (Number.isFinite(value) && value >= 1 && value !== (sel.storeSortOrder ?? 1000)) {
                                  handleUpdateSellerConfig(sel.uid, {
                                    storeSortOrder: value,
                                  });
                                }
                              }}
                            />
                            <span className="text-[10px] text-[#64756d] block">
                              {isFa ? 'عدد کوچک‌تر = نمایش بالاتر در صفحه اول' : 'Lower number renders first'}
                            </span>
                          </label>

                          <div className="p-3 rounded-xl bg-white border border-[#dce4db] space-y-2">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-bold text-[#4c5e56] flex items-center gap-1">
                                <Clock className="w-3.5 h-3.5 text-[#304b3d]" />
                                <span>{isFa ? 'اعتبار عضویت' : 'Membership'}</span>
                              </span>
                              <span className="font-bold text-[#25332d] tabular-nums">
                                {sel.membershipExpiresAt
                                  ? remainingDays === 0
                                    ? isFa
                                      ? 'منقضی'
                                      : 'Expired'
                                    : `${remainingDays} ${isFa ? 'روز' : 'd'} (${formatDate(sel.membershipExpiresAt)})`
                                  : isFa
                                  ? 'دائمی'
                                  : 'Lifetime'}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                              {[
                                { label: isFa ? '+۱ هفته' : '+1W', ms: 7 * 24 * 60 * 60 * 1000 },
                                { label: isFa ? '+۱ ماه' : '+1M', ms: 30 * 24 * 60 * 60 * 1000 },
                                { label: isFa ? '+۱ سال' : '+1Y', ms: 365 * 24 * 60 * 60 * 1000 },
                              ].map((ext) => (
                                <button
                                  key={ext.label}
                                  type="button"
                                  onClick={() => {
                                    const base = Math.max(Date.now(), sel.membershipExpiresAt || Date.now());
                                    handleUpdateSellerConfig(sel.uid, { membershipExpiresAt: base + ext.ms });
                                  }}
                                  className="px-2 py-1 rounded-lg bg-[#f7f6f2] border border-[#dce4db] text-[11px] font-bold hover:border-[#304b3d] cursor-pointer"
                                >
                                  {ext.label}
                                </button>
                              ))}
                              <button
                                type="button"
                                onClick={() => handleUpdateSellerConfig(sel.uid, { membershipExpiresAt: undefined })}
                                className="px-2 py-1 rounded-lg bg-[#edf2eb] border border-[#dce4db] text-[11px] font-bold text-[#304b3d] ms-auto cursor-pointer"
                              >
                                {isFa ? 'دائمی' : 'Lifetime'}
                              </button>
                            </div>
                          </div>
                        </div>

                        {/* Per-Seller Direct Customer Chat Toggle */}
                        <div className="p-3.5 rounded-xl bg-white border border-[#dce4db] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="flex items-start gap-2.5">
                            <MessageSquare className="w-4 h-4 text-[#304b3d] shrink-0 mt-0.5" />
                            <div>
                              <div className="text-xs font-black text-[#25332d]">
                                {isFa
                                  ? 'اجازه گفتگوی مستقیم مشتری با این فروشنده'
                                  : 'Allow Direct Customer Chat with This Seller'}
                              </div>
                              <p className="text-[11px] text-[#64756d] mt-0.5">
                                {Boolean(sel.allowDirectChat)
                                  ? isFa
                                    ? 'فعال: مشتریان می‌توانند مستقیماً با این غرفه گفتگو و استعلام ثبت کنند (با نظارت کامل ادمین).'
                                    : 'Enabled: Customers can message this store directly (under Admin oversight).'
                                  : isFa
                                  ? 'غیرفعال: تمام پیام‌ها و استعلام‌های این غرفه به‌صورت خودکار به پشتیبانی ادمین هدایت می‌شوند.'
                                  : 'Disabled: Inquiries and chats for this store route to central Admin support.'}
                              </p>
                            </div>
                          </div>

                          <button
                            type="button"
                            role="switch"
                            aria-checked={Boolean(sel.allowDirectChat)}
                            onClick={() =>
                              handleUpdateSellerConfig(sel.uid, {
                                allowDirectChat: !Boolean(sel.allowDirectChat),
                              })
                            }
                            className={`min-h-9 px-3.5 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-2 shrink-0 transition-colors cursor-pointer ${
                              Boolean(sel.allowDirectChat)
                                ? 'border-[#304b3d] bg-[#304b3d] text-white'
                                : 'border-[#dce4db] bg-[#f7f6f2] text-[#4c5e56] hover:border-[#91ad98]'
                            }`}
                          >
                            <span
                              className={`w-2.5 h-2.5 rounded-full ${
                                Boolean(sel.allowDirectChat) ? 'bg-emerald-300' : 'bg-[#9aa9a1]'
                              }`}
                            />
                            <span>
                              {Boolean(sel.allowDirectChat)
                                ? isFa
                                  ? 'چت مستقیم فعال'
                                  : 'Direct Chat On'
                                : isFa
                                ? 'چت مستقیم غیرفعال'
                                : 'Direct Chat Off'}
                            </span>
                          </button>
                        </div>

                        {/* Expanded Panel: Rename Store (Admin Exclusive) + Menu Customization + Category Access */}
                        {isExpanded && (
                          <div className="pt-4 border-t border-[#dce4db] space-y-5">
                            {/* Admin-Only Store Rename */}
                            <div className="rounded-xl border border-[#dce4db] bg-white p-4 space-y-3">
                              <div className="flex items-center justify-between">
                                <h4 className="text-xs font-black text-[#25332d]">
                                  {isFa ? 'ویرایش نام فروشگاه (انحصاری مدیر کل)' : 'Rename Store (Admin Only)'}
                                </h4>
                                <span className="text-[11px] text-[#64756d]">
                                  {isFa ? 'روی محصولات این غرفه نیز اعمال می‌شود' : 'Syncs across store products'}
                                </span>
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                                <label className="space-y-1 block">
                                  <span className="text-[11px] font-bold text-[#4c5e56]">
                                    {isFa ? 'نام فارسی فروشگاه' : 'Store Name (FA)'}
                                  </span>
                                  <input
                                    type="text"
                                    value={nameDraft.displayName}
                                    onChange={(e) =>
                                      setSellerNameDrafts((prev) => ({
                                        ...prev,
                                        [sel.uid]: { ...nameDraft, displayName: e.target.value },
                                      }))
                                    }
                                    className="w-full min-h-9 rounded-lg border border-[#dce4db] bg-[#f7f6f2] px-3 text-xs text-[#25332d]"
                                  />
                                </label>
                                <label className="space-y-1 block">
                                  <span className="text-[11px] font-bold text-[#4c5e56]">
                                    {isFa ? 'شناسه/نام انگلیسی غرفه' : 'Store Name (EN)'}
                                  </span>
                                  <input
                                    type="text"
                                    dir="ltr"
                                    value={nameDraft.displayNameEn}
                                    onChange={(e) =>
                                      setSellerNameDrafts((prev) => ({
                                        ...prev,
                                        [sel.uid]: { ...nameDraft, displayNameEn: e.target.value },
                                      }))
                                    }
                                    className="w-full min-h-9 rounded-lg border border-[#dce4db] bg-[#f7f6f2] px-3 text-xs font-mono text-[#25332d]"
                                  />
                                </label>
                                <button
                                  type="button"
                                  disabled={savingSellerNameUid === sel.uid}
                                  onClick={() => handleSaveSellerStoreName(sel)}
                                  className="min-h-9 px-4 py-2 rounded-lg bg-[#304b3d] text-white text-xs font-bold hover:bg-[#24392e] disabled:opacity-50 cursor-pointer"
                                >
                                  {savingSellerNameUid === sel.uid
                                    ? isFa
                                      ? 'در حال ثبت...'
                                      : 'Saving...'
                                    : isFa
                                    ? 'ثبت نام جدید فروشگاه'
                                    : 'Save Store Name'}
                                </button>
                              </div>
                            </div>

                            {/* Allowed Categories */}
                            <div className="rounded-xl border border-[#dce4db] bg-white p-4 space-y-4">
                              <div className="rounded-xl border border-[#dce4db] bg-[#f7f6f2] p-3.5 space-y-2">
                                <p className="text-xs font-bold text-[#25332d]">
                                  {isFa ? 'دسته‌های مجاز برای ثبت محصول توسط این غرفه:' : 'Allowed upload categories:'}
                                </p>
                                <div className="flex flex-wrap gap-4">
                                  {categories.map((cat) => {
                                    const allowed = sellerCategoryAccess[sel.uid] ?? allowedProductCategories(sel, categories);
                                    return (
                                      <label key={cat.slug} className="flex items-center gap-2 text-xs text-[#25332d] cursor-pointer">
                                        <input
                                          type="checkbox"
                                          checked={allowed.includes(cat.slug)}
                                          onChange={(event) =>
                                            setSellerCategoryAccess((prev) => ({
                                              ...prev,
                                              [sel.uid]: event.target.checked
                                                ? [...new Set([...allowed, cat.slug])]
                                                : allowed.filter((id) => id !== cat.slug),
                                            }))
                                          }
                                        />
                                        <span>
                                          {isFa ? cat.nameFa : cat.nameEn}
                                          {!cat.isActive && ` (${isFa ? 'غیرفعال' : 'inactive'})`}
                                        </span>
                                      </label>
                                    );
                                  })}
                                </div>
                              </div>

                              <div className="flex justify-end">
                                <button
                                  type="button"
                                  onClick={() => handleSaveSellerCategories(sel)}
                                  disabled={savingMenuUid === sel.uid}
                                  className="min-h-10 px-5 py-2 rounded-xl bg-[#304b3d] hover:bg-[#24392e] text-white text-xs font-bold flex items-center gap-2 disabled:opacity-50 cursor-pointer"
                                >
                                  <Check className="w-4 h-4" />
                                  <span>
                                    {savingMenuUid === sel.uid
                                      ? isFa
                                        ? 'در حال ذخیره...'
                                        : 'Saving...'
                                      : isFa
                                      ? 'ذخیره دسته‌های مجاز غرفه'
                                      : 'Save Category Access'}
                                  </span>
                                </button>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  });
                })()}
              </div>
            </div>
          )}

          {/* SUB-TAB 1B: USERS & ROLE MANAGEMENT (OVERHAULED) */}
          {opsSubTab === 'users' && (() => {
            const totalUsersCount = usersList.length;
            const regularUsersCount = usersList.filter((u) => u.role === 'visitor').length;
            const activeSellersCount = usersList.filter((u) => u.role === 'seller').length;
            const suspendedUsersCount = usersList.filter((u) => u.isSuspended).length;

            const roleBadgeInfo = (role: UserRole) => {
              if (role === 'admin') {
                return {
                  label: isFa ? 'مدیر کل' : 'Admin',
                  className: 'bg-[#25332d] text-white border-[#25332d]',
                };
              }
              if (role === 'seller') {
                return {
                  label: isFa ? 'فروشنده' : 'Seller',
                  className: 'bg-[#eff4ff] text-[#1f66ff] border-[#1f66ff]/25',
                };
              }
              return {
                label: isFa ? 'کاربر عادی' : 'Regular User',
                className: 'bg-[#f4f5f2] text-[#4c5e56] border-[#dce4db]',
              };
            };

            return (
              <div className="rounded-2xl border border-[#dce4db] bg-white p-5 space-y-5">
                {/* Header & Summary Strip */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-[#eceee9]">
                  <div>
                    <h3 className="text-sm font-black text-[#25332d] flex items-center gap-2">
                      <UserCheck className="w-5 h-5 text-[#304b3d]" />
                      <span>{isFa ? 'مدیریت یکپارچه کاربران و ارتقای نقش' : 'Unified Users & Role Management'}</span>
                    </h3>
                    <p className="text-xs text-[#64756d] mt-1">
                      {isFa
                        ? 'ثبت‌نام عمومی فقط با نقش کاربر عادی انجام می‌شود؛ در این بخش می‌توانید حساب‌ها را جستجو، به فروشنده ارتقا، پیام مستقیم ارسال یا مسدود کنید.'
                        : 'Public signups always begin as regular users. Search, promote to seller, message, or suspend accounts here.'}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => loadUsersData()}
                    disabled={usersLoading}
                    className="min-h-10 px-3.5 py-2 rounded-xl border border-[#dce4db] bg-[#f7f6f2] hover:bg-[#edf2eb] text-xs font-bold text-[#25332d] flex items-center gap-1.5 self-start lg:self-auto cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${usersLoading ? 'animate-spin' : ''}`} />
                    <span>{isFa ? 'بروزرسانی لیست' : 'Refresh List'}</span>
                  </button>
                </div>

                {/* Compact KPI Filter Cards */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {(
                    [
                      {
                        key: 'all',
                        label: isFa ? 'کل حساب‌ها' : 'All Users',
                        count: totalUsersCount,
                        accent: 'text-[#25332d]',
                      },
                      {
                        key: 'visitor',
                        label: isFa ? 'کاربران عادی' : 'Regular Users',
                        count: regularUsersCount,
                        accent: 'text-[#4c5e56]',
                      },
                      {
                        key: 'seller',
                        label: isFa ? 'فروشندگان' : 'Sellers',
                        count: activeSellersCount,
                        accent: 'text-[#1f66ff]',
                      },
                      {
                        key: 'suspended',
                        label: isFa ? 'مسدودشده' : 'Suspended',
                        count: suspendedUsersCount,
                        accent: 'text-rose-700',
                      },
                    ] as const
                  ).map((kpi) => {
                    const active = userRoleFilter === kpi.key;
                    return (
                      <button
                        key={kpi.key}
                        type="button"
                        onClick={() => setUserRoleFilter(kpi.key)}
                        className={`rounded-xl border p-3 text-start transition-colors cursor-pointer ${
                          active
                            ? 'border-[#304b3d] bg-[#edf2eb]'
                            : 'border-[#dce4db] bg-[#fbfbf9] hover:border-[#91ad98]'
                        }`}
                      >
                        <div className="text-[11px] font-bold text-[#64756d]">{kpi.label}</div>
                        <div className={`mt-1 text-lg font-black tabular-nums ${kpi.accent}`}>{kpi.count}</div>
                      </button>
                    );
                  })}
                </div>

                {/* Search & Filter Toolbar */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="relative flex-1 sm:max-w-sm">
                    <Search className="w-4 h-4 text-[#73847b] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      placeholder={
                        isFa ? 'جستجو با نام، ایمیل، موبایل یا شناسه...' : 'Search name, email, phone, or UID...'
                      }
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-[#f7f6f2] pr-9 pl-3 py-2 text-xs text-[#25332d]"
                    />
                  </div>
                  <span className="text-xs font-bold text-[#64756d] tabular-nums">
                    {isFa
                      ? `نمایش ${filteredUsers.length} از ${totalUsersCount} حساب`
                      : `Showing ${filteredUsers.length} of ${totalUsersCount}`}
                  </span>
                </div>

                {usersLoading ? (
                  <div className="py-12 text-center text-xs text-[#64756d]">
                    {isFa ? 'در حال دریافت لیست کاربران...' : 'Loading users...'}
                  </div>
                ) : filteredUsers.length === 0 ? (
                  <div className="py-12 rounded-xl border border-dashed border-[#dce4db] bg-[#fbfbf9] text-center text-xs text-[#64756d]">
                    {isFa ? 'هیچ کاربری با فیلتر فعلی یافت نشد.' : 'No users match current filters.'}
                  </div>
                ) : (
                  <>
                    {/* Desktop Table View */}
                    <div className="hidden md:block overflow-x-auto rounded-xl border border-[#dce4db]">
                      <table className="w-full text-xs text-start border-collapse">
                        <thead className="bg-[#f7f6f2] border-b border-[#dce4db] text-[#4c5e56]">
                          <tr>
                            <th className="px-4 py-3 font-black text-start">{isFa ? 'کاربر' : 'User'}</th>
                            <th className="px-4 py-3 font-black text-start">{isFa ? 'اطلاعات تماس' : 'Contact'}</th>
                            <th className="px-4 py-3 font-black text-start">{isFa ? 'نقش و وضعیت' : 'Role & Status'}</th>
                            <th className="px-4 py-3 font-black text-start">{isFa ? 'تاریخ عضویت' : 'Joined'}</th>
                            <th className="px-4 py-3 font-black text-end">{isFa ? 'عملیات و تغییر نقش' : 'Actions'}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#eceee9] bg-white">
                          {filteredUsers.map((u) => {
                            const isSelf = Boolean(currentAdmin && currentAdmin.uid === u.uid);
                            const isAdminUser = u.role === 'admin';
                            const badge = roleBadgeInfo(u.role);
                            const isUpdating = roleUpdatingUid === u.uid;
                            return (
                              <tr key={u.uid} className="hover:bg-[#fbfbf9] transition-colors">
                                <td className="px-4 py-3 align-middle">
                                  <div className="flex items-center gap-3">
                                    <div className="w-9 h-9 rounded-xl bg-[#edf2eb] border border-[#dce4db] flex items-center justify-center text-[#304b3d] font-black text-xs shrink-0">
                                      {u.displayName ? (
                                        u.displayName.charAt(0).toUpperCase()
                                      ) : (
                                        <User className="w-4 h-4" />
                                      )}
                                    </div>
                                    <div className="min-w-0">
                                      <div className="font-bold text-[#25332d] flex items-center gap-1.5">
                                        <span className="truncate max-w-[180px]">{u.displayName || u.email}</span>
                                        {isSelf && (
                                          <span className="text-[10px] font-bold text-[#304b3d]">
                                            ({isFa ? 'شما' : 'You'})
                                          </span>
                                        )}
                                      </div>
                                      {u.displayNameEn && (
                                        <div className="text-[11px] text-[#64756d]" dir="ltr">
                                          {u.displayNameEn}
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                </td>

                                <td className="px-4 py-3 align-middle">
                                  <div className="font-mono text-[11px] text-[#25332d]" dir="ltr">
                                    {u.email}
                                  </div>
                                  {u.phoneNumber && (
                                    <div className="text-[11px] text-[#64756d] mt-0.5 tabular-nums" dir="ltr">
                                      {u.phoneNumber}
                                    </div>
                                  )}
                                </td>

                                <td className="px-4 py-3 align-middle">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span
                                      className={`inline-flex items-center px-2.5 py-1 rounded-lg border text-[11px] font-bold ${badge.className}`}
                                    >
                                      {badge.label}
                                    </span>
                                    {u.isSuspended ? (
                                      <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-50 border border-rose-200 text-[11px] font-bold text-rose-700">
                                        <Ban className="w-3 h-3" />
                                        {isFa ? 'مسدود' : 'Banned'}
                                      </span>
                                    ) : (
                                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                                        <CheckCircle2 className="w-3.5 h-3.5" />
                                        {isFa ? 'فعال' : 'Active'}
                                      </span>
                                    )}
                                  </div>
                                </td>

                                <td className="px-4 py-3 align-middle text-[11px] text-[#64756d] tabular-nums">
                                  {u.createdAt ? formatDate(u.createdAt) : '—'}
                                </td>

                                <td className="px-4 py-3 align-middle">
                                  <div className="flex items-center justify-end gap-1.5 flex-wrap">
                                    {isAdminUser || isSelf ? (
                                      <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#edf2eb] text-[#304b3d] text-[11px] font-bold">
                                        <Shield className="w-3.5 h-3.5" />
                                        {isFa ? 'حساب مدیریتی محافظت‌شده' : 'Protected Admin'}
                                      </span>
                                    ) : (
                                      <>
                                        {u.role === 'visitor' ? (
                                          <button
                                            type="button"
                                            disabled={isUpdating}
                                            onClick={() => handleRoleChange(u.uid, 'seller')}
                                            className="min-h-8 px-3 py-1.5 rounded-lg bg-[#304b3d] hover:bg-[#24392e] text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                                          >
                                            {isUpdating
                                              ? '...'
                                              : isFa
                                              ? 'ارتقا به فروشنده'
                                              : 'Promote to Seller'}
                                          </button>
                                        ) : (
                                          <>
                                            <button
                                              type="button"
                                              onClick={() => {
                                                setCompanySearchQuery(u.email || u.displayName || '');
                                                setExpandedSellerUid(u.uid);
                                                setOpsSubTab('sellers');
                                              }}
                                              className="min-h-8 px-2.5 py-1.5 rounded-lg border border-[#bdd1c3] bg-[#edf5ef] hover:bg-[#dfeee3] text-[#285e3c] text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                                            >
                                              <Store className="w-3.5 h-3.5" />
                                              <span>{isFa ? 'مدیریت غرفه' : 'Store Settings'}</span>
                                            </button>
                                            <button
                                              type="button"
                                              disabled={isUpdating}
                                              onClick={() => handleRoleChange(u.uid, 'visitor')}
                                              className="min-h-8 px-2.5 py-1.5 rounded-lg border border-[#dce4db] bg-white hover:bg-[#f7f6f2] text-[#4c5e56] text-[11px] font-bold cursor-pointer disabled:opacity-50"
                                            >
                                              {isUpdating ? '...' : isFa ? 'کاربر عادی' : 'Set Visitor'}
                                            </button>
                                          </>
                                        )}

                                        <button
                                          type="button"
                                          onClick={() => {
                                            setDirectMsgCustomer(u);
                                            setDirectMsgDraft('');
                                          }}
                                          title={isFa ? 'ارسال پیام مستقیم' : 'Send Direct Message'}
                                          className="min-h-8 p-2 rounded-lg border border-[#dce4db] bg-white hover:border-[#304b3d] text-[#304b3d] cursor-pointer"
                                        >
                                          <Send className={`w-3.5 h-3.5 ${isFa ? '-scale-x-100' : ''}`} />
                                        </button>

                                        {u.isSuspended ? (
                                          <button
                                            type="button"
                                            onClick={() => handleUnbanCustomer(u)}
                                            title={isFa ? 'رفع مسدودیت' : 'Unban'}
                                            className="min-h-8 p-2 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 cursor-pointer"
                                          >
                                            <Unlock className="w-3.5 h-3.5" />
                                          </button>
                                        ) : (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setBanTargetCustomer(u);
                                              setBanReasonDraft(u.banReason || '');
                                            }}
                                            title={isFa ? 'مسدودسازی حساب' : 'Ban Account'}
                                            className="min-h-8 p-2 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer"
                                          >
                                            <Ban className="w-3.5 h-3.5" />
                                          </button>
                                        )}
                                      </>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    {/* Mobile Card View */}
                    <div className="md:hidden space-y-2.5 max-h-[60vh] overflow-y-auto">
                      {filteredUsers.map((u) => {
                        const isSelf = Boolean(currentAdmin && currentAdmin.uid === u.uid);
                        const isAdminUser = u.role === 'admin';
                        const badge = roleBadgeInfo(u.role);
                        const isUpdating = roleUpdatingUid === u.uid;
                        return (
                          <div
                            key={u.uid}
                            className="p-3.5 rounded-xl border border-[#dce4db] bg-[#fbfbf9] space-y-3"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className="w-9 h-9 rounded-xl bg-[#edf2eb] border border-[#dce4db] flex items-center justify-center text-[#304b3d] font-black text-xs shrink-0">
                                  {u.displayName ? u.displayName.charAt(0).toUpperCase() : <User className="w-4 h-4" />}
                                </div>
                                <div className="min-w-0">
                                  <div className="font-bold text-xs text-[#25332d] truncate">
                                    {u.displayName || u.email}
                                    {isSelf ? ` (${isFa ? 'شما' : 'You'})` : ''}
                                  </div>
                                  <div className="font-mono text-[11px] text-[#64756d] truncate" dir="ltr">
                                    {u.email}
                                  </div>
                                  {u.phoneNumber && (
                                    <div className="text-[11px] text-[#64756d] tabular-nums" dir="ltr">
                                      {u.phoneNumber}
                                    </div>
                                  )}
                                </div>
                              </div>
                              <span
                                className={`shrink-0 px-2 py-0.5 rounded-lg border text-[10px] font-bold ${badge.className}`}
                              >
                                {badge.label}
                              </span>
                            </div>

                            {!isAdminUser && !isSelf && (
                              <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#eceee9]">
                                {u.role === 'visitor' ? (
                                  <button
                                    type="button"
                                    disabled={isUpdating}
                                    onClick={() => handleRoleChange(u.uid, 'seller')}
                                    className="flex-1 min-h-9 px-3 rounded-lg bg-[#304b3d] text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                                  >
                                    {isUpdating ? '...' : isFa ? 'ارتقا به فروشنده' : 'Make Seller'}
                                  </button>
                                ) : (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setCompanySearchQuery(u.email || u.displayName || '');
                                        setExpandedSellerUid(u.uid);
                                        setOpsSubTab('sellers');
                                      }}
                                      className="flex-1 min-h-9 px-2.5 rounded-lg border border-[#bdd1c3] bg-[#edf5ef] text-[#285e3c] text-[11px] font-bold cursor-pointer"
                                    >
                                      {isFa ? 'مدیریت غرفه' : 'Store'}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isUpdating}
                                      onClick={() => handleRoleChange(u.uid, 'visitor')}
                                      className="min-h-9 px-2.5 rounded-lg border border-[#dce4db] bg-white text-[#4c5e56] text-[11px] font-bold cursor-pointer disabled:opacity-50"
                                    >
                                      {isUpdating ? '...' : isFa ? 'کاربر عادی' : 'Visitor'}
                                    </button>
                                  </>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDirectMsgCustomer(u);
                                    setDirectMsgDraft('');
                                  }}
                                  className="min-h-9 px-2.5 rounded-lg border border-[#dce4db] bg-white text-[#304b3d] cursor-pointer"
                                  aria-label={isFa ? 'پیام مستقیم' : 'Direct Message'}
                                >
                                  <Send className={`w-3.5 h-3.5 ${isFa ? '-scale-x-100' : ''}`} />
                                </button>
                                {u.isSuspended ? (
                                  <button
                                    type="button"
                                    onClick={() => handleUnbanCustomer(u)}
                                    className="min-h-9 px-2.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 text-[11px] font-bold cursor-pointer"
                                  >
                                    {isFa ? 'رفع مسدودیت' : 'Unban'}
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setBanTargetCustomer(u);
                                      setBanReasonDraft(u.banReason || '');
                                    }}
                                    className="min-h-9 px-2.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 cursor-pointer"
                                    aria-label={isFa ? 'مسدودسازی' : 'Ban'}
                                  >
                                    <Ban className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            );
          })()}

          {/* SUB-TAB 1B-2: CUSTOMERS & BUYERS MANAGEMENT */}
          {opsSubTab === 'customers' && (
            <div className="rounded-2xl border border-[#dce4db] bg-white p-5 space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-[#eceee9]">
                <div>
                  <h3 className="text-sm font-black text-[#25332d] flex items-center gap-2">
                    <Users className="w-4 h-4 text-[#304b3d]" />
                    <span>
                      {isFa ? 'مدیریت مشتریان، خریداران و مسدودسازی حساب‌ها' : 'Customer Management & Account Bans'}
                    </span>
                  </h3>
                  <p className="text-xs text-[#64756d] mt-0.5">
                    {isFa
                      ? 'مشاهده اطلاعات تماس، آمار سفارش‌ها، ارسال پیام مستقیم و مسدودسازی یا رفع مسدودیت مشتریان.'
                      : 'View customer contact info, order totals, send direct messages, or ban/unban accounts.'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1 rounded-xl border border-[#dce4db] bg-[#f7f6f2] p-1">
                    {(
                      [
                        { id: 'all', fa: 'همه', en: 'All' },
                        { id: 'active', fa: 'فعال', en: 'Active' },
                        { id: 'banned', fa: 'مسدودشده', en: 'Banned' },
                      ] as const
                    ).map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setCustomerStatusFilter(st.id)}
                        className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                          customerStatusFilter === st.id
                            ? 'bg-[#304b3d] text-white'
                            : 'text-[#4c5e56] hover:text-[#25332d]'
                        }`}
                      >
                        {isFa ? st.fa : st.en}
                      </button>
                    ))}
                  </div>

                  <div className="relative w-full sm:w-64">
                    <Search className="w-4 h-4 text-[#73847b] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      placeholder={isFa ? 'جستجوی نام، ایمیل یا تلفن...' : 'Search name, email, phone...'}
                      value={customerSearch}
                      onChange={(e) => setCustomerSearch(e.target.value)}
                      className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-[#f7f6f2] pr-9 pl-3 py-2 text-xs text-[#25332d]"
                    />
                  </div>
                </div>
              </div>

              {(() => {
                const filteredCustomers = customersList.filter((c) => {
                  if (customerStatusFilter === 'active' && c.isSuspended) return false;
                  if (customerStatusFilter === 'banned' && !c.isSuspended) return false;
                  const q = customerSearch.trim().toLowerCase();
                  if (!q) return true;
                  return (
                    (c.displayName || '').toLowerCase().includes(q) ||
                    (c.email || '').toLowerCase().includes(q) ||
                    (c.phoneNumber || '').toLowerCase().includes(q) ||
                    (c.location || '').toLowerCase().includes(q)
                  );
                });

                if (usersLoading || ordersLoading) {
                  return (
                    <div className="py-12 text-center text-xs text-[#64756d]">
                      {isFa ? 'در حال بارگذاری اطلاعات مشتریان و سفارش‌ها...' : 'Loading customers and orders...'}
                    </div>
                  );
                }

                if (filteredCustomers.length === 0) {
                  return (
                    <div className="py-12 text-center text-xs text-[#64756d] border border-dashed border-[#dce4db] rounded-2xl">
                      {isFa ? 'مشتری با این مشخصات یافت نشد.' : 'No customers matched the filter.'}
                    </div>
                  );
                }

                return (
                  <div className="space-y-2.5 max-h-[60vh] overflow-y-auto">
                    {filteredCustomers.map((customer) => {
                      const stats = ordersByUserId[customer.uid] || { count: 0, totalAmount: 0 };
                      return (
                        <div
                          key={customer.uid}
                          className={`p-4 rounded-2xl border transition-colors space-y-3 ${
                            customer.isSuspended
                              ? 'border-rose-200 bg-rose-50/40'
                              : 'border-[#dce4db] bg-[#fbfbf9]'
                          }`}
                        >
                          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                            <div className="flex items-start gap-3 min-w-0">
                              <div className="w-10 h-10 rounded-xl bg-[#edf2eb] border border-[#dce4db] flex items-center justify-center text-[#304b3d] font-black text-sm shrink-0">
                                {customer.displayName ? (
                                  customer.displayName.charAt(0).toUpperCase()
                                ) : (
                                  <User className="w-4 h-4" />
                                )}
                              </div>
                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-xs font-black text-[#25332d]">
                                    {customer.displayName || customer.email}
                                  </span>
                                  {customer.isSuspended ? (
                                    <span className="px-2 py-0.5 rounded-lg bg-rose-100 text-rose-700 text-[11px] font-bold">
                                      {isFa ? 'مسدودشده' : 'Banned'}
                                    </span>
                                  ) : (
                                    <span className="px-2 py-0.5 rounded-lg bg-[#edf5ef] text-[#285e3c] text-[11px] font-bold">
                                      {isFa ? 'فعال' : 'Active'}
                                    </span>
                                  )}
                                </div>

                                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#64756d]">
                                  <span className="font-mono">{customer.email}</span>
                                  <span className="flex items-center gap-1 tabular-nums">
                                    <Phone className="w-3 h-3" />
                                    {customer.phoneNumber || (isFa ? 'تلفن ثبت نشده' : 'No phone')}
                                  </span>
                                  <span className="flex items-center gap-1">
                                    <MapPin className="w-3 h-3" />
                                    {customer.location || (isFa ? 'موقعیت ثبت نشده' : 'No location')}
                                  </span>
                                  <span className="tabular-nums">
                                    {isFa ? 'عضویت:' : 'Joined:'}{' '}
                                    {customer.createdAt
                                      ? new Date(customer.createdAt).toLocaleDateString(isFa ? 'fa-IR' : 'en-US')
                                      : '—'}
                                  </span>
                                </div>

                                {customer.isSuspended && customer.banReason && (
                                  <div className="text-[11px] font-bold text-rose-700 pt-0.5">
                                    {isFa ? `دلیل مسدودیت: ${customer.banReason}` : `Ban reason: ${customer.banReason}`}
                                  </div>
                                )}
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              <div className="px-3 py-1.5 rounded-xl border border-[#dce4db] bg-white text-[11px] font-bold text-[#25332d] flex items-center gap-1.5 tabular-nums">
                                <ShoppingBag className="w-3.5 h-3.5 text-[#304b3d]" />
                                <span>
                                  {stats.count} {isFa ? 'سفارش' : 'orders'}
                                </span>
                                <span className="text-[#91ad98]">·</span>
                                <span className="text-[#304b3d]">
                                  {stats.totalAmount.toLocaleString(isFa ? 'fa-IR' : 'en-US')}{' '}
                                  {isFa ? 'تومان' : 'Tomans'}
                                </span>
                              </div>

                              <button
                                type="button"
                                onClick={() => {
                                  setDirectMsgCustomer(customer);
                                  setDirectMsgDraft('');
                                }}
                                className="min-h-9 px-3 py-1.5 rounded-xl border border-[#dce4db] bg-white text-xs font-bold text-[#304b3d] hover:border-[#304b3d] flex items-center gap-1.5 cursor-pointer"
                              >
                                <Send className={`w-3.5 h-3.5 ${isFa ? '-scale-x-100' : ''}`} />
                                <span>{isFa ? 'ارسال پیام' : 'Message'}</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedAdminChatThreadId(customer.uid);
                                  setOpsSubTab('messages');
                                }}
                                title={isFa ? 'مشاهده ترد گفتگو در پنل چت' : 'Open thread in chats'}
                                className="min-h-9 px-2.5 py-1.5 rounded-xl border border-[#dce4db] bg-white text-xs font-bold text-[#4c5e56] hover:border-[#304b3d] hover:text-[#25332d] flex items-center gap-1 cursor-pointer"
                              >
                                <MessageSquare className="w-3.5 h-3.5" />
                              </button>

                              {customer.isSuspended ? (
                                <button
                                  type="button"
                                  onClick={() => handleUnbanCustomer(customer)}
                                  className="min-h-9 px-3 py-1.5 rounded-xl border border-[#bdd1c3] bg-[#edf5ef] text-xs font-bold text-[#285e3c] hover:bg-[#dcebe0] flex items-center gap-1.5 cursor-pointer"
                                >
                                  <Unlock className="w-3.5 h-3.5" />
                                  <span>{isFa ? 'رفع مسدودیت' : 'Unban'}</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setBanTargetCustomer(customer);
                                    setBanReasonDraft('');
                                  }}
                                  className="min-h-9 px-3 py-1.5 rounded-xl border border-rose-200 bg-rose-50 text-xs font-bold text-rose-700 hover:bg-rose-100 flex items-center gap-1.5 cursor-pointer"
                                >
                                  <Ban className="w-3.5 h-3.5" />
                                  <span>{isFa ? 'مسدودسازی' : 'Ban'}</span>
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          )}

          {/* SUB-TAB 1C: CHAT ROUTING, SILENT OVERSIGHT & SUPPORT MESSAGES */}
          {opsSubTab === 'messages' && (
            <ContactMessagesPanel
              language={isFa ? 'fa' : 'en'}
              initialThreadId={selectedAdminChatThreadId}
            />
          )}

          {/* SUB-TAB 1D: REVIEWS MODERATION */}
          {opsSubTab === 'reviews' && <ReviewManagementPanel language={isFa ? 'fa' : 'en'} />}
        </div>
      )}

      {/* ================================================================= */}
      {/* SECTION 2: CATALOG, MODERATION, ANALYTICS & MAINTENANCE           */}
      {/* ================================================================= */}
      {activeSection === 'catalog' && (
        <div className="space-y-5">
          {/* Segmented Sub-navigation */}
          <nav
            aria-label={isFa ? 'زیربخش‌های کاتالوگ و تحلیل' : 'Catalog sub-navigation'}
            className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-[#dce4db] bg-white p-2"
          >
            <button
              type="button"
              onClick={() => setCatalogSubTab('moderation')}
              className={`min-h-10 flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                catalogSubTab === 'moderation' ? 'bg-[#304b3d] text-white' : 'text-[#4c5e56] hover:bg-[#f7f6f2]'
              }`}
            >
              <Shield className="w-4 h-4" />
              <span>
                {isFa ? `صف تایید محصولات (${pendingProducts.length})` : `Approvals (${pendingProducts.length})`}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setCatalogSubTab('catalog')}
              className={`min-h-10 flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                catalogSubTab === 'catalog' ? 'bg-[#304b3d] text-white' : 'text-[#4c5e56] hover:bg-[#f7f6f2]'
              }`}
            >
              <Layers className="w-4 h-4" />
              <span>{isFa ? `مدیریت کل کالاها (${products.length})` : `All Products (${products.length})`}</span>
            </button>

            <button
              type="button"
              onClick={() => setCatalogSubTab('stock')}
              className={`min-h-10 flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                catalogSubTab === 'stock'
                  ? 'bg-[#304b3d] text-white'
                  : expiredRenewableProducts.length > 0
                  ? 'bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100'
                  : 'text-[#4c5e56] hover:bg-[#f7f6f2]'
              }`}
            >
              <Package className="w-4 h-4" />
              <span>
                {isFa
                  ? `ناموجود و منقضی (${outOfStockProducts.length})`
                  : `Out of Stock (${outOfStockProducts.length})`}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setCatalogSubTab('categories')}
              className={`min-h-10 flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                catalogSubTab === 'categories' ? 'bg-[#304b3d] text-white' : 'text-[#4c5e56] hover:bg-[#f7f6f2]'
              }`}
            >
              <FolderKanban className="w-4 h-4" />
              <span>{isFa ? `دسته‌بندی‌ها و فیلترها (${categories.length})` : `Categories (${categories.length})`}</span>
            </button>

            <button
              type="button"
              onClick={() => setCatalogSubTab('banners')}
              className={`min-h-10 flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                catalogSubTab === 'banners' ? 'bg-[#304b3d] text-white' : 'text-[#4c5e56] hover:bg-[#f7f6f2]'
              }`}
            >
              <Sparkles className="w-4 h-4" />
              <span>{isFa ? `بنرهای صفحه دکور (${heroSlides.length})` : `Hero Banners (${heroSlides.length})`}</span>
            </button>

            <button
              type="button"
              onClick={() => setCatalogSubTab('upload')}
              className={`min-h-10 flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                catalogSubTab === 'upload' ? 'bg-[#304b3d] text-white' : 'text-[#4c5e56] hover:bg-[#f7f6f2]'
              }`}
            >
              <Upload className="w-4 h-4" />
              <span>{isFa ? 'ثبت مستقیم کالا' : 'Direct Upload'}</span>
            </button>

            <button
              type="button"
              onClick={() => setCatalogSubTab('analytics')}
              className={`min-h-10 flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                catalogSubTab === 'analytics' ? 'bg-[#304b3d] text-white' : 'text-[#4c5e56] hover:bg-[#f7f6f2]'
              }`}
            >
              <TrendingUp className="w-4 h-4" />
              <span>{isFa ? 'آمار و تعاملات' : 'Analytics'}</span>
            </button>

            <button
              type="button"
              onClick={() => setCatalogSubTab('oversight')}
              className={`min-h-10 flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                catalogSubTab === 'oversight' ? 'bg-[#304b3d] text-white' : 'text-[#4c5e56] hover:bg-[#f7f6f2]'
              }`}
            >
              <BarChart3 className="w-4 h-4" />
              <span>{isFa ? 'نظارت و گزارش‌دهی' : 'Oversight & Reports'}</span>
            </button>

            <button
              type="button"
              onClick={() => setCatalogSubTab('maintenance')}
              className={`min-h-10 flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                catalogSubTab === 'maintenance' ? 'bg-[#304b3d] text-white' : 'text-[#4c5e56] hover:bg-[#f7f6f2]'
              }`}
            >
              <HardDrive className="w-4 h-4" />
              <span>{isFa ? 'نگهداری پایگاه‌داده' : 'Maintenance'}</span>
            </button>

            <button
              type="button"
              onClick={() => setCatalogSubTab('seo')}
              className={`min-h-10 flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                catalogSubTab === 'seo' ? 'bg-[#304b3d] text-white' : 'text-[#4c5e56] hover:bg-[#f7f6f2]'
              }`}
            >
              <Globe className="w-4 h-4" />
              <span>{isFa ? 'سئو و محتوا' : 'SEO & Content'}</span>
            </button>

            <button
              type="button"
              onClick={() => setCatalogSubTab('logs')}
              className={`min-h-10 flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                catalogSubTab === 'logs' ? 'bg-[#304b3d] text-white' : 'text-[#4c5e56] hover:bg-[#f7f6f2]'
              }`}
            >
              <Terminal className="w-4 h-4" />
              <span>{isFa ? 'لاگ‌های سرور' : 'Server Logs'}</span>
            </button>
          </nav>

          {/* SUB-TAB 2A: MODERATION QUEUE */}
          {catalogSubTab === 'moderation' && (
            <div className="rounded-2xl border border-[#dce4db] bg-white p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#eceee9]">
                <div>
                  <h3 className="text-sm font-black text-[#25332d]">
                    {isFa ? 'صف بررسی، تایید و رد محصولات فروشندگان' : 'Seller Product Moderation Queue'}
                  </h3>
                  <p className="text-xs text-[#64756d] mt-0.5">
                    {isFa
                      ? 'محصولات ثبت‌شده توسط فروشندگان پس از تایید شما منتشر می‌شوند؛ در صورت رد با دلیل، فروشنده علت را دیده و اصلاح می‌کند.'
                      : 'Approve or reject seller uploads with a clear reason so sellers can fix and resubmit.'}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 rounded-xl border border-[#dce4db] bg-[#f7f6f2] p-1">
                  <button
                    type="button"
                    onClick={() => setModerationQueueView('pending')}
                    className={`min-h-8 px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer tabular-nums ${
                      moderationQueueView === 'pending'
                        ? 'bg-[#304b3d] text-white'
                        : 'text-[#4c5e56] hover:text-[#25332d]'
                    }`}
                  >
                    {isFa ? `در انتظار تایید (${pendingProducts.length})` : `Pending (${pendingProducts.length})`}
                  </button>
                  <button
                    type="button"
                    onClick={() => setModerationQueueView('rejected')}
                    className={`min-h-8 px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer tabular-nums ${
                      moderationQueueView === 'rejected'
                        ? 'bg-rose-700 text-white'
                        : 'text-[#4c5e56] hover:text-[#25332d]'
                    }`}
                  >
                    {isFa ? `رد شده‌ها (${rejectedProducts.length})` : `Rejected (${rejectedProducts.length})`}
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                {moderationQueueView === 'pending' ? (
                  pendingProducts.length > 0 ? (
                    pendingProducts.map((prod) => (
                      <div
                        key={prod.id}
                        className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                          prod.hasNudity ? 'border-rose-300 bg-rose-50/50' : 'border-[#dce4db] bg-[#fbfbf9]'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <div className="w-20 h-20 rounded-xl overflow-hidden shrink-0 bg-[#f7f6f2] border border-[#dce4db] flex items-center justify-center">
                            {prod.imageUrl ? (
                              <img src={prod.imageUrl} alt="" className="w-full h-full object-cover" />
                            ) : (
                              <ImageIcon className="w-6 h-6 text-[#84958c]" />
                            )}
                          </div>
                          <div className="space-y-1">
                            <div className="text-xs font-bold text-[#25332d] flex flex-wrap items-center gap-2">
                              <span>{isFa ? prod.titleFa : prod.titleEn}</span>
                              {prod.hasNudity && (
                                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-700">
                                  <AlertTriangle className="w-3.5 h-3.5" />
                                  <span>{isFa ? 'هشدار محتوای تصویر' : 'Content Flag'}</span>
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-[#64756d]">
                              {prod.category} · {prod.material} · {isFa ? 'فروشگاه:' : 'Store:'} {prod.sellerName}
                              {prod.width && prod.height ? ` · ${prod.width}×${prod.height}cm` : ''}
                            </div>
                            {prod.tags?.length > 0 && (
                              <div className="flex flex-wrap gap-1.5 text-[11px] text-[#526e5c]">
                                {prod.tags.map((t) => (
                                  <span key={t}>#{t}</span>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 self-end sm:self-auto shrink-0">
                          <button
                            type="button"
                            onClick={() => (onOpenProduct ? onOpenProduct(prod) : onLaunch(prod.category, prod.id))}
                            className="min-h-9 p-2 rounded-xl border border-[#dce4db] bg-white text-[#4c5e56] hover:text-[#304b3d] cursor-pointer"
                            title={isFa ? 'مشاهده صفحه محصول' : 'View Product Details'}
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setAdminEditingProduct(prod)}
                            className="min-h-9 p-2 rounded-xl border border-[#dce4db] bg-white text-[#4c5e56] hover:text-[#304b3d] cursor-pointer"
                            title={isFa ? 'ویرایش مشخصات' : 'Edit Product'}
                          >
                            <Edit className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setRejectTargetProduct(prod);
                              setRejectReasonDraft('');
                            }}
                            className="min-h-9 px-3 py-1.5 rounded-xl border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                            <span>{isFa ? 'رد با دلیل' : 'Reject with Reason'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setAdminDeletingProductConfirm(prod)}
                            className="min-h-9 p-2 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 cursor-pointer"
                            title={isFa ? 'حذف دائم' : 'Delete Permanently'}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await approveProduct(prod.id);
                                triggerFeedback(isFa ? 'محصول تایید و منتشر شد.' : 'Product approved and published.');
                              } catch (err: any) {
                                triggerFeedback(err.message || 'Error approving product', true);
                              }
                            }}
                            className="min-h-9 px-4 py-1.5 rounded-xl bg-[#304b3d] hover:bg-[#24392e] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                          >
                            <Check className="w-4 h-4" />
                            <span>{isFa ? 'تایید انتشار' : 'Approve'}</span>
                          </button>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="py-12 text-center text-xs text-[#64756d] border border-dashed border-[#dce4db] rounded-2xl">
                      {isFa ? 'در حال حاضر هیچ کالایی در صف انتظار تایید نیست.' : 'No pending products in the moderation queue.'}
                    </div>
                  )
                ) : rejectedProducts.length > 0 ? (
                  rejectedProducts.map((prod) => (
                    <div
                      key={prod.id}
                      className="p-4 rounded-2xl border border-rose-200 bg-rose-50/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="flex items-start gap-3">
                        <div className="w-20 h-20 rounded-xl overflow-hidden shrink-0 bg-[#f7f6f2] border border-[#dce4db] flex items-center justify-center">
                          {prod.imageUrl ? (
                            <img src={prod.imageUrl} alt="" className="w-full h-full object-cover" />
                          ) : (
                            <ImageIcon className="w-6 h-6 text-[#84958c]" />
                          )}
                        </div>
                        <div className="space-y-1">
                          <div className="text-xs font-bold text-[#25332d] flex flex-wrap items-center gap-2">
                            <span>{isFa ? prod.titleFa : prod.titleEn}</span>
                            <span className="px-2 py-0.5 rounded-md bg-rose-100 text-rose-800 text-[10px] font-black">
                              {isFa ? 'رد شده' : 'Rejected'}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#64756d]">
                            {prod.category} · {prod.material} · {isFa ? 'فروشگاه:' : 'Store:'} {prod.sellerName}
                          </div>
                          <div className="text-[11px] text-rose-800 bg-white/80 border border-rose-200 rounded-lg px-2.5 py-1.5 mt-1">
                            <span className="font-bold">{isFa ? 'دلیل ثبت‌شده:' : 'Reason:'} </span>
                            <span>{prod.rejectionReason || (isFa ? 'ثبت نشده' : 'Not specified')}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 self-end sm:self-auto shrink-0">
                        <button
                          type="button"
                          onClick={() => setAdminEditingProduct(prod)}
                          className="min-h-9 p-2 rounded-xl border border-[#dce4db] bg-white text-[#4c5e56] hover:text-[#304b3d] cursor-pointer"
                          title={isFa ? 'ویرایش' : 'Edit'}
                        >
                          <Edit className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRejectTargetProduct(prod);
                            setRejectReasonDraft(prod.rejectionReason || '');
                          }}
                          className="min-h-9 px-3 py-1.5 rounded-xl border border-amber-300 bg-white text-amber-800 hover:bg-amber-50 text-xs font-bold cursor-pointer"
                        >
                          {isFa ? 'ویرایش دلیل رد' : 'Edit Reason'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setAdminDeletingProductConfirm(prod)}
                          className="min-h-9 p-2 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 cursor-pointer"
                          title={isFa ? 'حذف دائم' : 'Delete Permanently'}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await approveProduct(prod.id);
                              triggerFeedback(isFa ? 'محصول تایید و منتشر شد.' : 'Product approved and published.');
                            } catch (err: any) {
                              triggerFeedback(err.message || 'Error approving product', true);
                            }
                          }}
                          className="min-h-9 px-4 py-1.5 rounded-xl bg-[#304b3d] hover:bg-[#24392e] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Check className="w-4 h-4" />
                          <span>{isFa ? 'تایید و انتشار' : 'Approve'}</span>
                        </button>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="py-12 text-center text-xs text-[#64756d] border border-dashed border-[#dce4db] rounded-2xl">
                    {isFa ? 'هیچ محصول رد شده‌ای وجود ندارد.' : 'No rejected products.'}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* SUB-TAB 2B: ALL PRODUCTS CATALOG HUB */}
          {catalogSubTab === 'catalog' && (
            <div className="rounded-2xl border border-[#dce4db] bg-white p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h3 className="text-sm font-black text-[#25332d]">
                  {isFa ? 'فهرست جامع محصولات پلتفرم' : 'Complete Platform Catalog'}
                </h3>
                <div className="relative w-full sm:w-72">
                  <Search className="w-4 h-4 text-[#73847b] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    placeholder={isFa ? 'جستجوی عنوان، فروشگاه یا متریال...' : 'Search products or store...'}
                    value={productSearch}
                    onChange={(e) => {
                      setProductSearch(e.target.value);
                      setCatalogPage(1);
                    }}
                    className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-[#f7f6f2] pr-9 pl-3 py-2 text-xs text-[#25332d]"
                  />
                </div>
              </div>

              <div className="space-y-2 max-h-[55vh] overflow-y-auto">
                {filteredProducts.slice((currentCatalogPage - 1) * 20, currentCatalogPage * 20).map((prod) => (
                  <div
                    key={prod.id}
                    className="p-3 rounded-xl border border-[#dce4db] bg-[#fbfbf9] flex items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-xl overflow-hidden shrink-0 flex items-center justify-center bg-[#f7f6f2] border border-[#dce4db]">
                        {prod.imageUrl ? (
                          <img src={prod.imageUrl} alt="" className="w-full h-full object-cover" />
                        ) : (
                          <ImageIcon className="w-4 h-4 text-[#84958c]" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#25332d] flex flex-wrap items-center gap-2">
                          <span className="truncate">{isFa ? prod.titleFa : prod.titleEn}</span>
                          {prod.moderationStatus === 'rejected' ? (
                            <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-black">
                              {isFa ? 'رد شده' : 'Rejected'}
                            </span>
                          ) : prod.approved === false ? (
                            <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-black">
                              {isFa ? 'در انتظار' : 'Pending'}
                            </span>
                          ) : null}
                          {prod.imageUrl && (prod.imageUrl.startsWith('data:') || prod.imageUrl.length > 500) && (
                            <span className="text-[10px] font-mono font-bold text-rose-700">· Base64</span>
                          )}
                        </div>
                        <div className="text-[11px] text-[#64756d] mt-0.5">
                          {prod.category} · {prod.material} · {isFa ? 'فروشگاه:' : 'Store:'}{' '}
                          {prod.sellerName || 'dotVisionX Prime'}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => (onOpenProduct ? onOpenProduct(prod) : onLaunch(prod.category, prod.id))}
                        className="p-2 rounded-lg border border-[#dce4db] bg-white text-[#4c5e56] hover:text-[#304b3d] cursor-pointer"
                        title={isFa ? 'مشاهده صفحه محصول' : 'View Product Details'}
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setAdminEditingProduct(prod)}
                        className="p-2 rounded-lg border border-[#dce4db] bg-white text-[#4c5e56] hover:text-[#304b3d] cursor-pointer"
                        title={isFa ? 'ویرایش' : 'Edit'}
                      >
                        <Edit className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRejectTargetProduct(prod);
                          setRejectReasonDraft(prod.rejectionReason || '');
                        }}
                        className="p-2 rounded-lg border border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100 cursor-pointer"
                        title={isFa ? 'رد محصول با دلیل' : 'Reject with Reason'}
                      >
                        <X className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setAdminDeletingProductConfirm(prod)}
                        className="p-2 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 cursor-pointer"
                        title={isFa ? 'حذف' : 'Delete'}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
                {filteredProducts.length === 0 && (
                  <div className="py-8 text-center text-xs text-[#64756d]">
                    {isFa ? 'محصولی یافت نشد.' : 'No products found.'}
                  </div>
                )}
              </div>

              {catalogPageCount > 1 && (
                <div className="flex items-center justify-center gap-4 text-xs tabular-nums pt-2">
                  <button
                    type="button"
                    disabled={currentCatalogPage === 1}
                    onClick={() => setCatalogPage(currentCatalogPage - 1)}
                    className="min-h-9 rounded-lg border border-[#dce4db] bg-[#f7f6f2] px-4 font-bold disabled:opacity-40 cursor-pointer"
                  >
                    {isFa ? 'قبلی' : 'Previous'}
                  </button>
                  <span>
                    {currentCatalogPage} / {catalogPageCount}
                  </span>
                  <button
                    type="button"
                    disabled={currentCatalogPage === catalogPageCount}
                    onClick={() => setCatalogPage(currentCatalogPage + 1)}
                    className="min-h-9 rounded-lg border border-[#dce4db] bg-[#f7f6f2] px-4 font-bold disabled:opacity-40 cursor-pointer"
                  >
                    {isFa ? 'بعدی' : 'Next'}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* SUB-TAB 2B-STOCK: OUT-OF-STOCK & 30-DAY EXPIRED PRODUCTS REVIEW */}
          {catalogSubTab === 'stock' && (
            <div className="rounded-2xl border border-[#dce4db] bg-white p-5 space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-[#eceee9]">
                <div>
                  <h3 className="text-sm font-black text-[#25332d] flex items-center gap-2">
                    <Package className="w-4 h-4 text-[#304b3d]" />
                    <span>
                      {isFa
                        ? 'بررسی محصولات ناموجود و منقضی‌شده (بیش از ۱ ماه)'
                        : 'Out-of-Stock & Expired Renewable Products'}
                    </span>
                  </h3>
                  <p className="text-xs text-[#64756d] mt-0.5">
                    {isFa
                      ? 'محصولات ناموجود قابل تمدید پس از انقضای مهلت ۳۰ روزه و محصولات ناموجود دائمی از دید مشتریان مخفی هستند و در این بخش مدیریت می‌شوند.'
                      : 'Expired 30-day renewable products and permanently out-of-stock items are hidden from customers and reviewed here.'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'all', fa: `همه (${outOfStockProducts.length})`, en: `All (${outOfStockProducts.length})` },
                      {
                        id: 'expired',
                        fa: `منقضی‌شده (${expiredRenewableProducts.length})`,
                        en: `Expired (${expiredRenewableProducts.length})`,
                      },
                      {
                        id: 'renewable',
                        fa: 'در مهلت ۳۰ روزه',
                        en: 'Within 30d Window',
                      },
                      {
                        id: 'permanent',
                        fa: 'ناموجود دائمی',
                        en: 'Permanent OOS',
                      },
                    ] as const
                  ).map((flt) => (
                    <button
                      key={flt.id}
                      type="button"
                      onClick={() => setStockFilter(flt.id)}
                      className={`min-h-8 px-3 py-1 rounded-xl text-[11px] font-bold border transition-colors cursor-pointer tabular-nums ${
                        stockFilter === flt.id
                          ? 'bg-[#304b3d] text-white border-[#304b3d]'
                          : 'bg-[#f7f6f2] text-[#4c5e56] border-[#dce4db] hover:border-[#304b3d]'
                      }`}
                    >
                      {isFa ? flt.fa : flt.en}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2.5">
                {filteredOutOfStockProducts.length > 0 ? (
                  filteredOutOfStockProducts.map((prod) => {
                    const status = getEffectiveStockStatus(prod);
                    const remainingDays = getRenewalRemainingDays(prod);
                    const expired = isRenewableExpired(prod);
                    return (
                      <div
                        key={prod.id}
                        className={`p-4 rounded-2xl border flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                          expired || status === 'out_of_stock_permanent'
                            ? 'border-rose-200 bg-rose-50/40'
                            : 'border-amber-200 bg-amber-50/40'
                        }`}
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <div className="w-14 h-14 rounded-xl overflow-hidden shrink-0 bg-[#f7f6f2] border border-[#dce4db] flex items-center justify-center">
                            {prod.imageUrl ? (
                              <img src={prod.imageUrl} alt="" className="w-full h-full object-cover" />
                            ) : (
                              <ImageIcon className="w-5 h-5 text-[#84958c]" />
                            )}
                          </div>
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-black text-[#25332d]">
                                {isFa ? prod.titleFa : prod.titleEn}
                              </span>
                              {status === 'out_of_stock_permanent' ? (
                                <span className="text-[11px] font-bold text-rose-700">
                                  · {isFa ? 'ناموجود غیرقابل تمدید (دائمی)' : 'Permanent Out of Stock'}
                                </span>
                              ) : expired ? (
                                <span className="text-[11px] font-bold text-rose-700 flex items-center gap-1">
                                  <AlertTriangle className="w-3.5 h-3.5" />
                                  <span>
                                    {isFa
                                      ? 'مهلت ۱ ماهه منقضی شده — مخفی از ویترین'
                                      : '30-Day Window Expired — Hidden'}
                                  </span>
                                </span>
                              ) : (
                                <span className="text-[11px] font-bold text-amber-800 flex items-center gap-1 tabular-nums">
                                  <Clock className="w-3.5 h-3.5" />
                                  <span>
                                    {isFa
                                      ? `ناموجود قابل تمدید · ${remainingDays ?? 30} روز باقی‌مانده`
                                      : `Renewable OOS · ${remainingDays ?? 30}d remaining`}
                                  </span>
                                </span>
                              )}
                            </div>

                            <div className="text-[11px] text-[#4c5e56] flex flex-wrap items-center gap-3 tabular-nums">
                              <span>
                                {isFa ? 'غرفه:' : 'Store:'} <strong>{prod.sellerName || 'dotVisionX Prime'}</strong>
                              </span>
                              <span>
                                {isFa ? 'دسته:' : 'Category:'} {prod.categorySlug || prod.category}
                              </span>
                              <span>
                                {isFa ? 'آخرین قیمت:' : 'Last Price:'}{' '}
                                <strong>
                                  {prod.price != null
                                    ? `${prod.price.toLocaleString(isFa ? 'fa-IR' : 'en-US')} ${isFa ? 'تومان' : 'T'}`
                                    : isFa
                                    ? 'ثبت نشده'
                                    : 'Unset'}
                                </strong>
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0 justify-end">
                          {status === 'out_of_stock_renewable' && (
                            <button
                              type="button"
                              disabled={stockActionId === prod.id}
                              onClick={() => handleAdminExtendRenewal(prod)}
                              className="min-h-9 px-3 py-1.5 rounded-xl border border-amber-300 bg-white text-amber-900 hover:bg-amber-50 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                              <span>{isFa ? 'تمدید +۳۰ روز' : 'Extend +30d'}</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              setAdminRestockTarget(prod);
                              setAdminRestockPrice(prod.price != null ? String(prod.price) : '');
                            }}
                            className="min-h-9 px-3 py-1.5 rounded-xl bg-[#304b3d] hover:bg-[#24392e] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>{isFa ? 'موجود کردن + قیمت جدید' : 'Restock + New Price'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => (onOpenProduct ? onOpenProduct(prod) : onLaunch(prod.category, prod.id))}
                            className="p-2 rounded-lg border border-[#dce4db] bg-white text-[#4c5e56] hover:text-[#304b3d] cursor-pointer"
                            title={isFa ? 'مشاهده صفحه محصول' : 'View'}
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setAdminEditingProduct(prod)}
                            className="p-2 rounded-lg border border-[#dce4db] bg-white text-[#4c5e56] hover:text-[#304b3d] cursor-pointer"
                            title={isFa ? 'ویرایش کامل' : 'Edit'}
                          >
                            <Edit className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setAdminDeletingProductConfirm(prod)}
                            className="p-2 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 cursor-pointer"
                            title={isFa ? 'حذف محصول' : 'Delete'}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div className="py-12 text-center text-xs text-[#64756d] border border-dashed border-[#dce4db] rounded-2xl">
                    {isFa
                      ? 'هیچ محصول ناموجود یا منقضی‌شده‌ای مطابق فیلتر انتخابی وجود ندارد.'
                      : 'No out-of-stock or expired products match this filter.'}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* SUB-TAB 2B-2: DYNAMIC CATEGORIES, FILTERS & AR ENGINE BINDING */}
          {catalogSubTab === 'categories' && (
            <div className="space-y-5">
              <div className="rounded-2xl border border-[#dce4db] bg-white p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#eceee9]">
                  <div>
                    <h3 className="text-sm font-black text-[#25332d] flex items-center gap-2">
                      <FolderKanban className="w-4 h-4 text-[#304b3d]" />
                      <span>
                        {isFa
                          ? 'مدیریت دسته‌بندی‌های مستقل، فیلترها، هشتگ‌ها و اتصال موتور AR'
                          : 'Dynamic Categories, Filters, Hashtags & AR Engine Binding'}
                      </span>
                    </h3>
                    <p className="text-xs text-[#64756d] mt-0.5">
                      {isFa
                        ? 'هر دسته‌بندی آدرس URL اختصاصی (/dotkala/npv/:slug)، فیلترها و هشتگ‌های مجاز خود را دارد و به یکی از ۴ موتور سه‌بعدی و AR متصل می‌شود.'
                        : 'Each category gets its own URL (/dotkala/npv/:slug), custom filters, curated hashtags, and binds to one of the 4 3D/AR engines.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={openCreateCategoryForm}
                    className="min-h-10 px-4 py-2 rounded-xl bg-[#304b3d] hover:bg-[#24392e] text-white text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{isFa ? 'ساخت دسته‌بندی جدید' : 'Create Category'}</span>
                  </button>
                </div>

                {catEditorMode !== 'closed' && (
                  <form
                    onSubmit={handleSaveCategory}
                    className="rounded-2xl border border-[#bdd1c3] bg-[#f7f6f2] p-4 sm:p-5 space-y-5"
                  >
                    <div className="flex items-center justify-between border-b border-[#dce4db] pb-3">
                      <h4 className="text-xs font-black text-[#25332d]">
                        {catEditorMode === 'create'
                          ? isFa
                            ? 'ایجاد دسته‌بندی جدید'
                            : 'Create New Category'
                          : isFa
                          ? `ویرایش دسته‌بندی «${catNameFa}»`
                          : `Edit Category "${catNameEn}"`}
                      </h4>
                      <button
                        type="button"
                        onClick={() => {
                          setCatEditorMode('closed');
                          setEditingCatId(null);
                        }}
                        className="p-1.5 rounded-lg text-[#4c5e56] hover:bg-white cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      <label className="space-y-1 block">
                        <span className="text-xs font-bold text-[#4c5e56]">
                          {isFa ? 'نام فارسی دسته *' : 'Persian Name *'}
                        </span>
                        <input
                          type="text"
                          required
                          value={catNameFa}
                          onChange={(e) => setCatNameFa(e.target.value)}
                          placeholder={isFa ? 'مثال: پارکت و لمینت' : 'Persian name'}
                          className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-white px-3 text-xs text-[#25332d]"
                        />
                      </label>
                      <label className="space-y-1 block">
                        <span className="text-xs font-bold text-[#4c5e56]">
                          {isFa ? 'نام انگلیسی دسته *' : 'English Name *'}
                        </span>
                        <input
                          type="text"
                          dir="ltr"
                          required
                          value={catNameEn}
                          onChange={(e) => {
                            const val = e.target.value;
                            setCatNameEn(val);
                            if (catEditorMode === 'create') {
                              setCatSlug(
                                val
                                  .toLowerCase()
                                  .trim()
                                  .replace(/[^a-z0-9-]+/g, '-')
                                  .replace(/^-+|-+$/g, '')
                              );
                            }
                          }}
                          placeholder="e.g. Hardwood Parquet"
                          className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-white px-3 text-xs text-[#25332d]"
                        />
                      </label>
                      <label className="space-y-1 block">
                        <span className="text-xs font-bold text-[#4c5e56]">
                          {isFa ? 'شناسه آدرس URL (Slug) *' : 'URL Slug *'}
                        </span>
                        <input
                          type="text"
                          dir="ltr"
                          required
                          value={catSlug}
                          onChange={(e) =>
                            setCatSlug(
                              e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '')
                            )
                          }
                          placeholder="parquet-laminate"
                          className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-white px-3 text-xs font-mono text-[#25332d]"
                        />
                        {catEditorMode === 'edit' && editingCatId && CORE_BASE_TYPES.includes(editingCatId as BaseProductType) && (
                          <span className="text-[10px] text-[#304b3d] block leading-relaxed">
                            {isFa
                              ? 'تغییر Slug به صورت خودکار به مسیر /dotkala/dotvisionx/... و تمام محصولات این دسته منتقل می‌شود (موتور ۳بعدی محفوظ است).'
                              : 'Changing slug cascades to /dotkala/dotvisionx/... and existing products automatically while preserving 3D engine.'}
                          </span>
                        )}
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <label className="space-y-1 block">
                          <span className="text-xs font-bold text-[#4c5e56]">{isFa ? 'ترتیب' : 'Order'}</span>
                          <input
                            type="number"
                            min="1"
                            value={catSortOrder}
                            onChange={(e) => setCatSortOrder(Number(e.target.value) || 1)}
                            className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-white px-3 text-xs font-bold text-[#25332d] tabular-nums"
                          />
                        </label>
                        <label className="flex items-center gap-2 pt-6 text-xs font-bold text-[#25332d] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={catIsActive}
                            onChange={(e) => setCatIsActive(e.target.checked)}
                          />
                          <span>{isFa ? 'فعال' : 'Active'}</span>
                        </label>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <label className="space-y-1 block">
                        <span className="text-xs font-bold text-[#4c5e56]">
                          {isFa ? 'توضیحات فارسی دسته' : 'Description (FA)'}
                        </span>
                        <input
                          type="text"
                          value={catDescFa}
                          onChange={(e) => setCatDescFa(e.target.value)}
                          className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-white px-3 text-xs text-[#25332d]"
                        />
                      </label>
                      <label className="space-y-1 block">
                        <span className="text-xs font-bold text-[#4c5e56]">
                          {isFa ? 'توضیحات انگلیسی دسته' : 'Description (EN)'}
                        </span>
                        <input
                          type="text"
                          dir="ltr"
                          value={catDescEn}
                          onChange={(e) => setCatDescEn(e.target.value)}
                          className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-white px-3 text-xs text-[#25332d]"
                        />
                      </label>
                    </div>

                    {/* AR & 3D Base Engine Selector */}
                    <div className="space-y-2">
                      <span className="text-xs font-black text-[#25332d] block">
                        {isFa
                          ? 'اتصال به موتور پردازش سه‌بعدی، انتخاب نهایی و AR (الزامی):'
                          : 'Bind to 3D / Final Selection / AR Engine (Required):'}
                      </span>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                        {BASE_TYPE_LABELS.map((bt) => {
                          const selected = catBaseType === bt.id;
                          const isLockedCoreEngine =
                            catEditorMode === 'edit' &&
                            Boolean(editingCatId && CORE_BASE_TYPES.includes(editingCatId as BaseProductType));
                          return (
                            <button
                              key={bt.id}
                              type="button"
                              disabled={isLockedCoreEngine}
                              onClick={() => {
                                if (isLockedCoreEngine) return;
                                setCatBaseType(bt.id);
                                if (catEditorMode === 'create') {
                                  const defU = getBaseTypeDefaultUnit(bt.id);
                                  setCatUnitLabelFa(defU.unitFa);
                                  setCatUnitLabelEn(defU.unitEn);
                                  setCatMaxOrderQty(defU.defaultMaxQty != null ? String(defU.defaultMaxQty) : '');
                                }
                              }}
                              className={`p-3 rounded-xl border text-start transition-colors ${
                                isLockedCoreEngine ? 'cursor-not-allowed opacity-75' : 'cursor-pointer'
                              } ${
                                selected
                                  ? 'border-[#304b3d] bg-[#edf5ef] text-[#25332d]'
                                  : 'border-[#dce4db] bg-white text-[#4c5e56] hover:border-[#91ad98]'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2 text-xs font-black text-[#25332d]">
                                <span>{isFa ? bt.fa : bt.en}</span>
                                <span className="font-mono text-[10px] text-[#304b3d]">{bt.id}</span>
                              </div>
                              <p className="text-[11px] text-[#64756d] mt-1">
                                {isFa ? bt.engineFa : bt.engineEn}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Filters Config */}
                    <div className="space-y-2 rounded-xl border border-[#dce4db] bg-white p-3.5">
                      <span className="text-xs font-black text-[#25332d] block">
                        {isFa ? 'فیلترهای فعال در صفحه این دسته‌بندی:' : 'Active Storefront Filters:'}
                      </span>
                      <div className="flex flex-wrap gap-3">
                        {ALL_CATEGORY_FILTERS.map((flt) => {
                          const checked = catFilters.includes(flt.key);
                          return (
                            <label
                              key={flt.key}
                              className="flex items-center gap-2 text-xs text-[#25332d] cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) => {
                                  setCatFilters((prev) =>
                                    e.target.checked
                                      ? [...new Set([...prev, flt.key])]
                                      : prev.filter((k) => k !== flt.key)
                                  );
                                }}
                              />
                              <span>{isFa ? flt.fa : flt.en}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>

                    {/* Pricing Inquiry Layer + Category Units & Max Qty Config */}
                    <div className="rounded-xl border border-[#dce4db] bg-white p-4 space-y-4">
                      <div className="space-y-2.5">
                        <span className="text-xs font-black text-[#25332d] block">
                          {isFa
                            ? 'لایه قیمت‌گذاری و استعلام قیمت دسته:'
                            : 'Category Pricing & Inquiry Mode:'}
                        </span>
                        <label className="flex items-start gap-2.5 text-xs text-[#25332d] cursor-pointer">
                          <input
                            type="checkbox"
                            className="mt-0.5"
                            checked={catPriceInquiryOnly}
                            onChange={(e) => {
                              setCatPriceInquiryOnly(e.target.checked);
                              if (!e.target.checked) setCatShowLastPriceOnInquiry(false);
                            }}
                          />
                          <span>
                            <strong className="block">
                              {isFa
                                ? 'فعال‌سازی دکمه استعلام قیمت (تبدیل قیمت همه کالاهای این دسته به استعلام)'
                                : 'Convert all product prices in this category to "Price Inquiry" CTA'}
                            </strong>
                            <span className="text-[11px] text-[#64756d]">
                              {isFa
                                ? 'امکان خرید آنلاین غیرفعال می‌شود و درخواست مشتری به چت مستقیم فروشنده (در صورت داشتن مجوز) یا پنل مدیر کل ارسال خواهد شد.'
                                : 'Disables direct cart checkout and routes customer requests to Seller chat (if permitted) or Admin.'}
                            </span>
                          </span>
                        </label>

                        {catPriceInquiryOnly && (
                          <label className="ms-6 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/60 p-3 text-xs text-amber-950 cursor-pointer">
                            <input
                              type="checkbox"
                              className="mt-0.5"
                              checked={catShowLastPriceOnInquiry}
                              onChange={(e) => setCatShowLastPriceOnInquiry(e.target.checked)}
                            />
                            <span>
                              <strong className="block">
                                {isFa
                                  ? 'نمایش آخرین قیمت ثبت‌شده در کنار پیام استعلام'
                                  : 'Show last recorded price alongside inquiry notice'}
                              </strong>
                              <span className="text-[11px] text-amber-800">
                                {isFa
                                  ? 'به مشتری نمایش داده می‌شود که آخرین قیمت ثبت‌شده چقدر بوده و برای دریافت قیمت روز روی دکمه استعلام کلیک کند.'
                                  : 'Displays a notice showing the previously recorded price before asking user to click inquiry.'}
                              </span>
                            </span>
                          </label>
                        )}
                      </div>

                      <div className="border-t border-[#eceee9] pt-3 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-black text-[#25332d]">
                            {isFa ? 'واحد شمارش کالا و سقف تعداد سفارش:' : 'Ordering Unit & Quantity Cap:'}
                          </span>
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                            <button
                              type="button"
                              onClick={() => setCatMaxOrderQty('1')}
                              className={`px-2 py-0.5 rounded-lg border font-bold cursor-pointer ${
                                catMaxOrderQty === '1'
                                  ? 'bg-[#304b3d] text-white border-[#304b3d]'
                                  : 'bg-[#f7f6f2] text-[#4c5e56] border-[#dce4db]'
                              }`}
                            >
                              {isFa ? 'تک‌عددی (سقف ۱)' : 'Unique (Max 1)'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setCatMaxOrderQty('2')}
                              className={`px-2 py-0.5 rounded-lg border font-bold cursor-pointer ${
                                catMaxOrderQty === '2'
                                  ? 'bg-[#304b3d] text-white border-[#304b3d]'
                                  : 'bg-[#f7f6f2] text-[#4c5e56] border-[#dce4db]'
                              }`}
                            >
                              {isFa ? 'جفتی (سقف ۲)' : 'Pair (Max 2)'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setCatMaxOrderQty('')}
                              className={`px-2 py-0.5 rounded-lg border font-bold cursor-pointer ${
                                catMaxOrderQty === ''
                                  ? 'bg-[#304b3d] text-white border-[#304b3d]'
                                  : 'bg-[#f7f6f2] text-[#4c5e56] border-[#dce4db]'
                              }`}
                            >
                              {isFa ? 'نامحدود' : 'Unlimited'}
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          <label className="space-y-1 block">
                            <span className="text-[11px] font-bold text-[#4c5e56]">
                              {isFa ? 'واحد شمارش فارسی (مثلاً تخته، رول، مترمربع)' : 'Persian Unit Label'}
                            </span>
                            <input
                              type="text"
                              value={catUnitLabelFa}
                              onChange={(e) => setCatUnitLabelFa(e.target.value)}
                              placeholder="تخته / رول / متر مربع"
                              className="w-full min-h-9 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 text-xs text-[#25332d]"
                            />
                          </label>
                          <label className="space-y-1 block">
                            <span className="text-[11px] font-bold text-[#4c5e56]">
                              {isFa ? 'واحد انگلیسی' : 'English Unit Label'}
                            </span>
                            <input
                              type="text"
                              dir="ltr"
                              value={catUnitLabelEn}
                              onChange={(e) => setCatUnitLabelEn(e.target.value)}
                              placeholder="Piece / Roll / Sq.m"
                              className="w-full min-h-9 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 text-xs text-[#25332d]"
                            />
                          </label>
                          <label className="space-y-1 block">
                            <span className="text-[11px] font-bold text-[#4c5e56]">
                              {isFa ? 'سقف مجاز در هر سفارش (خالی = نامحدود)' : 'Max Order Qty (empty = unlimited)'}
                            </span>
                            <input
                              type="number"
                              min="1"
                              max="1000"
                              value={catMaxOrderQty}
                              onChange={(e) => setCatMaxOrderQty(e.target.value)}
                              placeholder={isFa ? 'مثلاً ۱ برای دستباف یا خالی' : 'Unlimited'}
                              className="w-full min-h-9 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 text-xs font-bold text-[#25332d] tabular-nums"
                            />
                          </label>
                        </div>

                        <div className="border-t border-[#eceee9] pt-3">
                          <label className="flex items-start gap-2.5 text-xs text-[#25332d] cursor-pointer">
                            <input
                              type="checkbox"
                              className="mt-0.5"
                              checked={catHasSizeVariants}
                              onChange={(e) => setCatHasSizeVariants(e.target.checked)}
                            />
                            <span>
                              <strong className="block">
                                {isFa
                                  ? 'آیا این کالا ممکن است اندازه‌های متفاوت و قیمت متفاوت داشته باشد؟'
                                  : 'Can products in this category have multiple sizes with different prices?'}
                              </strong>
                              <span className="text-[11px] text-[#64756d]">
                                {isFa
                                  ? 'با فعال شدن این گزینه، فروشندگان و مدیر کل هنگام ثبت/ویرایش محصولات این دسته می‌توانند جدول سایزها و قیمت‌های متنوع (مثل ۶ متری، ۹ متری، ۱۲ متری) تعریف کنند.'
                                  : 'Enables dynamic multi-size and multi-price variant rows in product create/edit forms.'}
                              </span>
                            </span>
                          </label>
                        </div>
                      </div>
                    </div>

                    {/* Materials & Hashtags Config */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                      {/* Materials */}
                      <div className="rounded-xl border border-[#dce4db] bg-white p-3.5 space-y-3">
                        <span className="text-xs font-black text-[#25332d] block">
                          {isFa ? 'متریال‌های مجاز این دسته:' : 'Category Materials:'}
                        </span>
                        <div className="space-y-1.5 max-h-40 overflow-y-auto">
                          {catMaterials.map((mat, idx) => (
                            <div
                              key={`${mat.value}-${idx}`}
                              className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#f7f6f2] border border-[#eceee9] text-xs"
                            >
                              <div className="min-w-0 truncate">
                                <span className="font-bold text-[#25332d]">{mat.labelFa}</span>
                                <span className="text-[#64756d] mx-1">/</span>
                                <span className="text-[#4c5e56]">{mat.labelEn}</span>
                                <span className="text-[10px] font-mono text-[#73847b] ms-2">({mat.value})</span>
                              </div>
                              <button
                                type="button"
                                onClick={() => setCatMaterials((prev) => prev.filter((_, i) => i !== idx))}
                                className="p-1 text-rose-700 hover:bg-rose-50 rounded cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                        <div className="grid grid-cols-3 gap-1.5">
                          <input
                            type="text"
                            dir="ltr"
                            placeholder="key (e.g. wool)"
                            value={newMatValue}
                            onChange={(e) => setNewMatValue(e.target.value)}
                            className="min-h-8 rounded-lg border border-[#dce4db] bg-[#f7f6f2] px-2 text-[11px]"
                          />
                          <input
                            type="text"
                            placeholder={isFa ? 'عنوان فارسی' : 'Label FA'}
                            value={newMatFa}
                            onChange={(e) => setNewMatFa(e.target.value)}
                            className="min-h-8 rounded-lg border border-[#dce4db] bg-[#f7f6f2] px-2 text-[11px]"
                          />
                          <div className="flex gap-1">
                            <input
                              type="text"
                              dir="ltr"
                              placeholder="Label EN"
                              value={newMatEn}
                              onChange={(e) => setNewMatEn(e.target.value)}
                              className="min-h-8 w-full rounded-lg border border-[#dce4db] bg-[#f7f6f2] px-2 text-[11px]"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const val = newMatValue.trim().toLowerCase().replace(/[^a-z0-9-_]/g, '');
                                if (!val || !newMatFa.trim()) return;
                                setCatMaterials((prev) => [
                                  ...prev.filter((m) => m.value !== val),
                                  { value: val, labelFa: newMatFa.trim(), labelEn: newMatEn.trim() || val },
                                ]);
                                setNewMatValue('');
                                setNewMatFa('');
                                setNewMatEn('');
                              }}
                              className="px-2.5 rounded-lg bg-[#304b3d] text-white text-xs font-bold cursor-pointer shrink-0"
                            >
                              +
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Hashtags */}
                      <div className="rounded-xl border border-[#dce4db] bg-white p-3.5 space-y-3">
                        <span className="text-xs font-black text-[#25332d] block">
                          {isFa ? 'هشتگ‌های انحصاری دسته (انتخاب‌شده توسط ادمین):' : 'Curated Category Hashtags:'}
                        </span>
                        <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto">
                          {catHashtags.map((tag, idx) => (
                            <span
                              key={`${tag.fa}-${tag.en}-${idx}`}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#edf2eb] border border-[#dce4db] text-xs font-bold text-[#25332d]"
                            >
                              <span>#{isFa ? tag.fa : tag.en}</span>
                              <button
                                type="button"
                                onClick={() => setCatHashtags((prev) => prev.filter((_, i) => i !== idx))}
                                className="text-rose-700 hover:text-rose-900 cursor-pointer"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </span>
                          ))}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            placeholder={isFa ? 'هشتگ فارسی (بدون #)' : 'Tag FA'}
                            value={newTagFa}
                            onChange={(e) => setNewTagFa(e.target.value)}
                            className="flex-1 min-h-8 rounded-lg border border-[#dce4db] bg-[#f7f6f2] px-2.5 text-[11px]"
                          />
                          <input
                            type="text"
                            dir="ltr"
                            placeholder="Tag EN"
                            value={newTagEn}
                            onChange={(e) => setNewTagEn(e.target.value)}
                            className="flex-1 min-h-8 rounded-lg border border-[#dce4db] bg-[#f7f6f2] px-2.5 text-[11px]"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const fa = newTagFa.trim().replace(/^#/, '');
                              const en = newTagEn.trim().replace(/^#/, '');
                              if (!fa && !en) return;
                              setCatHashtags((prev) => [...prev, { fa: fa || en, en: en || fa }]);
                              setNewTagFa('');
                              setNewTagEn('');
                            }}
                            className="px-3 min-h-8 rounded-lg bg-[#304b3d] text-white text-xs font-bold cursor-pointer shrink-0"
                          >
                            {isFa ? 'افزودن' : 'Add'}
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#dce4db]">
                      <button
                        type="button"
                        onClick={() => {
                          setCatEditorMode('closed');
                          setEditingCatId(null);
                        }}
                        className="min-h-10 px-4 py-2 rounded-xl border border-[#dce4db] bg-white text-xs font-bold text-[#4c5e56] cursor-pointer"
                      >
                        {isFa ? 'انصراف' : 'Cancel'}
                      </button>
                      <button
                        type="submit"
                        disabled={catSaving}
                        className="min-h-10 px-5 py-2 rounded-xl bg-[#304b3d] hover:bg-[#24392e] text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                      >
                        <Check className="w-4 h-4" />
                        <span>
                          {catSaving
                            ? isFa
                              ? 'در حال ذخیره...'
                              : 'Saving...'
                            : isFa
                            ? 'ذخیره دسته‌بندی'
                            : 'Save Category'}
                        </span>
                      </button>
                    </div>
                  </form>
                )}

                {/* Categories List */}
                <div className="space-y-2.5">
                  {categories.map((cat) => {
                    const isCore = CORE_BASE_TYPES.includes(cat.id as BaseProductType);
                    const baseInfo = BASE_TYPE_LABELS.find((b) => b.id === cat.baseType);
                    const prodCount = products.filter(
                      (p) => getEffectiveProductCategorySlug(p, categories) === cat.slug
                    ).length;
                    return (
                      <div
                        key={cat.id}
                        className="p-4 rounded-2xl border border-[#dce4db] bg-[#fbfbf9] flex flex-col md:flex-row md:items-center justify-between gap-4"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-black text-[#25332d]">{isFa ? cat.nameFa : cat.nameEn}</span>
                            <span className="font-mono text-[11px] text-[#64756d]" dir="ltr">
                              /dotkala/dotvisionx/{cat.slug}
                            </span>
                            {!cat.isActive && (
                              <span className="text-[11px] font-bold text-amber-700">
                                · {isFa ? 'غیرفعال' : 'Inactive'}
                              </span>
                            )}
                            {isCore && (
                              <span className="text-[11px] font-bold text-[#304b3d]">
                                · {isFa ? 'هسته سیستم' : 'Core Engine'}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[#4c5e56] flex flex-wrap items-center gap-3 tabular-nums">
                            <span>
                              {isFa ? 'موتور AR:' : 'Engine:'} <strong>{isFa ? baseInfo?.fa : baseInfo?.en}</strong>
                            </span>
                            <span>
                              {isFa ? 'محصولات:' : 'Products:'} <strong>{prodCount}</strong>
                            </span>
                            <span>
                              {isFa ? 'فیلترها:' : 'Filters:'} <strong>{cat.filtersConfig?.length || 0}</strong>
                            </span>
                            <span>
                              {isFa ? 'هشتگ‌ها:' : 'Tags:'} <strong>{cat.hashtags?.length || 0}</strong>
                            </span>
                            <span>
                              {isFa ? 'واحد:' : 'Unit:'} <strong>{cat.unitLabelFa || getBaseTypeDefaultUnit(cat.baseType).unitFa}</strong>
                            </span>
                            {cat.maxOrderQty != null && (
                              <span className="rounded bg-[#edf2eb] px-1.5 py-0.5 font-bold text-[#304b3d]">
                                {isFa ? `سقف ${cat.maxOrderQty}` : `Max ${cat.maxOrderQty}`}
                              </span>
                            )}
                            {cat.hasSizeVariants && (
                              <span className="rounded bg-blue-50 border border-blue-200 px-1.5 py-0.5 font-bold text-blue-800">
                                {isFa ? 'تنوع سایز/قیمت' : 'Size Variants'}
                              </span>
                            )}
                            {cat.priceInquiryOnly && (
                              <span className="rounded bg-amber-100 px-1.5 py-0.5 font-bold text-amber-800">
                                {isFa
                                  ? cat.showLastPriceOnInquiry
                                    ? 'استعلام قیمت (+آخرین قیمت)'
                                    : 'فقط استعلام قیمت'
                                  : 'Price Inquiry'}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await updateCategory(cat.id, { isActive: !cat.isActive });
                                triggerFeedback(
                                  isFa
                                    ? `دسته «${cat.nameFa}» ${cat.isActive ? 'غیرفعال' : 'فعال'} شد.`
                                    : `Category ${cat.isActive ? 'disabled' : 'enabled'}.`
                                );
                              } catch (err: any) {
                                triggerFeedback(err?.message || 'Error updating status', true);
                              }
                            }}
                            className={`min-h-9 px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer ${
                              cat.isActive
                                ? 'border-[#bdd1c3] bg-[#edf5ef] text-[#285e3c]'
                                : 'border-[#dce4db] bg-white text-[#64756d]'
                            }`}
                          >
                            {cat.isActive ? (isFa ? 'فعال' : 'Active') : isFa ? 'غیرفعال' : 'Inactive'}
                          </button>

                          <button
                            type="button"
                            onClick={() => openEditCategoryForm(cat)}
                            className="min-h-9 px-3 py-1.5 rounded-xl border border-[#dce4db] bg-white text-xs font-bold text-[#25332d] hover:border-[#304b3d] flex items-center gap-1.5 cursor-pointer"
                          >
                            <Edit className="w-3.5 h-3.5" />
                            <span>{isFa ? 'ویرایش و فیلترها' : 'Edit'}</span>
                          </button>

                          {!isCore && (
                            <button
                              type="button"
                              onClick={async () => {
                                if (prodCount > 0) {
                                  triggerFeedback(
                                    isFa
                                      ? `این دسته دارای ${prodCount} محصول است؛ ابتدا محصولات را به دسته دیگری منتقل کنید.`
                                      : `Category has ${prodCount} products; reassign them first.`,
                                    true
                                  );
                                  return;
                                }
                                const ok = await requestAppConfirm({
                                  title: isFa ? 'حذف دسته‌بندی' : 'Delete Category',
                                  message: isFa
                                    ? `آیا از حذف دسته‌بندی «${cat.nameFa}» اطمینان دارید؟`
                                    : `Delete category "${cat.nameEn}"?`,
                                  confirmLabel: isFa ? 'حذف' : 'Delete',
                                  cancelLabel: isFa ? 'انصراف' : 'Cancel',
                                  isDanger: true,
                                  isFa,
                                });
                                if (!ok) return;
                                try {
                                  await deleteCategory(cat.id);
                                  triggerFeedback(isFa ? 'دسته‌بندی حذف شد.' : 'Category deleted.');
                                } catch (err: any) {
                                  triggerFeedback(err?.message || 'Failed to delete category', true);
                                }
                              }}
                              className="min-h-9 p-2 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 cursor-pointer"
                              title={isFa ? 'حذف دسته' : 'Delete Category'}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* SUB-TAB 2B-3: DYNAMIC HERO SLIDER & PER-BANNER GRADIENT MANAGER */}
          {catalogSubTab === 'banners' && (
            <div className="space-y-5">
              <div className="rounded-2xl border border-[#dce4db] bg-white p-5 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#eceee9]">
                  <div>
                    <h3 className="text-sm font-black text-[#25332d] flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-[#304b3d]" />
                      <span>
                        {isFa
                          ? 'مدیریت اسلایدر صفحه دکوراسیون و گرادیانت بنرها (DecorHero)'
                          : 'Dynamic Decor Hero Slider & Gradient Manager'}
                      </span>
                    </h3>
                    <p className="text-xs text-[#64756d] mt-0.5">
                      {isFa
                        ? 'اسلایدهای بنر صفحه دکور، لینک مقصد، آپلود مستقیم تصویر و روشن/خاموش یا رنگ گرادیانت هر بنر را مدیریت کنید.'
                        : 'Manage hero slides, target destinations, local images, and per-banner gradient overlays.'}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={openCreateBannerForm}
                    className="min-h-10 px-4 py-2 rounded-xl bg-[#304b3d] hover:bg-[#24392e] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{isFa ? 'افزودن اسلاید جدید' : 'Add New Slide'}</span>
                  </button>
                </div>

                {bannerEditorMode !== 'closed' && (
                  <form
                    onSubmit={handleSaveBanner}
                    className="rounded-2xl border border-[#bdd1c3] bg-[#f7f6f2] p-4 space-y-4"
                  >
                    <div className="flex items-center justify-between pb-2 border-b border-[#dce4db]">
                      <h4 className="text-xs font-black text-[#25332d]">
                        {bannerEditorMode === 'create'
                          ? isFa
                            ? 'ایجاد اسلاید بنر جدید'
                            : 'Create New Hero Slide'
                          : isFa
                          ? `ویرایش اسلاید: ${bannerTitle}`
                          : `Edit Slide: ${bannerTitle}`}
                      </h4>
                      <button
                        type="button"
                        onClick={() => {
                          setBannerEditorMode('closed');
                          setEditingBannerId(null);
                        }}
                        className="p-1.5 rounded-lg text-[#64756d] hover:bg-white cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    {/* Live Hero Preview */}
                    <div className="relative isolate min-h-[210px] overflow-hidden rounded-2xl bg-[#263c35] border border-[#dce4db]">
                      <img
                        src={bannerPreviewUrl || resolveHeroSlideImage(bannerImageUrl)}
                        alt=""
                        className="absolute inset-0 w-full h-full object-cover"
                      />
                      {bannerOverlayEnabled && (
                        <div
                          className="absolute inset-0"
                          style={{ background: buildHeroGradientOverlay(bannerOverlayColor) }}
                        />
                      )}
                      <div className="relative flex min-h-[210px] flex-col justify-center px-6 py-6 text-white">
                        <div className="max-w-lg space-y-2">
                          {bannerLabel && (
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-3 py-1 text-[11px] font-bold backdrop-blur">
                              <Sparkles className="w-3 h-3" />
                              <span>{bannerLabel}</span>
                            </span>
                          )}
                          <div className="text-xl font-black leading-snug">
                            {bannerTitle || (isFa ? 'عنوان پیش‌نمایش بنر' : 'Banner Title Preview')}
                          </div>
                          {bannerDescription && (
                            <p className="text-xs text-white/85 leading-relaxed">{bannerDescription}</p>
                          )}
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-1.5 text-[11px] font-bold text-[#263c35]">
                            {bannerActionLabel || 'مشاهده'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <label className="space-y-1 block">
                        <span className="text-xs font-bold text-[#4c5e56]">
                          {isFa ? 'برچسب بالای بنر (اختیاری)' : 'Badge Label'}
                        </span>
                        <input
                          type="text"
                          value={bannerLabel}
                          onChange={(e) => setBannerLabel(e.target.value)}
                          placeholder={isFa ? 'مثلاً: پاساژ دکوراسیون dotVisionX' : 'e.g. Featured Collection'}
                          className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-white px-3 text-xs text-[#25332d]"
                        />
                      </label>

                      <label className="space-y-1 block">
                        <span className="text-xs font-bold text-[#4c5e56]">
                          {isFa ? 'عنوان اصلی بنر *' : 'Slide Title *'}
                        </span>
                        <input
                          type="text"
                          required
                          value={bannerTitle}
                          onChange={(e) => setBannerTitle(e.target.value)}
                          placeholder={isFa ? 'دنیایی از طرح‌ها، برای فضای زندگی شما' : 'Banner headline'}
                          className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-white px-3 text-xs text-[#25332d]"
                        />
                      </label>
                    </div>

                    <label className="space-y-1 block">
                      <span className="text-xs font-bold text-[#4c5e56]">
                        {isFa ? 'توضیح زیر عنوان (اختیاری)' : 'Description'}
                      </span>
                      <textarea
                        rows={2}
                        value={bannerDescription}
                        onChange={(e) => setBannerDescription(e.target.value)}
                        className="w-full rounded-xl border border-[#dce4db] bg-white px-3 py-2 text-xs text-[#25332d] resize-none"
                      />
                    </label>

                    <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                      <label className="space-y-1 block">
                        <span className="text-xs font-bold text-[#4c5e56]">
                          {isFa ? 'متن دکمه CTA *' : 'Action Button Label'}
                        </span>
                        <input
                          type="text"
                          required
                          value={bannerActionLabel}
                          onChange={(e) => setBannerActionLabel(e.target.value)}
                          className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-white px-3 text-xs text-[#25332d]"
                        />
                      </label>

                      <label className="space-y-1 block">
                        <span className="text-xs font-bold text-[#4c5e56]">
                          {isFa ? 'نوع مقصد دکمه' : 'Destination Type'}
                        </span>
                        <select
                          value={bannerTargetType}
                          onChange={(e) => {
                            const nextType = e.target.value as HeroSlideTargetType;
                            setBannerTargetType(nextType);
                            if (nextType === 'studio') setBannerTargetValue('studio');
                            else if (nextType === 'premade-decor') setBannerTargetValue('premade-decor');
                            else if (nextType === 'category') setBannerTargetValue('categories');
                            else setBannerTargetValue('/dotkala/npv');
                          }}
                          className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-white px-3 text-xs font-bold text-[#25332d]"
                        >
                          <option value="category">{isFa ? 'دسته‌بندی / ویترین محصولات' : 'Category / Catalog'}</option>
                          <option value="premade-decor">{isFa ? 'دکور آماده (چیدمان فرش)' : 'Premade Decor'}</option>
                          <option value="studio">{isFa ? 'آتلیه انتخاب نهایی 3D / AR' : '3D / AR Studio'}</option>
                          <option value="url">{isFa ? 'مسیر یا لینک دلخواه' : 'Custom URL / Path'}</option>
                        </select>
                      </label>

                      {bannerTargetType === 'category' ? (
                        <label className="space-y-1 block">
                          <span className="text-xs font-bold text-[#4c5e56]">
                            {isFa ? 'مقصد دسته‌بندی' : 'Target Category'}
                          </span>
                          <select
                            value={bannerTargetValue}
                            onChange={(e) => setBannerTargetValue(e.target.value)}
                            className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-white px-3 text-xs font-bold text-[#25332d]"
                          >
                            <option value="categories">
                              {isFa ? 'بخش کل دسته‌بندی‌ها (#categories)' : 'All Categories Section'}
                            </option>
                            {categories.map((cat) => (
                              <option key={cat.slug} value={cat.slug}>
                                {isFa ? cat.nameFa : cat.nameEn}
                              </option>
                            ))}
                          </select>
                        </label>
                      ) : (
                        <label className="space-y-1 block">
                          <span className="text-xs font-bold text-[#4c5e56]">
                            {isFa ? 'مقدار مسیر مقصد' : 'Target Value'}
                          </span>
                          <input
                            type="text"
                            dir="ltr"
                            disabled={bannerTargetType === 'studio' || bannerTargetType === 'premade-decor'}
                            value={bannerTargetValue}
                            onChange={(e) => setBannerTargetValue(e.target.value)}
                            placeholder="/dotkala/npv/rug"
                            className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-white px-3 text-xs text-[#25332d] disabled:opacity-60"
                          />
                        </label>
                      )}

                      <div className="grid grid-cols-2 gap-2 items-end">
                        <label className="space-y-1 block">
                          <span className="text-xs font-bold text-[#4c5e56]">
                            {isFa ? 'ترتیب' : 'Order'}
                          </span>
                          <input
                            type="number"
                            value={bannerSortOrder}
                            onChange={(e) => setBannerSortOrder(Number(e.target.value))}
                            className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-white px-3 text-xs text-[#25332d] tabular-nums"
                          />
                        </label>

                        <label className="flex items-center gap-2 min-h-10 px-3 rounded-xl border border-[#dce4db] bg-white cursor-pointer">
                          <input
                            type="checkbox"
                            checked={bannerIsActive}
                            onChange={(e) => setBannerIsActive(e.target.checked)}
                          />
                          <span className="text-xs font-bold text-[#25332d]">{isFa ? 'فعال' : 'Active'}</span>
                        </label>
                      </div>
                    </div>

                    {/* Gradient & Image Controls */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                      {/* Per-Banner Gradient Control */}
                      <div className="rounded-xl border border-[#dce4db] bg-white p-3.5 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-black text-[#25332d]">
                            {isFa ? 'تنظیم گرادیانت رنگی روی تصویر این بنر' : 'Per-Banner Gradient Overlay'}
                          </span>
                          <label className="flex items-center gap-2 text-xs font-bold text-[#304b3d] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={bannerOverlayEnabled}
                              onChange={(e) => setBannerOverlayEnabled(e.target.checked)}
                            />
                            <span>{bannerOverlayEnabled ? (isFa ? 'گرادیانت روشن' : 'Enabled') : isFa ? 'بدون گرادیانت' : 'Disabled'}</span>
                          </label>
                        </div>

                        {bannerOverlayEnabled && (
                          <div className="flex flex-wrap items-center gap-2.5">
                            <div className="flex items-center gap-2 min-h-9 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-2.5">
                              <input
                                type="color"
                                value={bannerOverlayColor}
                                onChange={(e) => setBannerOverlayColor(e.target.value)}
                                className="w-7 h-6 rounded cursor-pointer border-0 bg-transparent"
                              />
                              <input
                                type="text"
                                dir="ltr"
                                value={bannerOverlayColor}
                                onChange={(e) => setBannerOverlayColor(e.target.value)}
                                className="w-20 bg-transparent text-xs font-mono text-[#25332d] focus:outline-none"
                              />
                            </div>
                            <div className="flex items-center gap-1.5">
                              {['#14271e', '#1e293b', '#3b241d', '#2b1f3a', '#0f172a'].map((hex) => (
                                <button
                                  key={hex}
                                  type="button"
                                  onClick={() => setBannerOverlayColor(hex)}
                                  title={hex}
                                  className={`w-6 h-6 rounded-full border cursor-pointer ${
                                    bannerOverlayColor.toLowerCase() === hex ? 'ring-2 ring-[#304b3d] border-white' : 'border-[#dce4db]'
                                  }`}
                                  style={{ backgroundColor: hex }}
                                />
                              ))}
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Image Upload / Preset Selector */}
                      <div className="rounded-xl border border-[#dce4db] bg-white p-3.5 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-black text-[#25332d]">
                            {isFa ? 'تصویر پس‌زمینه بنر (آپلود محلی یا پیش‌فرض)' : 'Banner Image (Local Storage or Preset)'}
                          </span>
                          <button
                            type="button"
                            onClick={() => bannerFileInputRef.current?.click()}
                            className="min-h-8 px-3 py-1 rounded-lg bg-[#304b3d] text-white text-[11px] font-bold flex items-center gap-1.5 cursor-pointer"
                          >
                            <Upload className="w-3.5 h-3.5" />
                            <span>{isFa ? 'آپلود تصویر از سیستم' : 'Upload File'}</span>
                          </button>
                          <input
                            ref={bannerFileInputRef}
                            type="file"
                            accept="image/*"
                            onChange={handleBannerFileChange}
                            className="hidden"
                          />
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {Object.keys(HERO_PRESET_IMAGES).map((presetKey) => (
                            <button
                              key={presetKey}
                              type="button"
                              onClick={() => {
                                if (bannerPreviewUrl && bannerPreviewUrl.startsWith('blob:')) {
                                  URL.revokeObjectURL(bannerPreviewUrl);
                                }
                                setBannerSelectedFile(null);
                                setBannerPreviewUrl(null);
                                setBannerImageUrl(presetKey);
                              }}
                              className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                                !bannerSelectedFile && bannerImageUrl === presetKey
                                  ? 'border-[#304b3d] bg-[#edf5ef] text-[#285e3c]'
                                  : 'border-[#dce4db] bg-[#f7f6f2] text-[#4c5e56]'
                              }`}
                            >
                              {presetKey === 'preset:beige'
                                ? isFa
                                  ? 'دکور بژ پیش‌فرض'
                                  : 'Preset Beige'
                                : presetKey === 'preset:ivory'
                                ? isFa
                                  ? 'دکور عاجی پیش‌فرض'
                                  : 'Preset Ivory'
                                : isFa
                                ? 'دکور فیروزه‌ای پیش‌فرض'
                                : 'Preset Teal'}
                            </button>
                          ))}
                        </div>

                        {bannerSelectedFile ? (
                          <div className="text-[11px] font-bold text-[#285e3c]">
                            {isFa
                              ? `فایل آماده آپلود به Storage: ${bannerSelectedFile.name}`
                              : `Ready to upload: ${bannerSelectedFile.name}`}
                          </div>
                        ) : (
                          <input
                            type="text"
                            dir="ltr"
                            value={bannerImageUrl}
                            onChange={(e) => setBannerImageUrl(e.target.value)}
                            placeholder="https://... or preset:beige"
                            className="w-full min-h-8 rounded-lg border border-[#dce4db] bg-[#f7f6f2] px-2.5 text-[11px] font-mono text-[#25332d]"
                          />
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#dce4db]">
                      <button
                        type="button"
                        onClick={() => {
                          setBannerEditorMode('closed');
                          setEditingBannerId(null);
                        }}
                        className="min-h-10 px-4 py-2 rounded-xl border border-[#dce4db] bg-white text-xs font-bold text-[#4c5e56] cursor-pointer"
                      >
                        {isFa ? 'انصراف' : 'Cancel'}
                      </button>
                      <button
                        type="submit"
                        disabled={bannerSaving}
                        className="min-h-10 px-5 py-2 rounded-xl bg-[#304b3d] hover:bg-[#24392e] text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                      >
                        <Check className="w-4 h-4" />
                        <span>
                          {bannerSaving
                            ? isFa
                              ? 'در حال ذخیره...'
                              : 'Saving...'
                            : isFa
                            ? 'ذخیره اسلاید بنر'
                            : 'Save Hero Slide'}
                        </span>
                      </button>
                    </div>
                  </form>
                )}

                {/* Slides List */}
                <div className="space-y-2.5">
                  {heroSlides.length > 0 ? (
                    heroSlides.map((slide) => (
                      <div
                        key={slide.id}
                        className="p-3.5 rounded-2xl border border-[#dce4db] bg-[#fbfbf9] flex flex-col md:flex-row md:items-center justify-between gap-4"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="relative w-24 h-14 rounded-xl overflow-hidden shrink-0 border border-[#dce4db] bg-[#263c35]">
                            <img
                              src={resolveHeroSlideImage(slide.imageUrl)}
                              alt=""
                              className="w-full h-full object-cover"
                            />
                            {slide.overlayEnabled !== false && (
                              <div
                                className="absolute inset-0"
                                style={{ background: buildHeroGradientOverlay(slide.overlayColor) }}
                              />
                            )}
                          </div>

                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span className="font-mono font-bold text-[#304b3d]">#{slide.sortOrder}</span>
                              <span className="font-black text-[#25332d]">{slide.title}</span>
                              {!slide.isActive && (
                                <span className="text-[11px] font-bold text-amber-700">
                                  · {isFa ? 'غیرفعال' : 'Inactive'}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-[#64756d] flex flex-wrap items-center gap-3">
                              <span>
                                {isFa ? 'دکمه:' : 'CTA:'} <strong>{slide.actionLabel}</strong>
                              </span>
                              <span>
                                {isFa ? 'مقصد:' : 'Target:'} <span className="font-mono">{slide.targetType}:{slide.targetValue}</span>
                              </span>
                              <span>
                                {slide.overlayEnabled !== false
                                  ? isFa
                                    ? `گرادیانت روشن (${slide.overlayColor})`
                                    : `Gradient: ${slide.overlayColor}`
                                  : isFa
                                  ? 'بدون گرادیانت'
                                  : 'No Gradient'}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await updateHeroSlide(slide.id, { isActive: !slide.isActive });
                                triggerFeedback(
                                  isFa
                                    ? `اسلاید «${slide.title}» ${slide.isActive ? 'غیرفعال' : 'فعال'} شد.`
                                    : `Slide ${slide.isActive ? 'hidden' : 'activated'}.`
                                );
                              } catch (err: any) {
                                triggerFeedback(err?.message || 'Error updating slide', true);
                              }
                            }}
                            className={`min-h-9 px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer ${
                              slide.isActive
                                ? 'border-[#bdd1c3] bg-[#edf5ef] text-[#285e3c]'
                                : 'border-[#dce4db] bg-white text-[#64756d]'
                            }`}
                          >
                            {slide.isActive ? (isFa ? 'فعال' : 'Active') : isFa ? 'غیرفعال' : 'Hidden'}
                          </button>

                          <button
                            type="button"
                            onClick={() => openEditBannerForm(slide)}
                            className="min-h-9 px-3 py-1.5 rounded-xl border border-[#dce4db] bg-white text-xs font-bold text-[#25332d] hover:border-[#304b3d] flex items-center gap-1.5 cursor-pointer"
                          >
                            <Edit className="w-3.5 h-3.5" />
                            <span>{isFa ? 'ویرایش' : 'Edit'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={async () => {
                              const ok = await requestAppConfirm({
                                title: isFa ? 'حذف اسلاید بنر' : 'Delete Hero Slide',
                                message: isFa
                                  ? `آیا از حذف اسلاید «${slide.title}» مطمئن هستید؟`
                                  : `Delete slide "${slide.title}"?`,
                                confirmLabel: isFa ? 'حذف' : 'Delete',
                                cancelLabel: isFa ? 'انصراف' : 'Cancel',
                                isDanger: true,
                                isFa,
                              });
                              if (!ok) return;
                              try {
                                await deleteHeroSlide(slide.id);
                                triggerFeedback(isFa ? 'اسلاید بنر حذف شد.' : 'Hero slide deleted.');
                              } catch (err: any) {
                                triggerFeedback(err?.message || 'Error deleting slide', true);
                              }
                            }}
                            className="min-h-9 p-2 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 cursor-pointer"
                            title={isFa ? 'حذف اسلاید' : 'Delete Slide'}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="py-12 text-center text-xs text-[#64756d] border border-dashed border-[#dce4db] rounded-2xl">
                      {isFa ? 'هنوز اسلاید سفارشی ثبت نشده است.' : 'No hero slides configured yet.'}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* SUB-TAB 2C: ADMIN DIRECT UPLOAD */}
          {catalogSubTab === 'upload' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-7 rounded-2xl border border-[#dce4db] bg-white p-5 space-y-4">
                <div className="flex items-center gap-2">
                  <Upload className="w-5 h-5 text-[#304b3d]" />
                  <h3 className="text-sm font-black text-[#25332d]">
                    {isFa ? 'ثبت مستقیم محصول با انتشار فوری' : 'Direct Admin Upload & Publish'}
                  </h3>
                </div>

                <form onSubmit={handleAdminSubmit} className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-[#4c5e56] block">
                        {isFa ? '۱. انتخاب غرفه مالک محصول:' : '1. Target Store Owner:'}
                      </label>
                      <select
                        value={adminSellerId}
                        onChange={(e) => {
                          setAdminSellerId(e.target.value);
                          setAdminCollectionId('');
                        }}
                        className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 py-2 text-xs font-bold text-[#25332d]"
                      >
                        <option value="system-preset">
                          {isFa ? 'کالکشن رسمی سامانه (dotVisionX Prime)' : 'System Preset (dotVisionX Prime)'}
                        </option>
                        {sellersList.map((sel) => (
                          <option key={sel.uid} value={sel.uid}>
                            {sel.displayName || sel.email}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-bold text-[#4c5e56] block">
                        {isFa ? 'کالکشن غرفه (اختیاری):' : 'Store Collection (optional):'}
                      </label>
                      <select
                        value={adminCollectionId}
                        onChange={(e) => setAdminCollectionId(e.target.value)}
                        disabled={selectedAdminSellerCollections.length === 0}
                        className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 py-2 text-xs font-bold text-[#25332d] disabled:opacity-60"
                      >
                        <option value="">{isFa ? 'بدون کالکشن' : 'No Collection'}</option>
                        {selectedAdminSellerCollections.map((col) => (
                          <option key={col.id} value={col.id}>
                            {isFa ? col.nameFa : col.nameEn || col.nameFa}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {(() => {
                    const adminCatRules = resolveProductOrderingRules(
                      { categorySlug: adminCategory, category: resolveBaseType(adminCategory, categories) as ProductType },
                      categories
                    );
                    return (
                      <>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                          <label className="space-y-1 block">
                            <span className="text-xs font-bold text-[#4c5e56]">
                              {adminCatRules.priceInquiryOnly
                                ? isFa
                                  ? 'قیمت مرجع (اختیاری - دسته استعلامی)'
                                  : 'Reference Price (optional)'
                                : isFa
                                ? 'قیمت (تومان - اختیاری)'
                                : 'Price (optional)'}
                            </span>
                            <input
                              type="number"
                              min="0"
                              step="1"
                              value={adminPrice}
                              onChange={(e) => setAdminPrice(e.target.value)}
                              className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 text-xs text-[#25332d] tabular-nums"
                            />
                          </label>
                          <label className="space-y-1 block">
                            <span className="text-xs font-bold text-[#4c5e56]">{isFa ? 'نام فارسی محصول *' : 'Title (FA) *'}</span>
                            <input
                              type="text"
                              value={adminTitleFa}
                              onChange={(e) => setAdminTitleFa(e.target.value)}
                              required
                              className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 text-xs text-[#25332d]"
                            />
                          </label>
                          <label className="space-y-1 block">
                            <span className="text-xs font-bold text-[#4c5e56]">{isFa ? 'نام انگلیسی محصول *' : 'Title (EN) *'}</span>
                            <input
                              type="text"
                              dir="ltr"
                              value={adminTitleEn}
                              onChange={(e) => setAdminTitleEn(e.target.value)}
                              required
                              className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 text-xs text-[#25332d]"
                            />
                          </label>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-xl border border-[#dce4db] bg-[#f7f6f2] p-3">
                          <label className="space-y-1 block">
                            <span className="text-[11px] font-bold text-[#4c5e56]">
                              {isFa ? `واحد اختصاصی کالا (پیش‌فرض: ${adminCatRules.unitLabelFa})` : 'Unit Override (FA)'}
                            </span>
                            <input
                              type="text"
                              value={adminUnitLabelFa}
                              onChange={(e) => setAdminUnitLabelFa(e.target.value)}
                              placeholder={adminCatRules.unitLabelFa}
                              className="w-full min-h-9 rounded-lg border border-[#dce4db] bg-white px-3 text-xs text-[#25332d]"
                            />
                          </label>
                          <label className="space-y-1 block">
                            <span className="text-[11px] font-bold text-[#4c5e56]">
                              {isFa ? `واحد انگلیسی (پیش‌فرض: ${adminCatRules.unitLabelEn})` : 'Unit Override (EN)'}
                            </span>
                            <input
                              type="text"
                              dir="ltr"
                              value={adminUnitLabelEn}
                              onChange={(e) => setAdminUnitLabelEn(e.target.value)}
                              placeholder={adminCatRules.unitLabelEn}
                              className="w-full min-h-9 rounded-lg border border-[#dce4db] bg-white px-3 text-xs text-[#25332d]"
                            />
                          </label>
                          <label className="space-y-1 block">
                            <span className="text-[11px] font-bold text-[#4c5e56]">
                              {isFa
                                ? `سقف تعداد سفارش (پیش‌فرض: ${adminCatRules.maxOrderQty ?? 'نامحدود'})`
                                : 'Max Order Qty Override'}
                            </span>
                            <input
                              type="number"
                              min="1"
                              max="1000"
                              value={adminMaxOrderQty}
                              onChange={(e) => setAdminMaxOrderQty(e.target.value)}
                              placeholder={adminCatRules.maxOrderQty != null ? String(adminCatRules.maxOrderQty) : (isFa ? 'نامحدود' : 'Unlimited')}
                              className="w-full min-h-9 rounded-lg border border-[#dce4db] bg-white px-3 text-xs text-[#25332d] tabular-nums"
                            />
                          </label>
                        </div>

                        {(categories.find((c) => c.slug === adminCategory)?.hasSizeVariants || adminSizeVariants.length > 0) && (
                          <div className="rounded-xl border border-[#bdd1c3] bg-[#edf5ef]/60 p-3 space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-xs font-black text-[#25332d] flex items-center gap-1.5">
                                <Layers className="w-3.5 h-3.5 text-[#304b3d]" />
                                <span>
                                  {isFa
                                    ? 'سایزها و قیمت‌های متنوع کالا (اختیاری)'
                                    : 'Product Size & Price Variants (Optional)'}
                                </span>
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setAdminSizeVariants((prev) => [
                                    ...prev,
                                    {
                                      id: `var-${Date.now()}-${prev.length}`,
                                      label: '',
                                      widthCm: 200,
                                      heightCm: 300,
                                      price: Number(adminPrice) || 0,
                                    },
                                  ])
                                }
                                className="px-2.5 py-1.5 rounded-lg bg-[#304b3d] hover:bg-[#24392e] text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>{isFa ? 'افزودن سایز و قیمت' : 'Add Variant'}</span>
                              </button>
                            </div>

                            {adminSizeVariants.map((variant, idx) => (
                              <div
                                key={variant.id}
                                className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end rounded-xl border border-[#dce4db] bg-white p-2.5"
                              >
                                <label className="sm:col-span-4 space-y-1 block">
                                  <span className="text-[10px] font-bold text-[#4c5e56]">
                                    {isFa ? 'نام سایز' : 'Size Label'}
                                  </span>
                                  <input
                                    type="text"
                                    value={variant.label}
                                    onChange={(e) =>
                                      setAdminSizeVariants((prev) =>
                                        prev.map((r, i) => (i === idx ? { ...r, label: e.target.value } : r))
                                      )
                                    }
                                    placeholder={isFa ? 'مثلاً ۹ متری' : 'e.g. 3x3m'}
                                    className="w-full min-h-8 rounded-lg border border-[#dce4db] bg-[#f7f6f2] px-2.5 text-xs text-[#25332d]"
                                  />
                                </label>
                                <label className="sm:col-span-2 space-y-1 block">
                                  <span className="text-[10px] font-bold text-[#4c5e56]">{isFa ? 'عرض' : 'W'}</span>
                                  <input
                                    type="number"
                                    min="1"
                                    value={variant.widthCm || ''}
                                    onChange={(e) =>
                                      setAdminSizeVariants((prev) =>
                                        prev.map((r, i) => (i === idx ? { ...r, widthCm: Number(e.target.value) || 0 } : r))
                                      )
                                    }
                                    className="w-full min-h-8 rounded-lg border border-[#dce4db] bg-[#f7f6f2] px-2 text-xs text-[#25332d] tabular-nums"
                                  />
                                </label>
                                <label className="sm:col-span-2 space-y-1 block">
                                  <span className="text-[10px] font-bold text-[#4c5e56]">{isFa ? 'طول' : 'H'}</span>
                                  <input
                                    type="number"
                                    min="1"
                                    value={variant.heightCm || ''}
                                    onChange={(e) =>
                                      setAdminSizeVariants((prev) =>
                                        prev.map((r, i) => (i === idx ? { ...r, heightCm: Number(e.target.value) || 0 } : r))
                                      )
                                    }
                                    className="w-full min-h-8 rounded-lg border border-[#dce4db] bg-[#f7f6f2] px-2 text-xs text-[#25332d] tabular-nums"
                                  />
                                </label>
                                <label className="sm:col-span-3 space-y-1 block">
                                  <span className="text-[10px] font-bold text-[#4c5e56]">{isFa ? 'قیمت (تومان)' : 'Price'}</span>
                                  <input
                                    type="number"
                                    min="0"
                                    value={variant.price || ''}
                                    onChange={(e) =>
                                      setAdminSizeVariants((prev) =>
                                        prev.map((r, i) => (i === idx ? { ...r, price: Number(e.target.value) || 0 } : r))
                                      )
                                    }
                                    className="w-full min-h-8 rounded-lg border border-[#dce4db] bg-[#f7f6f2] px-2 text-xs text-[#25332d] tabular-nums"
                                  />
                                </label>
                                <div className="sm:col-span-1 flex justify-end">
                                  <button
                                    type="button"
                                    onClick={() => setAdminSizeVariants((prev) => prev.filter((_, i) => i !== idx))}
                                    className="p-2 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </>
                    );
                  })()}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <label className="space-y-1 block">
                      <span className="text-xs font-bold text-[#4c5e56]">{isFa ? 'توضیحات فارسی' : 'Description (FA)'}</span>
                      <textarea
                        value={adminDescFa}
                        onChange={(e) => setAdminDescFa(e.target.value)}
                        rows={2}
                        className="w-full rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 py-2 text-xs text-[#25332d] resize-none"
                      />
                    </label>
                    <label className="space-y-1 block">
                      <span className="text-xs font-bold text-[#4c5e56]">{isFa ? 'توضیحات انگلیسی' : 'Description (EN)'}</span>
                      <textarea
                        dir="ltr"
                        value={adminDescEn}
                        onChange={(e) => setAdminDescEn(e.target.value)}
                        rows={2}
                        className="w-full rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 py-2 text-xs text-[#25332d] resize-none"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <label className="space-y-1 block">
                      <span className="text-xs font-bold text-[#4c5e56]">{isFa ? 'دسته‌بندی' : 'Category'}</span>
                      <select
                        value={adminCategory}
                        onChange={(e) => {
                          const nextCat = e.target.value as ProductType;
                          setAdminCategory(nextCat);
                          const nextMats = getMaterialsForCategory(nextCat, categories);
                          if (nextMats.length && !nextMats.some((m) => m.value === adminMaterial)) {
                            setAdminMaterial(nextMats[0].value);
                          }
                        }}
                        className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 text-xs font-bold text-[#25332d]"
                      >
                        {categories.map((cat) => (
                          <option key={cat.slug} value={cat.slug}>
                            {isFa ? cat.nameFa : cat.nameEn}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="space-y-1 block">
                      <span className="text-xs font-bold text-[#4c5e56]">{isFa ? 'متریال' : 'Material'}</span>
                      <select
                        value={adminMaterial}
                        onChange={(e) => setAdminMaterial(e.target.value)}
                        className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 text-xs font-bold text-[#25332d]"
                      >
                        {adminMaterials.map((mat) => (
                          <option key={mat.value} value={mat.value}>
                            {isFa ? mat.labelFa : mat.labelEn}
                          </option>
                        ))}
                      </select>
                    </label>
                    <div className="space-y-1">
                      <span className="text-xs font-bold text-[#4c5e56] block">{isFa ? 'رنگ شاخص' : 'Color'}</span>
                      <div className="flex items-center gap-2 min-h-10 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-2.5">
                        <input
                          type="color"
                          value={adminColor}
                          onChange={(e) => setAdminColor(e.target.value)}
                          className="w-7 h-6 rounded cursor-pointer bg-transparent border-0"
                        />
                        <span className="text-[11px] font-mono text-[#4c5e56] uppercase">{adminColor}</span>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <span className="text-xs font-bold text-[#4c5e56] block">
                      {isFa ? '۲. هشتگ‌های استاندارد:' : '2. Predefined Tags:'}
                    </span>
                    <div className="flex flex-wrap gap-1.5 rounded-xl border border-[#dce4db] bg-[#f7f6f2] p-3">
                      {predefinedTags.map((tag, idx) => {
                        const tagValue = resolveAdminTagLabel(tag);
                        if (!tagValue) return null;
                        const isSelected = adminSelectedTags.includes(tagValue);
                        return (
                          <button
                            key={`${tag.en}-${tag.fa}-${idx}`}
                            type="button"
                            onClick={() => handleToggleAdminTag(tagValue)}
                            className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                              isSelected ? 'bg-[#304b3d] text-white border-[#304b3d]' : 'bg-white text-[#4c5e56] border-[#dce4db]'
                            }`}
                          >
                            #{tagValue}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={adminSubmitting}
                    className="w-full min-h-11 rounded-xl bg-[#304b3d] hover:bg-[#24392e] text-white font-bold text-xs flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                  >
                    <Upload className="w-4 h-4" />
                    <span>
                      {adminSubmitting
                        ? isFa
                          ? 'در حال انتشار...'
                          : 'Publishing...'
                        : isFa
                        ? 'ثبت و انتشار فوری محصول'
                        : 'Publish Product Immediately'}
                    </span>
                  </button>
                </form>
              </div>

              <div className="lg:col-span-5 space-y-4">
                <div className="rounded-2xl border border-[#dce4db] bg-white p-5 space-y-3">
                  <h4 className="text-xs font-black text-[#25332d]">{isFa ? 'تصویر محصول' : 'Product Image'}</h4>
                  <div
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={handleAdminDrop}
                    onClick={() => adminFileInputRef.current?.click()}
                    className="border-2 border-dashed border-[#bdd1c3] hover:border-[#304b3d] rounded-2xl p-6 text-center cursor-pointer bg-[#f7f6f2] relative aspect-[4/3] flex flex-col items-center justify-center overflow-hidden"
                  >
                    {adminUploadedImage ? (
                      <img src={adminUploadedImage} alt="Preview" className="absolute inset-0 w-full h-full object-cover" />
                    ) : (
                      <>
                        <Upload className="w-9 h-9 text-[#526e5c]" />
                        <p className="text-xs text-[#4c5e56] mt-2">
                          {isFa ? 'تصویر را بکشید یا برای انتخاب کلیک کنید.' : 'Drag & drop image or click to browse.'}
                        </p>
                      </>
                    )}
                    <input
                      type="file"
                      ref={adminFileInputRef}
                      onChange={handleAdminFileUpload}
                      accept="image/*"
                      className="hidden"
                    />
                  </div>
                </div>

                <div className="rounded-2xl border border-[#dce4db] bg-white p-5 space-y-3">
                  <h4 className="text-xs font-black text-[#25332d]">
                    {isFa ? 'پیش‌نمایش کارت محصول' : 'Card Preview'}
                  </h4>
                  <div className="p-3.5 rounded-xl border border-[#dce4db] bg-[#fbfbf9] space-y-2">
                    <div className="aspect-[4/3] rounded-lg overflow-hidden bg-[#f7f6f2] flex items-center justify-center">
                      {adminUploadedImage ? (
                        <img src={adminUploadedImage} alt="Live preview" className="w-full h-full object-cover" />
                      ) : (
                        <ImageIcon className="w-8 h-8 text-[#91ad98]" />
                      )}
                    </div>
                    <div className="text-xs font-bold text-[#25332d]">
                      {isFa ? adminTitleFa || 'عنوان فارسی طرح' : adminTitleEn || 'English Title'}
                    </div>
                    <div className="text-[11px] text-[#64756d] flex items-center gap-1.5">
                      <span>
                        {(() => {
                          const def = resolveCategoryDef(adminCategory, categories);
                          return def ? (isFa ? def.nameFa : def.nameEn) : adminCategory;
                        })()}
                      </span>
                      <span>·</span>
                      <span>{adminMaterial}</span>
                      <span
                        className="w-3 h-3 rounded-full border border-[#dce4db] inline-block"
                        style={{ backgroundColor: adminColor }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* SUB-TAB 2D: VISITOR ANALYTICS, INTERACTIONS & CLOUD STATUS */}
          {catalogSubTab === 'analytics' && (
            <div className="space-y-5">
              {/* Visitor Telemetry Analytics Dashboard */}
              <div className="rounded-2xl border border-[#dce4db] bg-white p-5 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#eceee9]">
                  <div>
                    <div className="flex items-center gap-2 text-[#304b3d]">
                      <BarChart3 className="w-5 h-5" />
                      <h3 className="text-sm font-black text-[#25332d]">
                        {isFa ? 'آنالیتیکس جامع بازدیدکنندگان سایت (ثبت‌شده در پایگاه‌داده)' : 'Live Website Visitor Analytics'}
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
                          onClick={() => setVisitorDays(opt.d)}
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
                      onClick={() => void loadVisitorAnalytics(visitorDays)}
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

                {(() => {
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
                    <>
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
                              ({Number(sum.todayUniqueSessions).toLocaleString(isFa ? 'fa-IR' : 'en-US')} {isFa ? 'یکتا' : 'uniq'})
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

                      {/* Daily Trend & Breakdowns */}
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
                                      {item.views} {isFa ? 'بازدید' : 'views'} · {item.uniqueVisitors} {isFa ? 'نفر یکتا' : 'unique'}
                                    </span>
                                  </div>
                                  <div className="h-2 w-full rounded-full bg-[#e6ebe4] overflow-hidden">
                                    <div
                                      className="h-full bg-[#304b3d] rounded-full"
                                      style={{ width: `${Math.max(4, Math.round((item.views / maxDailyViews) * 100))}%` }}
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
                                  ? isFa ? 'موبایل' : 'Mobile'
                                  : d.device === 'tablet'
                                  ? isFa ? 'تبلت' : 'Tablet'
                                  : isFa ? 'دسکتاپ' : 'Desktop';
                              return (
                                <div key={d.device} className="flex items-center justify-between text-[11px] bg-white px-2.5 py-1.5 rounded-lg border border-[#eceee9] tabular-nums">
                                  <span className="font-bold text-[#25332d]">{label}</span>
                                  <span className="text-[#304b3d] font-bold">{d.count} ({pct}%)</span>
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
                              <div key={pt.pageType} className="flex items-center justify-between text-[11px] bg-white px-2.5 py-1.5 rounded-lg border border-[#eceee9] tabular-nums">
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

                      {/* Top Viewed Products & Stores */}
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        <div className="rounded-xl border border-[#eceee9] bg-[#fbfbf9] p-4 space-y-2.5">
                          <div className="text-xs font-black text-[#25332d]">
                            {isFa ? 'پربازدیدترین محصولات بر اساس لاگ بازدیدکننده' : 'Top Viewed Products'}
                          </div>
                          <div className="space-y-1.5 max-h-56 overflow-y-auto">
                            {topProducts.map((tp) => (
                              <div key={tp.productId} className="flex items-center justify-between gap-2 bg-white px-2.5 py-2 rounded-lg border border-[#eceee9] text-xs">
                                <div className="min-w-0">
                                  <div className="font-bold text-[#25332d] truncate">{tp.title}</div>
                                  {tp.sellerName && (
                                    <div className="text-[10px] text-[#64756d] truncate">{tp.sellerName}</div>
                                  )}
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
                              <div key={ts.storeId} className="flex items-center justify-between gap-2 bg-white px-2.5 py-2 rounded-lg border border-[#eceee9] text-xs">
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

                      {/* Recent Live Visitor Logs */}
                      <div className="rounded-xl border border-[#eceee9] bg-[#fbfbf9] p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-black text-[#25332d]">
                            {isFa ? 'فهرست آخرین بازدیدکنندگان و صفحات دیده‌شده' : 'Recent Visitor Activity Log'}
                          </span>
                          <select
                            value={visitorPageFilter}
                            onChange={(e) => setVisitorPageFilter(e.target.value)}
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
                    </>
                  );
                })()}
              </div>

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

                {/* Accurate PostgreSQL & Local Storage Status */}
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
                      <span className="text-[11px] text-[#64756d] block">{isFa ? 'تصاویر روی دیسک سرور:' : 'Local Media Items:'}</span>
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
                          onClick={() => handleCopy(key)}
                          className="p-1 rounded hover:bg-white text-[#4c5e56] cursor-pointer"
                        >
                          {copiedId === key ? <Check className="w-3.5 h-3.5 text-[#285e3c]" /> : <Copy className="w-3.5 h-3.5" />}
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
                    placeholder={isFa ? 'جستجوی محصول...' : 'Search product...'}
                    value={productSearch}
                    onChange={(e) => setProductSearch(e.target.value)}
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
          )}

          {/* SUB-TAB 2E: POSTGRESQL & MEDIA STORAGE MAINTENANCE + BACKUP TOOLS */}
          {catalogSubTab === 'maintenance' && (
            <div className="space-y-5">
              <div className="rounded-2xl border border-[#dce4db] bg-white p-5 space-y-5">
                <div className="flex items-center gap-2">
                  <HardDrive className="w-5 h-5 text-[#304b3d]" />
                  <h3 className="text-sm font-black text-[#25332d]">
                    {isFa
                      ? 'سلامت پایگاه‌داده PostgreSQL و حافظه رسانه سرور'
                      : 'PostgreSQL & Local Media Storage Health'}
                  </h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 tabular-nums">
                  <div className="p-4 rounded-xl bg-[#f7f6f2] border border-[#dce4db]">
                    <span className="text-xs text-[#64756d] block">{isFa ? 'کل محصولات:' : 'Total Products:'}</span>
                    <span className="text-xl font-black text-[#25332d]">{products.length}</span>
                  </div>
                  <div className="p-4 rounded-xl bg-[#edf5ef] border border-[#bdd1c3]">
                    <span className="text-xs text-[#285e3c] block">{isFa ? 'تصاویر ذخیره شده در /media:' : 'Local /media Hosted:'}</span>
                    <span className="text-xl font-black text-[#285e3c]">
                      {products.filter((p) => p.imageUrl && p.imageUrl.startsWith('/media/')).length}
                    </span>
                  </div>
                  <div className="p-4 rounded-xl bg-[#f7f6f2] border border-[#dce4db]">
                    <span className="text-xs text-[#64756d] block">{isFa ? 'دسته‌ها / کالکشن‌ها:' : 'Categories / Collections:'}</span>
                    <span className="text-xl font-black text-[#25332d]">
                      {categories.length} / {storeCollections.length}
                    </span>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-[#f7f6f2] border border-[#dce4db] space-y-1.5">
                  <div className="text-xs font-black text-[#25332d] flex items-center gap-2">
                    <Database className="w-4 h-4 text-[#304b3d]" />
                    <span>
                      {isFa
                        ? 'ذخیره‌سازی استاندارد باینری روی دیسک سرور (بدون Base64)'
                        : 'Direct Local Binary Media Pipeline (No Base64)'}
                    </span>
                  </div>
                  <p className="text-xs text-[#64756d] leading-relaxed">
                    {isFa
                      ? 'تمامی تصاویر آپلودشده با احراز هویت سرور، فشرده‌سازی شده و به‌صورت فایل باینری در مسیر محلی APP_DATA_DIR/uploads (آدرس /media/) ذخیره می‌شوند.'
                      : 'All uploaded media files are compressed into binary files and saved directly in APP_DATA_DIR/uploads under /media/ without Base64 bloat.'}
                  </p>
                </div>

                {/* Live Security & PostgreSQL Readiness Diagnostic */}
                <div className="p-4 rounded-xl bg-white border border-[#dce4db] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-black text-[#25332d]">
                      <Shield className="w-4 h-4 text-[#304b3d]" />
                      <span>
                        {isFa
                          ? 'چک‌لیست زنده امنیت و آمادگی سرور Docker / PostgreSQL'
                          : 'Live Security & Docker/PostgreSQL Readiness'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleCheckSecurityReadiness}
                      disabled={readinessLoading}
                      className="px-3 py-1.5 rounded-lg bg-[#eef2ed] hover:bg-[#dce4db] text-[#25332d] text-[11px] font-bold flex items-center gap-1.5 transition-colors disabled:opacity-60 cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${readinessLoading ? 'animate-spin' : ''}`} />
                      <span>{isFa ? 'بررسی وضعیت فعلی' : 'Run Readiness Check'}</span>
                    </button>
                  </div>

                  {readinessData && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-[11px]">
                      {[
                        {
                          label: isFa ? 'اتصال به دیتابیس PostgreSQL' : 'PostgreSQL Connection',
                          ok: Boolean(readinessData.dbStatus?.postgresConnected),
                        },
                        {
                          label: isFa ? 'جداول اصلی، نشست، OTP و سفارش' : 'Core, Auth, OTP & Orders Schema',
                          ok: Boolean(
                            readinessData.dbStatus?.coreTablesReady &&
                              readinessData.dbStatus?.authPrivateTablesReady &&
                              readinessData.dbStatus?.otpTableReady &&
                              readinessData.dbStatus?.orderIdempotencyReady
                          ),
                        },
                        {
                          label: isFa ? 'کلیدهای امنیتی (DB / AES / OTP)' : 'Security Secrets (.env)',
                          ok: Boolean(
                            readinessData.env?.hasDbPassword &&
                              readinessData.env?.hasAppEncryptionKey &&
                              readinessData.env?.hasOtpHashSecret
                          ),
                        },
                        {
                          label: isFa ? 'رمزنگاری فایل‌های دیسک (AES-256)' : 'AES-256-GCM Disk Stores',
                          ok: Boolean(
                            readinessData.diskEncryption?.chatDb?.encrypted &&
                              readinessData.diskEncryption?.chatSettings?.encrypted &&
                              readinessData.diskEncryption?.serverLogs?.encrypted &&
                              readinessData.diskEncryption?.mobileUsers?.encrypted
                          ),
                        },
                        {
                          label: isFa ? 'پوشه ذخیره رسانه (/media)' : 'Media Uploads Folder',
                          ok: Boolean(readinessData.runtime?.mediaUploadsDirExists),
                        },
                        {
                          label: isFa ? 'درگاه پیامک OTP موبایل' : 'SMS OTP Provider',
                          ok: Boolean(readinessData.env?.hasSmsApiKey),
                        },
                        {
                          label: isFa ? 'سرویس ارسال ایمیل (Resend)' : 'Email Service (Resend)',
                          ok: Boolean(readinessData.env?.hasEmailSender ?? readinessData.env?.hasEmailOtpSender),
                        },
                        {
                          label: isFa ? 'محدودیت مبدا درخواست (Origins)' : 'Allowed Origins Set',
                          ok: Boolean(readinessData.env?.hasAllowedOrigins),
                        },
                      ].map((item, idx) => (
                        <div
                          key={idx}
                          className={`px-3 py-2 rounded-lg border flex items-center justify-between gap-2 ${
                            item.ok
                              ? 'bg-[#edf5ef] border-[#bdd1c3] text-[#285e3c]'
                              : 'bg-amber-50 border-amber-200 text-amber-900'
                          }`}
                        >
                          <span className="font-bold">{item.label}</span>
                          <span className="font-mono text-[10px]">
                            {item.ok ? (isFa ? 'فعال' : 'OK') : isFa ? 'نیازمند بررسی' : 'Pending'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* PostgreSQL ZIP Snapshot Export & CLI Binary Backup/Restore Guide */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {/* Card 1: Download Full PostgreSQL + Media ZIP Snapshot */}
                <div className="rounded-2xl border border-[#dce4db] bg-white p-5 flex flex-col justify-between gap-5">
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-10 h-10 rounded-xl bg-[#edf5ef] text-[#285e3c] flex items-center justify-center shrink-0">
                          <FileArchive className="w-5 h-5" />
                        </div>
                        <div>
                          <h3 className="text-sm font-black text-[#25332d]">
                            {isFa ? 'اسنپ‌شات کامل سرور (ZIP)' : 'PostgreSQL & Media ZIP Snapshot'}
                          </h3>
                          <p className="text-[11px] text-[#64756d] mt-0.5">
                            {isFa
                              ? 'استخراج همزمان جداول PostgreSQL + فایل‌های باینری مسیر /media'
                              : 'Export PostgreSQL tables + /media uploads in one archive'}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="p-3.5 rounded-xl bg-[#f7f6f2] border border-[#dce4db] text-xs text-[#4b5b53] leading-relaxed space-y-1.5">
                      <p className="font-bold text-[#25332d]">
                        {isFa ? 'محتویات فایل npv-postgres-snapshot-YYYY-MM-DD.zip:' : 'Included in ZIP snapshot:'}
                      </p>
                      <ul className="space-y-1 list-disc list-inside text-[11px] text-[#64756d]">
                        <li>
                          {isFa
                            ? 'خروجی JSON کامل جداول PostgreSQL (کاربران، دسته‌ها، کالکشن‌ها، محصولات، بنرها، سفارش‌ها، نظرات، مقالات)'
                            : 'JSON snapshots of PostgreSQL tables (users, categories, products, orders, reviews, articles)'}
                        </li>
                        <li>
                          {isFa
                            ? 'نسخه باینری تمامی تصاویر و فایل‌های ذخیره شده در مسیر سرور (/media) درون پوشه media/'
                            : 'Binary archive of all media assets stored in uploads/ under media/'}
                        </li>
                        <li>
                          {isFa
                            ? 'فایل manifest.json شامل متادیتا، تعداد رکوردها و تاریخ دقیق تهیه نسخه پشتیبان'
                            : 'manifest.json metadata with schema version and row counts'}
                        </li>
                      </ul>
                    </div>

                    <div className="p-3 rounded-xl bg-[#f9faf8] border border-[#e3e9e2] text-[11px] text-[#64756d] leading-relaxed flex items-start gap-2">
                      <Shield className="w-4 h-4 text-[#304b3d] shrink-0 mt-0.5" />
                      <span>
                        {isFa
                          ? 'این عملیات روی سرور منحصراً با کوکی امن نشست مدیرکل (HttpOnly Cookie) اجرا می‌شود و هیچ‌گونه کلید محرمانه‌ای در مرورگر نگهداری نمی‌شود.'
                          : 'Executed server-side under authenticated admin HttpOnly session cookie verification.'}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleDownloadFullBackup}
                    disabled={backupExporting}
                    className="w-full py-3 px-4 rounded-xl bg-[#304b3d] hover:bg-[#24392e] disabled:opacity-60 text-white text-xs font-black flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    {backupExporting ? (
                      <RefreshCw className="w-4 h-4 animate-spin" />
                    ) : (
                      <Download className="w-4 h-4" />
                    )}
                    <span>
                      {backupExporting
                        ? isFa
                          ? 'در حال استخراج جداول و فشرده‌سازی ZIP...'
                          : 'Archiving tables & media...'
                        : isFa
                          ? 'تهیه و دانلود اسنپ‌شات کامل (.zip)'
                          : 'Download Full Snapshot (.zip)'}
                    </span>
                  </button>
                </div>

                {/* Card 2: PostgreSQL Full Binary pg_dump & Restore CLI Guide */}
                <div className="rounded-2xl border border-[#dce4db] bg-white p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-4">
                    <div className="flex items-center gap-2.5">
                      <div className="w-10 h-10 rounded-xl bg-[#edf5ef] text-[#285e3c] flex items-center justify-center shrink-0">
                        <Database className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="text-sm font-black text-[#25332d]">
                          {isFa ? 'بکاپ باینری و بازیابی کامل (pg_dump)' : 'PostgreSQL pg_dump & Restore CLI'}
                        </h3>
                        <p className="text-[11px] text-[#64756d] mt-0.5">
                          {isFa
                            ? 'انتقال بدون نقص به سرور نهایی و هاست با حفظ هش رمزها و جداول خصوصی'
                            : 'Full lossless database + Docker volume migration between PC and host'}
                        </p>
                      </div>
                    </div>

                    <p className="text-xs text-[#64756d] leading-relaxed">
                      {isFa
                        ? 'برای انتقال کامل از سیستم شخصی (Docker موقت) به هاست نهایی با حفظ جدول app_private.credentials و volume فایل‌ها، از دستورات زیر در پوشه پروژه استفاده کنید:'
                        : 'Use these project scripts to create full binary PostgreSQL backups (including app_private.credentials) and verify restore integrity before moving to host:'}
                    </p>

                    <div className="space-y-2 text-[11px]">
                      {[
                        {
                          title: isFa ? '۱. بکاپ کامل Docker + دیتابیس:' : '1. Full Docker + Postgres Backup:',
                          cmd: 'npm run backup:local -- --docker',
                        },
                        {
                          title: isFa ? '۲. بکاپ محیط Node محلی:' : '2. Local Host + Postgres Backup:',
                          cmd: 'npm run backup:local -- --host',
                        },
                        {
                          title: isFa ? '۳. تست صحت بازیابی روی دیتابیس موقت:' : '3. Verify Dump Restore Integrity:',
                          cmd: 'npm run backup:test-restore -- ".local-data/backups/<dir>/database.dump"',
                        },
                        {
                          title: isFa ? '۴. اعمال مهاجرت‌های جدید اسکیما:' : '4. Apply Incremental Migrations:',
                          cmd: 'npm run db:migrate',
                        },
                      ].map((item) => (
                        <div
                          key={item.cmd}
                          className="p-2.5 rounded-xl bg-[#f7f6f2] border border-[#dce4db] space-y-1"
                        >
                          <div className="font-bold text-[#25332d]">{item.title}</div>
                          <div className="flex items-center justify-between gap-2 bg-white border border-[#e3e9e2] rounded-lg px-2.5 py-1.5 font-mono text-[10px] text-[#304b3d]">
                            <span className="truncate dir-ltr">{item.cmd}</span>
                            <button
                              type="button"
                              onClick={() => handleCopy(item.cmd)}
                              className="p-1 rounded hover:bg-[#eef2ed] text-[#4c5e56] shrink-0 cursor-pointer"
                            >
                              {copiedId === item.cmd ? (
                                <Check className="w-3.5 h-3.5 text-[#285e3c]" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* SUB-TAB 2F: SERVER AUDIT LOGS */}
          {catalogSubTab === 'logs' && (
            <div className="rounded-2xl border border-[#dce4db] bg-white p-5 space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-[#eceee9]">
                <div>
                  <h3 className="text-sm font-black text-[#25332d] flex items-center gap-2">
                    <Terminal className="w-4 h-4 text-[#304b3d]" />
                    <span>{isFa ? 'گزارش جامع رویدادها و لاگ‌های سرور' : 'Server-Side Audit Logs'}</span>
                  </h3>
                  <p className="text-xs text-[#64756d] mt-0.5 tabular-nums">
                    {isFa
                      ? `ثبت وقایع حساس احراز هویت، کاتالوگ، چت، سفارش، استوریج و عملیات مدیریتی (${logsTotal.toLocaleString('fa-IR')} مورد)`
                      : `Persistent server audit trail for auth, catalog, chat, orders, storage & admin (${logsTotal})`}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={loadServerLogsData}
                    disabled={logsLoading}
                    className="min-h-9 px-3.5 py-1.5 rounded-xl border border-[#dce4db] bg-[#f7f6f2] text-xs font-bold text-[#304b3d] hover:border-[#304b3d] flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${logsLoading ? 'animate-spin' : ''}`} />
                    <span>{isFa ? 'بروزرسانی' : 'Refresh'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await requestAppConfirm({
                        title: isFa ? 'پاکسازی لاگ‌های سرور' : 'Clear Server Logs',
                        message: isFa
                          ? 'آیا از حذف تاریخچه لاگ‌های ذخیره‌شده روی سرور اطمینان دارید؟'
                          : 'Are you sure you want to clear server audit logs?',
                        confirmLabel: isFa ? 'پاکسازی' : 'Clear',
                        cancelLabel: isFa ? 'انصراف' : 'Cancel',
                        isDanger: true,
                        isFa,
                      });
                      if (!ok) return;
                      try {
                        await clearServerLogs();
                        await loadServerLogsData();
                        triggerFeedback(isFa ? 'تاریخچه لاگ‌های سرور پاکسازی شد.' : 'Server logs cleared.');
                      } catch (err: any) {
                        triggerFeedback(err.message || 'Failed to clear logs', true);
                      }
                    }}
                    className="min-h-9 px-3.5 py-1.5 rounded-xl border border-rose-200 bg-rose-50 text-xs font-bold text-rose-700 hover:bg-rose-100 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{isFa ? 'پاکسازی تاریخچه' : 'Clear Logs'}</span>
                  </button>
                </div>
              </div>

              {/* Filters */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                <div className="sm:col-span-2 relative">
                  <Search className="w-4 h-4 text-[#73847b] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={logSearchQuery}
                    onChange={(e) => setLogSearchQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') loadServerLogsData();
                    }}
                    placeholder={isFa ? 'جستجو در پیام، اکشن یا کاربر (Enter)...' : 'Search logs...'}
                    className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-[#f7f6f2] pr-9 pl-3 text-xs text-[#25332d]"
                  />
                </div>

                <select
                  value={logCategoryFilter}
                  onChange={(e) => setLogCategoryFilter(e.target.value)}
                  className="min-h-10 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 text-xs font-bold text-[#25332d]"
                >
                  <option value="all">{isFa ? 'همه بخش‌ها' : 'All Categories'}</option>
                  <option value="auth">{isFa ? 'احراز هویت (auth)' : 'Auth'}</option>
                  <option value="catalog">{isFa ? 'کاتالوگ و محصولات' : 'Catalog'}</option>
                  <option value="admin">{isFa ? 'مدیریت (admin)' : 'Admin'}</option>
                  <option value="chat">{isFa ? 'چت و پیام‌ها' : 'Chat'}</option>
                  <option value="storage">{isFa ? 'استوریج تصاویر' : 'Storage'}</option>
                  <option value="order">{isFa ? 'سفارش و فاکتور' : 'Orders'}</option>
                  <option value="review">{isFa ? 'نظرات و امتیاز' : 'Reviews'}</option>
                  <option value="system">{isFa ? 'سیستم و هوش مصنوعی' : 'System'}</option>
                </select>

                <select
                  value={logLevelFilter}
                  onChange={(e) => setLogLevelFilter(e.target.value)}
                  className="min-h-10 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 text-xs font-bold text-[#25332d]"
                >
                  <option value="all">{isFa ? 'همه سطوح' : 'All Levels'}</option>
                  <option value="info">{isFa ? 'عادی (Info)' : 'Info'}</option>
                  <option value="warn">{isFa ? 'هشدار (Warn)' : 'Warn'}</option>
                  <option value="error">{isFa ? 'خطا (Error)' : 'Error'}</option>
                </select>
              </div>

              {/* Logs List */}
              <div className="space-y-2 max-h-[56vh] overflow-y-auto">
                {logsLoading ? (
                  <div className="py-10 text-center text-xs text-[#64756d]">
                    {isFa ? 'در حال دریافت لاگ‌های سرور...' : 'Loading server logs...'}
                  </div>
                ) : serverLogs.length === 0 ? (
                  <div className="py-12 text-center text-xs text-[#64756d] border border-dashed border-[#dce4db] rounded-2xl">
                    {isFa ? 'رویدادی مطابق فیلتر انتخابی ثبت نشده است.' : 'No logs found for this filter.'}
                  </div>
                ) : (
                  serverLogs.map((entry) => {
                    const isError = entry.level === 'error';
                    const isWarn = entry.level === 'warn';
                    return (
                      <div
                        key={entry.id}
                        className={`p-3.5 rounded-xl border space-y-1.5 ${
                          isError
                            ? 'border-rose-200 bg-rose-50/50'
                            : isWarn
                            ? 'border-amber-200 bg-amber-50/40'
                            : 'border-[#dce4db] bg-[#fbfbf9]'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`font-mono font-bold uppercase ${
                                isError ? 'text-rose-700' : isWarn ? 'text-amber-700' : 'text-[#304b3d]'
                              }`}
                            >
                              [{entry.level}]
                            </span>
                            <span className="font-mono font-bold text-[#25332d]">{entry.category}</span>
                            <span className="font-mono text-[#64756d]">{entry.action}</span>
                          </div>
                          <span className="font-mono text-[#64756d] tabular-nums" dir="ltr">
                            {new Date(entry.createdAt).toLocaleString(isFa ? 'fa-IR' : 'en-US')}
                            {entry.durationMs != null ? ` · ${entry.durationMs}ms` : ''}
                          </span>
                        </div>

                        <p className="text-xs font-bold text-[#25332d] leading-relaxed">{entry.message}</p>

                        {(entry.actorName || entry.actorId || entry.targetId) && (
                          <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#64756d]">
                            {(entry.actorName || entry.actorId) && (
                              <span>
                                {isFa ? 'عامل:' : 'Actor:'} {entry.actorName || entry.actorId}
                                {entry.actorRole ? ` (${entry.actorRole})` : ''}
                              </span>
                            )}
                            {entry.targetId && (
                              <span className="font-mono">
                                {isFa ? 'هدف:' : 'Target:'} {entry.targetType ? `${entry.targetType}:` : ''}
                                {entry.targetId}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* SUB-TAB 2G: OVERSIGHT & EXECUTIVE REPORTING */}
          {catalogSubTab === 'oversight' && (() => {
            const approvedCount = products.filter((p) => p.approved !== false).length;
            const pendingCount = products.filter((p) => p.approved === false).length;
            const activeSellers = sellersList.filter(
              (s) => !s.isSuspended && (!s.membershipExpiresAt || s.membershipExpiresAt >= Date.now())
            );
            const suspendedOrExpiredSellers = sellersList.filter(
              (s) => s.isSuspended || (s.membershipExpiresAt != null && s.membershipExpiresAt < Date.now())
            );
            const expiringSoonSellers = activeSellers.filter(
              (s) => s.membershipExpiresAt != null && s.membershipExpiresAt - Date.now() <= 7 * 24 * 60 * 60 * 1000
            );

            const activeColDiscounts = storeCollections.filter((c) => {
              const pct = normalizeDiscountPercent(c.discountPercent);
              return pct > 0 && getDiscountScheduleState(pct, c.discountStartsAt, c.discountEndsAt) === 'active';
            });
            const scheduledColDiscounts = storeCollections.filter((c) => {
              const pct = normalizeDiscountPercent(c.discountPercent);
              return pct > 0 && getDiscountScheduleState(pct, c.discountStartsAt, c.discountEndsAt) === 'scheduled';
            });
            const activeProdDiscounts = products.filter((p) => {
              const pct = normalizeDiscountPercent(p.discountPercent);
              return pct > 0 && getDiscountScheduleState(pct, p.discountStartsAt, p.discountEndsAt) === 'active';
            });

            const discountedPublicProducts = products.filter(
              (p) => resolveEffectiveDiscount(p, storeCollections).hasDiscount
            );

            const storeReportRows = sellersList
              .filter((s) => {
                const q = oversightStoreQuery.trim().toLowerCase();
                if (!q) return true;
                return (
                  (s.displayName || '').toLowerCase().includes(q) ||
                  (s.displayNameEn || '').toLowerCase().includes(q) ||
                  (s.email || '').toLowerCase().includes(q)
                );
              })
              .map((sel) => {
                const sProds = products.filter((p) => p.sellerId === sel.uid);
                const sProdIds = new Set(sProds.map((p) => p.id));
                const sInteractions = interactions.filter((i) => sProdIds.has(i.productId));
                const sCols = storeCollections.filter((c) => c.sellerId === sel.uid);
                const sDiscProds = sProds.filter((p) => resolveEffectiveDiscount(p, storeCollections).hasDiscount);
                const sActiveCols = sCols.filter(
                  (c) => getDiscountScheduleState(c.discountPercent, c.discountStartsAt, c.discountEndsAt) === 'active'
                );
                return {
                  seller: sel,
                  totalProducts: sProds.length,
                  approvedProducts: sProds.filter((p) => p.approved !== false && p.moderationStatus !== 'rejected').length,
                  pendingProducts: sProds.filter((p) => p.approved === false && p.moderationStatus !== 'rejected').length,
                  outOfStockProducts: sProds.filter((p) => getEffectiveStockStatus(p) !== 'in_stock').length,
                  collectionsCount: sCols.length,
                  discountedItemsCount: sDiscProds.length,
                  activeCollectionDiscountsCount: sActiveCols.length,
                  clicks: sInteractions.filter((i) => i.action === 'click').length,
                  sims: sInteractions.filter((i) => i.action === 'simulate').length,
                  favs: sInteractions.filter((i) => i.action === 'favorite').length,
                };
              });

            const categoryReportRows = categories.map((cat) => {
              const catProds = products.filter((p) => getEffectiveProductCategorySlug(p, categories) === cat.slug);
              const catIds = new Set(catProds.map((p) => p.id));
              const catHits = interactions.filter((i) => catIds.has(i.productId)).length;
              const catDiscounts = catProds.filter((p) => resolveEffectiveDiscount(p, storeCollections).hasDiscount).length;
              return {
                cat,
                prodCount: catProds.length,
                approvedCount: catProds.filter((p) => p.approved !== false).length,
                catDiscounts,
                catHits,
              };
            });

            const exportCsvReport = () => {
              const header = [
                'Store Name (FA)',
                'Store Name (EN)',
                'Email',
                'Status',
                'Quota Limit',
                'Total Products',
                'Approved',
                'Pending',
                'Out Of Stock',
                'Collections',
                'Discounted Products',
                'Views',
                'AR Simulations',
                'Favorites',
              ];
              const escapeCsv = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`;
              const lines = [
                header.map(escapeCsv).join(','),
                ...storeReportRows.map((r) =>
                  [
                    r.seller.displayName || '',
                    r.seller.displayNameEn || '',
                    r.seller.email || '',
                    r.seller.isSuspended
                      ? 'Suspended'
                      : r.seller.membershipExpiresAt && r.seller.membershipExpiresAt < Date.now()
                      ? 'Expired'
                      : 'Active',
                    r.seller.uploadLimit ?? 10,
                    r.totalProducts,
                    r.approvedProducts,
                    r.pendingProducts,
                    r.outOfStockProducts,
                    r.collectionsCount,
                    r.discountedItemsCount,
                    r.clicks,
                    r.sims,
                    r.favs,
                  ]
                    .map(escapeCsv)
                    .join(',')
                ),
              ];
              const blob = new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = `npv-oversight-stores-${new Date().toISOString().slice(0, 10)}.csv`;
              document.body.appendChild(a);
              a.click();
              a.remove();
              setTimeout(() => URL.revokeObjectURL(url), 1000);
              triggerFeedback(isFa ? 'فایل گزارش CSV غرفه‌ها دانلود شد.' : 'Store oversight CSV report downloaded.');
            };

            const exportJsonReport = () => {
              const payload = {
                generatedAt: new Date().toISOString(),
                summary: {
                  storesTotal: sellersList.length,
                  storesActive: activeSellers.length,
                  storesSuspendedOrExpired: suspendedOrExpiredSellers.length,
                  customersTotal: customersList.length,
                  productsTotal: products.length,
                  productsApproved: approvedCount,
                  productsPending: pendingCount,
                  productsOutOfStock: outOfStockProducts.length,
                  activeCollectionDiscounts: activeColDiscounts.length,
                  activeProductDiscounts: activeProdDiscounts.length,
                  totalEffectiveDiscountedProducts: discountedPublicProducts.length,
                  totalInteractions: interactions.length,
                },
                stores: storeReportRows.map((r) => ({
                  uid: r.seller.uid,
                  displayName: r.seller.displayName,
                  displayNameEn: r.seller.displayNameEn,
                  email: r.seller.email,
                  totalProducts: r.totalProducts,
                  approvedProducts: r.approvedProducts,
                  pendingProducts: r.pendingProducts,
                  outOfStockProducts: r.outOfStockProducts,
                  collectionsCount: r.collectionsCount,
                  discountedItemsCount: r.discountedItemsCount,
                  clicks: r.clicks,
                  sims: r.sims,
                  favs: r.favs,
                })),
                categories: categoryReportRows.map((c) => ({
                  id: c.cat.id,
                  slug: c.cat.slug,
                  nameFa: c.cat.nameFa,
                  nameEn: c.cat.nameEn,
                  baseType: c.cat.baseType,
                  isActive: c.cat.isActive,
                  productsCount: c.prodCount,
                  discountedCount: c.catDiscounts,
                  interactions: c.catHits,
                })),
              };
              const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = `npv-oversight-report-${new Date().toISOString().slice(0, 10)}.json`;
              document.body.appendChild(a);
              a.click();
              a.remove();
              setTimeout(() => URL.revokeObjectURL(url), 1000);
              triggerFeedback(isFa ? 'فایل JSON گزارش جامع دانلود شد.' : 'Full JSON oversight report downloaded.');
            };

            return (
              <div className="space-y-5">
                {/* Executive Summary Header & Export Controls */}
                <div className="rounded-2xl border border-[#dce4db] bg-white p-5 space-y-4">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-[#eceee9]">
                    <div>
                      <h3 className="text-sm font-black text-[#25332d] flex items-center gap-2">
                        <BarChart3 className="w-5 h-5 text-[#304b3d]" />
                        <span>{isFa ? 'مرکز نظارت جامع، تخفیف‌ها و گزارش‌دهی کل سیستم' : 'Platform Oversight & Executive Reporting'}</span>
                      </h3>
                      <p className="text-xs text-[#64756d] mt-0.5">
                        {isFa
                          ? 'پایش لحظه‌ای وضعیت غرفه‌ها، سهمیه محصولات، دسته‌بندی‌ها، تخفیف‌های زمان‌دار و خروجی گزارش رسمی.'
                          : 'Live monitoring of partner stores, quotas, category health, active discounts, and exportable reports.'}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setCatalogSubTab('seo')}
                        className="min-h-9 px-3.5 py-1.5 rounded-xl bg-[#edf5ef] border border-[#bdd1c3] text-xs font-bold text-[#285e3c] hover:bg-[#dceade] flex items-center gap-1.5 cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>
                          {isFa ? 'مرکز تخصصی SEO' : 'SEO Workspace'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={exportCsvReport}
                        className="min-h-9 px-3.5 py-1.5 rounded-xl bg-[#304b3d] hover:bg-[#24392e] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5" />
                        <span>{isFa ? 'خروجی اکسل (CSV)' : 'Export CSV'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={exportJsonReport}
                        className="min-h-9 px-3.5 py-1.5 rounded-xl border border-[#dce4db] bg-[#f7f6f2] hover:bg-[#edf2eb] text-xs font-bold text-[#25332d] flex items-center gap-1.5 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>JSON</span>
                      </button>
                    </div>
                  </div>

                  {/* Top Oversight KPI Cards */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                    <div className="p-3.5 rounded-xl bg-[#f7f6f2] border border-[#dce4db]">
                      <div className="text-[11px] text-[#64756d]">{isFa ? 'غرفه‌های فعال' : 'Active Stores'}</div>
                      <div className="text-xl font-black text-[#304b3d] mt-1 tabular-nums">{activeSellers.length}</div>
                      <div className="text-[10px] text-[#64756d] mt-0.5 tabular-nums">
                        {suspendedOrExpiredSellers.length} {isFa ? 'مسدود/منقضی' : 'inactive'} · {expiringSoonSellers.length} {isFa ? 'در آستانه انقضا' : 'expiring'}
                      </div>
                    </div>

                    <div className="p-3.5 rounded-xl bg-[#f7f6f2] border border-[#dce4db]">
                      <div className="text-[11px] text-[#64756d]">{isFa ? 'کالاهای تاییدشده' : 'Approved Items'}</div>
                      <div className="text-xl font-black text-[#285e3c] mt-1 tabular-nums">{approvedCount}</div>
                      <div className="text-[10px] text-amber-700 font-bold mt-0.5 tabular-nums">
                        {pendingCount} {isFa ? 'در صف تایید' : 'pending'}
                      </div>
                    </div>

                    <div className="p-3.5 rounded-xl bg-[#f7f6f2] border border-[#dce4db]">
                      <div className="text-[11px] text-[#64756d]">{isFa ? 'کالاهای ناموجود' : 'Out of Stock'}</div>
                      <div className="text-xl font-black text-rose-700 mt-1 tabular-nums">{outOfStockProducts.length}</div>
                      <div className="text-[10px] text-[#64756d] mt-0.5 tabular-nums">
                        {expiredRenewableProducts.length} {isFa ? 'مهلت ۳۰ روزه منقضی' : 'expired'}
                      </div>
                    </div>

                    <div className="p-3.5 rounded-xl bg-[#f7f6f2] border border-[#dce4db]">
                      <div className="text-[11px] text-[#64756d]">{isFa ? 'تخفیف‌های فعال' : 'Active Discounts'}</div>
                      <div className="text-xl font-black text-rose-600 mt-1 tabular-nums">
                        {discountedPublicProducts.length}
                      </div>
                      <div className="text-[10px] text-[#64756d] mt-0.5 tabular-nums">
                        {activeColDiscounts.length} {isFa ? 'کالکشن' : 'col'} · {activeProdDiscounts.length} {isFa ? 'محصول' : 'prod'}
                      </div>
                    </div>

                    <div className="p-3.5 rounded-xl bg-[#f7f6f2] border border-[#dce4db]">
                      <div className="text-[11px] text-[#64756d]">{isFa ? 'مشتریان عضو' : 'Registered Buyers'}</div>
                      <div className="text-xl font-black text-[#25332d] mt-1 tabular-nums">{customersList.length}</div>
                      <div className="text-[10px] text-[#64756d] mt-0.5 tabular-nums">
                        {customersList.filter((c) => c.isSuspended).length} {isFa ? 'مسدود' : 'banned'}
                      </div>
                    </div>

                    <div className="p-3.5 rounded-xl bg-[#f7f6f2] border border-[#dce4db]">
                      <div className="text-[11px] text-[#64756d]">{isFa ? 'کل تعاملات و AR' : 'Total Engagement'}</div>
                      <div className="text-xl font-black text-[#304b3d] mt-1 tabular-nums">{totalInteractions}</div>
                      <div className="text-[10px] text-[#64756d] mt-0.5 tabular-nums">
                        {interactions.filter((i) => i.action === 'simulate').length} AR
                      </div>
                    </div>
                  </div>
                </div>

                {/* Per-Store Oversight Table */}
                <div className="rounded-2xl border border-[#dce4db] bg-white p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <h4 className="text-sm font-black text-[#25332d] flex items-center gap-2">
                      <Store className="w-4 h-4 text-[#304b3d]" />
                      <span>{isFa ? 'گزارش نظارتی عملکرد و سهمیه فروشگاه‌ها' : 'Store Performance & Compliance Ledger'}</span>
                    </h4>
                    <input
                      type="search"
                      value={oversightStoreQuery}
                      onChange={(e) => setOversightStoreQuery(e.target.value)}
                      placeholder={isFa ? 'فیلتر نام غرفه یا ایمیل...' : 'Filter store...'}
                      className="min-h-9 w-full sm:w-64 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 text-xs text-[#25332d]"
                    />
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-start border-collapse">
                      <thead>
                        <tr className="border-b border-[#dce4db] text-[#64756d] bg-[#f7f6f2]">
                          <th className="py-2.5 px-3 font-bold text-start">{isFa ? 'نام فروشگاه' : 'Store'}</th>
                          <th className="py-2.5 px-3 font-bold text-start">{isFa ? 'وضعیت' : 'Status'}</th>
                          <th className="py-2.5 px-3 font-bold text-center">{isFa ? 'سهمیه کالا' : 'Quota'}</th>
                          <th className="py-2.5 px-3 font-bold text-center">{isFa ? 'در انتظار' : 'Pending'}</th>
                          <th className="py-2.5 px-3 font-bold text-center">{isFa ? 'ناموجود' : 'OOS'}</th>
                          <th className="py-2.5 px-3 font-bold text-center">{isFa ? 'کالکشن / تخفیف' : 'Col / Disc'}</th>
                          <th className="py-2.5 px-3 font-bold text-center">{isFa ? 'بازدید / AR / علاقه‌مندی' : 'Views / AR / Fav'}</th>
                          <th className="py-2.5 px-3 font-bold text-end">{isFa ? 'مدیریت' : 'Action'}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#eceee9] tabular-nums">
                        {storeReportRows.map((row) => {
                          const sExpired = row.seller.membershipExpiresAt != null && row.seller.membershipExpiresAt < Date.now();
                          return (
                            <tr key={row.seller.uid} className="hover:bg-[#fbfbf9]">
                              <td className="py-2.5 px-3">
                                <div className="font-black text-[#25332d]">{row.seller.displayName || row.seller.email}</div>
                                <div className="text-[10px] text-[#64756d] font-mono" dir="ltr">
                                  {row.seller.displayNameEn || row.seller.email}
                                </div>
                              </td>
                              <td className="py-2.5 px-3">
                                {row.seller.isSuspended || sExpired ? (
                                  <span className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 font-bold text-[11px]">
                                    {row.seller.isSuspended ? (isFa ? 'مسدود' : 'Suspended') : isFa ? 'منقضی' : 'Expired'}
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 font-bold text-[11px]">
                                    {isFa ? 'فعال' : 'Active'}
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-center font-bold text-[#25332d]">
                                {row.totalProducts} / {row.seller.uploadLimit ?? 10}
                              </td>
                              <td className="py-2.5 px-3 text-center font-bold text-amber-700">
                                {row.pendingProducts}
                              </td>
                              <td className="py-2.5 px-3 text-center font-bold text-rose-700">
                                {row.outOfStockProducts}
                              </td>
                              <td className="py-2.5 px-3 text-center">
                                <span className="font-bold text-[#304b3d]">{row.collectionsCount}</span>
                                <span className="mx-1 text-[#84958c]">/</span>
                                <span className="font-bold text-rose-600">{row.discountedItemsCount}</span>
                              </td>
                              <td className="py-2.5 px-3 text-center text-[#4c5e56]">
                                <strong className="text-[#25332d]">{row.clicks}</strong> /{' '}
                                <strong className="text-[#304b3d]">{row.sims}</strong> /{' '}
                                <strong>{row.favs}</strong>
                              </td>
                              <td className="py-2.5 px-3 text-end">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setActiveSection('operations');
                                    setOpsSubTab('sellers');
                                    setExpandedSellerUid(row.seller.uid);
                                  }}
                                  className="px-2.5 py-1 rounded-lg border border-[#dce4db] bg-white text-[11px] font-bold text-[#304b3d] hover:border-[#304b3d] cursor-pointer"
                                >
                                  {isFa ? 'بررسی غرفه' : 'Inspect'}
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Category Health & Active Discounts Split Grid */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  <div className="rounded-2xl border border-[#dce4db] bg-white p-5 space-y-3">
                    <h4 className="text-sm font-black text-[#25332d] flex items-center gap-2">
                      <FolderKanban className="w-4 h-4 text-[#304b3d]" />
                      <span>{isFa ? 'گزارش سلامت و آدرس‌دهی دسته‌بندی‌ها' : 'Category URL & Catalog Health'}</span>
                    </h4>
                    <div className="space-y-2">
                      {categoryReportRows.map((row) => (
                        <div
                          key={row.cat.id}
                          className="p-3 rounded-xl border border-[#eceee9] bg-[#fbfbf9] flex items-center justify-between gap-3 text-xs tabular-nums"
                        >
                          <div className="min-w-0">
                            <div className="font-black text-[#25332d]">
                              {isFa ? row.cat.nameFa : row.cat.nameEn}
                              {!row.cat.isActive && (
                                <span className="ms-2 text-[10px] text-amber-700 font-bold">
                                  ({isFa ? 'غیرفعال' : 'Inactive'})
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] font-mono text-[#64756d] truncate" dir="ltr">
                              /dotkala/npv/{row.cat.slug} · engine:{row.cat.baseType}
                            </div>
                          </div>
                          <div className="text-end shrink-0 space-y-0.5">
                            <div className="font-bold text-[#304b3d]">
                              {row.prodCount} {isFa ? 'محصول' : 'items'} ({row.catDiscounts} {isFa ? 'تخفیف‌دار' : 'disc'})
                            </div>
                            <div className="text-[10px] text-[#64756d]">
                              {row.catHits} {isFa ? 'تعامل' : 'hits'}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-[#dce4db] bg-white p-5 space-y-3">
                    <h4 className="text-sm font-black text-[#25332d] flex items-center gap-2">
                      <Percent className="w-4 h-4 text-rose-600" />
                      <span>
                        {isFa
                          ? `دفتر نظارت تخفیف‌های زمان‌دار (${activeColDiscounts.length + scheduledColDiscounts.length + activeProdDiscounts.length})`
                          : `Timed Discounts Ledger (${activeColDiscounts.length + scheduledColDiscounts.length + activeProdDiscounts.length})`}
                      </span>
                    </h4>

                    <div className="space-y-2 max-h-80 overflow-y-auto">
                      {activeColDiscounts.length + scheduledColDiscounts.length + activeProdDiscounts.length === 0 ? (
                        <div className="py-10 text-center text-xs text-[#64756d] border border-dashed border-[#dce4db] rounded-xl">
                          {isFa
                            ? 'در حال حاضر هیچ تخفیف فعال یا زمان‌بندی‌شده‌ای ثبت نشده است.'
                            : 'No active or scheduled discounts right now.'}
                        </div>
                      ) : (
                        <>
                          {[...activeColDiscounts, ...scheduledColDiscounts].map((col) => {
                            const owner = sellersList.find((s) => s.uid === col.sellerId);
                            const state = getDiscountScheduleState(col.discountPercent, col.discountStartsAt, col.discountEndsAt);
                            return (
                              <div
                                key={`col-${col.id}`}
                                className="p-3 rounded-xl border border-[#eceee9] bg-[#fbfbf9] flex items-center justify-between gap-2 text-xs tabular-nums"
                              >
                                <div className="min-w-0">
                                  <div className="font-bold text-[#25332d] truncate">
                                    [{isFa ? 'کالکشن' : 'Collection'}] {col.nameFa}
                                  </div>
                                  <div className="text-[10px] text-[#64756d]">
                                    {owner?.displayName || col.sellerId}
                                    {col.discountEndsAt &&
                                      ` · ${isFa ? 'پایان' : 'Ends'}: ${new Date(col.discountEndsAt).toLocaleDateString(isFa ? 'fa-IR' : 'en-US')}`}
                                  </div>
                                </div>
                                <span
                                  className={`px-2 py-0.5 rounded-md font-black text-[11px] shrink-0 ${
                                    state === 'active' ? 'bg-rose-600 text-white' : 'bg-amber-100 text-amber-800'
                                  }`}
                                >
                                  {col.discountPercent}% · {state === 'active' ? (isFa ? 'فعال' : 'Active') : isFa ? 'زمان‌بندی' : 'Scheduled'}
                                </span>
                              </div>
                            );
                          })}

                          {activeProdDiscounts.map((prod) => (
                            <div
                              key={`prod-${prod.id}`}
                              className="p-3 rounded-xl border border-[#eceee9] bg-[#fbfbf9] flex items-center justify-between gap-2 text-xs tabular-nums"
                            >
                              <div className="min-w-0">
                                <div className="font-bold text-[#25332d] truncate">
                                  [{isFa ? 'محصول' : 'Product'}] {isFa ? prod.titleFa : prod.titleEn}
                                </div>
                                <div className="text-[10px] text-[#64756d]">
                                  {prod.sellerName}
                                  {prod.discountEndsAt &&
                                    ` · ${isFa ? 'پایان' : 'Ends'}: ${new Date(prod.discountEndsAt).toLocaleDateString(isFa ? 'fa-IR' : 'en-US')}`}
                                </div>
                              </div>
                              <span className="px-2 py-0.5 rounded-md bg-rose-600 text-white font-black text-[11px] shrink-0">
                                {prod.discountPercent}%
                              </span>
                            </div>
                          ))}
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* SUB-TAB 2H: DEDICATED REAL-DATA SEO WORKSPACE */}
          {catalogSubTab === 'seo' && (
            <AdminSeoPanel
              isFa={isFa}
              categories={categories}
              onNavigateToTab={(tab) => setCatalogSubTab(tab)}
              onNotify={triggerFeedback}
              onGenerateArticle={generateAiArticle}
            />
          )}
        </div>
      )}

      {/* Admin Edit Product Modal */}
      {adminEditingProduct && (
        <EditProductModal
          product={adminEditingProduct}
          isFa={isFa}
          onClose={() => setAdminEditingProduct(null)}
          onSave={async (pid, updates) => {
            await updateProduct(pid, updates);
            triggerFeedback(isFa ? 'محصول با موفقیت ویرایش شد.' : 'Product updated.');
          }}
          onDelete={async (pid) => {
            await deleteProduct(pid);
            triggerFeedback(isFa ? 'محصول حذف شد.' : 'Product deleted.');
          }}
        />
      )}

      {/* Admin Confirm Delete Modal */}
      {adminDeletingProductConfirm && (
        <ConfirmDeleteModal
          isOpen={true}
          isFa={isFa}
          productTitle={
            adminDeletingProductConfirm.titleFa || adminDeletingProductConfirm.titleEn || adminDeletingProductConfirm.id
          }
          isDeleting={isAdminDeletingProduct}
          onConfirm={async () => {
            setIsAdminDeletingProduct(true);
            try {
              await deleteProduct(adminDeletingProductConfirm.id);
              triggerFeedback(isFa ? 'محصول حذف شد.' : 'Product deleted.');
            } finally {
              setIsAdminDeletingProduct(false);
              setAdminDeletingProductConfirm(null);
            }
          }}
          onCancel={() => setAdminDeletingProductConfirm(null)}
        />
      )}

      {/* Reject Product with Reason Modal */}
      {rejectTargetProduct && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          dir={isFa ? 'rtl' : 'ltr'}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!rejectTargetProduct) return;
              const reason = rejectReasonDraft.trim();
              if (reason.length < 4) {
                triggerFeedback(
                  isFa ? 'لطفاً دلیل رد محصول را (حداقل ۴ کاراکتر) بنویسید.' : 'Please enter a clear rejection reason.',
                  true
                );
                return;
              }
              setRejectSaving(true);
              try {
                await rejectProduct(rejectTargetProduct.id, reason);
                triggerFeedback(
                  isFa
                    ? `محصول «${rejectTargetProduct.titleFa}» رد شد و دلیل برای فروشنده ارسال گردید.`
                    : `"${rejectTargetProduct.titleEn}" rejected with reason.`
                );
                setRejectTargetProduct(null);
                setRejectReasonDraft('');
              } catch (err: any) {
                triggerFeedback(err?.message || (isFa ? 'خطا در رد محصول' : 'Failed to reject product'), true);
              } finally {
                setRejectSaving(false);
              }
            }}
            className="w-full max-w-lg rounded-2xl border border-[#dce4db] bg-white p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#eceee9]">
              <div className="flex items-center gap-2 text-amber-700">
                <AlertTriangle className="w-5 h-5" />
                <div>
                  <h3 className="text-sm font-black text-[#25332d]">
                    {isFa ? 'رد محصول با ثبت دلیل برای فروشنده' : 'Reject Product with Reason'}
                  </h3>
                  <p className="text-xs text-[#64756d] mt-0.5">
                    {isFa ? rejectTargetProduct.titleFa : rejectTargetProduct.titleEn} · {rejectTargetProduct.sellerName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setRejectTargetProduct(null);
                  setRejectReasonDraft('');
                }}
                className="p-1.5 rounded-lg text-[#64756d] hover:bg-[#f7f6f2] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <span className="text-[11px] font-bold text-[#4c5e56] block">
                {isFa ? 'دلایل پرتکرار (برای انتخاب سریع کلیک کنید):' : 'Quick Reasons:'}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {(isFa
                  ? [
                      'تصویر محصول نامناسب یا بی‌کیفیت است',
                      'ابعاد واقعی محصول نادرست یا ناقص وارد شده است',
                      'عنوان یا توضیحات محصول ناقص است',
                      'قیمت‌گذاری یا واحد شمارش نامعتبر است',
                      'دسته‌بندی یا متریال اشتباه انتخاب شده است',
                    ]
                  : [
                      'Product image quality is too low or unclear',
                      'Physical dimensions are inaccurate or missing',
                      'Title or description needs improvement',
                      'Pricing or unit setup is invalid',
                      'Wrong category or material selected',
                    ]
                ).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setRejectReasonDraft(preset)}
                    className="px-2.5 py-1 rounded-lg border border-[#dce4db] bg-[#f7f6f2] hover:border-[#304b3d] text-[11px] font-bold text-[#25332d] cursor-pointer"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <label className="space-y-1.5 block">
              <span className="text-xs font-bold text-[#25332d]">
                {isFa ? 'متن کامل دلیل رد (این متن عیناً به فروشنده نمایش داده می‌شود) *' : 'Rejection Reason (Shown to Seller) *'}
              </span>
              <textarea
                rows={4}
                required
                minLength={4}
                maxLength={1000}
                autoFocus
                value={rejectReasonDraft}
                onChange={(e) => setRejectReasonDraft(e.target.value)}
                placeholder={
                  isFa
                    ? 'توضیح دهید فروشنده دقیقاً چه بخش‌هایی را باید اصلاح کند تا محصول تایید شود...'
                    : 'Explain what the seller needs to fix before resubmitting...'
                }
                className="w-full rounded-xl border border-[#dce4db] bg-[#f7f6f2] p-3 text-xs text-[#25332d] focus:outline-none focus:border-[#304b3d] resize-none"
              />
            </label>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setRejectTargetProduct(null);
                  setRejectReasonDraft('');
                }}
                className="min-h-10 px-4 py-2 rounded-xl border border-[#dce4db] bg-white text-xs font-bold text-[#4c5e56] cursor-pointer"
              >
                {isFa ? 'انصراف' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={rejectSaving || rejectReasonDraft.trim().length < 4}
                className="min-h-10 px-5 py-2 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <X className="w-4 h-4" />
                <span>
                  {rejectSaving
                    ? isFa
                      ? 'در حال ثبت...'
                      : 'Submitting...'
                    : isFa
                    ? 'تایید و رد محصول'
                    : 'Confirm Rejection'}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}
      {/* Admin New-Price Prompt Modal for Restocking */}
      {adminRestockTarget && (() => {
        const isInquiryRestock = resolveProductOrderingRules(adminRestockTarget, categories).priceInquiryOnly;
        return (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          dir={isFa ? 'rtl' : 'ltr'}
        >
          <form
            onSubmit={handleAdminConfirmRestock}
            className="w-full max-w-md rounded-2xl border border-[#dce4db] bg-white p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#eceee9]">
              <div>
                <h3 className="text-sm font-black text-[#25332d]">
                  {isInquiryRestock
                    ? isFa
                      ? 'بازگرداندن به موجودی (دسته استعلام قیمت)'
                      : 'Restock Product (Price Inquiry Mode)'
                    : isFa
                    ? 'بازگرداندن به موجودی + ثبت قیمت جدید (الزامی)'
                    : 'Restock & Confirm New Price'}
                </h3>
                <p className="text-xs text-[#64756d] mt-1">
                  {isInquiryRestock
                    ? isFa
                      ? `دسته‌بندی محصول «${adminRestockTarget.titleFa}» روی استعلام قیمت است؛ ثبت قیمت جدید اختیاری است.`
                      : `"${adminRestockTarget.titleEn}" belongs to a Price Inquiry category; entering a reference price is optional.`
                    : isFa
                    ? `برای موجود کردن مجدد «${adminRestockTarget.titleFa}»، وارد کردن و تایید قیمت جدید الزامی است.`
                    : `Enter and confirm a new price to restore "${adminRestockTarget.titleEn}" to stock.`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAdminRestockTarget(null);
                  setAdminRestockPrice('');
                }}
                className="p-1.5 rounded-lg text-[#64756d] hover:bg-[#f7f6f2] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <label className="space-y-1.5 block">
              <span className="text-xs font-bold text-[#25332d]">
                {isInquiryRestock
                  ? isFa
                    ? 'آخرین قیمت / قیمت مرجع (تومان - اختیاری)'
                    : 'Reference Price (Tomans, optional)'
                  : isFa
                  ? 'قیمت جدید (تومان) *'
                  : 'New Price (Tomans) *'}
              </span>
              <input
                type="number"
                min="0"
                step="1"
                required={!isInquiryRestock}
                autoFocus
                value={adminRestockPrice}
                onChange={(e) => setAdminRestockPrice(e.target.value)}
                className="w-full min-h-11 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3.5 text-sm font-bold text-[#25332d] tabular-nums focus:outline-none focus:border-[#304b3d]"
              />
            </label>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setAdminRestockTarget(null);
                  setAdminRestockPrice('');
                }}
                className="min-h-10 px-4 py-2 rounded-xl border border-[#dce4db] bg-white text-xs font-bold text-[#4c5e56] cursor-pointer"
              >
                {isFa ? 'انصراف' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={adminRestockSubmitting}
                className="min-h-10 px-5 py-2 rounded-xl bg-[#304b3d] hover:bg-[#24392e] text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>
                  {adminRestockSubmitting
                    ? isFa
                      ? 'در حال ثبت...'
                      : 'Saving...'
                    : isFa
                    ? 'تایید و موجود کردن'
                    : 'Confirm & Restock'}
                </span>
              </button>
            </div>
          </form>
        </div>
        );
      })()}

      {/* Ban Customer Modal with Optional Ban Reason */}
      {banTargetCustomer && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          dir={isFa ? 'rtl' : 'ltr'}
        >
          <form
            onSubmit={handleConfirmBanCustomer}
            className="w-full max-w-md rounded-2xl border border-[#dce4db] bg-white p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#eceee9]">
              <div className="flex items-center gap-2 text-rose-700">
                <Ban className="w-5 h-5" />
                <div>
                  <h3 className="text-sm font-black text-[#25332d]">
                    {isFa ? 'مسدودسازی حساب مشتری' : 'Ban Customer Account'}
                  </h3>
                  <p className="text-xs text-[#64756d] mt-0.5">
                    {banTargetCustomer.displayName || banTargetCustomer.email}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setBanTargetCustomer(null);
                  setBanReasonDraft('');
                }}
                className="p-1.5 rounded-lg text-[#64756d] hover:bg-[#f7f6f2] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 leading-relaxed">
              {isFa
                ? 'پس از مسدودسازی، این کاربر امکان ورود، ارسال پیام چت، ثبت نظر یا ثبت سفارش جدید نخواهد داشت.'
                : 'Once banned, this user will be blocked from signing in, sending chat messages, posting reviews, or placing orders.'}
            </div>

            <label className="space-y-1.5 block">
              <span className="text-xs font-bold text-[#25332d]">
                {isFa ? 'دلیل مسدودیت (اختیاری — برای نمایش به کاربر)' : 'Ban Reason (Optional)'}
              </span>
              <textarea
                rows={3}
                value={banReasonDraft}
                onChange={(e) => setBanReasonDraft(e.target.value)}
                placeholder={isFa ? 'مثال: ارسال نظرات اسپم یا تخلف در ثبت سفارش...' : 'Reason shown to user...'}
                className="w-full rounded-xl border border-[#dce4db] bg-[#f7f6f2] p-3 text-xs text-[#25332d] focus:outline-none focus:border-[#304b3d] resize-none"
              />
            </label>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setBanTargetCustomer(null);
                  setBanReasonDraft('');
                }}
                className="min-h-10 px-4 py-2 rounded-xl border border-[#dce4db] bg-white text-xs font-bold text-[#4c5e56] cursor-pointer"
              >
                {isFa ? 'انصراف' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={banSaving}
                className="min-h-10 px-5 py-2 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <Ban className="w-4 h-4" />
                <span>
                  {banSaving
                    ? isFa
                      ? 'در حال اعمال...'
                      : 'Banning...'
                    : isFa
                    ? 'تایید و مسدودسازی حساب'
                    : 'Confirm Ban'}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Direct Admin-to-Customer Message Modal */}
      {directMsgCustomer && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          dir={isFa ? 'rtl' : 'ltr'}
        >
          <form
            onSubmit={(e) => handleSendDirectMessageToCustomer(e, false)}
            className="w-full max-w-md rounded-2xl border border-[#dce4db] bg-white p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#eceee9]">
              <div className="flex items-center gap-2 text-[#304b3d]">
                <Send className={`w-5 h-5 ${isFa ? '-scale-x-100' : ''}`} />
                <div>
                  <h3 className="text-sm font-black text-[#25332d]">
                    {isFa ? 'ارسال پیام مستقیم به مشتری' : 'Direct Message to Customer'}
                  </h3>
                  <p className="text-xs text-[#64756d] mt-0.5">
                    {directMsgCustomer.displayName || directMsgCustomer.email}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDirectMsgCustomer(null);
                  setDirectMsgDraft('');
                }}
                className="p-1.5 rounded-lg text-[#64756d] hover:bg-[#f7f6f2] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <label className="space-y-1.5 block">
              <span className="text-xs font-bold text-[#25332d]">
                {isFa ? 'متن پیام پشتیبانی *' : 'Support Message *'}
              </span>
              <textarea
                rows={4}
                required
                autoFocus
                value={directMsgDraft}
                onChange={(e) => setDirectMsgDraft(e.target.value)}
                placeholder={
                  isFa
                    ? 'پیام خود را بنویسید؛ در ویجت گفتگوی مشتری نمایش داده خواهد شد...'
                    : 'Write your message to this customer...'
                }
                className="w-full rounded-xl border border-[#dce4db] bg-[#f7f6f2] p-3 text-xs text-[#25332d] focus:outline-none focus:border-[#304b3d] resize-none"
              />
            </label>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setDirectMsgCustomer(null);
                  setDirectMsgDraft('');
                }}
                className="min-h-10 px-4 py-2 rounded-xl border border-[#dce4db] bg-white text-xs font-bold text-[#4c5e56] cursor-pointer"
              >
                {isFa ? 'انصراف' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={!directMsgDraft.trim() || sendingDirectMsg}
                onClick={(e) => handleSendDirectMessageToCustomer(e, true)}
                className="min-h-10 px-4 py-2 rounded-xl border border-[#304b3d] bg-[#edf2eb] text-[#304b3d] hover:bg-[#dceade] text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>{isFa ? 'ارسال و مشاهده ترد' : 'Send & Open Thread'}</span>
              </button>
              <button
                type="submit"
                disabled={!directMsgDraft.trim() || sendingDirectMsg}
                className="min-h-10 px-5 py-2 rounded-xl bg-[#304b3d] hover:bg-[#24392e] text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {sendingDirectMsg
                    ? isFa
                      ? 'در حال ارسال...'
                      : 'Sending...'
                    : isFa
                    ? 'ارسال پیام'
                    : 'Send Message'}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
