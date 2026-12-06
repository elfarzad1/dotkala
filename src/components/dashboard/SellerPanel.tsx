import { formatPriceInput, priceDigits } from '../../utils/priceInput';
import React, { useState, useRef, useEffect } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { useContactMessages } from '../../contexts/ContactMessagesContext';
import {
  allowedProductCategories,
  getEffectiveProductCategorySlug,
  resolveBaseType,
  resolveCategoryDef,
  resolveProductOrderingRules,
} from '../../utils/productCategories';
import { ProductType, ProductItem, ProductSizeVariant, UserInteraction, ChatMessage, ProductStockStatus } from '../../types/database';
import { getMaterialsForCategory, getPredefinedTags } from '../../utils/hashtagHelper';
import { formatFileSize } from '../../utils/imageCompressor';
import { uploadImageWithDetails } from '../../utils/storageUploader';
import { translateText } from '../../utils/translationHelper';
import {
  getEffectiveStockStatus,
  getRenewalRemainingDays,
  isRenewableExpired,
} from '../../utils/productVisibility';
import { showAppToast, requestAppConfirm } from '../common/Toast';
import {
  fromDateTimeLocalInput,
  getDiscountScheduleState,
  normalizeDiscountPercent,
  resolveEffectiveDiscount,
  toDateTimeLocalInput,
} from '../../utils/discount';
import {
  buildUniqueProductTitlesFromFile,
  findDuplicateProductInStore,
  normalizeProductTitleKey,
} from '../../utils/productTitleUniqueness';
import { EditProductModal } from './EditProductModal';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { LocalOrdersPanel } from './LocalOrdersPanel';
import QuestionsManagementPanel from './QuestionsManagementPanel';
import ReviewManagementPanel from '../ReviewManagementPanel';
import ChatAttachmentImage from '../chat/ChatAttachmentImage';
import {
  Upload,
  Layers,
  Sparkles,
  Check,
  AlertTriangle,
  Grid,
  Plus,
  Eye,
  Edit,
  Trash2,
  ImageIcon,
  RefreshCw,
  Building2,
  Globe,
  ExternalLink,
  Copy,
  CheckCircle2,
  ShieldCheck,
  FileText,
  X,
  Tag,
  Lock,
  MessageSquare,
  Send,
  Package,
  HelpCircle,
  FolderKanban,
  Clock,
  Megaphone,
  Percent,
  ZoomIn,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  Hash,
} from 'lucide-react';

export type SellerManagementSection = 'catalog' | 'comms';

export interface SellerPanelProps {
  isFa: boolean;
  products: ProductItem[];
  interactions: UserInteraction[];
  onAdd: (product: any) => Promise<void>;
  onLaunch: (category: ProductType, presetId: string) => void;
  onOpenProduct?: (product: ProductItem) => void;
  section?: SellerManagementSection;
  onSectionChange?: (section: SellerManagementSection) => void;
}

export function SellerPanel({
  isFa,
  products,
  interactions,
  onAdd,
  onLaunch,
  onOpenProduct,
  section,
  onSectionChange,
}: SellerPanelProps) {
  const {
    user,
    categories,
    activeCategories,
    storeCollections,
    createStoreCollection,
    updateStoreCollection,
    deleteStoreCollection,
    updateSellerProfile,
    updateProduct,
    resubmitProduct,
    deleteProduct,
  } = useAuth();
  const {
    sellerConversations,
    loadThreadMessages,
    sendSellerReply,
    markChatAsRead,
    unreadSellerChatCount,
    broadcastMessages,
    unreadBroadcastCount,
    markBroadcastsSeen,
    registerChatActivity,
  } = useContactMessages();

  const canDirectChat = Boolean(user?.allowDirectChat);
  const sellerBroadcasts = React.useMemo(
    () =>
      broadcastMessages.filter(
        (b) => b.broadcastScope === 'sellers' || b.broadcastScope === 'all'
      ),
    [broadcastMessages]
  );

  const [internalSection, setInternalSection] = useState<SellerManagementSection>('catalog');
  const activeSection = section ?? internalSection;
  const setActiveSection = (next: SellerManagementSection) => {
    setInternalSection(next);
    onSectionChange?.(next);
  };

  // Sub-tabs within Section 1 ('catalog') and Section 2 ('comms')
  const [catalogSubTab, setCatalogSubTab] = useState<'products' | 'collections' | 'upload' | 'orders'>('products');
  const [commsSubTab, setCommsSubTab] = useState<'brand' | 'chat' | 'reviews' | 'questions'>('brand');

  const allowedCategories = allowedProductCategories(user, categories);
  const allowedCategoryDefs = activeCategories.filter((c) => allowedCategories.includes(c.slug));
  const myCollections = React.useMemo(
    () =>
      storeCollections
        .filter((c) => c.sellerId === user?.uid)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [storeCollections, user?.uid]
  );
  const maxCollections = user?.maxCollections ?? 5;
  const maxImageSizeMb = user?.maxImageSizeMb ?? 2.5;
  const maxImageSizeBytes = maxImageSizeMb * 1024 * 1024;
  const uploadLimit = user?.uploadLimit ?? 10;

  const notifyFeedback = (text: string, isError = false) => {
    setFeedback({ text, isError });
    showAppToast({
      type: isError ? 'error' : 'success',
      title: text,
    });
    setTimeout(() => setFeedback(null), 4500);
  };

  const notifyAutoCompressIfOversized = (files: File[]) => {
    const oversized = files.filter((f) => f.size > maxImageSizeBytes);
    if (oversized.length > 0) {
      showAppToast({
        type: 'info',
        title: isFa
          ? 'تصویر انتخاب‌شده از سقف مجاز غرفه بزرگ‌تر است و به‌صورت خودکار بهینه‌سازی می‌شود.'
          : 'Selected image exceeds your limit and will be auto-compressed.',
        message: isFa
          ? `سقف فعلی حساب شما ${maxImageSizeMb} مگابایت است؛ برای آپلود تصاویر با حجم بالاتر از ادمین درخواست افزایش سقف دهید.`
          : `Current limit is ${maxImageSizeMb} MB. Request a higher limit from Admin if needed.`,
      });
    }
  };

  const [editingProduct, setEditingProduct] = useState<ProductItem | null>(null);
  const [deletingSellerProduct, setDeletingSellerProduct] = useState<ProductItem | null>(null);
  const [isDeletingSellerProduct, setIsDeletingSellerProduct] = useState(false);

  // Phase 4: Inline quick price edit & stock lifecycle controls
  const [inlinePriceEditId, setInlinePriceEditId] = useState<string | null>(null);
  const [inlinePriceDraft, setInlinePriceDraft] = useState('');
  const [savingInlinePriceId, setSavingInlinePriceId] = useState<string | null>(null);
  const [stockSavingId, setStockSavingId] = useState<string | null>(null);
  const [restockTargetProduct, setRestockTargetProduct] = useState<ProductItem | null>(null);
  const [restockPriceDraft, setRestockPriceDraft] = useState('');
  const [restockingSubmitting, setRestockingSubmitting] = useState(false);

  const [uploadMode, setUploadMode] = useState<'single' | 'bulk'>('single');
  const [singleUploadProgress, setSingleUploadProgress] = useState<number | null>(null);
  const [sellerSearch, setSellerSearch] = useState('');
  const [sellerStatusFilter, setSellerStatusFilter] = useState<'all' | 'approved' | 'pending' | 'rejected'>('all');
  const [resubmittingId, setResubmittingId] = useState<string | null>(null);
  const [sellerPage, setSellerPage] = useState(1);
  const [feedback, setFeedback] = useState<{ text: string; isError?: boolean } | null>(null);

  // Post-upload multi-select bulk hashtagging states
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [showPostBulkTagPanel, setShowPostBulkTagPanel] = useState(false);
  const [postBulkTagMode, setPostBulkTagMode] = useState<'append' | 'replace' | 'remove'>('append');
  const [postBulkTags, setPostBulkTags] = useState<string[]>([]);
  const [postBulkTagInput, setPostBulkTagInput] = useState('');
  const [postBulkTagSaving, setPostBulkTagSaving] = useState(false);
  const [postBulkTagProgress, setPostBulkTagProgress] = useState<{ current: number; total: number } | null>(null);

  const handleStartInlinePriceEdit = (prod: ProductItem) => {
    setInlinePriceEditId(prod.id);
    setInlinePriceDraft(prod.price != null ? String(prod.price) : '');
  };

  const handleSaveInlinePrice = async (prod: ProductItem) => {
    const trimmed = inlinePriceDraft.trim();
    if (!trimmed || !/^\d+$/.test(trimmed)) {
      notifyFeedback(
        isFa ? 'مبلغ قیمت باید یک عدد صحیح غیرمنفی (به تومان) وارد شود.' : 'Price must be a valid non-negative integer.',
        true
      );
      return;
    }
    const numericPrice = Number(trimmed);
    if (!Number.isSafeInteger(numericPrice) || numericPrice < 0) {
      notifyFeedback(
        isFa ? 'مبلغ قیمت واردشده معتبر نیست.' : 'Invalid price amount.',
        true
      );
      return;
    }
    setSavingInlinePriceId(prod.id);
    try {
      await updateProduct(prod.id, { price: numericPrice });
      setInlinePriceEditId(null);
      setInlinePriceDraft('');
      notifyFeedback(
        isFa
          ? `قیمت «${prod.titleFa}» به ${numericPrice.toLocaleString('fa-IR')} تومان بروزرسانی شد.`
          : `Price updated to ${numericPrice.toLocaleString('en-US')} Tomans.`
      );
    } catch (err: any) {
      notifyFeedback(err?.message || (isFa ? 'خطا در ثبت سریع قیمت' : 'Failed to update price'), true);
    } finally {
      setSavingInlinePriceId(null);
    }
  };

  const handleQuickStockChange = async (prod: ProductItem, nextStatus: ProductStockStatus) => {
    const currentStatus = getEffectiveStockStatus(prod);
    if (nextStatus === currentStatus) return;

    if (currentStatus !== 'in_stock' && nextStatus === 'in_stock') {
      setRestockTargetProduct(prod);
      setRestockPriceDraft(prod.price != null ? String(prod.price) : '');
      return;
    }

    if (nextStatus === 'out_of_stock_permanent') {
      const ok = await requestAppConfirm({
        title: isFa ? 'ثبت ناموجود دائمی (غیرقابل تمدید)' : 'Mark Permanently Out of Stock',
        message: isFa
          ? `آیا مطمئن هستید محصول «${prod.titleFa}» به عنوان ناموجود غیرقابل تمدید ثبت شود؟ این محصول بلافاصله از دید مشتریان و جستجو مخفی می‌شود و برای بازگرداندن آن ثبت قیمت جدید الزامی خواهد بود.`
          : `Mark "${prod.titleEn}" as permanently out of stock? It will be hidden immediately from customers and search.`,
        confirmLabel: isFa ? 'تایید و مخفی‌سازی' : 'Confirm',
        cancelLabel: isFa ? 'انصراف' : 'Cancel',
        isDanger: true,
        isFa,
      });
      if (!ok) return;
    }

    setStockSavingId(prod.id);
    try {
      await updateProduct(prod.id, { stockStatus: nextStatus });
      if (nextStatus === 'out_of_stock_renewable') {
        notifyFeedback(
          isFa
            ? 'این محصول ناموجود قابل تمدید ثبت شد؛ شما ۱ ماه فرصت دارید موجودی را تمدید و قیمت جدید ثبت کنید، در غیر این صورت برای مشتریان نمایش داده نمی‌شود.'
            : 'Marked out of stock (renewable). You have 30 days to restock with a new price before it is hidden.'
        );
      } else {
        notifyFeedback(
          isFa
            ? 'محصول به عنوان ناموجود دائمی ثبت شد و از ویترین مشتریان مخفی گردید.'
            : 'Product marked permanently out of stock and hidden from customers.'
        );
      }
    } catch (err: any) {
      notifyFeedback(err?.message || (isFa ? 'خطا در تغییر وضعیت موجودی' : 'Failed to update stock status'), true);
    } finally {
      setStockSavingId(null);
    }
  };

  const handleConfirmRestock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restockTargetProduct) return;
    const isInquiryRestock = resolveProductOrderingRules(restockTargetProduct, categories).priceInquiryOnly;
    const trimmed = restockPriceDraft.trim();
    if (!isInquiryRestock && (!trimmed || !/^\d+$/.test(trimmed))) {
      notifyFeedback(
        isFa
          ? 'برای موجود کردن مجدد محصول، وارد کردن و تایید قیمت جدید الزامی است.'
          : 'A valid new integer price is required to restock this product.',
        true
      );
      return;
    }
    let nextPrice: number | null = null;
    if (trimmed) {
      if (!/^\d+$/.test(trimmed)) {
        notifyFeedback(isFa ? 'مبلغ قیمت واردشده نامعتبر است.' : 'Invalid price.', true);
        return;
      }
      nextPrice = Number(trimmed);
      if (!Number.isSafeInteger(nextPrice) || nextPrice < 0) {
        notifyFeedback(isFa ? 'مبلغ قیمت واردشده نامعتبر است.' : 'Invalid price.', true);
        return;
      }
    }

    setRestockingSubmitting(true);
    try {
      await updateProduct(restockTargetProduct.id, {
        stockStatus: 'in_stock',
        ...(nextPrice !== null ? { price: nextPrice } : isInquiryRestock ? { price: null } : {}),
      });
      notifyFeedback(
        nextPrice !== null
          ? isFa
            ? `محصول «${restockTargetProduct.titleFa}» با قیمت جدید ${nextPrice.toLocaleString('fa-IR')} تومان دوباره موجود شد.`
            : `"${restockTargetProduct.titleEn}" restocked at ${nextPrice.toLocaleString('en-US')} Tomans.`
          : isFa
          ? `محصول «${restockTargetProduct.titleFa}» در حالت استعلام قیمت موجود شد.`
          : `"${restockTargetProduct.titleEn}" restocked in Price Inquiry mode.`
      );
      setRestockTargetProduct(null);
      setRestockPriceDraft('');
    } catch (err: any) {
      notifyFeedback(err?.message || (isFa ? 'خطا در موجود کردن محصول' : 'Failed to restock product'), true);
    } finally {
      setRestockingSubmitting(false);
    }
  };

  // Brand Profile states (Name is immutable for Sellers)
  const [compLogo, setCompLogo] = useState(user?.companyLogo || '');
  const [compSlogan, setCompSlogan] = useState(user?.companySlogan || '');
  const [compDesc, setCompDesc] = useState(user?.companyDescription || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [copiedBrandUrl, setCopiedBrandUrl] = useState(false);
  const compLogoFileInputRef = useRef<HTMLInputElement>(null);

  // Store Collections CRUD states
  const [newColNameFa, setNewColNameFa] = useState('');
  const [newColNameEn, setNewColNameEn] = useState('');
  const [newColDesc, setNewColDesc] = useState('');
  const [newColDiscountPct, setNewColDiscountPct] = useState('');
  const [newColDiscountStarts, setNewColDiscountStarts] = useState('');
  const [newColDiscountEnds, setNewColDiscountEnds] = useState('');
  const [creatingCol, setCreatingCol] = useState(false);
  const [editingColId, setEditingColId] = useState<string | null>(null);
  const [editColNameFa, setEditColNameFa] = useState('');
  const [editColNameEn, setEditColNameEn] = useState('');
  const [editColDesc, setEditColDesc] = useState('');
  const [editColDiscountPct, setEditColDiscountPct] = useState('');
  const [editColDiscountStarts, setEditColDiscountStarts] = useState('');
  const [editColDiscountEnds, setEditColDiscountEnds] = useState('');
  const [savingCol, setSavingCol] = useState(false);

  // Seller Chat Inbox states
  const [selectedChatThreadId, setSelectedChatThreadId] = useState<string | null>(null);
  const [chatThreadMessages, setChatThreadMessages] = useState<ChatMessage[]>([]);
  const [chatThreadLoading, setChatThreadLoading] = useState(false);
  const [sellerChatInput, setSellerChatInput] = useState('');
  const [sendingSellerReply, setSendingSellerReply] = useState(false);

  useEffect(() => {
    if (user) {
      setCompLogo(user.companyLogo || '');
      setCompSlogan(user.companySlogan || '');
      setCompDesc(user.companyDescription || '');
    }
  }, [user]);

  useEffect(() => {
    if (!selectedChatThreadId) return;
    let active = true;
    setChatThreadLoading(true);
    loadThreadMessages(selectedChatThreadId, 'seller')
      .then((msgs) => {
        if (active) setChatThreadMessages(msgs);
      })
      .finally(() => {
        if (active) setChatThreadLoading(false);
      });
    markChatAsRead(selectedChatThreadId, 'seller').catch(() => {});
    return () => {
      active = false;
    };
  }, [selectedChatThreadId]);

  useEffect(() => {
    const active = activeSection === 'comms' && commsSubTab === 'chat';
    registerChatActivity('seller-comms-chat', active);
    return () => {
      registerChatActivity('seller-comms-chat', false);
    };
  }, [activeSection, commsSubTab, registerChatActivity]);

  useEffect(() => {
    if (activeSection === 'comms' && commsSubTab === 'chat' && unreadBroadcastCount > 0) {
      markBroadcastsSeen();
    }
  }, [activeSection, commsSubTab, unreadBroadcastCount, markBroadcastsSeen]);

  const handleSendSellerChatReply = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!canDirectChat || !selectedChatThreadId || !sellerChatInput.trim() || sendingSellerReply) return;
    setSendingSellerReply(true);
    const text = sellerChatInput.trim();
    setSellerChatInput('');
    try {
      const ok = await sendSellerReply(selectedChatThreadId, text);
      if (ok) {
        const updated = await loadThreadMessages(selectedChatThreadId, 'seller');
        setChatThreadMessages(updated);
      } else {
        showAppToast({
          type: 'error',
          title: isFa ? 'ارسال پیام انجام نشد.' : 'Failed to send message.',
        });
      }
    } finally {
      setSendingSellerReply(false);
    }
  };

  const handleResetBrandForm = () => {
    if (user) {
      setCompLogo(user.companyLogo || '');
      setCompSlogan(user.companySlogan || '');
      setCompDesc(user.companyDescription || '');
      showAppToast({
        type: 'info',
        title: isFa ? 'تغییرات فرم بازنشانی شد.' : 'Form reset to saved values.',
      });
    }
  };

  const handleCopyBrandLink = () => {
    const slug = user?.uid || '';
    const baseUrl = typeof window !== 'undefined' ? window.location.origin : 'https://dotvisionx.com';
    const fullUrl = `${baseUrl}/store/${encodeURIComponent(slug)}`;

    try {
      navigator.clipboard.writeText(fullUrl);
      setCopiedBrandUrl(true);
      setTimeout(() => setCopiedBrandUrl(false), 2500);
      showAppToast({
        type: 'success',
        title: isFa ? 'لینک اختصاصی فروشگاه کپی شد.' : 'Store URL copied to clipboard.',
      });
    } catch {
      // clipboard fallback
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    notifyAutoCompressIfOversized([file]);
    try {
      showAppToast({
        type: 'info',
        title: isFa ? 'در حال بهینه‌سازی و آپلود لوگوی برند...' : 'Optimizing & uploading brand logo...',
      });
      const result = await uploadImageWithDetails(file, `logo-${user?.uid || 'seller'}`, {
        maxBytes: maxImageSizeBytes,
      });
      setCompLogo(result.url);
      showAppToast({
        type: 'success',
        title: result.wasCompressed
          ? isFa
            ? 'لوگوی فروشگاه بهینه‌سازی و با موفقیت آپلود شد.'
            : 'Brand logo auto-compressed & uploaded.'
          : isFa
          ? 'لوگوی فروشگاه با موفقیت آپلود شد.'
          : 'Brand logo uploaded successfully.',
      });
    } catch (err: any) {
      showAppToast({
        type: 'error',
        title: isFa ? 'خطا در آپلود لوگو به فضای ابری' : 'Failed to upload brand logo.',
        message: err?.message,
      });
    } finally {
      e.target.value = '';
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      // Display name is intentionally excluded here: only Admin may change seller store names after creation
      await updateSellerProfile({
        companyLogo: compLogo,
        companySlogan: compSlogan,
        companyDescription: compDesc,
      });
      showAppToast({
        type: 'success',
        title: isFa ? 'اطلاعات هویتی غرفه با موفقیت ذخیره شد.' : 'Store profile saved successfully.',
      });
    } catch (err: any) {
      showAppToast({
        type: 'error',
        title: isFa ? 'خطا در ذخیره‌سازی پروفایل' : 'Failed to save profile',
        message: err.message,
      });
    } finally {
      setSavingProfile(false);
    }
  };

  // Form states for Single Upload
  const [titleFa, setTitleFa] = useState('');
  const [price, setPrice] = useState('');
  const [collectionId, setCollectionId] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [descFa, setDescFa] = useState('');
  const [descEn, setDescEn] = useState('');
  const initialAllowedCategory = (allowedCategories[0] || 'rug') as ProductType;
  const initialSingleMaterial =
    getMaterialsForCategory(initialAllowedCategory, categories)[0]?.value || 'carpet';
  const [category, setCategory] = useState<ProductType>(initialAllowedCategory);
  const [color, setColor] = useState('#880d1e');
  const [material, setMaterial] = useState(initialSingleMaterial);
  const [imageUrl, setImageUrl] = useState('');
  const [uploadedImage, setUploadedImage] = useState<string | null>(null);
  const singlePreviewUrlRef = useRef<string | null>(null);
  const [width, setWidth] = useState<string>('150');
  const [height, setHeight] = useState<string>('220');
  const [singleUnitLabelFa, setSingleUnitLabelFa] = useState('');
  const [singleUnitLabelEn, setSingleUnitLabelEn] = useState('');
  const [singleMaxOrderQty, setSingleMaxOrderQty] = useState('');
  const [singleSizeVariants, setSingleSizeVariants] = useState<ProductSizeVariant[]>([]);
  const [singleImageAspect, setSingleImageAspect] = useState<number | null>(null);

  const setSinglePreviewObjectUrl = (nextUrl: string | null) => {
    if (singlePreviewUrlRef.current && singlePreviewUrlRef.current.startsWith('blob:')) {
      URL.revokeObjectURL(singlePreviewUrlRef.current);
    }
    singlePreviewUrlRef.current = nextUrl;
    setUploadedImage(nextUrl);
  };

  useEffect(() => {
    return () => {
      if (singlePreviewUrlRef.current && singlePreviewUrlRef.current.startsWith('blob:')) {
        URL.revokeObjectURL(singlePreviewUrlRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const activeSrc = uploadedImage || imageUrl;
    if (activeSrc) {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (img.naturalWidth && img.naturalHeight) {
          const aspect = img.naturalWidth / img.naturalHeight;
          setSingleImageAspect(aspect);
        }
      };
      img.src = activeSrc;
    } else {
      setSingleImageAspect(null);
    }
  }, [uploadedImage, imageUrl]);

  const handleSingleWidthChange = (val: string) => {
    setWidth(val);
  };

  const handleSingleHeightChange = (val: string) => {
    setHeight(val);
  };

  const resolveHashtagLabel = (tag: { en: string; fa: string }) =>
    (isFa ? tag.fa?.trim() || tag.en?.trim() : tag.en?.trim() || tag.fa?.trim()) || '';

  const singleValidMaterials = React.useMemo(
    () => getMaterialsForCategory(category, categories),
    [category, categories]
  );
  const activeSingleMaterial = singleValidMaterials.some((m) => m.value === material)
    ? material
    : (singleValidMaterials[0]?.value || material);

  const singlePredefinedTags = React.useMemo(
    () => getPredefinedTags(category, activeSingleMaterial, categories),
    [category, activeSingleMaterial, categories]
  );

  const singleTagSyncKey = `${category}::${activeSingleMaterial}::${isFa}::${singlePredefinedTags
    .map((t) => `${t.fa}|${t.en}`)
    .join('||')}`;
  const lastSingleTagSyncKeyRef = useRef<string>('');

  const [submitting, setSubmitting] = useState(false);
  const [isTranslating, setIsTranslating] = useState(false);
  const [selectedTags, setSelectedTags] = useState<string[]>(() =>
    getPredefinedTags(initialAllowedCategory, initialSingleMaterial, categories)
      .slice(0, 4)
      .map((t) => (isFa ? t.fa?.trim() || t.en?.trim() : t.en?.trim() || t.fa?.trim()) || '')
      .filter(Boolean)
  );
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (activeSingleMaterial !== material) {
      setMaterial(activeSingleMaterial);
    }
    if (lastSingleTagSyncKeyRef.current !== singleTagSyncKey) {
      lastSingleTagSyncKeyRef.current = singleTagSyncKey;
      setSelectedTags(
        singlePredefinedTags
          .slice(0, 4)
          .map(resolveHashtagLabel)
          .filter(Boolean)
      );
    }
  }, [activeSingleMaterial, material, singleTagSyncKey, singlePredefinedTags, isFa]);

  const singleBaseType = resolveBaseType(category, categories);
  useEffect(() => {
    const isSingle = singleBaseType === 'rug' || singleBaseType === 'table-rug';
    const isWall = singleBaseType === 'wall-covering';
    setWidth(isSingle ? '150' : isWall ? '100' : '60');
    setHeight(isSingle ? '220' : isWall ? '100' : '60');
  }, [category, singleBaseType]);

  // Phase 3.3: Unified 10-Row Bulk Upload states with per-row progress, hashtags & recovery
  type BulkRowStatus = 'pending' | 'uploading' | 'completed' | 'error';
  type BulkRowItem = {
    id: string;
    file: File;
    previewUrl: string;
    titleFa: string;
    titleEn: string;
    descriptionFa: string;
    price: string;
    material: string;
    width: string;
    height: string;
    tags: string[];
    aspect?: number;
    status: BulkRowStatus;
    progress: number;
    errorMessage?: string;
    wasCompressed?: boolean;
  };

  const parseHashtagTokens = (raw: string): string[] => {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    const parts =
      !trimmed.includes(',') && !trimmed.includes('،') && (trimmed.match(/#/g)?.length || 0) > 1
        ? trimmed.split('#')
        : trimmed.split(/[,،\n]+/);
    const out: string[] = [];
    const seen = new Set<string>();
    for (const part of parts) {
      const clean = part.trim().replace(/^#+/, '').slice(0, 100);
      if (clean && !clean.startsWith('collection:') && !seen.has(clean.toLowerCase())) {
        seen.add(clean.toLowerCase());
        out.push(clean);
      }
    }
    return out;
  };

  const [bulkRows, setBulkRows] = useState<BulkRowItem[]>([]);
  const bulkRowsRef = useRef<BulkRowItem[]>([]);
  useEffect(() => {
    bulkRowsRef.current = bulkRows;
  }, [bulkRows]);

  useEffect(() => {
    return () => {
      bulkRowsRef.current.forEach((row) => {
        if (row.previewUrl.startsWith('blob:')) {
          URL.revokeObjectURL(row.previewUrl);
        }
      });
    };
  }, []);

  const bulkFileInputRef = useRef<HTMLInputElement>(null);
  const [bulkSharedCategory, setBulkSharedCategory] = useState<ProductType>(initialAllowedCategory);
  const [bulkSharedCollectionId, setBulkSharedCollectionId] = useState<string>('');
  const [bulkHashtagMode, setBulkHashtagMode] = useState<'shared' | 'individual'>('shared');

  const bulkDefaultMaterial = React.useMemo(
    () => getMaterialsForCategory(bulkSharedCategory, categories)[0]?.value || 'carpet',
    [bulkSharedCategory, categories]
  );
  const bulkSuggestedTags = React.useMemo(
    () => getPredefinedTags(bulkSharedCategory, bulkDefaultMaterial, categories),
    [bulkSharedCategory, bulkDefaultMaterial, categories]
  );
  const bulkStarterTags = React.useMemo(
    () =>
      bulkSuggestedTags
        .slice(0, 4)
        .map(resolveHashtagLabel)
        .filter((tag) => Boolean(tag) && !tag.startsWith('collection:')),
    [bulkSuggestedTags, isFa]
  );
  const bulkTagSyncKey = `${bulkSharedCategory}::${bulkDefaultMaterial}::${isFa}::${bulkSuggestedTags
    .map((t) => `${t.fa}|${t.en}`)
    .join('||')}`;
  const lastBulkTagSyncKeyRef = useRef<string>('');

  const [bulkSharedTags, setBulkSharedTags] = useState<string[]>(() => bulkStarterTags);
  const [bulkSharedTagInput, setBulkSharedTagInput] = useState('');
  const [bulkRowTagDrafts, setBulkRowTagDrafts] = useState<Record<string, string>>({});
  const [bulkSubmitProgress, setBulkSubmitProgress] = useState<{ current: number; total: number } | null>(null);
  const [bulkTranslatingRowId, setBulkTranslatingRowId] = useState<string | null>(null);
  const [bulkPreviewRowId, setBulkPreviewRowId] = useState<string | null>(null);

  useEffect(() => {
    const allowed = allowedProductCategories(user, categories);
    if (allowed.length && !allowed.includes(category)) setCategory(allowed[0]);
    if (allowed.length && !allowed.includes(bulkSharedCategory)) setBulkSharedCategory(allowed[0]);
  }, [user?.uid, user?.allowedCategories, categories, category, bulkSharedCategory]);

  useEffect(() => {
    if (lastBulkTagSyncKeyRef.current !== bulkTagSyncKey) {
      lastBulkTagSyncKeyRef.current = bulkTagSyncKey;
      setBulkSharedTags(bulkStarterTags);
      if (bulkHashtagMode === 'shared') {
        setBulkRows((prev) =>
          prev.map((row) =>
            row.status !== 'completed' ? { ...row, tags: bulkStarterTags } : row
          )
        );
      }
    }
  }, [bulkTagSyncKey, bulkStarterTags, bulkHashtagMode]);

  const handleBulkSharedCategoryChange = (nextCategory: ProductType) => {
    setBulkSharedCategory(nextCategory);
    const validMats = getMaterialsForCategory(nextCategory, categories);
    const defaultMat = validMats[0]?.value || 'carpet';
    const nextStarterTags = getPredefinedTags(nextCategory, defaultMat, categories)
      .slice(0, 4)
      .map((t) => (isFa ? t.fa : t.en))
      .filter((tag) => !tag.startsWith('collection:'));
    setBulkSharedTags(nextStarterTags);
    setBulkRows((prev) =>
      prev.map((row) => ({
        ...row,
        material: validMats.some((m) => m.value === row.material) ? row.material : defaultMat,
        ...(row.status !== 'completed' && bulkHashtagMode === 'shared' ? { tags: nextStarterTags } : {}),
      }))
    );
  };

  const handleBulkSharedTagsUpdate = (updater: (prev: string[]) => string[]) => {
    setBulkSharedTags((prev) => {
      const next = updater(prev).filter((tag) => !tag.startsWith('collection:'));
      setBulkRows((rows) =>
        rows.map((row) => (row.status !== 'completed' ? { ...row, tags: next } : row))
      );
      return next;
    });
  };

  const handleBulkHashtagModeChange = (mode: 'shared' | 'individual') => {
    setBulkHashtagMode(mode);
    if (mode === 'shared') {
      setBulkRows((rows) =>
        rows.map((row) => (row.status !== 'completed' ? { ...row, tags: [...bulkSharedTags] } : row))
      );
    }
  };

  const handleCopyTagsToAllRows = (tags: string[]) => {
    const clean = [...new Set(tags.filter((t) => Boolean(t.trim()) && !t.startsWith('collection:')))];
    setBulkSharedTags(clean);
    setBulkRows((rows) =>
      rows.map((row) => (row.status !== 'completed' ? { ...row, tags: clean } : row))
    );
    showAppToast({
      type: 'info',
      title: isFa ? 'هشتگ‌ها روی تمام ردیف‌های منتظر اعمال شد.' : 'Hashtags applied to all pending rows.',
    });
  };

  const updateBulkRow = (id: string, updates: Partial<BulkRowItem>) => {
    setBulkRows((prev) => prev.map((row) => (row.id === id ? { ...row, ...updates } : row)));
  };

  const handleBulkRowWidthChange = (row: BulkRowItem, nextW: string) => {
    updateBulkRow(row.id, { width: nextW });
  };

  const handleBulkRowHeightChange = (row: BulkRowItem, nextH: string) => {
    updateBulkRow(row.id, { height: nextH });
  };

  const removeBulkRow = (id: string) => {
    setBulkRows((prev) => {
      const target = prev.find((r) => r.id === id);
      if (target && target.previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return prev.filter((r) => r.id !== id);
    });
    if (bulkPreviewRowId === id) {
      setBulkPreviewRowId(null);
    }
  };

  const handleClearCompletedBulkRows = () => {
    setBulkRows((prev) => {
      prev.forEach((row) => {
        if (row.status === 'completed' && row.previewUrl.startsWith('blob:')) {
          URL.revokeObjectURL(row.previewUrl);
        }
      });
      return prev.filter((r) => r.status !== 'completed');
    });
  };

  const clearBulkRows = () => {
    setBulkRows((prev) => {
      prev.forEach((row) => {
        if (row.previewUrl.startsWith('blob:')) {
          URL.revokeObjectURL(row.previewUrl);
        }
      });
      return [];
    });
    setBulkPreviewRowId(null);
    setBulkSubmitProgress(null);
  };

  const sellerProducts = products.filter((p) => p.sellerId === user?.uid);
  const sellerRejectedProducts = sellerProducts.filter((p) => p.moderationStatus === 'rejected');
  const sellerPendingProducts = sellerProducts.filter(
    (p) => p.approved === false && p.moderationStatus !== 'rejected'
  );
  const sellerApprovedProducts = sellerProducts.filter(
    (p) => p.approved !== false && p.moderationStatus !== 'rejected'
  );
  const remainingSlots = Math.max(0, uploadLimit - sellerProducts.length);
  const maxBulkAllowed = Math.min(10, remainingSlots);
  const filteredSellerProducts = sellerProducts.filter((product) => {
    if (sellerStatusFilter === 'rejected' && product.moderationStatus !== 'rejected') return false;
    if (
      sellerStatusFilter === 'pending' &&
      !(product.approved === false && product.moderationStatus !== 'rejected')
    ) {
      return false;
    }
    if (
      sellerStatusFilter === 'approved' &&
      !(product.approved !== false && product.moderationStatus !== 'rejected')
    ) {
      return false;
    }
    return [product.titleFa, product.titleEn, product.category, product.material, ...(product.tags || [])].some(
      (value) => value?.toLowerCase().includes(sellerSearch.trim().toLowerCase())
    );
  });
  const sellerPageCount = Math.max(1, Math.ceil(filteredSellerProducts.length / 20));
  const currentSellerPage = Math.min(sellerPage, sellerPageCount);
  const visibleSellerProducts = filteredSellerProducts.slice(
    (currentSellerPage - 1) * 20,
    currentSellerPage * 20
  );

  const selectedSellerProductObjects = React.useMemo(() => {
    const idSet = new Set(selectedProductIds);
    return sellerProducts.filter((p) => idSet.has(p.id));
  }, [sellerProducts, selectedProductIds]);

  const suggestedPostBulkTags = React.useMemo(() => {
    const targetList =
      selectedSellerProductObjects.length > 0
        ? selectedSellerProductObjects
        : visibleSellerProducts.slice(0, 5);
    const map = new Map<string, { en: string; fa: string }>();
    targetList.forEach((p) => {
      const catSlug = getEffectiveProductCategorySlug(p, categories);
      getPredefinedTags(catSlug, p.material || 'carpet', categories).forEach((tag) => {
        const key = `${tag.en}|${tag.fa}`;
        if (!map.has(key)) map.set(key, tag);
      });
    });
    if (map.size === 0) {
      getPredefinedTags(allowedCategories[0] || 'rug', 'carpet', categories).forEach((tag) => {
        map.set(`${tag.en}|${tag.fa}`, tag);
      });
    }
    return Array.from(map.values()).slice(0, 18);
  }, [selectedSellerProductObjects, visibleSellerProducts, categories, allowedCategories]);

  const toggleProductSelection = (productId: string) => {
    setSelectedProductIds((prev) =>
      prev.includes(productId) ? prev.filter((id) => id !== productId) : [...prev, productId]
    );
  };

  const handleApplyPostBulkTags = async () => {
    if (selectedSellerProductObjects.length === 0) {
      notifyFeedback(
        isFa ? 'ابتدا حداقل یک محصول را برای هشتگ‌گذاری جمعی انتخاب کنید.' : 'Select at least one product first.',
        true
      );
      return;
    }
    const pendingInputTags = parseHashtagTokens(postBulkTagInput);
    const effectiveTags = Array.from(new Set([...postBulkTags, ...pendingInputTags]));

    if (postBulkTagMode !== 'replace' && effectiveTags.length === 0) {
      notifyFeedback(
        isFa ? 'حداقل یک هشتگ انتخاب یا تایپ کنید.' : 'Select or enter at least one hashtag.',
        true
      );
      return;
    }

    setPostBulkTagSaving(true);
    setPostBulkTagProgress({ current: 0, total: selectedSellerProductObjects.length });
    let updatedCount = 0;

    try {
      for (let i = 0; i < selectedSellerProductObjects.length; i++) {
        const prod = selectedSellerProductObjects[i];
        setPostBulkTagProgress({ current: i + 1, total: selectedSellerProductObjects.length });
        const existingClean = (prod.tags || []).filter((t) => !t.startsWith('collection:'));
        let nextTags: string[] = existingClean;

        if (postBulkTagMode === 'append') {
          const seen = new Set(existingClean.map((t) => t.toLowerCase()));
          nextTags = [...existingClean];
          for (const tag of effectiveTags) {
            if (!seen.has(tag.toLowerCase())) {
              seen.add(tag.toLowerCase());
              nextTags.push(tag);
            }
          }
        } else if (postBulkTagMode === 'replace') {
          nextTags = [...effectiveTags];
        } else if (postBulkTagMode === 'remove') {
          const removeSet = new Set(effectiveTags.map((t) => t.toLowerCase()));
          nextTags = existingClean.filter((t) => !removeSet.has(t.toLowerCase()));
        }

        const unchanged =
          nextTags.length === existingClean.length &&
          nextTags.every((t, idx) => t === existingClean[idx]);
        if (!unchanged) {
          await updateProduct(prod.id, { tags: nextTags });
          updatedCount++;
        }
      }

      if (pendingInputTags.length > 0) {
        setPostBulkTags(effectiveTags);
        setPostBulkTagInput('');
      }

      notifyFeedback(
        updatedCount > 0
          ? isFa
            ? `هشتگ‌های ${updatedCount} محصول انتخاب‌شده با موفقیت بروزرسانی شد.`
            : `Updated hashtags for ${updatedCount} selected product(s).`
          : isFa
          ? 'تغییری در هشتگ‌های محصولات انتخاب‌شده لازم نبود.'
          : 'No hashtag changes were needed.'
      );
    } catch (err: any) {
      notifyFeedback(
        err?.message || (isFa ? 'خطا در بروزرسانی جمعی هشتگ‌ها' : 'Failed to update bulk hashtags'),
        true
      );
    } finally {
      setPostBulkTagSaving(false);
      setPostBulkTagProgress(null);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    notifyAutoCompressIfOversized([file]);
    setSelectedFile(file);
    setImageUrl('');
    setSinglePreviewObjectUrl(URL.createObjectURL(file));
    showAppToast({
      type: 'info',
      title: isFa ? 'پیش‌نمایش تصویر آماده شد.' : 'Image preview created.',
    });
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    notifyAutoCompressIfOversized([file]);
    setSelectedFile(file);
    setImageUrl('');
    setSinglePreviewObjectUrl(URL.createObjectURL(file));
    showAppToast({
      type: 'info',
      title: isFa ? 'پیش‌نمایش تصویر آماده شد.' : 'Image preview created.',
    });
  };

  const handleTranslateField = async (text: string, targetLang: 'fa' | 'en', setter: (val: string) => void) => {
    if (!text || !text.trim()) return;
    setIsTranslating(true);
    try {
      const translated = await translateText(text, targetLang);
      setter(translated);
    } catch {
      // ignore translation error
    } finally {
      setIsTranslating(false);
    }
  };

  const handleTranslateBulkRowField = async (rowId: string, text: string, targetLang: 'fa' | 'en') => {
    if (!text || !text.trim()) return;
    setBulkTranslatingRowId(rowId);
    try {
      const translated = await translateText(text, targetLang);
      if (targetLang === 'en') {
        updateBulkRow(rowId, { titleEn: translated });
      } else {
        updateBulkRow(rowId, { titleFa: translated });
      }
    } catch {
      // ignore translation error
    } finally {
      setBulkTranslatingRowId(null);
    }
  };

  const handleBulkFilesSelect = async (filesList: FileList | null) => {
    if (!filesList || filesList.length === 0) return;
    if (!allowedCategories.length) {
      notifyFeedback(
        isFa ? 'هیچ دسته‌ای برای شما فعال نیست؛ با مدیریت تماس بگیرید.' : 'No product category is enabled for your account.',
        true
      );
      return;
    }

    if (remainingSlots <= 0) {
      notifyFeedback(
        isFa
          ? `سهمیه ثبت محصول غرفه شما (${uploadLimit} کالا) تکمیل شده است. برای افزودن محصولات جدید از ادمین درخواست افزایش سقف دهید.`
          : `Your upload quota (${uploadLimit} products) is full. Contact Admin to increase your limit.`,
        true
      );
      return;
    }

    const availableInBatch = Math.max(0, maxBulkAllowed - bulkRows.length);
    if (availableInBatch <= 0) {
      notifyFeedback(
        isFa
          ? `حداکثر ${maxBulkAllowed} تصویر متناسب با سهمیه باقی‌مانده در لیست فعلی قرار گرفته است.`
          : `You already have the maximum ${maxBulkAllowed} items allowed for your remaining quota.`,
        true
      );
      return;
    }

    const rawFiles = Array.from(filesList).filter((f) => f.type.startsWith('image/'));
    if (rawFiles.length === 0) {
      notifyFeedback(isFa ? 'لطفاً فایل تصویر معتبر انتخاب کنید.' : 'Please select valid image files.', true);
      return;
    }

    const files = rawFiles.slice(0, availableInBatch);
    if (rawFiles.length > availableInBatch) {
      showAppToast({
        type: 'warning',
        title: isFa
          ? `تنها ${availableInBatch} تصویر به لیست اضافه شد.`
          : `Only ${availableInBatch} images were added.`,
        message: isFa
          ? `با توجه به ${sellerProducts.length} محصول ثبت‌شده و سقف ${uploadLimit}، ظرفیت باقی‌مانده شما ${remainingSlots} محصول است. برای ثبت بیشتر از ادمین درخواست افزایش سقف دهید.`
          : `Remaining quota is ${remainingSlots} of ${uploadLimit}. Request a higher limit from Admin if needed.`,
      });
    }

    notifyAutoCompressIfOversized(files);

    const activeCategory = allowedCategories.includes(bulkSharedCategory)
      ? bulkSharedCategory
      : allowedCategories[0] || 'rug';
    const defaultMat = getMaterialsForCategory(activeCategory, categories)[0]?.value || 'carpet';
    const defaultBase = resolveBaseType(activeCategory, categories);
    const defaultW =
      defaultBase === 'rug' || defaultBase === 'table-rug'
        ? 150
        : defaultBase === 'wall-covering'
        ? 100
        : 60;

    const defaultH =
      defaultBase === 'rug' || defaultBase === 'table-rug'
        ? 220
        : defaultBase === 'wall-covering'
        ? 100
        : 60;

    const preparedDims = await Promise.all(
      files.map(async (file) => {
        const previewUrl = URL.createObjectURL(file);
        let aspect: number | undefined;
        const calculatedH = defaultH;

        try {
          await new Promise<void>((resolve) => {
            const img = new Image();
            img.onload = () => {
              if (img.naturalWidth && img.naturalHeight) {
                aspect = img.naturalWidth / img.naturalHeight;
              }
              resolve();
            };
            img.onerror = () => resolve();
            img.src = previewUrl;
          });
        } catch {
          // keep default dimensions
        }

        return { file, previewUrl, aspect, calculatedH };
      })
    );

    const usedFaKeys = new Set<string>();
    const usedEnKeys = new Set<string>();
    sellerProducts.forEach((p) => {
      const fk = normalizeProductTitleKey(p.titleFa);
      const ek = normalizeProductTitleKey(p.titleEn);
      if (fk) usedFaKeys.add(fk);
      if (ek) usedEnKeys.add(ek);
    });
    bulkRows.forEach((r) => {
      const fk = normalizeProductTitleKey(r.titleFa);
      const ek = normalizeProductTitleKey(r.titleEn);
      if (fk) usedFaKeys.add(fk);
      if (ek) usedEnKeys.add(ek);
    });

    let nextNumber = sellerProducts.length + bulkRows.length + 1;
    const starterTagsBase =
      bulkHashtagMode === 'shared'
        ? [...bulkSharedTags]
        : getPredefinedTags(activeCategory, defaultMat, categories)
            .slice(0, 4)
            .map((t) => (isFa ? t.fa : t.en))
            .filter((tag) => !tag.startsWith('collection:'));

    const preparedRows: BulkRowItem[] = preparedDims.map((item, idx) => {
      const uniqueTitles = buildUniqueProductTitlesFromFile({
        rawFileName: item.file.name,
        usedFaKeys,
        usedEnKeys,
        preferredNumber: nextNumber,
      });
      nextNumber = uniqueTitles.nextNumber;

      return {
        id: `bulk-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        file: item.file,
        previewUrl: item.previewUrl,
        titleFa: uniqueTitles.titleFa,
        titleEn: uniqueTitles.titleEn,
        descriptionFa: '',
        price: '',
        material: defaultMat,
        width: String(defaultW),
        height: String(item.calculatedH),
        tags: [...starterTagsBase],
        aspect: item.aspect,
        status: 'pending' as const,
        progress: 0,
      };
    });

    setBulkRows((prev) => [...prev, ...preparedRows]);
    showAppToast({
      type: 'success',
      title: isFa
        ? `${preparedRows.length} تصویر با نام‌های یکتا آماده تکمیل مشخصات شد.`
        : `${preparedRows.length} images added with unique names.`,
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (remainingSlots <= 0) {
      notifyFeedback(
        isFa
          ? `سهمیه ثبت محصول شما (${uploadLimit} کالا) تکمیل شده است؛ برای ارتقای سقف با ادمین تماس بگیرید.`
          : `Upload limit (${uploadLimit}) reached. Request a higher limit from Admin.`,
        true
      );
      return;
    }
    if (!allowedCategories.includes(category)) {
      notifyFeedback(isFa ? 'دسترسی ثبت محصول در این دسته برای شما فعال نیست.' : 'This category is not enabled for your account.', true);
      return;
    }
    if (!selectedFile && (!imageUrl || !imageUrl.startsWith('http'))) {
      notifyFeedback(isFa ? 'لطفاً فایل تصویر محصول را انتخاب کنید.' : 'Please choose a product image file.', true);
      return;
    }
    if (!titleFa.trim() || !titleEn.trim() || !/^[a-zA-Z0-9][a-zA-Z0-9 .&'_-]*$/.test(titleEn.trim())) {
      notifyFeedback(isFa ? 'نام فارسی و نام انگلیسی محصول را با حروف لاتین وارد کنید.' : 'Enter Persian and Latin product names.', true);
      return;
    }
    const singleDup = findDuplicateProductInStore(products, user?.uid, titleFa.trim(), titleEn.trim());
    if (singleDup) {
      notifyFeedback(
        singleDup.field === 'titleFa'
          ? isFa
            ? `محصولی با نام فارسی «${titleFa.trim()}» قبلاً در غرفه شما ثبت شده است. لطفاً نام دیگری انتخاب کنید.`
            : `A product named "${titleFa.trim()}" already exists in your store.`
          : isFa
          ? `محصولی با نام انگلیسی «${titleEn.trim()}» قبلاً در غرفه شما ثبت شده است. لطفاً نام دیگری انتخاب کنید.`
          : `A product named "${titleEn.trim()}" already exists in your store.`,
        true
      );
      return;
    }
    const singleCatRules = resolveProductOrderingRules(
      { categorySlug: category, category: resolveBaseType(category, categories) as ProductType },
      categories
    );
    const cleanedVariants: ProductSizeVariant[] = [];
    for (let idx = 0; idx < singleSizeVariants.length; idx++) {
      const v = singleSizeVariants[idx];
      const lbl = (v.label || '').trim();
      const wCm = Number(v.widthCm);
      const hCm = Number(v.heightCm);
      const vPrice = Number(v.price);
      if (!lbl && !v.widthCm && !v.heightCm && !v.price) continue;
      if (!lbl) {
        notifyFeedback(isFa ? `نام سایز ردیف ${idx + 1} را وارد کنید.` : `Enter label for size row ${idx + 1}.`, true);
        return;
      }
      if (!Number.isFinite(wCm) || wCm <= 0 || !Number.isFinite(hCm) || hCm <= 0) {
        notifyFeedback(isFa ? `ابعاد ردیف سایز «${lbl}» نامعتبر است.` : `Invalid dimensions for "${lbl}".`, true);
        return;
      }
      if (!singleCatRules.priceInquiryOnly && (!Number.isSafeInteger(vPrice) || vPrice < 0)) {
        notifyFeedback(isFa ? `قیمت معتبر برای سایز «${lbl}» وارد کنید.` : `Enter valid price for "${lbl}".`, true);
        return;
      }
      cleanedVariants.push({
        id: v.id || `var-${Date.now()}-${idx}`,
        label: lbl,
        widthCm: wCm,
        heightCm: hCm,
        price: Number.isFinite(vPrice) && vPrice >= 0 ? Math.round(vPrice) : 0,
      });
    }

    const trimmedSinglePrice = price.trim() !== ''
      ? price.trim()
      : cleanedVariants.length > 0
      ? String(cleanedVariants[0].price)
      : '';
    if (!singleCatRules.priceInquiryOnly && (trimmedSinglePrice === '' || !Number.isSafeInteger(Number(trimmedSinglePrice)) || Number(trimmedSinglePrice) < 0)) {
      notifyFeedback(isFa ? 'قیمت معتبر محصول را به تومان وارد کنید.' : 'Enter a valid price in tomans.', true);
      return;
    }
    if (trimmedSinglePrice !== '' && (!Number.isSafeInteger(Number(trimmedSinglePrice)) || Number(trimmedSinglePrice) < 0)) {
      notifyFeedback(isFa ? 'مبلغ قیمت واردشده معتبر نیست.' : 'Invalid price.', true);
      return;
    }
    const parsedSingleMaxQty =
      singleMaxOrderQty.trim() === ''
        ? null
        : Number.isSafeInteger(Number(singleMaxOrderQty)) && Number(singleMaxOrderQty) >= 1
        ? Number(singleMaxOrderQty)
        : undefined;
    if (parsedSingleMaxQty === undefined) {
      notifyFeedback(isFa ? 'سقف سفارش اختصاصی باید خالی یا عدد صحیح مثبت باشد.' : 'Max order qty must be positive integer.', true);
      return;
    }
    setSubmitting(true);
    setSingleUploadProgress(selectedFile ? 5 : 90);

    try {
      let finalUrl = imageUrl;
      let wasAutoCompressed = false;
      if (selectedFile) {
        const uploadRes = await uploadImageWithDetails(selectedFile, titleEn || titleFa || 'product', {
          maxBytes: maxImageSizeBytes,
          onProgress: (pct) => {
            setSingleUploadProgress(Math.min(92, Math.max(5, Math.round(pct * 0.92))));
          },
        });
        finalUrl = uploadRes.url;
        wasAutoCompressed = uploadRes.wasCompressed && uploadRes.originalBytes > maxImageSizeBytes;
      }
      setSingleUploadProgress(96);

      const productPayload = {
        titleFa: titleFa.trim(),
        titleEn: titleEn.trim(),
        price: trimmedSinglePrice === '' ? null : Number(trimmedSinglePrice),
        descriptionFa: descFa,
        descriptionEn: descEn,
        imageUrl: finalUrl,
        category: resolveBaseType(category, categories) as ProductType,
        categorySlug: category,
        collectionId: collectionId || null,
        color,
        material,
        tags: selectedTags.filter((tag) => !tag.startsWith('collection:')),
        unitLabelFa: singleUnitLabelFa.trim() || null,
        unitLabelEn: singleUnitLabelEn.trim() || null,
        maxOrderQty: parsedSingleMaxQty,
        sizeVariants: cleanedVariants,
        hasNudity: false,
        approved: false,
        width: parseFloat(width) || 100,
        height: parseFloat(height) || 100,
        arAspectRatio: singleImageAspect ?? null,
      };

      await onAdd(productPayload);
      setSingleUploadProgress(100);

      setTitleFa('');
      setPrice('');
      setCollectionId('');
      setTitleEn('');
      setDescFa('');
      setDescEn('');
      setImageUrl('');
      setSingleUnitLabelFa('');
      setSingleUnitLabelEn('');
      setSingleMaxOrderQty('');
      setSingleSizeVariants([]);
      setSinglePreviewObjectUrl(null);
      setSelectedFile(null);
      notifyFeedback(
        wasAutoCompressed
          ? isFa
            ? 'تصویر بزرگ‌تر از سقف مجاز بهینه‌سازی و محصول با موفقیت برای تایید مدیریت ثبت شد.'
            : 'Oversized image was auto-compressed and product submitted for approval.'
          : isFa
          ? 'محصول با موفقیت ثبت شد و پس از تایید مدیریت منتشر می‌شود.'
          : 'Product submitted and queued for Admin approval.'
      );
      setCatalogSubTab('products');
    } catch (err: any) {
      notifyFeedback(err.message || (isFa ? 'خطا در ثبت کالا' : 'Error submitting product'), true);
    } finally {
      setSubmitting(false);
      setSingleUploadProgress(null);
    }
  };

  const handleApplyFirstRowDefaultsToAll = () => {
    if (bulkRows.length < 2) return;
    const first = bulkRows[0];
    setBulkRows((prev) =>
      prev.map((row, idx) =>
        idx === 0
          ? row
          : {
              ...row,
              price: first.price || row.price,
              material: first.material || row.material,
            }
      )
    );
    showAppToast({
      type: 'info',
      title: isFa ? 'قیمت و متریال ردیف اول به تمام ردیف‌ها اعمال شد.' : 'Applied row 1 price & material to all rows.',
    });
  };

  const handleFixDuplicateBulkTitles = () => {
    if (bulkRows.length === 0) return;
    const usedFaKeys = new Set<string>();
    const usedEnKeys = new Set<string>();
    sellerProducts.forEach((p) => {
      const fk = normalizeProductTitleKey(p.titleFa);
      const ek = normalizeProductTitleKey(p.titleEn);
      if (fk) usedFaKeys.add(fk);
      if (ek) usedEnKeys.add(ek);
    });

    let fixedCount = 0;
    let nextNumber = sellerProducts.length + 1;

    setBulkRows((prev) =>
      prev.map((row) => {
        if (row.status === 'completed') {
          const fk = normalizeProductTitleKey(row.titleFa);
          const ek = normalizeProductTitleKey(row.titleEn);
          if (fk) usedFaKeys.add(fk);
          if (ek) usedEnKeys.add(ek);
          return row;
        }
        let nextFa = row.titleFa.trim();
        let nextEn = row.titleEn.trim();
        let changed = false;

        if (!nextFa || usedFaKeys.has(normalizeProductTitleKey(nextFa))) {
          const baseFa = nextFa || `طرح ${nextNumber}`;
          let suffix = 2;
          let candidate = usedFaKeys.has(normalizeProductTitleKey(baseFa)) ? `${baseFa} ${suffix}` : baseFa;
          while (usedFaKeys.has(normalizeProductTitleKey(candidate))) {
            suffix++;
            candidate = `${baseFa} ${suffix}`;
          }
          nextFa = candidate;
          changed = true;
        }
        if (!nextEn || usedEnKeys.has(normalizeProductTitleKey(nextEn))) {
          const baseEn = /^[a-zA-Z0-9]/.test(nextEn) ? nextEn : `Design ${nextNumber}`;
          let suffix = 2;
          let candidate = usedEnKeys.has(normalizeProductTitleKey(baseEn)) ? `${baseEn} ${suffix}` : baseEn;
          while (usedEnKeys.has(normalizeProductTitleKey(candidate))) {
            suffix++;
            candidate = `${baseEn} ${suffix}`;
          }
          nextEn = candidate;
          changed = true;
        }

        usedFaKeys.add(normalizeProductTitleKey(nextFa));
        usedEnKeys.add(normalizeProductTitleKey(nextEn));
        nextNumber++;
        if (changed) fixedCount++;
        return changed ? { ...row, titleFa: nextFa, titleEn: nextEn } : row;
      })
    );

    showAppToast({
      type: 'success',
      title:
        fixedCount > 0
          ? isFa
            ? `${fixedCount} عنوان تکراری به‌صورت خودکار یکتا شد.`
            : `${fixedCount} duplicate title(s) made unique.`
          : isFa
          ? 'تمام عناوین یکتا هستند.'
          : 'All titles are already unique.',
    });
  };

  const handleSubmitAllBulk = async () => {
    const pendingRows = bulkRows.filter((r) => r.status !== 'completed');
    if (pendingRows.length === 0) {
      notifyFeedback(
        isFa ? 'تمام ردیف‌های این لیست با موفقیت آپلود شده‌اند.' : 'All rows in this list are already completed.'
      );
      return;
    }
    if (!allowedCategories.includes(bulkSharedCategory)) {
      notifyFeedback(isFa ? 'دسترسی ثبت محصول در این دسته برای شما فعال نیست.' : 'Category not enabled for your account.', true);
      return;
    }
    if (pendingRows.length > remainingSlots) {
      notifyFeedback(
        isFa
          ? `تعداد موارد باقیمانده (${pendingRows.length}) از سهمیه باقی‌مانده شما (${remainingSlots}) بیشتر است. ردیف‌های اضافی را حذف کنید یا از ادمین افزایش سقف بگیرید.`
          : `Remaining rows (${pendingRows.length}) exceeds remaining quota (${remainingSlots}).`,
        true
      );
      return;
    }

    const seenBatchFa = new Map<string, number>();
    const seenBatchEn = new Map<string, number>();

    for (let i = 0; i < bulkRows.length; i++) {
      const row = bulkRows[i];
      if (row.status === 'completed') {
        const fkDone = normalizeProductTitleKey(row.titleFa);
        const ekDone = normalizeProductTitleKey(row.titleEn);
        if (fkDone) seenBatchFa.set(fkDone, i + 1);
        if (ekDone) seenBatchEn.set(ekDone, i + 1);
        continue;
      }
      const rowNum = i + 1;
      const trimmedFa = row.titleFa.trim();
      const trimmedEn = row.titleEn.trim();
      if (!trimmedFa) {
        notifyFeedback(
          isFa ? `لطفاً عنوان فارسی ردیف ${rowNum} را وارد کنید.` : `Enter Persian title for row ${rowNum}.`,
          true
        );
        return;
      }
      if (!trimmedEn || !/^[a-zA-Z0-9][a-zA-Z0-9 .&'_-]*$/.test(trimmedEn)) {
        notifyFeedback(
          isFa
            ? `عنوان انگلیسی ردیف ${rowNum} باید با حروف و اعداد لاتین معتبر وارد شود.`
            : `Enter a valid Latin English title for row ${rowNum}.`,
          true
        );
        return;
      }

      const faKey = normalizeProductTitleKey(trimmedFa);
      const enKey = normalizeProductTitleKey(trimmedEn);
      if (seenBatchFa.has(faKey)) {
        notifyFeedback(
          isFa
            ? `عنوان فارسی ردیف ${rowNum} («${trimmedFa}») با ردیف ${seenBatchFa.get(faKey)} یکسان است. لطفاً نام هر محصول را یکتا کنید یا روی «اصلاح خودکار نام‌های تکراری» بزنید.`
            : `Persian title on row ${rowNum} duplicates row ${seenBatchFa.get(faKey)}.`,
          true
        );
        return;
      }
      if (seenBatchEn.has(enKey)) {
        notifyFeedback(
          isFa
            ? `عنوان انگلیسی ردیف ${rowNum} («${trimmedEn}») با ردیف ${seenBatchEn.get(enKey)} یکسان است. لطفاً نام هر محصول را یکتا کنید یا روی «اصلاح خودکار نام‌های تکراری» بزنید.`
            : `English title on row ${rowNum} duplicates row ${seenBatchEn.get(enKey)}.`,
          true
        );
        return;
      }

      const storeDup = findDuplicateProductInStore(products, user?.uid, trimmedFa, trimmedEn);
      if (storeDup) {
        notifyFeedback(
          storeDup.field === 'titleFa'
            ? isFa
              ? `عنوان فارسی ردیف ${rowNum} («${trimmedFa}») قبلاً در غرفه شما ثبت شده است. لطفاً نام دیگری بنویسید یا «اصلاح خودکار نام‌های تکراری» را بزنید.`
              : `Persian title on row ${rowNum} ("${trimmedFa}") already exists in your store.`
            : isFa
            ? `عنوان انگلیسی ردیف ${rowNum} («${trimmedEn}») قبلاً در غرفه شما ثبت شده است. لطفاً نام دیگری بنویسید یا «اصلاح خودکار نام‌های تکراری» را بزنید.`
            : `English title on row ${rowNum} ("${trimmedEn}") already exists in your store.`,
          true
        );
        return;
      }

      seenBatchFa.set(faKey, rowNum);
      seenBatchEn.set(enKey, rowNum);

      const bulkCatRules = resolveProductOrderingRules(
        { categorySlug: bulkSharedCategory, category: resolveBaseType(bulkSharedCategory, categories) as ProductType },
        categories
      );
      const rowPriceTrimmed = row.price.trim();
      if (!bulkCatRules.priceInquiryOnly && (rowPriceTrimmed === '' || !Number.isSafeInteger(Number(rowPriceTrimmed)) || Number(rowPriceTrimmed) < 0)) {
        notifyFeedback(
          isFa ? `قیمت معتبر (به تومان) را در ردیف ${rowNum} وارد کنید.` : `Enter a valid integer price for row ${rowNum}.`,
          true
        );
        return;
      }
      if (rowPriceTrimmed !== '' && (!Number.isSafeInteger(Number(rowPriceTrimmed)) || Number(rowPriceTrimmed) < 0)) {
        notifyFeedback(
          isFa ? `قیمت ردیف ${rowNum} معتبر نیست.` : `Invalid price on row ${rowNum}.`,
          true
        );
        return;
      }
      if (!(parseFloat(row.width) > 0) || !(parseFloat(row.height) > 0)) {
        notifyFeedback(
          isFa ? `عرض و ارتفاع ردیف ${rowNum} باید بیشتر از صفر باشد.` : `Width and height must be positive on row ${rowNum}.`,
          true
        );
        return;
      }
    }

    setSubmitting(true);
    setBulkRows((prev) =>
      prev.map((r) =>
        r.status === 'completed'
          ? r
          : { ...r, status: 'pending', progress: 0, errorMessage: undefined }
      )
    );

    const rowsToProcess = [...pendingRows];
    let anyOversizedCompressed = false;
    let savedCount = 0;

    try {
      for (let i = 0; i < rowsToProcess.length; i++) {
        const row = rowsToProcess[i];
        setBulkSubmitProgress({ current: i + 1, total: rowsToProcess.length });
        updateBulkRow(row.id, { status: 'uploading', progress: 5, errorMessage: undefined });

        try {
          const uploadRes = await uploadImageWithDetails(row.file, row.titleEn || row.titleFa || `bulk-${i + 1}`, {
            maxBytes: maxImageSizeBytes,
            onProgress: (pct) => {
              updateBulkRow(row.id, {
                progress: Math.min(90, Math.max(5, Math.round(pct * 0.9))),
              });
            },
          });
          const wasCompressedOverLimit = uploadRes.wasCompressed && uploadRes.originalBytes > maxImageSizeBytes;
          if (wasCompressedOverLimit) {
            anyOversizedCompressed = true;
          }

          updateBulkRow(row.id, { progress: 94 });

          const rawRowTags = bulkHashtagMode === 'shared' ? bulkSharedTags : row.tags;
          const cleanedTags = Array.from(
            new Set(
              (rawRowTags || [])
                .map((t) => t.trim().replace(/^#+/, ''))
                .filter((tag) => Boolean(tag) && !tag.startsWith('collection:'))
            )
          );
          const tags =
            cleanedTags.length > 0
              ? cleanedTags
              : bulkHashtagMode === 'individual'
              ? []
              : getPredefinedTags(bulkSharedCategory, row.material, categories)
                  .slice(0, 4)
                  .map((t) => (isFa ? t.fa : t.en))
                  .filter((tag) => !tag.startsWith('collection:'));

          await onAdd({
            titleFa: row.titleFa.trim(),
            titleEn: row.titleEn.trim(),
            price: row.price.trim() === '' ? null : Number(row.price.trim()),
            descriptionFa: row.descriptionFa.trim(),
            descriptionEn: '',
            imageUrl: uploadRes.url,
            category: resolveBaseType(bulkSharedCategory, categories) as ProductType,
            categorySlug: bulkSharedCategory,
            collectionId: bulkSharedCollectionId || null,
            color: '#ffffff',
            material: row.material,
            tags,
            hasNudity: false,
            approved: false,
            width: parseFloat(row.width) || 100,
            height: parseFloat(row.height) || 100,
            arAspectRatio: row.aspect ?? null,
          });

          savedCount++;
          updateBulkRow(row.id, {
            status: 'completed',
            progress: 100,
            wasCompressed: wasCompressedOverLimit,
            errorMessage: undefined,
          });
        } catch (rowErr: any) {
          const msg =
            rowErr?.message ||
            (isFa ? 'خطا در آپلود یا ثبت این محصول در سرور.' : 'Failed to upload or save this product.');
          updateBulkRow(row.id, {
            status: 'error',
            errorMessage: msg,
          });
          notifyFeedback(
            isFa
              ? `آپلود روی «${row.titleFa || row.file.name}» متوقف شد (${msg}). موارد تکمیل‌شده حفظ شدند؛ روی «ادامه آپلود موارد باقیمانده» بزنید.`
              : `Stopped on "${row.titleEn || row.file.name}": ${msg}. Completed items are preserved; click Resume Remaining.`,
            true
          );
          return;
        }
      }

      notifyFeedback(
        anyOversizedCompressed
          ? isFa
            ? `${savedCount} محصول با موفقیت آپلود (و تصاویر بزرگ بهینه‌سازی) شد و برای تایید ارسال گردید.`
            : `${savedCount} products uploaded and submitted for approval.`
          : isFa
          ? `تمام ${savedCount} محصول گروهی با موفقیت آپلود و برای تایید مدیریت ارسال شدند.`
          : `All ${savedCount} products uploaded and submitted for Admin approval.`
      );
    } finally {
      setBulkSubmitProgress(null);
      setSubmitting(false);
    }
  };

  const productStats = React.useMemo(() => {
    const counts = new Map<string, { clicks: number; sims: number; favs: number }>();
    interactions.forEach((interaction) => {
      const stats = counts.get(interaction.productId) || { clicks: 0, sims: 0, favs: 0 };
      if (interaction.action === 'click') stats.clicks += 1;
      if (interaction.action === 'simulate') stats.sims += 1;
      if (interaction.action === 'favorite') stats.favs += 1;
      counts.set(interaction.productId, stats);
    });
    return counts;
  }, [interactions]);

  const getProductStats = (prodId: string) => productStats.get(prodId) || { clicks: 0, sims: 0, favs: 0 };

  const selectedChatConversation = sellerConversations.find((c) => c.threadId === selectedChatThreadId);

  return (
    <div className="space-y-5 text-[#25332d]" dir={isFa ? 'rtl' : 'ltr'}>
      {/* Internal 2-Section Bar when SellerPanel is rendered standalone */}
      {!section && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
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
                {isFa ? 'بخش ۱: محصولات و کاتالوگ غرفه' : 'Section 1: Store Products & Upload'}
              </div>
              <div className={`text-xs mt-0.5 ${activeSection === 'catalog' ? 'text-white/80' : 'text-[#64756d]'}`}>
                {isFa ? 'مشاهده آمار کالاها، ویرایش و ثبت محصول جدید' : 'Manage inventory, analytics, and uploads'}
              </div>
            </div>
            <Grid className="w-5 h-5 shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => setActiveSection('comms')}
            className={`flex items-center justify-between rounded-2xl border p-4 text-start transition-colors cursor-pointer ${
              activeSection === 'comms'
                ? 'border-[#304b3d] bg-[#304b3d] text-white'
                : 'border-[#dce4db] bg-white text-[#25332d] hover:border-[#91ad98]'
            }`}
          >
            <div>
              <div className="text-sm font-black">
                {isFa ? 'بخش ۲: هویت برند، چت مشتریان و نظرات' : 'Section 2: Brand, Customer Chat & Reviews'}
              </div>
              <div className={`text-xs mt-0.5 tabular-nums ${activeSection === 'comms' ? 'text-white/80' : 'text-[#64756d]'}`}>
                {isFa ? 'پروفایل غرفه، پاسخ به خریداران و مدیریت نظرات' : 'Store profile, customer inbox & reviews'}
                {unreadSellerChatCount > 0 && ` · ${unreadSellerChatCount} ${isFa ? 'پیام جدید' : 'new'}`}
              </div>
            </div>
            <MessageSquare className="w-5 h-5 shrink-0" />
          </button>
        </div>
      )}

      {/* ================================================================= */}
      {/* SECTION 1: CATALOG, ANALYTICS & UPLOAD                            */}
      {/* ================================================================= */}
      {activeSection === 'catalog' && (
        <div className="space-y-5">
          {/* Sub-navigation inside Section 1 */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#dce4db] bg-white p-3">
            <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#dce4db] bg-[#f7f6f2] p-1">
              {import.meta.env.VITE_LOCAL_AUTH === 'true' && <button type="button" onClick={() => setCatalogSubTab('orders')} className={`min-h-9 rounded-lg px-4 py-1.5 text-xs font-bold ${catalogSubTab === 'orders' ? 'bg-[#304b3d] text-white' : 'text-[#4c5e56]'}`}>{isFa ? 'سفارش‌ها' : 'Orders'}</button>}
              <button
                type="button"
                onClick={() => setCatalogSubTab('products')}
                className={`min-h-9 px-4 py-1.5 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  catalogSubTab === 'products' ? 'bg-[#304b3d] text-white' : 'text-[#4c5e56] hover:text-[#25332d]'
                }`}
              >
                <Grid className="w-4 h-4" />
                <span>{isFa ? 'محصولات غرفه من' : 'My Products'}</span>
                {sellerRejectedProducts.length > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black tabular-nums">
                    {sellerRejectedProducts.length}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setCatalogSubTab('collections')}
                className={`min-h-9 px-4 py-1.5 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap tabular-nums ${
                  catalogSubTab === 'collections' ? 'bg-[#304b3d] text-white' : 'text-[#4c5e56] hover:text-[#25332d]'
                }`}
              >
                <FolderKanban className="w-4 h-4" />
                <span>
                  {isFa
                    ? `کالکشن‌های غرفه (${myCollections.length}/${maxCollections})`
                    : `Collections (${myCollections.length}/${maxCollections})`}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setCatalogSubTab('upload')}
                className={`min-h-9 px-4 py-1.5 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  catalogSubTab === 'upload' ? 'bg-[#304b3d] text-white' : 'text-[#4c5e56] hover:text-[#25332d]'
                }`}
              >
                <Upload className="w-4 h-4" />
                <span>{isFa ? 'افزودن محصول جدید' : 'Add Product'}</span>
              </button>
            </div>

            <div className="text-xs text-[#64756d] tabular-nums px-2">
              {isFa
                ? `${sellerProducts.length} محصول از سقف ${user?.uploadLimit ?? 10} محصول مجاز`
                : `${sellerProducts.length} of ${user?.uploadLimit ?? 10} allowed products`}
            </div>
          </div>

          {catalogSubTab === 'orders' && <LocalOrdersPanel isFa={isFa} />}

          {feedback && (
            <div
              className={`p-3.5 text-xs font-bold rounded-xl flex items-center gap-2 border ${
                feedback.isError
                  ? 'border-rose-200 bg-rose-50 text-rose-800'
                  : 'border-[#bdd1c3] bg-[#edf5ef] text-[#285e3c]'
              }`}
            >
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{feedback.text}</span>
            </div>
          )}

          {/* SUB-TAB 1A: PRODUCTS LIST & KPI */}
          {catalogSubTab === 'products' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-4 rounded-2xl bg-white border border-[#dce4db]">
                  <div className="text-xs text-[#64756d]">{isFa ? 'محصولات ثبت‌شده' : 'Uploaded Products'}</div>
                  <div className="text-2xl font-black text-[#25332d] mt-1 tabular-nums">{sellerProducts.length}</div>
                </div>
                <div className="p-4 rounded-2xl bg-white border border-[#dce4db]">
                  <div className="text-xs text-[#64756d]">{isFa ? 'مجموع بازدید کالاها' : 'Total Product Views'}</div>
                  <div className="text-2xl font-black text-[#304b3d] mt-1 tabular-nums">
                    {sellerProducts.reduce((acc, p) => acc + getProductStats(p.id).clicks, 0)}
                  </div>
                </div>
                <div className="p-4 rounded-2xl bg-white border border-[#dce4db]">
                  <div className="text-xs text-[#64756d]">{isFa ? 'شبیه‌سازی‌های سه‌بعدی / AR' : '3D / AR Simulations'}</div>
                  <div className="text-2xl font-black text-[#304b3d] mt-1 tabular-nums">
                    {sellerProducts.reduce((acc, p) => acc + getProductStats(p.id).sims, 0)}
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-[#dce4db] bg-white p-4 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h4 className="text-sm font-black text-[#25332d]">
                      {isFa ? 'فهرست محصولات غرفه شما' : 'Your Storefront Catalog'}
                    </h4>
                    {filteredSellerProducts.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            const visibleIds = visibleSellerProducts.map((p) => p.id);
                            const allSelected =
                              visibleIds.length > 0 && visibleIds.every((id) => selectedProductIds.includes(id));
                            if (allSelected) {
                              setSelectedProductIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
                            } else {
                              setSelectedProductIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
                              setShowPostBulkTagPanel(true);
                            }
                          }}
                          className="px-2.5 py-1 rounded-lg border border-[#dce4db] bg-[#f7f6f2] hover:border-[#304b3d] text-[11px] font-bold text-[#304b3d] cursor-pointer"
                        >
                          {visibleSellerProducts.length > 0 &&
                          visibleSellerProducts.every((p) => selectedProductIds.includes(p.id))
                            ? isFa
                              ? 'لغو انتخاب صفحه'
                              : 'Deselect Page'
                            : isFa
                            ? 'انتخاب همه صفحه'
                            : 'Select Page'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowPostBulkTagPanel((prev) => !prev)}
                          className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                            showPostBulkTagPanel || selectedSellerProductObjects.length > 0
                              ? 'bg-[#304b3d] text-white border-[#304b3d]'
                              : 'bg-white text-[#4c5e56] border-[#dce4db] hover:border-[#304b3d]'
                          }`}
                        >
                          <Hash className="w-3.5 h-3.5" />
                          <span>
                            {isFa ? 'هشتگ‌گذاری جمعی' : 'Bulk Hashtags'}
                            {selectedSellerProductObjects.length > 0 ? ` (${selectedSellerProductObjects.length})` : ''}
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                  <input
                    type="search"
                    value={sellerSearch}
                    onChange={(event) => {
                      setSellerSearch(event.target.value);
                      setSellerPage(1);
                    }}
                    placeholder={isFa ? 'جستجو در عنوان، دسته، جنس یا هشتگ...' : 'Search products or hashtags...'}
                    className="min-h-10 w-full sm:w-72 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3.5 text-xs text-[#25332d] placeholder:text-[#84958c] focus:outline-none focus:border-[#304b3d]"
                  />
                </div>

                {/* Moderation Status Tabs */}
                {sellerProducts.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 border-b border-[#eceee9] pb-3">
                    {([
                      { id: 'all', labelFa: `همه (${sellerProducts.length})`, labelEn: `All (${sellerProducts.length})` },
                      { id: 'approved', labelFa: `منتشرشده (${sellerApprovedProducts.length})`, labelEn: `Published (${sellerApprovedProducts.length})` },
                      { id: 'pending', labelFa: `در انتظار تایید (${sellerPendingProducts.length})`, labelEn: `Pending (${sellerPendingProducts.length})` },
                      { id: 'rejected', labelFa: `رد شده (${sellerRejectedProducts.length})`, labelEn: `Rejected (${sellerRejectedProducts.length})` },
                    ] as const).map((tab) => {
                      const active = sellerStatusFilter === tab.id;
                      const isRejectedTab = tab.id === 'rejected' && sellerRejectedProducts.length > 0;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => {
                            setSellerStatusFilter(tab.id);
                            setSellerPage(1);
                          }}
                          className={`min-h-8 px-3 py-1 rounded-xl text-[11px] font-bold transition-colors cursor-pointer tabular-nums ${
                            active
                              ? isRejectedTab
                                ? 'bg-rose-700 text-white'
                                : 'bg-[#304b3d] text-white'
                              : isRejectedTab
                              ? 'bg-rose-50 border border-rose-200 text-rose-700 hover:bg-rose-100'
                              : 'bg-[#f7f6f2] border border-[#dce4db] text-[#4c5e56] hover:border-[#304b3d]'
                          }`}
                        >
                          {isFa ? tab.labelFa : tab.labelEn}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Post-Upload Multi-Select Bulk Hashtagging Bar */}
                {(showPostBulkTagPanel || selectedSellerProductObjects.length > 0) && sellerProducts.length > 0 && (
                  <div className="rounded-2xl border border-[#bdd1c3] bg-[#edf5ef]/55 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-black text-[#25332d]">
                        <Hash className="w-4 h-4 text-[#304b3d]" />
                        <span className="tabular-nums">
                          {selectedSellerProductObjects.length > 0
                            ? isFa
                              ? `${selectedSellerProductObjects.length} محصول برای هشتگ‌گذاری جمعی انتخاب شده`
                              : `${selectedSellerProductObjects.length} product(s) selected for bulk tagging`
                            : isFa
                            ? 'تیک کنار محصولات زیر را بزنید تا به صورت جمعی هشتگ بخورند'
                            : 'Check products below to bulk-edit their hashtags'}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        {filteredSellerProducts.length > visibleSellerProducts.length && (
                          <button
                            type="button"
                            onClick={() => setSelectedProductIds(filteredSellerProducts.map((p) => p.id))}
                            className="font-bold text-[#304b3d] hover:underline cursor-pointer tabular-nums"
                          >
                            {isFa
                              ? `انتخاب کل ${filteredSellerProducts.length} نتیجه`
                              : `Select all ${filteredSellerProducts.length} results`}
                          </button>
                        )}
                        {selectedSellerProductObjects.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setSelectedProductIds([])}
                            className="font-bold text-rose-700 hover:underline cursor-pointer"
                          >
                            {isFa ? 'پاک کردن انتخاب‌ها' : 'Clear Selection'}
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-start">
                      <div className="md:col-span-4 space-y-1">
                        <span className="text-[11px] font-bold text-[#4c5e56] block">
                          {isFa ? 'نحوه اعمال هشتگ:' : 'Action Mode:'}
                        </span>
                        <select
                          value={postBulkTagMode}
                          onChange={(e) => setPostBulkTagMode(e.target.value as 'append' | 'replace' | 'remove')}
                          disabled={postBulkTagSaving}
                          className="w-full min-h-9 rounded-xl border border-[#dce4db] bg-white px-3 text-xs font-bold text-[#25332d]"
                        >
                          <option value="append">
                            {isFa ? 'افزودن به هشتگ‌های فعلی (پیشنهادی)' : 'Append to existing hashtags'}
                          </option>
                          <option value="replace">
                            {isFa ? 'جایگزینی کامل با هشتگ‌های زیر' : 'Replace all hashtags'}
                          </option>
                          <option value="remove">
                            {isFa ? 'حذف این هشتگ‌ها از انتخاب‌شده‌ها' : 'Remove these hashtags'}
                          </option>
                        </select>
                      </div>

                      <div className="md:col-span-8 space-y-1">
                        <span className="text-[11px] font-bold text-[#4c5e56] block">
                          {isFa
                            ? 'افزودن هشتگ دلخواه (با ویرگول یا Enter جدا کنید):'
                            : 'Add custom hashtags (comma or Enter):'}
                        </span>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={postBulkTagInput}
                            disabled={postBulkTagSaving}
                            onChange={(e) => setPostBulkTagInput(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                const parsed = parseHashtagTokens(postBulkTagInput);
                                if (parsed.length > 0) {
                                  setPostBulkTags((prev) => Array.from(new Set([...prev, ...parsed])));
                                  setPostBulkTagInput('');
                                }
                              }
                            }}
                            placeholder={isFa ? 'مثلاً: تخفیف_ویژه, مدرن, پرفروش' : 'e.g. modern, luxury, bestseller'}
                            className="flex-1 min-h-9 rounded-xl border border-[#dce4db] bg-white px-3 text-xs text-[#25332d]"
                          />
                          <button
                            type="button"
                            disabled={postBulkTagSaving || !postBulkTagInput.trim()}
                            onClick={() => {
                              const parsed = parseHashtagTokens(postBulkTagInput);
                              if (parsed.length > 0) {
                                setPostBulkTags((prev) => Array.from(new Set([...prev, ...parsed])));
                                setPostBulkTagInput('');
                              }
                            }}
                            className="px-3 min-h-9 rounded-xl border border-[#dce4db] bg-white hover:border-[#304b3d] text-xs font-bold text-[#304b3d] cursor-pointer disabled:opacity-40"
                          >
                            {isFa ? 'افزودن' : 'Add'}
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Suggested + Active Bulk Tags */}
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap gap-1.5">
                        {suggestedPostBulkTags.map((tag) => {
                          const tagVal = isFa ? tag.fa : tag.en;
                          const isSelected = postBulkTags.some((t) => t.toLowerCase() === tagVal.toLowerCase());
                          return (
                            <button
                              key={`${tag.en}-${tag.fa}`}
                              type="button"
                              disabled={postBulkTagSaving}
                              onClick={() => {
                                setPostBulkTags((prev) =>
                                  isSelected
                                    ? prev.filter((t) => t.toLowerCase() !== tagVal.toLowerCase())
                                    : [...prev, tagVal]
                                );
                              }}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                                isSelected
                                  ? 'bg-[#304b3d] text-white border-[#304b3d]'
                                  : 'bg-white text-[#4c5e56] border-[#dce4db] hover:border-[#304b3d]'
                              }`}
                            >
                              #{tagVal}
                            </button>
                          );
                        })}
                        {postBulkTags
                          .filter(
                            (custom) =>
                              !suggestedPostBulkTags.some(
                                (s) => (isFa ? s.fa : s.en).toLowerCase() === custom.toLowerCase()
                              )
                          )
                          .map((custom) => (
                            <button
                              key={custom}
                              type="button"
                              disabled={postBulkTagSaving}
                              onClick={() =>
                                setPostBulkTags((prev) => prev.filter((t) => t !== custom))
                              }
                              className="px-2.5 py-1 rounded-lg text-[11px] font-bold border bg-[#304b3d] text-white border-[#304b3d] flex items-center gap-1 cursor-pointer"
                            >
                              <span>#{custom}</span>
                              <X className="w-3 h-3" />
                            </button>
                          ))}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <span className="text-[11px] text-[#4c5e56] tabular-nums">
                        {postBulkTags.length > 0
                          ? isFa
                            ? `${postBulkTags.length} هشتگ انتخاب‌شده`
                            : `${postBulkTags.length} hashtag(s) queued`
                          : isFa
                          ? 'هشتگی انتخاب نشده است'
                          : 'No hashtags selected'}
                      </span>
                      <button
                        type="button"
                        disabled={postBulkTagSaving || selectedSellerProductObjects.length === 0}
                        onClick={handleApplyPostBulkTags}
                        className="min-h-9 px-4 py-1.5 rounded-xl bg-[#304b3d] hover:bg-[#24392e] text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-45 cursor-pointer tabular-nums"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>
                          {postBulkTagProgress
                            ? isFa
                              ? `در حال اعمال (${postBulkTagProgress.current} از ${postBulkTagProgress.total})...`
                              : `Applying (${postBulkTagProgress.current}/${postBulkTagProgress.total})...`
                            : isFa
                            ? `اعمال هشتگ روی ${selectedSellerProductObjects.length} محصول`
                            : `Apply to ${selectedSellerProductObjects.length} Product(s)`}
                        </span>
                      </button>
                    </div>
                  </div>
                )}

                <div className="space-y-2.5">
                  {visibleSellerProducts.length > 0 ? (
                    visibleSellerProducts.map((prod) => {
                      const stats = getProductStats(prod.id);
                      const stockStatus = getEffectiveStockStatus(prod);
                      const remainingDays = getRenewalRemainingDays(prod);
                      const renewableExpired = isRenewableExpired(prod);
                      const isEditingInlinePrice = inlinePriceEditId === prod.id;
                      const isRowSelected = selectedProductIds.includes(prod.id);
                      const cleanTags = (prod.tags || []).filter((t) => !t.startsWith('collection:'));
                      return (
                        <div
                          key={prod.id}
                          className={`p-3.5 rounded-xl border flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition-colors ${
                            isRowSelected
                              ? 'bg-[#edf5ef]/45 border-[#304b3d]'
                              : stockStatus === 'out_of_stock_permanent' || renewableExpired
                              ? 'bg-rose-50/35 border-rose-200'
                              : stockStatus === 'out_of_stock_renewable'
                              ? 'bg-amber-50/40 border-amber-200'
                              : 'bg-[#fbfbf9] border-[#dce4db] hover:border-[#91ad98]'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <input
                              type="checkbox"
                              checked={isRowSelected}
                              onChange={() => toggleProductSelection(prod.id)}
                              aria-label={isFa ? `انتخاب ${prod.titleFa}` : `Select ${prod.titleEn}`}
                              className="w-4 h-4 rounded border-[#91ad98] accent-[#304b3d] shrink-0 cursor-pointer"
                            />
                            <div className="w-12 h-12 rounded-xl overflow-hidden bg-[#f7f6f2] border border-[#dce4db] shrink-0 flex items-center justify-center">
                              {prod.imageUrl ? (
                                <img src={prod.imageUrl} alt="" className="w-full h-full object-cover" />
                              ) : (
                                <ImageIcon className="w-4 h-4 text-[#84958c]" />
                              )}
                            </div>
                            <div className="space-y-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-xs font-bold text-[#25332d]">
                                  {isFa ? prod.titleFa : prod.titleEn}
                                </span>
                                <span
                                  className={`text-[11px] font-bold ${
                                    prod.moderationStatus === 'rejected'
                                      ? 'text-rose-700'
                                      : prod.approved === false
                                      ? 'text-amber-700'
                                      : 'text-[#285e3c]'
                                  }`}
                                >
                                  ·{' '}
                                  {prod.moderationStatus === 'rejected'
                                    ? isFa
                                      ? 'رد شده (نیاز به اصلاح)'
                                      : 'Rejected (Needs Fix)'
                                    : prod.approved === false
                                    ? isFa
                                      ? 'در انتظار تایید'
                                      : 'Pending Approval'
                                    : isFa
                                    ? 'منتشرشده'
                                    : 'Published'}
                                </span>

                                {/* Stock Lifecycle Indicator */}
                                {stockStatus === 'in_stock' && (
                                  <span className="text-[11px] font-bold text-[#285e3c]">
                                    · {isFa ? 'موجود' : 'In Stock'}
                                  </span>
                                )}
                                {stockStatus === 'out_of_stock_renewable' && (
                                  <span
                                    className={`inline-flex items-center gap-1 text-[11px] font-bold tabular-nums ${
                                      renewableExpired ? 'text-rose-700' : 'text-amber-800'
                                    }`}
                                  >
                                    <Clock className="w-3 h-3" />
                                    <span>
                                      {renewableExpired
                                        ? isFa
                                          ? 'ناموجود قابل تمدید · مهلت ۳۰ روزه منقضی‌شده (مخفی از مشتری)'
                                          : 'Renewable OOS · Expired (Hidden)'
                                        : isFa
                                        ? `ناموجود قابل تمدید · ${remainingDays ?? 30} روز فرصت تمدید`
                                        : `Renewable OOS · ${remainingDays ?? 30}d left`}
                                    </span>
                                  </span>
                                )}
                                {stockStatus === 'out_of_stock_permanent' && (
                                  <span className="text-[11px] font-bold text-rose-700">
                                    · {isFa ? 'ناموجود دائمی (مخفی از مشتری)' : 'Permanent OOS (Hidden)'}
                                  </span>
                                )}
                              </div>
                              {prod.moderationStatus === 'rejected' && (
                                <div className="mt-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] text-rose-800 space-y-1.5">
                                  <div className="font-bold flex items-start gap-1.5">
                                    <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" />
                                    <span>
                                      {isFa ? 'دلیل رد توسط مدیریت:' : 'Admin Rejection Reason:'}{' '}
                                      <span className="font-normal text-rose-900">
                                        {prod.rejectionReason || (isFa ? 'مشخصات محصول نیازمند اصلاح است.' : 'Needs revision.')}
                                      </span>
                                    </span>
                                  </div>
                                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                                    <button
                                      type="button"
                                      onClick={() => setEditingProduct(prod)}
                                      className="px-2.5 py-1 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-[11px] font-bold cursor-pointer"
                                    >
                                      {isFa ? 'اصلاح و ارسال مجدد' : 'Edit & Resubmit'}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={resubmittingId === prod.id}
                                      onClick={async () => {
                                        setResubmittingId(prod.id);
                                        try {
                                          await resubmitProduct(prod.id);
                                          notifyFeedback(
                                            isFa
                                              ? `محصول «${prod.titleFa}» مجدداً برای بررسی مدیریت ارسال شد.`
                                              : `"${prod.titleEn}" re-submitted for review.`
                                          );
                                        } catch (err: any) {
                                          notifyFeedback(err?.message || 'Error resubmitting', true);
                                        } finally {
                                          setResubmittingId(null);
                                        }
                                      }}
                                      className="px-2.5 py-1 rounded-lg border border-rose-300 bg-white text-rose-700 hover:bg-rose-100 text-[11px] font-bold disabled:opacity-50 cursor-pointer"
                                    >
                                      {resubmittingId === prod.id
                                        ? isFa
                                          ? 'در حال ارسال...'
                                          : 'Submitting...'
                                        : isFa
                                        ? 'ارسال مجدد برای بررسی'
                                        : 'Resubmit for Review'}
                                    </button>
                                  </div>
                                </div>
                              )}
                              <div className="text-[11px] text-[#64756d] tabular-nums">
                                {(() => {
                                  const catDef = resolveCategoryDef(getEffectiveProductCategorySlug(prod, categories), categories);
                                  const colObj = prod.collectionId ? myCollections.find((c) => c.id === prod.collectionId) : undefined;
                                  return (
                                    <>
                                      {catDef ? (isFa ? catDef.nameFa : catDef.nameEn) : prod.category} · {prod.material}
                                      {colObj && ` · ${isFa ? colObj.nameFa : colObj.nameEn || colObj.nameFa}`}
                                    </>
                                  );
                                })()}
                              </div>
                              {cleanTags.length > 0 && (
                                <div className="flex flex-wrap gap-1 pt-0.5">
                                  {cleanTags.slice(0, 4).map((tag) => (
                                    <span
                                      key={tag}
                                      className="px-1.5 py-0.5 rounded bg-[#f7f6f2] border border-[#dce4db] text-[10px] font-bold text-[#4c5e56]"
                                    >
                                      #{tag}
                                    </span>
                                  ))}
                                  {cleanTags.length > 4 && (
                                    <span className="px-1.5 py-0.5 rounded bg-[#edf5ef] text-[10px] font-bold text-[#304b3d] tabular-nums">
                                      +{(cleanTags.length - 4).toLocaleString(isFa ? 'fa-IR' : 'en-US')}
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2.5 shrink-0 justify-end">
                            {/* Inline Quick Price Edit */}
                            {isEditingInlinePrice ? (
                              <div className="flex items-center gap-1.5 rounded-xl border border-[#304b3d] bg-white px-2 py-1">
                                <input
                                  type="text" inputMode="numeric"
                                  
                                  
                                  autoFocus
                                  value={formatPriceInput(inlinePriceDraft)}
                                  onChange={(e) => setInlinePriceDraft(priceDigits(e.target.value))}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      handleSaveInlinePrice(prod);
                                    } else if (e.key === 'Escape') {
                                      setInlinePriceEditId(null);
                                      setInlinePriceDraft('');
                                    }
                                  }}
                                  placeholder={isFa ? 'قیمت (تومان)' : 'Price'}
                                  className="w-28 bg-transparent text-xs font-bold text-[#25332d] focus:outline-none tabular-nums"
                                />
                                <button
                                  type="button"
                                  disabled={savingInlinePriceId === prod.id}
                                  onClick={() => handleSaveInlinePrice(prod)}
                                  title={isFa ? 'ذخیره فوری قیمت' : 'Save Price'}
                                  className="p-1.5 rounded-lg bg-[#304b3d] text-white hover:bg-[#24392e] disabled:opacity-50 cursor-pointer"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setInlinePriceEditId(null);
                                    setInlinePriceDraft('');
                                  }}
                                  title={isFa ? 'انصراف' : 'Cancel'}
                                  className="p-1.5 rounded-lg border border-[#dce4db] text-[#4c5e56] hover:bg-[#f7f6f2] cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleStartInlinePriceEdit(prod)}
                                title={isFa ? 'ویرایش سریع و لحظه‌ای قیمت' : 'Quick Inline Price Edit'}
                                className="min-h-9 px-3 py-1.5 rounded-xl border border-[#dce4db] bg-white hover:border-[#304b3d] text-xs font-bold text-[#25332d] flex items-center gap-1.5 cursor-pointer tabular-nums"
                              >
                                {(() => {
                                  const disc = resolveEffectiveDiscount(prod, myCollections);
                                  if (disc.hasDiscount && disc.originalPrice != null && disc.finalPrice != null) {
                                    return (
                                      <span className="flex items-center gap-1.5">
                                        <span className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-black">
                                          {isFa
                                            ? `${disc.discountPercent.toLocaleString('fa-IR')}٪`
                                            : `${disc.discountPercent}%`}
                                        </span>
                                        <span className="line-through text-[#8a998e] text-[11px]">
                                          {disc.originalPrice.toLocaleString(isFa ? 'fa-IR' : 'en-US')}
                                        </span>
                                        <span className="text-rose-700 font-black">
                                          {disc.finalPrice.toLocaleString(isFa ? 'fa-IR' : 'en-US')} {isFa ? 'تومان' : 'T'}
                                        </span>
                                      </span>
                                    );
                                  }
                                  return (
                                    <span>
                                      {prod.price != null
                                        ? `${prod.price.toLocaleString(isFa ? 'fa-IR' : 'en-US')} ${isFa ? 'تومان' : 'T'}`
                                        : isFa
                                        ? 'ثبت قیمت'
                                        : 'Set Price'}
                                    </span>
                                  );
                                })()}
                                <Edit className="w-3 h-3 text-[#526e5c]" />
                              </button>
                            )}

                            {/* Quick Stock Status Selector */}
                            <select
                              value={stockStatus}
                              disabled={stockSavingId === prod.id}
                              onChange={(e) => handleQuickStockChange(prod, e.target.value as ProductStockStatus)}
                              aria-label={isFa ? 'وضعیت موجودی محصول' : 'Product stock status'}
                              className="min-h-9 rounded-xl border border-[#dce4db] bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#25332d] cursor-pointer disabled:opacity-50"
                            >
                              <option value="in_stock">{isFa ? 'موجود' : 'In Stock'}</option>
                              <option value="out_of_stock_renewable">
                                {isFa ? 'ناموجود قابل تمدید (۳۰ روزه)' : 'Out of Stock (30d Renewable)'}
                              </option>
                              <option value="out_of_stock_permanent">
                                {isFa ? 'ناموجود غیرقابل تمدید (دائمی)' : 'Out of Stock (Permanent)'}
                              </option>
                            </select>

                            {stockStatus !== 'in_stock' && (
                              <button
                                type="button"
                                onClick={() => handleQuickStockChange(prod, 'in_stock')}
                                className="min-h-9 px-3 py-1.5 rounded-xl bg-[#304b3d] hover:bg-[#24392e] text-white text-[11px] font-bold cursor-pointer whitespace-nowrap"
                              >
                                {isFa ? 'موجود کردن + قیمت جدید' : 'Restock + New Price'}
                              </button>
                            )}

                            <div className="text-[11px] text-[#4c5e56] flex items-center gap-3 tabular-nums">
                              <span>
                                {isFa ? 'بازدید' : 'Views'}: <strong className="text-[#25332d]">{stats.clicks}</strong>
                              </span>
                              <span>
                                {isFa ? 'شبیه‌سازی' : 'AR'}: <strong className="text-[#304b3d]">{stats.sims}</strong>
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => (onOpenProduct ? onOpenProduct(prod) : onLaunch(prod.category, prod.id))}
                                title={isFa ? 'مشاهده صفحه محصول' : 'View Product Details'}
                                className="p-2 rounded-lg bg-[#f7f6f2] border border-[#dce4db] text-[#4c5e56] hover:text-[#304b3d] hover:border-[#304b3d] transition-colors cursor-pointer"
                              >
                                <Eye className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingProduct(prod)}
                                title={isFa ? 'ویرایش کامل محصول' : 'Edit Product'}
                                className="p-2 rounded-lg bg-[#f7f6f2] border border-[#dce4db] text-[#4c5e56] hover:text-[#304b3d] hover:border-[#304b3d] transition-colors cursor-pointer"
                              >
                                <Edit className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeletingSellerProduct(prod)}
                                title={isFa ? 'حذف محصول' : 'Delete Product'}
                                className="p-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 hover:bg-rose-100 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div className="py-12 text-center text-xs text-[#64756d] space-y-3">
                      <p>
                        {sellerSearch
                          ? isFa
                            ? 'محصولی با این جست‌وجو پیدا نشد.'
                            : 'No products match your search.'
                          : isFa
                          ? 'هنوز محصولی در غرفه شما ثبت نشده است.'
                          : 'No products uploaded yet.'}
                      </p>
                      {!sellerSearch && (
                        <button
                          type="button"
                          onClick={() => setCatalogSubTab('upload')}
                          className="min-h-10 px-4 py-2 rounded-xl bg-[#304b3d] text-white text-xs font-bold hover:bg-[#24392e] transition-colors cursor-pointer"
                        >
                          {isFa ? 'ثبت اولین محصول' : 'Add Your First Product'}
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {sellerPageCount > 1 && (
                  <div className="flex items-center justify-center gap-4 text-xs pt-2 tabular-nums">
                    <button
                      type="button"
                      disabled={currentSellerPage === 1}
                      onClick={() => setSellerPage(currentSellerPage - 1)}
                      className="min-h-9 rounded-lg border border-[#dce4db] bg-[#f7f6f2] px-4 font-bold disabled:opacity-40 cursor-pointer"
                    >
                      {isFa ? 'قبلی' : 'Previous'}
                    </button>
                    <span>
                      {currentSellerPage} / {sellerPageCount}
                    </span>
                    <button
                      type="button"
                      disabled={currentSellerPage === sellerPageCount}
                      onClick={() => setSellerPage(currentSellerPage + 1)}
                      className="min-h-9 rounded-lg border border-[#dce4db] bg-[#f7f6f2] px-4 font-bold disabled:opacity-40 cursor-pointer"
                    >
                      {isFa ? 'بعدی' : 'Next'}
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* SUB-TAB 1A-2: STORE COLLECTIONS MANAGEMENT */}
          {catalogSubTab === 'collections' && (
            <div className="max-w-4xl space-y-5">
              <div className="rounded-2xl border border-[#dce4db] bg-white p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#eceee9]">
                  <div>
                    <h3 className="text-sm font-black text-[#25332d] flex items-center gap-2">
                      <FolderKanban className="w-4 h-4 text-[#304b3d]" />
                      <span>{isFa ? 'مدیریت کالکشن‌های اختصاصی غرفه' : 'Storefront Collections Manager'}</span>
                    </h3>
                    <p className="text-xs text-[#64756d] mt-0.5">
                      {isFa
                        ? 'محصولات خود از دسته‌های مختلف (فرش، کاغذدیواری، پارکت و ...) را در کالکشن‌های موضوعی گروه‌بندی کنید.'
                        : 'Group products from different categories under curated storefront collections.'}
                    </p>
                  </div>
                  <div className="text-xs font-black text-[#304b3d] tabular-nums">
                    {myCollections.length} / {maxCollections} {isFa ? 'کالکشن' : 'collections'}
                  </div>
                </div>

                {/* Quota Progress Bar */}
                <div className="space-y-1.5">
                  <div className="w-full h-2 rounded-full bg-[#edf2eb] overflow-hidden">
                    <div
                      className="h-full bg-[#304b3d] transition-all"
                      style={{
                        width: `${Math.min(100, (myCollections.length / Math.max(1, maxCollections)) * 100)}%`,
                      }}
                    />
                  </div>
                  {myCollections.length >= maxCollections && (
                    <p className="text-[11px] font-bold text-amber-700">
                      {isFa
                        ? `شما به سقف مجاز ${maxCollections} کالکشن رسیده‌اید. برای افزایش سهمیه با مدیر کل تماس بگیرید.`
                        : `You have reached your ${maxCollections}-collection quota. Contact Admin to increase.`}
                    </p>
                  )}
                </div>

                {/* Create Collection Form */}
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!newColNameFa.trim()) return;
                    const pct = normalizeDiscountPercent(newColDiscountPct);
                    const startsAt = pct > 0 ? fromDateTimeLocalInput(newColDiscountStarts) : null;
                    const endsAt = pct > 0 ? fromDateTimeLocalInput(newColDiscountEnds) : null;
                    if (pct > 0 && startsAt != null && endsAt != null && endsAt < startsAt) {
                      notifyFeedback(
                        isFa ? 'تاریخ پایان تخفیف نباید قبل از تاریخ شروع باشد.' : 'End date cannot precede start date.',
                        true
                      );
                      return;
                    }
                    setCreatingCol(true);
                    try {
                      await createStoreCollection({
                        nameFa: newColNameFa.trim(),
                        nameEn: newColNameEn.trim() || undefined,
                        description: newColDesc.trim() || undefined,
                        discountPercent: pct > 0 ? pct : null,
                        discountStartsAt: startsAt,
                        discountEndsAt: endsAt,
                      });
                      setNewColNameFa('');
                      setNewColNameEn('');
                      setNewColDesc('');
                      setNewColDiscountPct('');
                      setNewColDiscountStarts('');
                      setNewColDiscountEnds('');
                      notifyFeedback(
                        isFa ? `کالکشن «${newColNameFa.trim()}» ساخته شد.` : `Collection "${newColNameFa.trim()}" created.`
                      );
                    } catch (err: any) {
                      notifyFeedback(err?.message || (isFa ? 'خطا در ساخت کالکشن' : 'Failed to create collection'), true);
                    } finally {
                      setCreatingCol(false);
                    }
                  }}
                  className="rounded-xl border border-[#dce4db] bg-[#f7f6f2] p-4 space-y-3"
                >
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <label className="space-y-1 block">
                      <span className="text-xs font-bold text-[#4c5e56]">
                        {isFa ? 'نام فارسی کالکشن *' : 'Collection Name (FA) *'}
                      </span>
                      <input
                        type="text"
                        required
                        maxLength={60}
                        disabled={myCollections.length >= maxCollections}
                        value={newColNameFa}
                        onChange={(e) => setNewColNameFa(e.target.value)}
                        placeholder={isFa ? 'مثال: کالکشن پاییزه ونتو' : 'Collection name'}
                        className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-white px-3 text-xs text-[#25332d] disabled:opacity-50"
                      />
                    </label>
                    <label className="space-y-1 block">
                      <span className="text-xs font-bold text-[#4c5e56]">
                        {isFa ? 'نام انگلیسی (اختیاری)' : 'English Name (optional)'}
                      </span>
                      <input
                        type="text"
                        dir="ltr"
                        maxLength={60}
                        disabled={myCollections.length >= maxCollections}
                        value={newColNameEn}
                        onChange={(e) => setNewColNameEn(e.target.value)}
                        placeholder="e.g. Veneto Autumn"
                        className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-white px-3 text-xs text-[#25332d] disabled:opacity-50"
                      />
                    </label>
                    <label className="space-y-1 block">
                      <span className="text-xs font-bold text-[#4c5e56]">
                        {isFa ? 'توضیح کوتاه (اختیاری)' : 'Short Description'}
                      </span>
                      <input
                        type="text"
                        maxLength={140}
                        disabled={myCollections.length >= maxCollections}
                        value={newColDesc}
                        onChange={(e) => setNewColDesc(e.target.value)}
                        placeholder={isFa ? 'توضیح درباره تم و کاربرد کالکشن...' : 'Theme or style summary...'}
                        className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-white px-3 text-xs text-[#25332d] disabled:opacity-50"
                      />
                    </label>
                  </div>

                  {/* Collection Timed Discount Inputs */}
                  <div className="rounded-xl border border-[#dce4db] bg-white p-3 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-black text-[#304b3d] flex items-center gap-1.5">
                        <Percent className="w-3.5 h-3.5" />
                        <span>{isFa ? 'تخفیف زمان‌دار کل کالکشن (اختیاری)' : 'Timed Collection Discount (Optional)'}</span>
                      </span>
                      <span className="text-[11px] text-[#64756d]">
                        {isFa
                          ? 'اگر روی کالکشن و محصول هر دو تخفیف ثبت شود، فقط آخرین تخفیف اعمال‌شده محاسبه می‌شود.'
                          : 'Last-applied wins if both collection and product discounts are active.'}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <label className="space-y-1 block">
                        <span className="text-[11px] font-bold text-[#4c5e56]">
                          {isFa ? 'درصد تخفیف (۰ تا ۹۹٪)' : 'Discount % (0–99)'}
                        </span>
                        <input
                          type="number"
                          min="0"
                          max="99"
                          step="1"
                          disabled={myCollections.length >= maxCollections}
                          value={newColDiscountPct}
                          onChange={(e) => setNewColDiscountPct(e.target.value)}
                          placeholder="0"
                          className="w-full min-h-9 rounded-lg border border-[#dce4db] bg-[#f7f6f2] px-3 text-xs font-bold text-[#25332d] tabular-nums disabled:opacity-50"
                        />
                      </label>
                      <label className="space-y-1 block">
                        <span className="text-[11px] font-bold text-[#4c5e56]">
                          {isFa ? 'شروع (اختیاری)' : 'Starts At (Optional)'}
                        </span>
                        <input
                          type="datetime-local"
                          dir="ltr"
                          disabled={myCollections.length >= maxCollections || normalizeDiscountPercent(newColDiscountPct) <= 0}
                          value={newColDiscountStarts}
                          onChange={(e) => setNewColDiscountStarts(e.target.value)}
                          className="w-full min-h-9 rounded-lg border border-[#dce4db] bg-[#f7f6f2] px-2.5 text-[11px] text-[#25332d] disabled:opacity-40"
                        />
                      </label>
                      <label className="space-y-1 block">
                        <span className="text-[11px] font-bold text-[#4c5e56]">
                          {isFa ? 'پایان (اختیاری)' : 'Ends At (Optional)'}
                        </span>
                        <input
                          type="datetime-local"
                          dir="ltr"
                          disabled={myCollections.length >= maxCollections || normalizeDiscountPercent(newColDiscountPct) <= 0}
                          value={newColDiscountEnds}
                          onChange={(e) => setNewColDiscountEnds(e.target.value)}
                          className="w-full min-h-9 rounded-lg border border-[#dce4db] bg-[#f7f6f2] px-2.5 text-[11px] text-[#25332d] disabled:opacity-40"
                        />
                      </label>
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={creatingCol || !newColNameFa.trim() || myCollections.length >= maxCollections}
                      className="min-h-10 px-4 py-2 rounded-xl bg-[#304b3d] hover:bg-[#24392e] text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>{creatingCol ? (isFa ? 'در حال ساخت...' : 'Creating...') : isFa ? 'ایجاد کالکشن جدید' : 'Create Collection'}</span>
                    </button>
                  </div>
                </form>

                {/* Collections List */}
                <div className="space-y-2.5">
                  {myCollections.length === 0 ? (
                    <div className="py-10 text-center text-xs text-[#64756d] border border-dashed border-[#dce4db] rounded-2xl">
                      {isFa
                        ? 'هنوز هیچ کالکشنی برای غرفه خود نساخته‌اید.'
                        : 'No collections created yet.'}
                    </div>
                  ) : (
                    myCollections.map((col) => {
                      const colProductsCount = sellerProducts.filter(
                        (p) =>
                          p.collectionId === col.id ||
                          (p.tags || []).some(
                            (t) => t === `collection:${col.nameFa}` || (col.nameEn && t === `collection:${col.nameEn}`)
                          )
                      ).length;
                      const isEditing = editingColId === col.id;
                      const colPct = normalizeDiscountPercent(col.discountPercent);
                      const colSchedule = getDiscountScheduleState(colPct, col.discountStartsAt, col.discountEndsAt);

                      return (
                        <div
                          key={col.id}
                          className="p-4 rounded-xl border border-[#dce4db] bg-[#fbfbf9] space-y-3"
                        >
                          {isEditing ? (
                            <div className="space-y-3">
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                <input
                                  type="text"
                                  value={editColNameFa}
                                  onChange={(e) => setEditColNameFa(e.target.value)}
                                  className="min-h-9 rounded-lg border border-[#dce4db] bg-white px-3 text-xs font-bold text-[#25332d]"
                                  placeholder={isFa ? 'نام فارسی' : 'Name FA'}
                                />
                                <input
                                  type="text"
                                  dir="ltr"
                                  value={editColNameEn}
                                  onChange={(e) => setEditColNameEn(e.target.value)}
                                  className="min-h-9 rounded-lg border border-[#dce4db] bg-white px-3 text-xs text-[#25332d]"
                                  placeholder="Name EN"
                                />
                                <input
                                  type="text"
                                  value={editColDesc}
                                  onChange={(e) => setEditColDesc(e.target.value)}
                                  className="min-h-9 rounded-lg border border-[#dce4db] bg-white px-3 text-xs text-[#25332d]"
                                  placeholder={isFa ? 'توضیحات' : 'Description'}
                                />
                              </div>

                              {/* Edit Collection Timed Discount */}
                              <div className="rounded-xl border border-[#dce4db] bg-white p-3 space-y-2">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="text-[11px] font-bold text-[#304b3d] flex items-center gap-1">
                                    <Percent className="w-3.5 h-3.5" />
                                    <span>{isFa ? 'درصد تخفیف و زمان‌بندی کالکشن' : 'Collection Discount & Schedule'}</span>
                                  </span>
                                  {(normalizeDiscountPercent(editColDiscountPct) > 0 || editColDiscountStarts || editColDiscountEnds) && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditColDiscountPct('');
                                        setEditColDiscountStarts('');
                                        setEditColDiscountEnds('');
                                      }}
                                      className="text-[11px] font-bold text-rose-700 hover:underline cursor-pointer"
                                    >
                                      {isFa ? 'حذف تخفیف کالکشن' : 'Clear Discount'}
                                    </button>
                                  )}
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                  <input
                                    type="number"
                                    min="0"
                                    max="99"
                                    step="1"
                                    value={editColDiscountPct}
                                    onChange={(e) => setEditColDiscountPct(e.target.value)}
                                    placeholder={isFa ? 'درصد تخفیف (۰-۹۹)' : 'Discount %'}
                                    className="min-h-9 rounded-lg border border-[#dce4db] bg-[#f7f6f2] px-3 text-xs font-bold text-[#25332d] tabular-nums"
                                  />
                                  <input
                                    type="datetime-local"
                                    dir="ltr"
                                    value={editColDiscountStarts}
                                    onChange={(e) => setEditColDiscountStarts(e.target.value)}
                                    disabled={normalizeDiscountPercent(editColDiscountPct) <= 0}
                                    className="min-h-9 rounded-lg border border-[#dce4db] bg-[#f7f6f2] px-2.5 text-[11px] text-[#25332d] disabled:opacity-40"
                                  />
                                  <input
                                    type="datetime-local"
                                    dir="ltr"
                                    value={editColDiscountEnds}
                                    onChange={(e) => setEditColDiscountEnds(e.target.value)}
                                    disabled={normalizeDiscountPercent(editColDiscountPct) <= 0}
                                    className="min-h-9 rounded-lg border border-[#dce4db] bg-[#f7f6f2] px-2.5 text-[11px] text-[#25332d] disabled:opacity-40"
                                  />
                                </div>
                              </div>

                              <div className="flex justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => setEditingColId(null)}
                                  className="px-3 py-1.5 rounded-lg border border-[#dce4db] bg-white text-xs font-bold text-[#4c5e56] cursor-pointer"
                                >
                                  {isFa ? 'انصراف' : 'Cancel'}
                                </button>
                                <button
                                  type="button"
                                  disabled={savingCol || !editColNameFa.trim()}
                                  onClick={async () => {
                                    const nextPct = normalizeDiscountPercent(editColDiscountPct);
                                    const nextStarts = nextPct > 0 ? fromDateTimeLocalInput(editColDiscountStarts) : null;
                                    const nextEnds = nextPct > 0 ? fromDateTimeLocalInput(editColDiscountEnds) : null;
                                    if (nextPct > 0 && nextStarts != null && nextEnds != null && nextEnds < nextStarts) {
                                      notifyFeedback(
                                        isFa ? 'تاریخ پایان تخفیف نباید قبل از تاریخ شروع باشد.' : 'End date cannot precede start date.',
                                        true
                                      );
                                      return;
                                    }
                                    const discChanged =
                                      nextPct !== colPct ||
                                      (nextStarts ?? null) !== (col.discountStartsAt ?? null) ||
                                      (nextEnds ?? null) !== (col.discountEndsAt ?? null);
                                    setSavingCol(true);
                                    try {
                                      await updateStoreCollection(col.id, {
                                        nameFa: editColNameFa.trim(),
                                        nameEn: editColNameEn.trim(),
                                        description: editColDesc.trim(),
                                        ...(discChanged
                                          ? nextPct > 0
                                            ? {
                                                discountPercent: nextPct,
                                                discountStartsAt: nextStarts,
                                                discountEndsAt: nextEnds,
                                                discountUpdatedAt: Date.now(),
                                              }
                                            : {
                                                discountPercent: null,
                                                discountStartsAt: null,
                                                discountEndsAt: null,
                                                discountUpdatedAt: null,
                                              }
                                          : {}),
                                      });
                                      setEditingColId(null);
                                      notifyFeedback(isFa ? 'کالکشن ویرایش شد.' : 'Collection updated.');
                                    } catch (err: any) {
                                      notifyFeedback(err?.message || 'Error updating collection', true);
                                    } finally {
                                      setSavingCol(false);
                                    }
                                  }}
                                  className="px-4 py-1.5 rounded-lg bg-[#304b3d] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                                >
                                  {isFa ? 'ذخیره' : 'Save'}
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                              <div className="space-y-0.5 min-w-0">
                                <div className="flex flex-wrap items-center gap-2 text-xs">
                                  <span className="font-black text-[#25332d]">{col.nameFa}</span>
                                  {col.nameEn && (
                                    <span className="text-[#64756d] font-mono text-[11px]" dir="ltr">
                                      ({col.nameEn})
                                    </span>
                                  )}
                                  <span className="text-[#304b3d] font-bold tabular-nums">
                                    · {colProductsCount} {isFa ? 'محصول' : 'items'}
                                  </span>
                                  {colPct > 0 && (
                                    <span
                                      className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-black tabular-nums ${
                                        colSchedule === 'active'
                                          ? 'bg-rose-600 text-white'
                                          : colSchedule === 'scheduled'
                                          ? 'bg-amber-100 text-amber-800'
                                          : 'bg-slate-200 text-slate-600'
                                      }`}
                                    >
                                      {isFa ? `${colPct.toLocaleString('fa-IR')}٪ تخفیف` : `${colPct}% OFF`}
                                      {colSchedule === 'scheduled' && (isFa ? ' · زمان‌بندی شده' : ' · Scheduled')}
                                      {colSchedule === 'expired' && (isFa ? ' · منقضی' : ' · Expired')}
                                    </span>
                                  )}
                                </div>
                                {col.description && (
                                  <p className="text-[11px] text-[#64756d] truncate">{col.description}</p>
                                )}
                                {colPct > 0 && (col.discountStartsAt || col.discountEndsAt) && (
                                  <p className="text-[10px] text-[#64756d] tabular-nums">
                                    {col.discountStartsAt && (
                                      <span>
                                        {isFa ? 'شروع' : 'Start'}: {new Date(col.discountStartsAt).toLocaleString(isFa ? 'fa-IR' : 'en-US')}
                                      </span>
                                    )}
                                    {col.discountStartsAt && col.discountEndsAt && ' · '}
                                    {col.discountEndsAt && (
                                      <span>
                                        {isFa ? 'پایان' : 'End'}: {new Date(col.discountEndsAt).toLocaleString(isFa ? 'fa-IR' : 'en-US')}
                                      </span>
                                    )}
                                  </p>
                                )}
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingColId(col.id);
                                    setEditColNameFa(col.nameFa);
                                    setEditColNameEn(col.nameEn || '');
                                    setEditColDesc(col.description || '');
                                    setEditColDiscountPct(col.discountPercent && col.discountPercent > 0 ? String(col.discountPercent) : '');
                                    setEditColDiscountStarts(toDateTimeLocalInput(col.discountStartsAt));
                                    setEditColDiscountEnds(toDateTimeLocalInput(col.discountEndsAt));
                                  }}
                                  className="p-2 rounded-lg border border-[#dce4db] bg-white text-[#4c5e56] hover:text-[#304b3d] cursor-pointer"
                                  title={isFa ? 'ویرایش کالکشن و تخفیف' : 'Edit Collection & Discount'}
                                >
                                  <Edit className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const ok = await requestAppConfirm({
                                      title: isFa ? 'حذف کالکشن' : 'Delete Collection',
                                      message: isFa
                                        ? `کالکشن «${col.nameFa}» حذف شود؟ (محصولات داخل آن حذف نمی‌شوند و فقط از این کالکشن جدا می‌شوند)`
                                        : `Delete collection "${col.nameFa}"? Products remain in your catalog.`,
                                      confirmLabel: isFa ? 'حذف کالکشن' : 'Delete',
                                      cancelLabel: isFa ? 'انصراف' : 'Cancel',
                                      isDanger: true,
                                      isFa,
                                    });
                                    if (!ok) return;
                                    try {
                                      await deleteStoreCollection(col.id);
                                      notifyFeedback(isFa ? 'کالکشن حذف شد.' : 'Collection deleted.');
                                    } catch (err: any) {
                                      notifyFeedback(err?.message || 'Failed to delete collection', true);
                                    }
                                  }}
                                  className="p-2 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 cursor-pointer"
                                  title={isFa ? 'حذف کالکشن' : 'Delete Collection'}
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          )}

          {/* SUB-TAB 1B: SINGLE / BULK UPLOAD */}
          {catalogSubTab === 'upload' && (
            <div className="max-w-4xl rounded-2xl border border-[#dce4db] bg-white p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#eceee9]">
                <div className="flex items-center gap-2">
                  <Upload className="w-5 h-5 text-[#304b3d]" />
                  <h3 className="text-sm font-black text-[#25332d]">
                    {isFa ? 'ثبت محصول جدید در غرفه' : 'Register New Store Product'}
                  </h3>
                </div>

                <div className="flex items-center bg-[#f7f6f2] p-1 rounded-xl border border-[#dce4db]">
                  <button
                    type="button"
                    onClick={() => {
                      setUploadMode('single');
                      clearBulkRows();
                    }}
                    className={`min-h-8 px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      uploadMode === 'single' ? 'bg-[#304b3d] text-white' : 'text-[#4c5e56] hover:text-[#25332d]'
                    }`}
                  >
                    {isFa ? 'ثبت تکی' : 'Single'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setUploadMode('bulk')}
                    className={`min-h-8 px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      uploadMode === 'bulk' ? 'bg-[#304b3d] text-white' : 'text-[#4c5e56] hover:text-[#25332d]'
                    }`}
                  >
                    {isFa ? 'ثبت گروهی (تا ۱۰ تصویر)' : 'Bulk (Up to 10)'}
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3.5 py-2.5 text-xs">
                <span className="text-[#4c5e56] tabular-nums">
                  {isFa
                    ? `سقف بهینه‌سازی خودکار تصویر غرفه: ${maxImageSizeMb} مگابایت (تصاویر بزرگ‌تر به‌صورت خودکار فشرده می‌شوند)`
                    : `Auto-compression target: ${maxImageSizeMb} MB (larger images are compressed automatically)`}
                </span>
                <span className="font-bold text-[#304b3d] tabular-nums">
                  {isFa
                    ? `ظرفیت باقی‌مانده: ${remainingSlots} از ${uploadLimit}`
                    : `Remaining quota: ${remainingSlots} / ${uploadLimit}`}
                </span>
              </div>

              {uploadMode === 'single' && (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-[#4c5e56]">
                          {isFa ? 'کالکشن غرفه (اختیاری)' : 'Collection (optional)'}
                        </span>
                        <button
                          type="button"
                          onClick={() => setCatalogSubTab('collections')}
                          className="text-[11px] font-bold text-[#304b3d] hover:underline cursor-pointer"
                        >
                          {isFa ? '+ مدیریت کالکشن‌ها' : '+ Manage'}
                        </button>
                      </div>
                      <select
                        value={collectionId}
                        onChange={(event) => setCollectionId(event.target.value)}
                        className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 py-2 text-xs font-bold text-[#25332d] focus:outline-none focus:border-[#304b3d]"
                      >
                        <option value="">{isFa ? 'بدون کالکشن' : 'No Collection'}</option>
                        {myCollections.map((col) => (
                          <option key={col.id} value={col.id}>
                            {isFa ? col.nameFa : col.nameEn || col.nameFa}
                          </option>
                        ))}
                      </select>
                    </div>
                    {(() => {
                      const singleCatRules = resolveProductOrderingRules(
                        { categorySlug: category, category: resolveBaseType(category, categories) as ProductType },
                        categories
                      );
                      return (
                        <label className="block space-y-1">
                          <span className="text-xs font-bold text-[#4c5e56]">
                            {singleCatRules.priceInquiryOnly
                              ? isFa
                                ? 'قیمت مرجع (اختیاری — دسته استعلامی)'
                                : 'Reference Price (Optional)'
                              : isFa
                              ? 'قیمت (تومان، الزامی)'
                              : 'Price (Tomans, required)'}
                          </span>
                          <input
                            type="text" inputMode="numeric"
                            required={!singleCatRules.priceInquiryOnly}
                            value={formatPriceInput(price)}
                            onChange={(event) => setPrice(priceDigits(event.target.value))}
                            placeholder={singleCatRules.priceInquiryOnly ? (isFa ? 'اختیاری' : 'Optional') : undefined}
                            className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 py-2 text-xs text-[#25332d] tabular-nums focus:outline-none focus:border-[#304b3d]"
                          />
                        </label>
                      );
                    })()}
                    <label className="block space-y-1">
                      <span className="text-xs font-bold text-[#4c5e56]">
                        {isFa ? 'دسته‌بندی محصول' : 'Product Category'}
                      </span>
                      <select
                        value={category}
                        onChange={(e) => setCategory(e.target.value as ProductType)}
                        className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 py-2 text-xs font-bold text-[#25332d] focus:outline-none focus:border-[#304b3d]"
                      >
                        {allowedCategoryDefs.map((catDef) => (
                          <option key={catDef.slug} value={catDef.slug}>
                            {isFa ? catDef.nameFa : catDef.nameEn}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <div className="flex justify-between items-center">
                        <label className="text-xs font-bold text-[#4c5e56]">
                          {isFa ? 'نام محصول (فارسی) *' : 'Product Title (Persian) *'}
                        </label>
                        <button
                          type="button"
                          onClick={() => handleTranslateField(titleFa, 'en', setTitleEn)}
                          disabled={isTranslating || !titleFa}
                          className="text-[11px] font-bold text-[#304b3d] hover:underline disabled:opacity-40 cursor-pointer"
                        >
                          {isTranslating ? (isFa ? 'در حال ترجمه...' : 'Translating...') : isFa ? 'ترجمه به انگلیسی' : 'Translate to EN'}
                        </button>
                      </div>
                      <input
                        type="text"
                        value={titleFa}
                        onChange={(e) => setTitleFa(e.target.value)}
                        onBlur={() => {
                          if (titleFa && !titleEn) handleTranslateField(titleFa, 'en', setTitleEn);
                        }}
                        placeholder={isFa ? 'مثال: فرش کلاسیک طرح شاه عباسی' : 'e.g. Classic Carpet'}
                        required
                        className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 py-2 text-xs text-[#25332d]"
                      />
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between items-center">
                        <label className="text-xs font-bold text-[#4c5e56]">
                          {isFa ? 'نام محصول (انگلیسی با حروف لاتین) *' : 'Product Title (Latin) *'}
                        </label>
                        <button
                          type="button"
                          onClick={() => handleTranslateField(titleEn, 'fa', setTitleFa)}
                          disabled={isTranslating || !titleEn}
                          className="text-[11px] font-bold text-[#304b3d] hover:underline disabled:opacity-40 cursor-pointer"
                        >
                          {isTranslating ? '...' : isFa ? 'ترجمه به فارسی' : 'Translate to FA'}
                        </button>
                      </div>
                      <input
                        type="text"
                        dir="ltr"
                        value={titleEn}
                        onChange={(e) => setTitleEn(e.target.value)}
                        onBlur={() => {
                          if (titleEn && !titleFa) handleTranslateField(titleEn, 'fa', setTitleFa);
                        }}
                        placeholder="e.g. Classic Shah Abbasi Rug"
                        required
                        className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 py-2 text-xs text-[#25332d]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-[#4c5e56] block">
                        {isFa ? 'توضیحات (فارسی - اختیاری)' : 'Description (Persian)'}
                      </label>
                      <textarea
                        value={descFa}
                        onChange={(e) => setDescFa(e.target.value)}
                        onBlur={() => {
                          if (descFa && !descEn) handleTranslateField(descFa, 'en', setDescEn);
                        }}
                        rows={2}
                        className="w-full rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 py-2 text-xs text-[#25332d] resize-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-[#4c5e56] block">
                        {isFa ? 'توضیحات انگلیسی (اختیاری)' : 'Description (English)'}
                      </label>
                      <textarea
                        dir="ltr"
                        value={descEn}
                        onChange={(e) => setDescEn(e.target.value)}
                        onBlur={() => {
                          if (descEn && !descFa) handleTranslateField(descEn, 'fa', setDescFa);
                        }}
                        rows={2}
                        className="w-full rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 py-2 text-xs text-[#25332d] resize-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-[#4c5e56]">{isFa ? 'جنس / متریال' : 'Material'}</label>
                      <select
                        value={material}
                        onChange={(e) => setMaterial(e.target.value)}
                        className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 py-2 text-xs font-bold text-[#25332d]"
                      >
                        {getMaterialsForCategory(category, categories).map((m) => (
                          <option key={m.value} value={m.value}>
                            {isFa ? m.labelFa : m.labelEn}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-[#4c5e56]">{isFa ? 'رنگ زمینه' : 'Color'}</label>
                      <div className="flex items-center gap-2 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-2.5 min-h-10">
                        <input
                          type="color"
                          value={color}
                          onChange={(e) => setColor(e.target.value)}
                          className="w-7 h-6 rounded cursor-pointer bg-transparent border-0"
                        />
                        <span className="text-[11px] font-mono text-[#4c5e56] uppercase">{color}</span>
                      </div>
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-[#4c5e56]">{isFa ? 'عرض (سانتی‌متر)' : 'Width (cm)'}</label>
                      <input
                        type="number"
                        min="1"
                        value={width}
                        onChange={(e) => handleSingleWidthChange(e.target.value)}
                        required
                        className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 py-2 text-xs font-bold text-[#25332d] tabular-nums"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-[#4c5e56]">{isFa ? 'طول/ارتفاع (سانتی‌متر)' : 'Height (cm)'}</label>
                      <input
                        type="number"
                        min="1"
                        value={height}
                        onChange={(e) => handleSingleHeightChange(e.target.value)}
                        required
                        className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 py-2 text-xs font-bold text-[#25332d] tabular-nums"
                      />
                    </div>
                  </div>

                  {(() => {
                    const singleCatRules = resolveProductOrderingRules(
                      { categorySlug: category, category: resolveBaseType(category, categories) as ProductType },
                      categories
                    );
                    return (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-xl border border-[#dce4db] bg-[#f7f6f2] p-3">
                        <label className="space-y-1 block">
                          <span className="text-[11px] font-bold text-[#4c5e56]">
                            {isFa ? `واحد اختصاصی کالا (پیش‌فرض: ${singleCatRules.unitLabelFa})` : 'Unit Override (FA)'}
                          </span>
                          <input
                            type="text"
                            value={singleUnitLabelFa}
                            onChange={(e) => setSingleUnitLabelFa(e.target.value)}
                            placeholder={singleCatRules.unitLabelFa}
                            className="w-full min-h-9 rounded-lg border border-[#dce4db] bg-white px-3 text-xs text-[#25332d]"
                          />
                        </label>
                        <label className="space-y-1 block">
                          <span className="text-[11px] font-bold text-[#4c5e56]">
                            {isFa ? `واحد انگلیسی (پیش‌فرض: ${singleCatRules.unitLabelEn})` : 'Unit Override (EN)'}
                          </span>
                          <input
                            type="text"
                            dir="ltr"
                            value={singleUnitLabelEn}
                            onChange={(e) => setSingleUnitLabelEn(e.target.value)}
                            placeholder={singleCatRules.unitLabelEn}
                            className="w-full min-h-9 rounded-lg border border-[#dce4db] bg-white px-3 text-xs text-[#25332d]"
                          />
                        </label>
                        <label className="space-y-1 block">
                          <span className="text-[11px] font-bold text-[#4c5e56]">
                            {isFa
                              ? `سقف خرید در سبد (پیش‌فرض: ${singleCatRules.maxOrderQty ?? 'نامحدود'})`
                              : 'Max Order Qty Override'}
                          </span>
                          <input
                            type="number"
                            min="1"
                            max="1000"
                            value={singleMaxOrderQty}
                            onChange={(e) => setSingleMaxOrderQty(e.target.value)}
                            placeholder={singleCatRules.maxOrderQty != null ? String(singleCatRules.maxOrderQty) : (isFa ? 'نامحدود' : 'Unlimited')}
                            className="w-full min-h-9 rounded-lg border border-[#dce4db] bg-white px-3 text-xs text-[#25332d] tabular-nums"
                          />
                        </label>
                      </div>
                    );
                  })()}

                  {(categories.find((c) => c.slug === category)?.hasSizeVariants || singleSizeVariants.length > 0) && (
                    <div className="rounded-xl border border-[#bdd1c3] bg-[#edf5ef]/60 p-3.5 space-y-3">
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
                            setSingleSizeVariants((prev) => [
                              ...prev,
                              {
                                id: `var-${Date.now()}-${prev.length}`,
                                label: '',
                                widthCm: Number(width) || 200,
                                heightCm: Number(height) || 300,
                                price: Number(price) || 0,
                              },
                            ])
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-[#304b3d] hover:bg-[#24392e] text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{isFa ? 'افزودن سایز و قیمت جدید' : 'Add Size Variant'}</span>
                        </button>
                      </div>

                      {singleSizeVariants.length === 0 ? (
                        <p className="text-[11px] text-[#4c5e56]">
                          {isFa
                            ? 'این دسته‌بندی از چند سایز و قیمت پشتیبانی می‌کند؛ می‌توانید سایزهای مختلف (مثلاً ۶ متری، ۹ متری، ۱۲ متری) و قیمت هر سایز را اضافه کنید.'
                            : 'This category supports multiple size/price variants. Click above to add rows.'}
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {singleSizeVariants.map((variant, idx) => (
                            <div
                              key={variant.id}
                              className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end rounded-xl border border-[#dce4db] bg-white p-2.5"
                            >
                              <label className="sm:col-span-4 space-y-1 block">
                                <span className="text-[10px] font-bold text-[#4c5e56]">
                                  {isFa ? 'نام سایز (مثلاً ۶ متری)' : 'Size Label'}
                                </span>
                                <input
                                  type="text"
                                  value={variant.label}
                                  onChange={(e) =>
                                    setSingleSizeVariants((prev) =>
                                      prev.map((row, i) => (i === idx ? { ...row, label: e.target.value } : row))
                                    )
                                  }
                                  placeholder={isFa ? 'مثلاً ۶ متری (۲×۳)' : 'e.g. 2x3m'}
                                  className="w-full min-h-8 rounded-lg border border-[#dce4db] bg-[#f7f6f2] px-2.5 text-xs text-[#25332d]"
                                />
                              </label>
                              <label className="sm:col-span-2 space-y-1 block">
                                <span className="text-[10px] font-bold text-[#4c5e56]">
                                  {isFa ? 'عرض (cm)' : 'W (cm)'}
                                </span>
                                <input
                                  type="number"
                                  min="1"
                                  value={variant.widthCm || ''}
                                  onChange={(e) =>
                                    setSingleSizeVariants((prev) =>
                                      prev.map((row, i) =>
                                        i === idx ? { ...row, widthCm: Number(e.target.value) || 0 } : row
                                      )
                                    )
                                  }
                                  className="w-full min-h-8 rounded-lg border border-[#dce4db] bg-[#f7f6f2] px-2 text-xs text-[#25332d] tabular-nums"
                                />
                              </label>
                              <label className="sm:col-span-2 space-y-1 block">
                                <span className="text-[10px] font-bold text-[#4c5e56]">
                                  {isFa ? 'طول (cm)' : 'H (cm)'}
                                </span>
                                <input
                                  type="number"
                                  min="1"
                                  value={variant.heightCm || ''}
                                  onChange={(e) =>
                                    setSingleSizeVariants((prev) =>
                                      prev.map((row, i) =>
                                        i === idx ? { ...row, heightCm: Number(e.target.value) || 0 } : row
                                      )
                                    )
                                  }
                                  className="w-full min-h-8 rounded-lg border border-[#dce4db] bg-[#f7f6f2] px-2 text-xs text-[#25332d] tabular-nums"
                                />
                              </label>
                              <label className="sm:col-span-3 space-y-1 block">
                                <span className="text-[10px] font-bold text-[#4c5e56]">
                                  {isFa ? 'قیمت (تومان)' : 'Price'}
                                </span>
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  value={formatPriceInput(variant.price ? String(variant.price) : '')}
                                  onChange={(e) => {
                                    const digits = priceDigits(e.target.value);
                                    setSingleSizeVariants((prev) =>
                                      prev.map((row, i) =>
                                        i === idx ? { ...row, price: digits ? Number(digits) : 0 } : row
                                      )
                                    );
                                  }}
                                  className="w-full min-h-8 rounded-lg border border-[#dce4db] bg-[#f7f6f2] px-2.5 text-xs text-[#25332d] tabular-nums"
                                />
                              </label>
                              <div className="sm:col-span-1 flex justify-end">
                                <button
                                  type="button"
                                  onClick={() => setSingleSizeVariants((prev) => prev.filter((_, i) => i !== idx))}
                                  title={isFa ? 'حذف سایز' : 'Remove size'}
                                  className="p-2 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-[#4c5e56]">
                      {isFa ? 'تصویر محصول' : 'Design Image'}
                    </label>
                    <div
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={handleDrop}
                      onClick={() => fileInputRef.current?.click()}
                      className="border-2 border-dashed border-[#bdd1c3] hover:border-[#304b3d] rounded-2xl p-5 text-center cursor-pointer bg-[#f7f6f2] transition-colors space-y-2 relative"
                    >
                      {uploadedImage ? (
                        <div className="space-y-2">
                          <div className="relative aspect-video max-h-56 mx-auto rounded-xl overflow-hidden border border-[#dce4db]">
                            <img src={uploadedImage} alt="Preview" className="w-full h-full object-cover" />
                            <div className="absolute inset-0 bg-black/35 flex items-center justify-center text-xs font-bold text-white opacity-0 hover:opacity-100 transition-opacity">
                              {isFa ? 'تغییر تصویر' : 'Change Image'}
                            </div>
                          </div>
                          {selectedFile && (
                            <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] text-[#4c5e56] tabular-nums">
                              <span>{selectedFile.name}</span>
                              <span>·</span>
                              <span>{formatFileSize(selectedFile.size)}</span>
                              {selectedFile.size > maxImageSizeBytes && (
                                <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 font-bold">
                                  {isFa
                                    ? `بزرگ‌تر از ${maxImageSizeMb}MB (فشرده‌سازی خودکار هنگام ثبت)`
                                    : `Exceeds ${maxImageSizeMb}MB (auto-compressed on submit)`}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      ) : (
                        <>
                          <Upload className="w-7 h-7 text-[#526e5c] mx-auto" />
                          <p className="text-xs text-[#4c5e56]">
                            {isFa ? 'تصویر محصول را بکشید یا برای انتخاب کلیک کنید.' : 'Drag & drop or click to choose image.'}
                          </p>
                        </>
                      )}
                      <input
                        type="file"
                        ref={fileInputRef}
                        onChange={handleFileUpload}
                        accept="image/*"
                        className="hidden"
                      />
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl bg-[#f7f6f2] border border-[#dce4db] space-y-2">
                    <span className="text-xs font-bold text-[#25332d] block">
                      {isFa ? 'انتخاب برچسب‌های متریال و سبک:' : 'Select style hashtags:'}
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {singlePredefinedTags.map((tag, idx) => {
                        const tagVal = resolveHashtagLabel(tag);
                        if (!tagVal) return null;
                        const isSelected = selectedTags.includes(tagVal);
                        return (
                          <button
                            key={`${tag.en}-${tag.fa}-${idx}`}
                            type="button"
                            onClick={() => {
                              setSelectedTags((prev) =>
                                isSelected ? prev.filter((t) => t !== tagVal) : [...prev, tagVal]
                              );
                            }}
                            className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                              isSelected
                                ? 'bg-[#304b3d] text-white border-[#304b3d]'
                                : 'bg-white text-[#4c5e56] border-[#dce4db] hover:text-[#25332d]'
                            }`}
                          >
                            #{tagVal}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting || (!selectedFile && !imageUrl) || remainingSlots <= 0}
                    className="w-full min-h-11 rounded-xl bg-[#304b3d] hover:bg-[#24392e] text-white font-bold text-xs transition-colors flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer tabular-nums"
                  >
                    {submitting ? (
                      <span>
                        {isFa
                          ? `در حال بهینه‌سازی و ثبت...${singleUploadProgress != null ? ` (${singleUploadProgress.toLocaleString('fa-IR')}٪)` : ''}`
                          : `Uploading & Submitting...${singleUploadProgress != null ? ` (${singleUploadProgress}%)` : ''}`}
                      </span>
                    ) : (
                      <>
                        <Plus className="w-4 h-4" />
                        <span>{isFa ? 'ثبت محصول و ارسال برای تایید' : 'Submit Product'}</span>
                      </>
                    )}
                  </button>
                </form>
              )}

              {uploadMode === 'bulk' && (
                <div className="space-y-4">
                  {/* Quota status notice before/during bulk upload */}
                  {remainingSlots <= 0 ? (
                    <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800 space-y-1">
                      <div className="font-black flex items-center gap-1.5">
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        <span>
                          {isFa
                            ? `سهمیه ثبت محصول غرفه شما (${uploadLimit} کالا) تکمیل شده است.`
                            : `Your upload quota (${uploadLimit} products) is full.`}
                        </span>
                      </div>
                      <p>
                        {isFa
                          ? 'برای افزودن محصولات جدید، از بخش پشتیبانی/مدیریت درخواست افزایش سقف آپلود بدهید.'
                          : 'Please contact Admin to request an upload limit upgrade.'}
                      </p>
                    </div>
                  ) : remainingSlots < 10 ? (
                    <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                      <div className="space-y-0.5 tabular-nums">
                        <div className="font-bold">
                          {isFa
                            ? `از سقف ${uploadLimit} محصول شما، تاکنون ${sellerProducts.length} کالا ثبت شده و تنها ${remainingSlots} ظرفیت باقی مانده است.`
                            : `${sellerProducts.length} of ${uploadLimit} products used; ${remainingSlots} slot(s) remaining.`}
                        </div>
                        <div className="text-[11px] text-amber-800">
                          {isFa
                            ? `در این ثبت گروهی حداکثر ${maxBulkAllowed} تصویر قابل انتخاب است. برای ظرفیت بیشتر از ادمین درخواست افزایش سقف دهید.`
                            : `Up to ${maxBulkAllowed} images can be added in this batch. Contact Admin to request a higher limit.`}
                        </div>
                      </div>
                    </div>
                  ) : null}

                  {/* Shared top controls: Category & Collection */}
                  <div className="rounded-2xl border border-[#dce4db] bg-[#f7f6f2] p-4 space-y-3">
                    <div className="text-xs font-black text-[#25332d]">
                      {isFa ? 'تنظیمات مشترک لیست گروهی' : 'Shared Bulk Settings'}
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <label className="block space-y-1">
                        <span className="text-xs font-bold text-[#4c5e56]">
                          {isFa ? 'دسته‌بندی مشترک همه ردیف‌ها *' : 'Shared Category *'}
                        </span>
                        <select
                          value={bulkSharedCategory}
                          onChange={(e) => handleBulkSharedCategoryChange(e.target.value as ProductType)}
                          disabled={submitting}
                          className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-white px-3 py-2 text-xs font-bold text-[#25332d] focus:outline-none focus:border-[#304b3d]"
                        >
                          {allowedCategoryDefs.map((catDef) => (
                            <option key={catDef.slug} value={catDef.slug}>
                              {isFa ? catDef.nameFa : catDef.nameEn}
                            </option>
                          ))}
                        </select>
                      </label>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-[#4c5e56]">
                            {isFa ? 'کالکشن مشترک غرفه (اختیاری)' : 'Shared Store Collection (optional)'}
                          </span>
                          <button
                            type="button"
                            onClick={() => setCatalogSubTab('collections')}
                            className="text-[11px] font-bold text-[#304b3d] hover:underline cursor-pointer"
                          >
                            {isFa ? '+ مدیریت کالکشن‌ها' : '+ Manage'}
                          </button>
                        </div>
                        <select
                          value={bulkSharedCollectionId}
                          onChange={(e) => setBulkSharedCollectionId(e.target.value)}
                          disabled={submitting}
                          className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-white px-3 py-2 text-xs font-bold text-[#25332d] focus:outline-none focus:border-[#304b3d]"
                        >
                          <option value="">{isFa ? 'بدون کالکشن' : 'No Collection'}</option>
                          {myCollections.map((col) => (
                            <option key={col.id} value={col.id}>
                              {isFa ? col.nameFa : col.nameEn || col.nameFa}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* Bulk vs Individual Hashtagging Question & Controls */}
                    <div className="rounded-xl border border-[#dce4db] bg-white p-3.5 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="space-y-0.5">
                          <div className="text-xs font-black text-[#25332d] flex items-center gap-1.5">
                            <Hash className="w-3.5 h-3.5 text-[#304b3d]" />
                            <span>
                              {isFa
                                ? 'روش هشتگ‌گذاری این لیست چگونه باشد؟'
                                : 'How should hashtags be applied to this batch?'}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#64756d]">
                            {isFa
                              ? 'می‌توانید برای کل لیست ۱۰تایی یک مجموعه هشتگ یکسان ثبت کنید یا برای هر محصول به صورت تکی و فردی هشتگ بزنید.'
                              : 'Apply the same hashtags across all rows, or customize hashtags individually per product.'}
                          </p>
                        </div>

                        <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#f7f6f2] border border-[#dce4db] p-1 shrink-0">
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => handleBulkHashtagModeChange('shared')}
                            className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                              bulkHashtagMode === 'shared'
                                ? 'bg-[#304b3d] text-white'
                                : 'text-[#4c5e56] hover:text-[#25332d]'
                            }`}
                          >
                            {isFa ? 'همه یکسان (مشترک)' : 'Same for All'}
                          </button>
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => handleBulkHashtagModeChange('individual')}
                            className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                              bulkHashtagMode === 'individual'
                                ? 'bg-[#304b3d] text-white'
                                : 'text-[#4c5e56] hover:text-[#25332d]'
                            }`}
                          >
                            {isFa ? 'تکی و فردی (هر ردیف جدا)' : 'Individual per Row'}
                          </button>
                        </div>
                      </div>

                      {bulkHashtagMode === 'shared' ? (
                        <div className="space-y-2.5 pt-1 border-t border-[#eceee9]">
                          <div className="flex flex-wrap gap-1.5">
                            {bulkSuggestedTags.map((tag, idx) => {
                              const tagVal = resolveHashtagLabel(tag);
                              if (!tagVal) return null;
                              const isSelected = bulkSharedTags.some(
                                (t) => t.toLowerCase() === tagVal.toLowerCase()
                              );
                              return (
                                <button
                                  key={`${tag.en}-${tag.fa}-${idx}`}
                                  type="button"
                                  disabled={submitting}
                                  onClick={() =>
                                    handleBulkSharedTagsUpdate((prev) =>
                                      isSelected
                                        ? prev.filter((t) => t.toLowerCase() !== tagVal.toLowerCase())
                                        : [...prev, tagVal]
                                    )
                                  }
                                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                                    isSelected
                                      ? 'bg-[#304b3d] text-white border-[#304b3d]'
                                      : 'bg-[#f7f6f2] text-[#4c5e56] border-[#dce4db] hover:border-[#304b3d]'
                                  }`}
                                >
                                  #{tagVal}
                                </button>
                              );
                            })}
                            {bulkSharedTags
                              .filter(
                                (custom) =>
                                  !bulkSuggestedTags.some(
                                    (s) => resolveHashtagLabel(s).toLowerCase() === custom.toLowerCase()
                                  )
                              )
                              .map((custom) => (
                                <button
                                  key={custom}
                                  type="button"
                                  disabled={submitting}
                                  onClick={() =>
                                    handleBulkSharedTagsUpdate((prev) => prev.filter((t) => t !== custom))
                                  }
                                  className="px-2.5 py-1 rounded-lg text-[11px] font-bold border bg-[#304b3d] text-white border-[#304b3d] flex items-center gap-1 cursor-pointer"
                                >
                                  <span>#{custom}</span>
                                  <X className="w-3 h-3" />
                                </button>
                              ))}
                          </div>

                          <div className="flex flex-wrap gap-2">
                            <input
                              type="text"
                              value={bulkSharedTagInput}
                              disabled={submitting}
                              onChange={(e) => setBulkSharedTagInput(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  const parsed = parseHashtagTokens(bulkSharedTagInput);
                                  if (parsed.length > 0) {
                                    handleBulkSharedTagsUpdate((prev) => Array.from(new Set([...prev, ...parsed])));
                                    setBulkSharedTagInput('');
                                  }
                                }
                              }}
                              placeholder={
                                isFa ? 'افزودن هشتگ دلخواه برای کل لیست (با ویرگول)...' : 'Add custom shared hashtag...'
                              }
                              className="flex-1 min-w-52 min-h-9 rounded-lg border border-[#dce4db] bg-[#f7f6f2] px-3 text-xs text-[#25332d]"
                            />
                            <button
                              type="button"
                              disabled={submitting || !bulkSharedTagInput.trim()}
                              onClick={() => {
                                const parsed = parseHashtagTokens(bulkSharedTagInput);
                                if (parsed.length > 0) {
                                  handleBulkSharedTagsUpdate((prev) => Array.from(new Set([...prev, ...parsed])));
                                  setBulkSharedTagInput('');
                                }
                              }}
                              className="px-3 min-h-9 rounded-lg border border-[#dce4db] bg-white hover:border-[#304b3d] text-xs font-bold text-[#304b3d] cursor-pointer disabled:opacity-40"
                            >
                              {isFa ? '+ افزودن به همه' : '+ Add to All'}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="pt-1 border-t border-[#eceee9] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#4c5e56]">
                          <span>
                            {isFa
                              ? 'حالت هشتگ‌گذاری تکی فعال است؛ در بخش هشتگ زیر هر ردیف می‌توانید هشتگ‌های اختصاصی همان محصول را انتخاب یا تایپ کنید.'
                              : 'Individual hashtagging is active — customize tags directly on each product card below.'}
                          </span>
                          {bulkRows.some((r) => r.status !== 'completed') && bulkSharedTags.length > 0 && (
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() => handleCopyTagsToAllRows(bulkSharedTags)}
                              className="font-bold text-[#304b3d] hover:underline cursor-pointer"
                            >
                              {isFa ? 'بازنشانی همه به هشتگ‌های پایه دسته' : 'Reset pending rows to category defaults'}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Hidden shared file input */}
                  <input
                    type="file"
                    ref={bulkFileInputRef}
                    onChange={(e) => {
                      handleBulkFilesSelect(e.target.files);
                      e.target.value = '';
                    }}
                    multiple
                    accept="image/*"
                    className="hidden"
                  />

                  {bulkRows.length === 0 ? (
                    <div
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (remainingSlots > 0) handleBulkFilesSelect(e.dataTransfer.files);
                      }}
                      onClick={() => {
                        if (remainingSlots > 0) bulkFileInputRef.current?.click();
                      }}
                      className={`border-2 border-dashed rounded-2xl p-10 text-center space-y-2 transition-colors ${
                        remainingSlots > 0
                          ? 'border-[#bdd1c3] hover:border-[#304b3d] cursor-pointer bg-[#f7f6f2]'
                          : 'border-rose-200 bg-rose-50/40 opacity-60 cursor-not-allowed'
                      }`}
                    >
                      <Layers className="w-9 h-9 text-[#304b3d] mx-auto" />
                      <h4 className="text-sm font-black text-[#25332d] tabular-nums">
                        {isFa
                          ? `انتخاب همزمان تا ${maxBulkAllowed} تصویر محصول`
                          : `Select up to ${maxBulkAllowed} product images`}
                      </h4>
                      <p className="text-xs text-[#64756d]">
                        {isFa
                          ? 'تمام تصاویر به‌صورت یک لیست یکپارچه نمایش داده می‌شوند؛ تصاویر حجیم هنگام ثبت خودکار فشرده می‌شوند.'
                          : 'All selected images appear in one simultaneous list; oversized images are auto-compressed on submit.'}
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {(() => {
                        const completedCount = bulkRows.filter((r) => r.status === 'completed').length;
                        const pendingCount = bulkRows.length - completedCount;
                        const hasErrors = bulkRows.some((r) => r.status === 'error');
                        const totalBatchPct = bulkRows.length
                          ? Math.round(
                              bulkRows.reduce((sum, r) => sum + (r.status === 'completed' ? 100 : r.progress), 0) /
                                bulkRows.length
                            )
                          : 0;

                        const duplicateRowIds = new Set<string>();
                        const storeFaSet = new Set(sellerProducts.map((p) => normalizeProductTitleKey(p.titleFa)).filter(Boolean));
                        const storeEnSet = new Set(sellerProducts.map((p) => normalizeProductTitleKey(p.titleEn)).filter(Boolean));
                        const batchFaCounts = new Map<string, number>();
                        const batchEnCounts = new Map<string, number>();
                        bulkRows.forEach((r) => {
                          if (r.status === 'completed') return;
                          const fk = normalizeProductTitleKey(r.titleFa);
                          const ek = normalizeProductTitleKey(r.titleEn);
                          if (fk) batchFaCounts.set(fk, (batchFaCounts.get(fk) || 0) + 1);
                          if (ek) batchEnCounts.set(ek, (batchEnCounts.get(ek) || 0) + 1);
                        });
                        bulkRows.forEach((r) => {
                          if (r.status === 'completed') return;
                          const fk = normalizeProductTitleKey(r.titleFa);
                          const ek = normalizeProductTitleKey(r.titleEn);
                          if (
                            (fk && (storeFaSet.has(fk) || (batchFaCounts.get(fk) || 0) > 1)) ||
                            (ek && (storeEnSet.has(ek) || (batchEnCounts.get(ek) || 0) > 1))
                          ) {
                            duplicateRowIds.add(r.id);
                          }
                        });

                        return (
                          <>
                            {/* Toolbar */}
                            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#dce4db] bg-white px-3.5 py-2.5 text-xs">
                              <div className="flex flex-wrap items-center gap-2.5">
                                <span className="font-black text-[#304b3d] tabular-nums">
                                  {isFa
                                    ? `${completedCount} از ${bulkRows.length} محصول آپلود کامل شد (${totalBatchPct}٪)`
                                    : `${completedCount} of ${bulkRows.length} completed (${totalBatchPct}%)`}
                                </span>
                                <span className="text-[11px] text-[#64756d]">
                                  {isFa ? '(برای بزرگ‌نمایی روی تصویر هر ردیف کلیک کنید)' : '(Click any thumbnail to zoom)'}
                                </span>
                              </div>

                              <div className="flex flex-wrap items-center gap-2">
                                {duplicateRowIds.size > 0 && (
                                  <button
                                    type="button"
                                    onClick={handleFixDuplicateBulkTitles}
                                    disabled={submitting}
                                    className="px-2.5 py-1.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-[11px] font-bold text-amber-800 cursor-pointer disabled:opacity-50"
                                  >
                                    {isFa ? `اصلاح خودکار نام‌های تکراری (${duplicateRowIds.size})` : `Fix Duplicate Names (${duplicateRowIds.size})`}
                                  </button>
                                )}
                                {bulkRows.length > 1 && pendingCount > 0 && (
                                  <button
                                    type="button"
                                    onClick={handleApplyFirstRowDefaultsToAll}
                                    disabled={submitting}
                                    className="px-2.5 py-1.5 rounded-lg border border-[#dce4db] bg-[#f7f6f2] hover:bg-[#edf5ef] text-[11px] font-bold text-[#304b3d] cursor-pointer disabled:opacity-50"
                                  >
                                    {isFa ? 'کپی قیمت و متریال ردیف ۱ به همه' : 'Copy Row 1 Price & Material'}
                                  </button>
                                )}
                                {completedCount > 0 && !submitting && (
                                  <button
                                    type="button"
                                    onClick={handleClearCompletedBulkRows}
                                    className="px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                                  >
                                    {isFa ? 'حذف ردیف‌های کامل‌شده' : 'Clear Completed'}
                                  </button>
                                )}
                                {bulkRows.length < maxBulkAllowed && (
                                  <button
                                    type="button"
                                    onClick={() => bulkFileInputRef.current?.click()}
                                    disabled={submitting}
                                    className="px-2.5 py-1.5 rounded-lg bg-[#edf5ef] border border-[#bdd1c3] text-[11px] font-bold text-[#285e3c] hover:bg-[#dfeee4] flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                  >
                                    <Plus className="w-3.5 h-3.5" />
                                    <span>{isFa ? 'افزودن تصویر' : 'Add Images'}</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={clearBulkRows}
                                  disabled={submitting}
                                  className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-rose-700 hover:bg-rose-50 cursor-pointer disabled:opacity-50"
                                >
                                  {isFa ? 'پاک‌سازی لیست' : 'Clear All'}
                                </button>
                              </div>
                            </div>

                            {/* Unified Top-to-Bottom List */}
                            <div className="space-y-3">
                              {bulkRows.map((row, index) => {
                                const isOversized = row.file.size > maxImageSizeBytes;
                                const isTranslatingThisRow = bulkTranslatingRowId === row.id;
                                const isCompleted = row.status === 'completed';
                                const isUploading = row.status === 'uploading';
                                const isError = row.status === 'error';
                                const isDuplicateTitle = duplicateRowIds.has(row.id);
                                const lockRowInputs = submitting || isCompleted;

                                return (
                                  <div
                                    key={row.id}
                                    className={`rounded-2xl border p-3.5 space-y-3 transition-colors ${
                                      isCompleted
                                        ? 'border-emerald-300 bg-emerald-50/45'
                                        : isError
                                        ? 'border-rose-300 bg-rose-50/50'
                                        : isUploading
                                        ? 'border-[#304b3d] bg-white shadow-xs'
                                        : 'border-[#dce4db] bg-[#f7f6f2]'
                                    }`}
                                  >
                                    <div className="flex items-start justify-between gap-3">
                                      <div className="flex items-center gap-3 min-w-0">
                                        <button
                                          type="button"
                                          onClick={() => setBulkPreviewRowId(row.id)}
                                          title={isFa ? 'بزرگ‌نمایی و بررسی تصویر پیش از ثبت' : 'Click to enlarge preview'}
                                          className="group relative w-20 h-20 rounded-xl overflow-hidden border border-[#dce4db] bg-white shrink-0 cursor-zoom-in focus:outline-none focus:ring-2 focus:ring-[#304b3d]"
                                        >
                                          <img
                                            src={row.previewUrl}
                                            alt={row.titleFa || `Row ${index + 1}`}
                                            className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
                                          />
                                          <span className="absolute top-1 right-1 px-1.5 py-0.5 rounded bg-black/70 text-[10px] font-black text-white tabular-nums">
                                            {index + 1}
                                          </span>
                                          <span className="absolute inset-0 bg-black/35 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                                            <ZoomIn className="w-5 h-5" />
                                          </span>
                                        </button>
                                        <div className="min-w-0 space-y-1">
                                          <div className="text-xs font-bold text-[#25332d] truncate" dir="ltr">
                                            {row.file.name}
                                          </div>
                                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#64756d] tabular-nums">
                                            <span>{formatFileSize(row.file.size)}</span>
                                            {isOversized && (
                                              <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-bold">
                                                {isFa ? 'فشرده‌سازی خودکار' : 'Auto-compress'}
                                              </span>
                                            )}
                                            {isDuplicateTitle && (
                                              <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 font-bold">
                                                {isFa ? 'نام تکراری در غرفه/لیست' : 'Duplicate Title'}
                                              </span>
                                            )}
                                            <button
                                              type="button"
                                              onClick={() => setBulkPreviewRowId(row.id)}
                                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-[#dce4db] text-[#304b3d] font-bold hover:border-[#304b3d] cursor-pointer"
                                            >
                                              <ZoomIn className="w-3 h-3" />
                                              <span>{isFa ? 'بزرگ‌نمایی تصویر' : 'Zoom'}</span>
                                            </button>
                                          </div>
                                        </div>
                                      </div>

                                      <button
                                        type="button"
                                        onClick={() => removeBulkRow(row.id)}
                                        disabled={submitting}
                                        className="p-1.5 rounded-lg text-rose-700 hover:bg-rose-100/70 transition-colors cursor-pointer disabled:opacity-40"
                                        title={isFa ? 'حذف ردیف' : 'Remove row'}
                                      >
                                        <Trash2 className="w-4 h-4" />
                                      </button>
                                    </div>

                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                                      <div className="space-y-1">
                                        <div className="flex items-center justify-between">
                                          <label className="text-[11px] font-bold text-[#4c5e56]">
                                            {isFa ? 'عنوان فارسی *' : 'Persian Title *'}
                                          </label>
                                          <button
                                            type="button"
                                            onClick={() => handleTranslateBulkRowField(row.id, row.titleFa, 'en')}
                                            disabled={isTranslatingThisRow || !row.titleFa.trim() || lockRowInputs}
                                            className="text-[11px] font-bold text-[#304b3d] hover:underline disabled:opacity-40 cursor-pointer"
                                          >
                                            {isTranslatingThisRow ? '...' : isFa ? 'ترجمه به انگلیسی' : 'To EN'}
                                          </button>
                                        </div>
                                        <input
                                          type="text"
                                          value={row.titleFa}
                                          disabled={lockRowInputs}
                                          onChange={(e) => updateBulkRow(row.id, { titleFa: e.target.value })}
                                          placeholder={isFa ? 'مثال: طرح مدرن شماره ۱' : 'Persian product title'}
                                          className="w-full min-h-9 rounded-xl border border-[#dce4db] bg-white px-3 py-1.5 text-xs text-[#25332d] disabled:opacity-65"
                                        />
                                      </div>

                                      <div className="space-y-1">
                                        <div className="flex items-center justify-between">
                                          <label className="text-[11px] font-bold text-[#4c5e56]">
                                            {isFa ? 'عنوان انگلیسی (لاتین) *' : 'English Title (Latin) *'}
                                          </label>
                                          <button
                                            type="button"
                                            onClick={() => handleTranslateBulkRowField(row.id, row.titleEn, 'fa')}
                                            disabled={isTranslatingThisRow || !row.titleEn.trim() || lockRowInputs}
                                            className="text-[11px] font-bold text-[#304b3d] hover:underline disabled:opacity-40 cursor-pointer"
                                          >
                                            {isTranslatingThisRow ? '...' : isFa ? 'ترجمه به فارسی' : 'To FA'}
                                          </button>
                                        </div>
                                        <input
                                          type="text"
                                          dir="ltr"
                                          value={row.titleEn}
                                          disabled={lockRowInputs}
                                          onChange={(e) => updateBulkRow(row.id, { titleEn: e.target.value })}
                                          placeholder="e.g. Modern Design 1"
                                          className="w-full min-h-9 rounded-xl border border-[#dce4db] bg-white px-3 py-1.5 text-xs text-[#25332d] disabled:opacity-65"
                                        />
                                      </div>
                                    </div>

                                    <input
                                      type="text"
                                      value={row.descriptionFa}
                                      disabled={lockRowInputs}
                                      onChange={(e) => updateBulkRow(row.id, { descriptionFa: e.target.value })}
                                      placeholder={isFa ? 'توضیحات کوتاه محصول (اختیاری)' : 'Short product description (optional)'}
                                      className="w-full min-h-9 rounded-xl border border-[#dce4db] bg-white px-3 py-1.5 text-xs text-[#25332d] disabled:opacity-65"
                                    />

                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                                      <label className="space-y-1 block">
                                        <span className="text-[11px] font-bold text-[#4c5e56]">
                                          {resolveProductOrderingRules(
                                            { categorySlug: bulkSharedCategory, category: resolveBaseType(bulkSharedCategory, categories) as ProductType },
                                            categories
                                          ).priceInquiryOnly
                                            ? isFa
                                              ? 'قیمت مرجع (اختیاری)'
                                              : 'Price (Optional)'
                                            : isFa
                                            ? 'قیمت (تومان) *'
                                            : 'Price (Tomans) *'}
                                        </span>
                                        <input
                                          type="text" inputMode="numeric"
                                          value={formatPriceInput(row.price)}
                                          disabled={lockRowInputs}
                                          onChange={(e) => updateBulkRow(row.id, { price: priceDigits(e.target.value) })}
                                          placeholder="0"
                                          className="w-full min-h-9 rounded-xl border border-[#dce4db] bg-white px-3 py-1.5 text-xs text-[#25332d] tabular-nums disabled:opacity-65"
                                        />
                                      </label>

                                      <label className="space-y-1 block">
                                        <span className="text-[11px] font-bold text-[#4c5e56]">
                                          {isFa ? 'متریال' : 'Material'}
                                        </span>
                                        <select
                                          value={row.material}
                                          disabled={lockRowInputs}
                                          onChange={(e) => updateBulkRow(row.id, { material: e.target.value })}
                                          className="w-full min-h-9 rounded-xl border border-[#dce4db] bg-white px-2.5 py-1.5 text-xs font-bold text-[#25332d] disabled:opacity-65"
                                        >
                                          {getMaterialsForCategory(bulkSharedCategory, categories).map((m) => (
                                            <option key={m.value} value={m.value}>
                                              {isFa ? m.labelFa : m.labelEn}
                                            </option>
                                          ))}
                                        </select>
                                      </label>

                                      <label className="space-y-1 block">
                                        <span className="text-[11px] font-bold text-[#4c5e56]">
                                          {isFa ? 'عرض (cm)' : 'Width (cm)'}
                                        </span>
                                        <input
                                          type="number"
                                          min="1"
                                          value={row.width}
                                          disabled={lockRowInputs}
                                          onChange={(e) => handleBulkRowWidthChange(row, e.target.value)}
                                          className="w-full min-h-9 rounded-xl border border-[#dce4db] bg-white px-3 py-1.5 text-xs font-bold text-[#25332d] tabular-nums disabled:opacity-65"
                                        />
                                      </label>

                                      <label className="space-y-1 block">
                                        <span className="text-[11px] font-bold text-[#4c5e56]">
                                          {isFa ? 'ارتفاع (cm)' : 'Height (cm)'}
                                        </span>
                                        <input
                                          type="number"
                                          min="1"
                                          value={row.height}
                                          disabled={lockRowInputs}
                                          onChange={(e) => handleBulkRowHeightChange(row, e.target.value)}
                                          className="w-full min-h-9 rounded-xl border border-[#dce4db] bg-white px-3 py-1.5 text-xs font-bold text-[#25332d] tabular-nums disabled:opacity-65"
                                        />
                                      </label>
                                    </div>

                                    {/* Per-Row Individual or Shared Hashtags */}
                                    <div className="rounded-xl border border-[#dce4db]/80 bg-white/85 p-2.5 space-y-2">
                                      <div className="flex flex-wrap items-center justify-between gap-2">
                                        <span className="text-[11px] font-bold text-[#4c5e56] flex items-center gap-1">
                                          <Hash className="w-3 h-3 text-[#304b3d]" />
                                          <span>
                                            {bulkHashtagMode === 'individual'
                                              ? isFa
                                                ? 'هشتگ‌های تکی این محصول:'
                                                : 'Row Hashtags:'
                                              : isFa
                                              ? 'هشتگ‌های مشترک اعمال‌شده:'
                                              : 'Applied Shared Hashtags:'}
                                          </span>
                                        </span>
                                        {bulkHashtagMode === 'shared' ? (
                                          <button
                                            type="button"
                                            disabled={lockRowInputs}
                                            onClick={() => setBulkHashtagMode('individual')}
                                            className="text-[10px] font-bold text-[#304b3d] hover:underline cursor-pointer disabled:opacity-40"
                                          >
                                            {isFa ? 'شخصی‌سازی تکی این ردیف' : 'Customize Individually'}
                                          </button>
                                        ) : (
                                          bulkRows.length > 1 && !lockRowInputs && (
                                            <button
                                              type="button"
                                              onClick={() => handleCopyTagsToAllRows(row.tags)}
                                              className="text-[10px] font-bold text-[#304b3d] hover:underline cursor-pointer"
                                            >
                                              {isFa ? 'کپی این هشتگ‌ها به همه ردیف‌ها' : 'Apply row tags to all'}
                                            </button>
                                          )
                                        )}
                                      </div>

                                      {bulkHashtagMode === 'shared' ? (
                                        <div className="flex flex-wrap gap-1">
                                          {bulkSharedTags.length > 0 ? (
                                            bulkSharedTags.map((tag) => (
                                              <span
                                                key={tag}
                                                className="px-2 py-0.5 rounded-md bg-[#edf5ef] border border-[#bdd1c3] text-[10px] font-bold text-[#285e3c]"
                                              >
                                                #{tag}
                                              </span>
                                            ))
                                          ) : (
                                            <span className="text-[10px] text-[#84958c]">
                                              {isFa ? 'بدون هشتگ مشترک (از تنظیمات بالا انتخاب کنید)' : 'No shared hashtags'}
                                            </span>
                                          )}
                                        </div>
                                      ) : (
                                        <div className="space-y-2">
                                          <div className="flex flex-wrap gap-1">
                                            {(() => {
                                              const suggested = getPredefinedTags(
                                                bulkSharedCategory,
                                                row.material,
                                                categories
                                              );
                                              const customTags = row.tags.filter(
                                                (rt) =>
                                                  !suggested.some(
                                                    (s) => resolveHashtagLabel(s).toLowerCase() === rt.toLowerCase()
                                                  )
                                              );
                                              return (
                                                <>
                                                  {suggested.map((tag, tagIdx) => {
                                                    const tagVal = resolveHashtagLabel(tag);
                                                    if (!tagVal) return null;
                                                    const isSelected = row.tags.some(
                                                      (t) => t.toLowerCase() === tagVal.toLowerCase()
                                                    );
                                                    return (
                                                      <button
                                                        key={`${row.id}-${tag.en}-${tag.fa}-${tagIdx}`}
                                                        type="button"
                                                        disabled={lockRowInputs}
                                                        onClick={() => {
                                                          const nextTags = isSelected
                                                            ? row.tags.filter((t) => t.toLowerCase() !== tagVal.toLowerCase())
                                                            : [...row.tags, tagVal];
                                                          updateBulkRow(row.id, { tags: nextTags });
                                                        }}
                                                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition-colors cursor-pointer disabled:opacity-50 ${
                                                          isSelected
                                                            ? 'bg-[#304b3d] text-white border-[#304b3d]'
                                                            : 'bg-[#f7f6f2] text-[#4c5e56] border-[#dce4db] hover:border-[#304b3d]'
                                                        }`}
                                                      >
                                                        #{tagVal}
                                                      </button>
                                                    );
                                                  })}
                                                  {customTags.map((custom) => (
                                                    <button
                                                      key={`${row.id}-${custom}`}
                                                      type="button"
                                                      disabled={lockRowInputs}
                                                      onClick={() =>
                                                        updateBulkRow(row.id, {
                                                          tags: row.tags.filter((t) => t !== custom),
                                                        })
                                                      }
                                                      className="px-2 py-0.5 rounded-md text-[10px] font-bold border bg-[#304b3d] text-white border-[#304b3d] flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                                    >
                                                      <span>#{custom}</span>
                                                      {!lockRowInputs && <X className="w-2.5 h-2.5" />}
                                                    </button>
                                                  ))}
                                                </>
                                              );
                                            })()}
                                          </div>

                                          {!lockRowInputs && (
                                            <div className="flex gap-1.5">
                                              <input
                                                type="text"
                                                value={bulkRowTagDrafts[row.id] || ''}
                                                onChange={(e) =>
                                                  setBulkRowTagDrafts((prev) => ({
                                                    ...prev,
                                                    [row.id]: e.target.value,
                                                  }))
                                                }
                                                onKeyDown={(e) => {
                                                  if (e.key === 'Enter') {
                                                    e.preventDefault();
                                                    const parsed = parseHashtagTokens(bulkRowTagDrafts[row.id] || '');
                                                    if (parsed.length > 0) {
                                                      updateBulkRow(row.id, {
                                                        tags: Array.from(new Set([...row.tags, ...parsed])),
                                                      });
                                                      setBulkRowTagDrafts((prev) => ({ ...prev, [row.id]: '' }));
                                                    }
                                                  }
                                                }}
                                                placeholder={
                                                  isFa ? 'افزودن هشتگ اختصاصی برای این ردیف...' : 'Add custom tag...'
                                                }
                                                className="flex-1 min-h-8 rounded-lg border border-[#dce4db] bg-[#f7f6f2] px-2.5 text-[11px] text-[#25332d]"
                                              />
                                              <button
                                                type="button"
                                                disabled={!(bulkRowTagDrafts[row.id] || '').trim()}
                                                onClick={() => {
                                                  const parsed = parseHashtagTokens(bulkRowTagDrafts[row.id] || '');
                                                  if (parsed.length > 0) {
                                                    updateBulkRow(row.id, {
                                                      tags: Array.from(new Set([...row.tags, ...parsed])),
                                                    });
                                                    setBulkRowTagDrafts((prev) => ({ ...prev, [row.id]: '' }));
                                                  }
                                                }}
                                                className="px-2.5 min-h-8 rounded-lg border border-[#dce4db] bg-white hover:border-[#304b3d] text-[11px] font-bold text-[#304b3d] cursor-pointer disabled:opacity-40"
                                              >
                                                {isFa ? '+ افزودن' : '+ Add'}
                                              </button>
                                            </div>
                                          )}
                                        </div>
                                      )}
                                    </div>

                                    {/* Per-Row Upload Progress & Completion Strip (Directly Below Each Product Row) */}
                                    {(isUploading || isCompleted || isError || submitting) && (
                                      <div className="pt-2 border-t border-[#dce4db]/70 space-y-1.5">
                                        <div className="flex items-center justify-between gap-2 text-[11px] font-bold tabular-nums">
                                          <span
                                            className={`flex items-center gap-1.5 ${
                                              isCompleted
                                                ? 'text-emerald-700'
                                                : isError
                                                ? 'text-rose-700'
                                                : isUploading
                                                ? 'text-[#304b3d]'
                                                : 'text-[#64756d]'
                                            }`}
                                          >
                                            {isCompleted ? (
                                              <>
                                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                                <span>
                                                  {isFa
                                                    ? 'آپلود کامل شد · Upload is completed'
                                                    : 'Upload is completed'}
                                                </span>
                                              </>
                                            ) : isError ? (
                                              <>
                                                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                                <span>
                                                  {isFa ? 'خطا در آپلود:' : 'Upload failed:'} {row.errorMessage}
                                                </span>
                                              </>
                                            ) : isUploading ? (
                                              <span>
                                                {isFa ? 'در حال بهینه‌سازی و آپلود...' : 'Uploading...'}
                                              </span>
                                            ) : (
                                              <span>{isFa ? 'در صف انتظار...' : 'Queued...'}</span>
                                            )}
                                          </span>

                                          <span
                                            className={`font-black ${
                                              isCompleted
                                                ? 'text-emerald-700'
                                                : isError
                                                ? 'text-rose-700'
                                                : 'text-[#304b3d]'
                                            }`}
                                          >
                                            {isCompleted
                                              ? isFa
                                                ? '۱۰۰٪'
                                                : '100%'
                                              : isFa
                                              ? `${row.progress.toLocaleString('fa-IR')}٪`
                                              : `${row.progress}%`}
                                          </span>
                                        </div>

                                        <div className="w-full h-2 rounded-full bg-[#e3eae1] overflow-hidden">
                                          <div
                                            className={`h-full transition-all duration-200 ${
                                              isCompleted
                                                ? 'bg-emerald-600'
                                                : isError
                                                ? 'bg-rose-600'
                                                : 'bg-[#304b3d]'
                                            }`}
                                            style={{ width: `${isCompleted ? 100 : Math.max(isUploading ? 6 : 0, row.progress)}%` }}
                                          />
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>

                            {/* Batch Action Button (Submit All or Resume Incomplete Rows) */}
                            {pendingCount > 0 ? (
                              <button
                                type="button"
                                onClick={handleSubmitAllBulk}
                                disabled={submitting || pendingCount === 0 || remainingSlots <= 0}
                                className={`w-full min-h-12 rounded-xl text-white font-black text-xs transition-colors flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer tabular-nums ${
                                  hasErrors
                                    ? 'bg-amber-600 hover:bg-amber-700'
                                    : 'bg-[#304b3d] hover:bg-[#24392e]'
                                }`}
                              >
                                {bulkSubmitProgress ? (
                                  <span>
                                    {isFa
                                      ? `در حال آپلود و ثبت محصول ${bulkSubmitProgress.current} از ${bulkSubmitProgress.total}...`
                                      : `Uploading & submitting ${bulkSubmitProgress.current} of ${bulkSubmitProgress.total}...`}
                                  </span>
                                ) : hasErrors || completedCount > 0 ? (
                                  <>
                                    <RotateCcw className="w-4 h-4" />
                                    <span>
                                      {isFa
                                        ? `ادامه آپلود موارد باقیمانده (${pendingCount} محصول)`
                                        : `Resume Remaining (${pendingCount} items)`}
                                    </span>
                                  </>
                                ) : (
                                  <>
                                    <Check className="w-4 h-4" />
                                    <span>
                                      {isFa
                                        ? `ثبت یک‌جای لیست (${pendingCount} محصول) و ارسال برای تایید`
                                        : `Submit All (${pendingCount} Items)`}
                                    </span>
                                  </>
                                )}
                              </button>
                            ) : (
                              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 flex flex-wrap items-center justify-between gap-3">
                                <div className="flex items-center gap-2 text-xs font-black text-emerald-800">
                                  <CheckCircle2 className="w-5 h-5 shrink-0" />
                                  <span>
                                    {isFa
                                      ? 'آپلود تمام محصولات گروهی کامل شد و برای تایید مدیریت ارسال گردید.'
                                      : 'All bulk products completed and queued for Admin approval.'}
                                  </span>
                                </div>
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={clearBulkRows}
                                    className="px-3 py-1.5 rounded-lg border border-emerald-300 bg-white text-xs font-bold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                                  >
                                    {isFa ? 'شروع دسته جدید' : 'Start New Batch'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setCatalogSubTab('products')}
                                    className="px-4 py-1.5 rounded-lg bg-[#304b3d] text-white text-xs font-bold hover:bg-[#24392e] cursor-pointer"
                                  >
                                    {isFa ? 'مشاهده محصولات غرفه' : 'Go to My Products'}
                                  </button>
                                </div>
                              </div>
                            )}
                          </>
                        );
                      })()}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* SECTION 2: BRAND IDENTITY, SELLER CHAT INBOX & REVIEWS           */}
      {/* ================================================================= */}
      {activeSection === 'comms' && (
        <div className="space-y-5">
          {/* Sub-navigation inside Section 2 */}
          <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-[#dce4db] bg-white p-2 w-full sm:w-fit">
            <button
              type="button"
              onClick={() => setCommsSubTab('brand')}
              className={`min-h-9 px-4 py-1.5 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                commsSubTab === 'brand' ? 'bg-[#304b3d] text-white' : 'text-[#4c5e56] hover:text-[#25332d]'
              }`}
            >
              <Building2 className="w-4 h-4" />
              <span>{isFa ? 'هویت برند و غرفه' : 'Store Profile'}</span>
            </button>

            <button
              type="button"
              onClick={() => setCommsSubTab('chat')}
              className={`min-h-9 px-4 py-1.5 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap tabular-nums ${
                commsSubTab === 'chat' ? 'bg-[#304b3d] text-white' : 'text-[#4c5e56] hover:text-[#25332d]'
              }`}
            >
              <MessageSquare className="w-4 h-4" />
              <span>
                {isFa ? 'گفتگو با مشتریان و اطلاعیه‌ها' : 'Customer Chat & Notices'}
                {unreadSellerChatCount + unreadBroadcastCount > 0 &&
                  ` (${unreadSellerChatCount + unreadBroadcastCount})`}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setCommsSubTab('reviews')}
              className={`min-h-9 px-4 py-1.5 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                commsSubTab === 'reviews' ? 'bg-[#304b3d] text-white' : 'text-[#4c5e56] hover:text-[#25332d]'
              }`}
            >
              <Sparkles className="w-4 h-4" />
              <span>{isFa ? 'نظرات خریداران غرفه' : 'Store Reviews'}</span>
            </button>

            <button
              type="button"
              onClick={() => setCommsSubTab('questions')}
              className={`min-h-9 px-4 py-1.5 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                commsSubTab === 'questions' ? 'bg-[#304b3d] text-white' : 'text-[#4c5e56] hover:text-[#25332d]'
              }`}
            >
              <HelpCircle className="w-4 h-4" />
              <span>{isFa ? 'پرسش و پاسخ مشتریان' : 'Customer Q&A'}</span>
            </button>
          </div>

          {/* SUB-TAB 2A: BRAND PROFILE (STORE NAME LOCKED FOR SELLER) */}
          {commsSubTab === 'brand' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Current Registered Profile Summary */}
              <div className="lg:col-span-5 rounded-2xl border border-[#dce4db] bg-white p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-[#eceee9] pb-3">
                  <div className="flex items-center gap-2 text-[#304b3d]">
                    <ShieldCheck className="w-4 h-4" />
                    <span className="text-xs font-black">{isFa ? 'کارت هویت رسمی فروشگاه' : 'Official Store Identity'}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleCopyBrandLink}
                      className="px-2.5 py-1 rounded-lg bg-[#f7f6f2] border border-[#dce4db] text-[11px] font-bold text-[#25332d] hover:bg-[#edf2eb] flex items-center gap-1 cursor-pointer"
                    >
                      {copiedBrandUrl ? <Check className="w-3 h-3 text-[#285e3c]" /> : <Copy className="w-3 h-3" />}
                      <span>{isFa ? 'کپی لینک' : 'Copy'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (user?.uid) window.location.assign(`/store/${encodeURIComponent(user.uid)}`);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-[#304b3d] text-[11px] font-bold text-white hover:bg-[#24392e] flex items-center gap-1 cursor-pointer"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>{isFa ? 'مشاهده غرفه' : 'Visit'}</span>
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-3.5">
                  <div className="h-16 min-w-[64px] max-w-[140px] px-2 rounded-xl bg-[#f7f6f2] border border-[#dce4db] flex items-center justify-center shrink-0 overflow-hidden">
                    {user?.companyLogo ? (
                      user.companyLogo.startsWith('data:image') || user.companyLogo.startsWith('http') ? (
                        <img src={user.companyLogo} alt="Logo" className="max-h-full max-w-full object-contain" />
                      ) : (
                        <span className="text-2xl">{user.companyLogo}</span>
                      )
                    ) : (
                      <Building2 className="w-7 h-7 text-[#91ad98]" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h4 className="text-sm font-black text-[#25332d] truncate">
                        {user?.displayName || (isFa ? 'نام فروشگاه ثبت نشده' : 'Store Name Not Set')}
                      </h4>
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#304b3d] shrink-0" />
                    </div>
                    <div className="text-[11px] text-[#64756d] font-mono mt-0.5 truncate" dir="ltr">
                      /{user?.displayNameEn || 'store'}
                    </div>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-[#f7f6f2] border border-[#eceee9] space-y-1">
                  <div className="text-[11px] font-bold text-[#64756d] flex items-center gap-1">
                    <Tag className="w-3.5 h-3.5 text-[#304b3d]" />
                    <span>{isFa ? 'شعار برند:' : 'Slogan:'}</span>
                  </div>
                  <p className="text-xs text-[#25332d]">
                    {user?.companySlogan ? `«${user.companySlogan}»` : isFa ? 'شعاری ثبت نشده است.' : 'No slogan yet.'}
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-[#f7f6f2] border border-[#eceee9] space-y-1">
                  <div className="text-[11px] font-bold text-[#64756d] flex items-center gap-1">
                    <FileText className="w-3.5 h-3.5 text-[#304b3d]" />
                    <span>{isFa ? 'معرفی فروشگاه:' : 'Description:'}</span>
                  </div>
                  <p className="text-xs text-[#4c5e56] leading-relaxed">
                    {user?.companyDescription || (isFa ? 'توضیحاتی ثبت نشده است.' : 'No description yet.')}
                  </p>
                </div>
              </div>

              {/* Edit Form */}
              <div className="lg:col-span-7 rounded-2xl border border-[#dce4db] bg-white p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-[#eceee9] pb-3">
                  <h3 className="text-sm font-black text-[#25332d]">
                    {isFa ? 'ویرایش مشخصات نمایشی غرفه' : 'Edit Brand Presentation'}
                  </h3>
                </div>

                {/* Locked Store Name Notice & Readonly Inputs */}
                <div className="p-3.5 rounded-xl bg-[#f7f6f2] border border-[#dce4db] space-y-3">
                  <div className="flex items-start gap-2 text-xs text-[#4c5e56]">
                    <Lock className="w-4 h-4 text-[#304b3d] shrink-0 mt-0.5" />
                    <span>
                      {isFa
                        ? 'نام فارسی و انگلیسی فروشگاه پس از ایجاد حساب کاربری غیرقابل تغییر توسط فروشنده است و فقط توسط مدیر کل سیستم ویرایش می‌شود.'
                        : 'Store display name is locked after creation and can only be edited by a system administrator.'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-[#64756d] block">
                        {isFa ? 'نام فروشگاه (فارسی - قفل‌شده)' : 'Store Name (Locked)'}
                      </label>
                      <input
                        type="text"
                        value={user?.displayName || ''}
                        readOnly
                        disabled
                        className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-[#eceee9] px-3 py-2 text-xs text-[#4c5e56] cursor-not-allowed"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-[#64756d] block">
                        {isFa ? 'شناسه انگلیسی فروشگاه (قفل‌شده)' : 'English Slug (Locked)'}
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        value={user?.displayNameEn || ''}
                        readOnly
                        disabled
                        className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-[#eceee9] px-3 py-2 text-xs text-[#4c5e56] font-mono cursor-not-allowed"
                      />
                    </div>
                  </div>
                </div>

                <form onSubmit={handleSaveProfile} className="space-y-4">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-[#4c5e56] block">
                      {isFa ? 'شعار تبلیغاتی برند:' : 'Brand Slogan:'}
                    </label>
                    <input
                      type="text"
                      value={compSlogan}
                      onChange={(e) => setCompSlogan(e.target.value)}
                      placeholder={isFa ? 'مثال: اصالت بافت و زیبایی فضای مدرن' : 'Your brand slogan...'}
                      className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3.5 py-2 text-xs text-[#25332d] focus:outline-none focus:border-[#304b3d]"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-[#4c5e56]">
                        {isFa ? 'توضیحات و معرفی غرفه:' : 'About Your Store:'}
                      </label>
                      <span className="text-[11px] text-[#73847b] tabular-nums">
                        {compDesc.length} {isFa ? 'کاراکتر' : 'chars'}
                      </span>
                    </div>
                    <textarea
                      value={compDesc}
                      onChange={(e) => setCompDesc(e.target.value)}
                      rows={4}
                      placeholder={isFa ? 'معرفی کوتاهی از سابقه و ویژگی محصولات غرفه خود بنویسید...' : 'Describe your store...'}
                      className="w-full rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3.5 py-2.5 text-xs text-[#25332d] focus:outline-none focus:border-[#304b3d] resize-none leading-relaxed"
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="text-xs font-bold text-[#4c5e56] block">
                      {isFa ? 'لوگوی فروشگاه (تصویر یا لینک):' : 'Store Logo (Upload or URL):'}
                    </label>
                    <div className="flex items-center gap-2.5">
                      <div className="h-11 min-w-[44px] max-w-[100px] px-2 rounded-xl bg-[#f7f6f2] border border-[#dce4db] flex items-center justify-center shrink-0 overflow-hidden">
                        {compLogo ? (
                          compLogo.startsWith('data:image') || compLogo.startsWith('http') ? (
                            <img src={compLogo} alt="Preview" className="max-h-full max-w-full object-contain" />
                          ) : (
                            <span className="text-lg">{compLogo}</span>
                          )
                        ) : (
                          <ImageIcon className="w-4 h-4 text-[#84958c]" />
                        )}
                      </div>

                      <input
                        type="text"
                        value={compLogo}
                        onChange={(e) => setCompLogo(e.target.value)}
                        placeholder={isFa ? 'لینک لوگو یا ایموجی...' : 'Logo URL or emoji...'}
                        className="flex-1 min-h-10 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 py-2 text-xs text-[#25332d]"
                      />

                      <input
                        type="file"
                        ref={compLogoFileInputRef}
                        onChange={handleLogoUpload}
                        accept="image/*"
                        className="hidden"
                      />

                      <button
                        type="button"
                        onClick={() => compLogoFileInputRef.current?.click()}
                        className="min-h-10 px-3.5 py-2 rounded-xl bg-[#edf2eb] border border-[#dce4db] text-xs font-bold text-[#304b3d] hover:bg-[#dceade] flex items-center gap-1.5 shrink-0 cursor-pointer"
                      >
                        <Upload className="w-4 h-4" />
                        <span>{isFa ? 'آپلود' : 'Upload'}</span>
                      </button>

                      {compLogo && (
                        <button
                          type="button"
                          onClick={() => setCompLogo('')}
                          className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 hover:bg-rose-100 shrink-0 cursor-pointer"
                          title={isFa ? 'حذف لوگو' : 'Remove logo'}
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#eceee9]">
                    <button
                      type="button"
                      onClick={handleResetBrandForm}
                      className="min-h-10 px-4 py-2 rounded-xl border border-[#dce4db] bg-[#f7f6f2] text-xs font-bold text-[#4c5e56] hover:text-[#25332d] flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>{isFa ? 'بازنشانی' : 'Reset'}</span>
                    </button>

                    <button
                      type="submit"
                      disabled={savingProfile}
                      className="min-h-10 px-5 py-2 rounded-xl bg-[#304b3d] hover:bg-[#24392e] text-white text-xs font-bold flex items-center gap-2 disabled:opacity-50 cursor-pointer"
                    >
                      <Check className="w-4 h-4" />
                      <span>
                        {savingProfile
                          ? isFa
                            ? 'در حال ذخیره...'
                            : 'Saving...'
                          : isFa
                          ? 'ذخیره اطلاعات غرفه'
                          : 'Save Store Profile'}
                      </span>
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* SUB-TAB 2B: SELLER CUSTOMER CHAT INBOX & ADMIN ANNOUNCEMENTS */}
          {commsSubTab === 'chat' && (
            <div className="space-y-4">
              {/* Admin Broadcasts / Announcements for Sellers */}
              <div className="rounded-2xl border border-[#dce4db] bg-white p-4 space-y-3">
                <div className="flex items-center justify-between border-b border-[#eceee9] pb-2.5">
                  <div className="flex items-center gap-2">
                    <Megaphone className="w-4 h-4 text-[#304b3d]" />
                    <h4 className="text-xs font-black text-[#25332d]">
                      {isFa ? 'اطلاعیه‌ها و پیام‌های مدیریت' : 'Admin Announcements'}
                    </h4>
                  </div>
                  <span className="text-[11px] font-bold text-[#64756d] tabular-nums">
                    {sellerBroadcasts.length} {isFa ? 'اطلاعیه' : 'notices'}
                  </span>
                </div>

                {sellerBroadcasts.length === 0 ? (
                  <p className="text-xs text-[#64756d] py-2">
                    {isFa ? 'در حال حاضر اطلاعیه جدیدی از طرف مدیریت ثبت نشده است.' : 'No announcements from Admin yet.'}
                  </p>
                ) : (
                  <div className="space-y-2 max-h-56 overflow-y-auto">
                    {sellerBroadcasts.map((notice) => (
                      <div
                        key={notice.id}
                        className="rounded-xl border border-[#dce4db] bg-[#f7f6f2] p-3 space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-black text-[#304b3d]">
                            {notice.broadcastTitle || (isFa ? 'اطلاعیه رسمی مدیریت' : 'Official Admin Notice')}
                          </span>
                          <span className="text-[10px] text-[#73847b] tabular-nums shrink-0">
                            {new Date(notice.createdAt).toLocaleDateString(isFa ? 'fa-IR' : 'en-US')}
                          </span>
                        </div>
                        <p className="text-xs text-[#25332d] leading-relaxed whitespace-pre-wrap">{notice.text}</p>
                        <div className="text-[10px] text-[#64756d]">
                          {notice.senderName || (isFa ? 'مدیریت سامانه' : 'System Admin')}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Direct Chat Status Banner */}
              {!canDirectChat && (
                <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 flex items-start gap-3">
                  <Lock className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <h4 className="text-xs font-black text-amber-900">
                      {isFa
                        ? 'دسترسی گفتگوی مستقیم این غرفه توسط مدیر کل غیرفعال است'
                        : 'Direct Customer Chat is Disabled for This Store'}
                    </h4>
                    <p className="text-xs text-amber-800 leading-relaxed">
                      {isFa
                        ? 'در حال حاضر پیام‌ها و استعلام‌های جدید مشتریان به پشتیبانی مرکزی هدایت می‌شوند و امکان ارسال پاسخ جدید در این بخش بسته است؛ اما تاریخچه گفتگوهای قبلی شما همچنان قابل مشاهده است.'
                        : 'New customer inquiries are routed to central support and replying is disabled, while your historical threads remain viewable below.'}
                    </p>
                  </div>
                </div>
              )}

              {/* Historical & Live Customer Conversations */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="rounded-2xl border border-[#dce4db] bg-white p-3 space-y-2 h-[500px] overflow-y-auto">
                  <div className="flex items-center justify-between px-2 py-1.5 text-xs font-bold text-[#64756d] border-b border-[#eceee9]">
                    <span>{isFa ? 'گفتگوهای مشتریان با غرفه' : 'Customer Conversations'}</span>
                    <span className="tabular-nums">{sellerConversations.length}</span>
                  </div>

                  {sellerConversations.length === 0 ? (
                    <div className="p-8 text-center text-xs text-[#64756d]">
                      {isFa ? 'هنوز پیامی از مشتریان برای غرفه شما ارسال نشده است.' : 'No customer chats yet.'}
                    </div>
                  ) : (
                    sellerConversations.map((conv) => {
                      const isSelected = selectedChatThreadId === conv.threadId;
                      return (
                        <button
                          key={conv.threadId}
                          type="button"
                          onClick={() => setSelectedChatThreadId(conv.threadId)}
                          className={`w-full text-start p-3 rounded-xl border transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-[#edf2eb] border-[#304b3d] text-[#25332d]'
                              : 'bg-[#f7f6f2] border-[#eceee9] text-[#25332d] hover:border-[#bdd1c3]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-xs truncate">{conv.userName}</span>
                            {conv.unreadBySellerCount > 0 && (
                              <span className="text-[11px] font-black text-rose-700 tabular-nums shrink-0">
                                {conv.unreadBySellerCount} {isFa ? 'جدید' : 'new'}
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-[11px] text-[#4c5e56] truncate">
                            {conv.lastMessage?.text || '...'}
                          </p>
                          <span className="mt-1 block text-[10px] text-[#73847b] tabular-nums">
                            {new Date(conv.lastMessage.createdAt).toLocaleTimeString(isFa ? 'fa-IR' : 'en-US', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>

                <div className="md:col-span-2 rounded-2xl border border-[#dce4db] bg-white flex flex-col h-[500px] overflow-hidden">
                  {selectedChatThreadId ? (
                    <>
                      <div className="px-4 py-3 border-b border-[#eceee9] bg-[#f7f6f2] flex items-center justify-between">
                        <h4 className="text-xs font-black text-[#25332d]">
                          {selectedChatConversation?.userName || (isFa ? 'مشتری' : 'Customer')}
                        </h4>
                        {!canDirectChat && (
                          <span className="text-[11px] font-bold text-amber-700">
                            {isFa ? 'فقط خواندنی' : 'Read-only'}
                          </span>
                        )}
                      </div>

                      <div className="flex-1 p-4 space-y-3 overflow-y-auto text-xs bg-[#fbfbf9]">
                        {chatThreadLoading ? (
                          <div className="text-center text-[#64756d] py-8">
                            {isFa ? 'در حال دریافت پیام‌ها...' : 'Loading messages...'}
                          </div>
                        ) : chatThreadMessages.length === 0 ? (
                          <div className="text-center text-[#64756d] py-8">
                            {isFa ? 'پیامی یافت نشد.' : 'No messages found.'}
                          </div>
                        ) : (
                          chatThreadMessages.map((msg) => {
                            const isFromStore = msg.senderRole === 'seller';
                            return (
                              <div
                                key={msg.id}
                                className={`flex flex-col ${isFromStore ? 'items-end' : 'items-start'}`}
                              >
                                <div
                                  className={`max-w-[82%] rounded-2xl p-3 border ${
                                    isFromStore
                                      ? 'bg-[#304b3d] border-[#304b3d] text-white'
                                      : 'bg-white border-[#dce4db] text-[#25332d]'
                                  }`}
                                >
                                  {msg.productRef && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        window.dispatchEvent(
                                          new CustomEvent('npv-open-product', {
                                            detail: {
                                              id: msg.productRef!.id,
                                              slug: msg.productRef!.slug,
                                            },
                                          })
                                        )
                                      }
                                      className={`mb-2 w-full text-start p-2 rounded-xl text-[11px] flex items-center gap-2 transition-opacity hover:opacity-90 cursor-pointer ${
                                        isFromStore
                                          ? 'bg-white/15 text-white'
                                          : 'bg-[#f7f6f2] border border-[#dce4db] text-[#25332d] hover:border-[#304b3d]'
                                      }`}
                                    >
                                      <Package className="w-4 h-4 shrink-0" />
                                      <span className="font-bold truncate underline underline-offset-2">{msg.productRef.title}</span>
                                    </button>
                                  )}
                                  {(msg.attachmentUrl || msg.attachmentExpiresAt) && (
                                    <ChatAttachmentImage
                                      attachmentUrl={msg.attachmentUrl}
                                      attachmentExpiresAt={msg.attachmentExpiresAt}
                                      createdAt={msg.createdAt}
                                      isFa={isFa}
                                      inverted={isFromStore}
                                    />
                                  )}
                                  <p className="leading-relaxed whitespace-pre-wrap">{msg.text}</p>
                                  <span
                                    className={`mt-1 block text-[10px] tabular-nums ${
                                      isFromStore ? 'text-white/75' : 'text-[#73847b]'
                                    }`}
                                  >
                                    {new Date(msg.createdAt).toLocaleTimeString(isFa ? 'fa-IR' : 'en-US', {
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })}
                                  </span>
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>

                      {canDirectChat ? (
                        <form
                          onSubmit={handleSendSellerChatReply}
                          className="p-3 border-t border-[#eceee9] bg-[#f7f6f2] flex items-center gap-2"
                        >
                          <input
                            type="text"
                            value={sellerChatInput}
                            onChange={(e) => setSellerChatInput(e.target.value)}
                            placeholder={isFa ? 'پاسخ خود به مشتری را بنویسید...' : 'Reply to customer...'}
                            className="flex-1 min-h-10 rounded-xl border border-[#dce4db] bg-white px-3.5 py-2 text-xs text-[#25332d] placeholder:text-[#84958c] focus:outline-none focus:border-[#304b3d]"
                          />
                          <button
                            type="submit"
                            disabled={!sellerChatInput.trim() || sendingSellerReply}
                            className="min-h-10 px-4 py-2 rounded-xl bg-[#304b3d] text-white text-xs font-bold hover:bg-[#24392e] disabled:opacity-40 transition-colors flex items-center gap-1.5 cursor-pointer"
                          >
                            <Send className={`w-3.5 h-3.5 ${isFa ? '-scale-x-100' : ''}`} />
                            <span>{isFa ? 'ارسال' : 'Send'}</span>
                          </button>
                        </form>
                      ) : (
                        <div className="p-3 border-t border-[#eceee9] bg-[#f7f6f2] text-center text-[11px] font-bold text-amber-800">
                          {isFa
                            ? 'امکان ارسال پاسخ جدید غیرفعال است؛ دسترسی گفتگوی مستقیم این غرفه توسط مدیرکل بسته شده است.'
                            : 'Replying is disabled because direct chat for this store is turned off by Admin.'}
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-xs text-[#64756d] space-y-2">
                      <MessageSquare className="w-10 h-10 text-[#91ad98]" />
                      <p>{isFa ? 'یک گفتگو را برای مشاهده انتخاب کنید.' : 'Select a conversation to view.'}</p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* SUB-TAB 2C: SELLER PRODUCT REVIEWS */}
          {commsSubTab === 'reviews' && <ReviewManagementPanel language={isFa ? 'fa' : 'en'} />}

          {/* SUB-TAB 2D: SELLER CUSTOMER Q&A */}
          {commsSubTab === 'questions' && <QuestionsManagementPanel isFa={isFa} />}
        </div>
      )}

      {/* Edit Product Modal */}
      {editingProduct && (
        <EditProductModal
          product={editingProduct}
          requirePrice
          lockApprovedImage
          isFa={isFa}
          onClose={() => setEditingProduct(null)}
          onSave={async (pid, updates) => {
            try {
              await updateProduct(pid, updates);
              showAppToast({
                type: 'success',
                title: isFa ? 'محصول با موفقیت ویرایش شد.' : 'Product updated successfully.',
              });
            } catch (err: any) {
              showAppToast({
                type: 'error',
                title: isFa ? 'خطا در ویرایش محصول' : 'Update failed',
                message: err.message,
              });
            }
          }}
          onDelete={async (pid) => {
            try {
              await deleteProduct(pid);
              showAppToast({
                type: 'success',
                title: isFa ? 'محصول با موفقیت حذف شد.' : 'Product deleted.',
              });
            } catch (err: any) {
              showAppToast({
                type: 'error',
                title: isFa ? 'خطا در حذف محصول' : 'Deletion failed',
                message: err.message,
              });
            }
          }}
        />
      )}

      {/* Confirm Delete Modal */}
      {deletingSellerProduct && (
        <ConfirmDeleteModal
          isOpen={true}
          isFa={isFa}
          productTitle={deletingSellerProduct.titleFa || deletingSellerProduct.titleEn || deletingSellerProduct.id}
          isDeleting={isDeletingSellerProduct}
          onConfirm={async () => {
            setIsDeletingSellerProduct(true);
            try {
              await deleteProduct(deletingSellerProduct.id);
              showAppToast({
                type: 'success',
                title: isFa ? 'محصول با موفقیت حذف شد.' : 'Product deleted.',
              });
            } catch (err: any) {
              showAppToast({
                type: 'error',
                title: isFa ? 'خطا در حذف محصول' : 'Deletion failed',
                message: err.message,
              });
            } finally {
              setIsDeletingSellerProduct(false);
              setDeletingSellerProduct(null);
            }
          }}
          onCancel={() => setDeletingSellerProduct(null)}
        />
      )}
      {/* New-Price Prompt Modal when Restocking an Out-of-Stock Product */}
      {restockTargetProduct && (() => {
        const isRestockInquiry = resolveProductOrderingRules(restockTargetProduct, categories).priceInquiryOnly;
        return (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          dir={isFa ? 'rtl' : 'ltr'}
        >
          <form
            onSubmit={handleConfirmRestock}
            className="w-full max-w-md rounded-2xl border border-[#dce4db] bg-white p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#eceee9]">
              <div>
                <h3 className="text-sm font-black text-[#25332d]">
                  {isRestockInquiry
                    ? isFa
                      ? 'تمدید موجودی (دسته استعلام قیمت)'
                      : 'Restock (Price Inquiry Mode)'
                    : isFa
                    ? 'تمدید موجودی و ثبت قیمت جدید (الزامی)'
                    : 'Restock & Confirm New Price (Required)'}
                </h3>
                <p className="text-xs text-[#64756d] mt-1">
                  {isRestockInquiry
                    ? isFa
                      ? `دسته‌بندی «${restockTargetProduct.titleFa}» روی استعلام قیمت تنظیم شده است؛ وارد کردن قیمت مرجع اختیاری است.`
                      : `"${restockTargetProduct.titleEn}" belongs to a Price Inquiry category; entering a reference price is optional.`
                    : isFa
                    ? `محصول «${restockTargetProduct.titleFa}» پیش‌تر ناموجود شده بود؛ برای بازگشت به ویترین باید قیمت جدید آن را وارد و تایید کنید.`
                    : `"${restockTargetProduct.titleEn}" was out of stock. Enter and confirm a new price to restore visibility.`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setRestockTargetProduct(null);
                  setRestockPriceDraft('');
                }}
                className="p-1.5 rounded-lg text-[#64756d] hover:bg-[#f7f6f2] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <label className="space-y-1.5 block">
              <span className="text-xs font-bold text-[#25332d]">
                {isRestockInquiry
                  ? isFa
                    ? 'آخرین قیمت / قیمت مرجع (تومان - اختیاری)'
                    : 'Reference Price (Tomans, optional)'
                  : isFa
                  ? 'قیمت جدید (تومان) *'
                  : 'New Price (Tomans) *'}
              </span>
              <input
                type="text" inputMode="numeric"
                required={!isRestockInquiry}
                autoFocus
                value={formatPriceInput(restockPriceDraft)}
                onChange={(e) => setRestockPriceDraft(priceDigits(e.target.value))}
                placeholder={isFa ? 'مثلاً ۲۵۰۰۰۰۰۰' : 'e.g. 25000000'}
                className="w-full min-h-11 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3.5 text-sm font-bold text-[#25332d] tabular-nums focus:outline-none focus:border-[#304b3d]"
              />
            </label>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setRestockTargetProduct(null);
                  setRestockPriceDraft('');
                }}
                className="min-h-10 px-4 py-2 rounded-xl border border-[#dce4db] bg-white text-xs font-bold text-[#4c5e56] cursor-pointer"
              >
                {isFa ? 'انصراف' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={restockingSubmitting}
                className="min-h-10 px-5 py-2 rounded-xl bg-[#304b3d] hover:bg-[#24392e] text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>
                  {restockingSubmitting
                    ? isFa
                      ? 'در حال ثبت...'
                      : 'Saving...'
                    : isFa
                    ? 'تایید قیمت و موجود کردن'
                    : 'Confirm Price & Restock'}
                </span>
              </button>
            </div>
          </form>
        </div>
        );
      })()}
      {/* Bulk Upload High-Res Thumbnail Lightbox Preview Modal */}
      {bulkPreviewRowId && (() => {
        const previewIdx = bulkRows.findIndex((r) => r.id === bulkPreviewRowId);
        const previewRow = previewIdx >= 0 ? bulkRows[previewIdx] : null;
        if (!previewRow) return null;
        const canPrev = previewIdx > 0;
        const canNext = previewIdx < bulkRows.length - 1;

        return (
          <div
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
            dir={isFa ? 'rtl' : 'ltr'}
            onClick={() => setBulkPreviewRowId(null)}
          >
            <div
              className="w-full max-w-3xl rounded-2xl bg-white border border-[#dce4db] overflow-hidden shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 py-3 border-b border-[#eceee9] bg-[#f7f6f2] flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-black text-[#25332d] truncate">
                    #{previewIdx + 1} · {previewRow.titleFa || previewRow.file.name}
                  </div>
                  <div className="text-[11px] text-[#64756d] font-mono truncate" dir="ltr">
                    {previewRow.file.name} · {formatFileSize(previewRow.file.size)} · {previewRow.width}×{previewRow.height} cm
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={!canPrev}
                    onClick={() => canPrev && setBulkPreviewRowId(bulkRows[previewIdx - 1].id)}
                    className="p-2 rounded-xl border border-[#dce4db] bg-white text-[#25332d] hover:bg-[#edf2eb] disabled:opacity-35 cursor-pointer"
                    title={isFa ? 'تصویر قبلی' : 'Previous'}
                  >
                    {isFa ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    disabled={!canNext}
                    onClick={() => canNext && setBulkPreviewRowId(bulkRows[previewIdx + 1].id)}
                    className="p-2 rounded-xl border border-[#dce4db] bg-white text-[#25332d] hover:bg-[#edf2eb] disabled:opacity-35 cursor-pointer"
                    title={isFa ? 'تصویر بعدی' : 'Next'}
                  >
                    {isFa ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setBulkPreviewRowId(null)}
                    className="p-2 rounded-xl border border-[#dce4db] bg-white text-[#4c5e56] hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                    title={isFa ? 'بستن' : 'Close'}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="bg-slate-950 flex items-center justify-center max-h-[75vh] overflow-hidden p-3">
                <img
                  src={previewRow.previewUrl}
                  alt={previewRow.titleFa || previewRow.file.name}
                  className="max-h-[70vh] w-auto max-w-full object-contain rounded-lg"
                />
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}

export default SellerPanel;
