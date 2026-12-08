import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Heart,
  ImageOff,
  MessageSquare,
  Share2,
  ShoppingBag,
  Store,
  Minus,
  Plus,
  ZoomIn,
} from 'lucide-react';
import { Language } from '../types';
import { useAuthModal, useAuthSession, useCatalog } from '../contexts/AuthContext';
import { localAuthMode } from '../lib/localAuth';
import { productPath } from '../utils/productPath';
import SEO from './SEO';
import { useReviews } from '../contexts/ReviewsContext';
import { useCart } from '../contexts/CartContext';
import { useContactMessages } from '../contexts/ContactMessagesContext';
import ProductReviewsModal from './ProductReviewsModal';
import ProductQASection from './ProductQASection';
import TopHeaderTools from './TopHeaderTools';
import { getScrollHeaderClass, useScrollHeaderVisible } from '../utils/useScrollHeaderVisible';
import ResponsiveImage from './common/ResponsiveImage';
import {
  resolveBaseType,
  resolveCategoryDef,
  getEffectiveProductCategorySlug,
  resolveProductOrderingRules,
} from '../utils/productCategories';
import { setMobileDockAction, setStickyCartDockAction } from '../utils/mobileBottomDock';
import { buildSmartRelatedProducts } from '../utils/recommendations';
import { recordRecentlyViewedProduct, useRecentlyViewedProducts } from '../utils/recentlyViewed';
import ProductArToolbar from './product/ProductArToolbar';
import RelatedProductsSection from './product/RelatedProductsSection';
import ProductShareAndQrModals from './product/ProductShareAndQrModals';
import { ProductImageZoomModal } from './product/ProductImageZoomModal';
import { ProductReviewsSection } from './product/ProductReviewsSection';
import {
  getEffectiveStockStatus,
  getRenewalRemainingDays,
  isProductPubliclyVisible,
  isRenewableExpired,
} from '../utils/productVisibility';
import { resolveEffectiveDiscount } from '../utils/discount';

function isMobileARCapable(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = (navigator.userAgent || navigator.vendor || (window as any).opera || '').toLowerCase();
  const isAndroidOrIOS = /android|iphone|ipad|ipod/.test(ua);
  const isIPadOS = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  const isCoarsePointer =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  return isAndroidOrIOS || isIPadOS || (isCoarsePointer && navigator.maxTouchPoints > 0);
}

interface Props {
  isOpen: boolean;
  onClose: () => void;
  product: any | null;
  language: Language;
  theme: 'light' | 'dark';
  onLaunchAR: (product: any) => void;
  onLaunchDecor: (product: any, chooseMore?: boolean) => void;
  onLaunchAtelier: (product: any, chooseMore?: boolean) => void;
  onLaunch3DSim: (product: any) => void;
  onViewSellerBoutique?: (sellerName: string) => void;
  onOpenCart?: () => void;
  onSelectProduct?: (product: any) => void;
}

const fullProductDetailCache = new Map<string, Record<string, any>>();

export default function ProductDetailsPage({
  isOpen,
  onClose,
  product: initialProduct,
  language,
  onLaunchAR,
  onLaunchDecor,
  onLaunchAtelier,
  onLaunch3DSim,
  onViewSellerBoutique,
  onOpenCart,
  onSelectProduct,
}: Props) {
  const { user, favoriteIdSet, toggleFavorite } = useAuthSession();
  const { openAuthModal } = useAuthModal();
  const {
    allUserProfiles,
    allProducts,
    sellerByUidMap,
    suspendedSellerIdsSet,
    categories,
    storeCollections,
    siteSettings,
  } = useCatalog();
  const { getProductRating, loadProductReviews } = useReviews();
  const { lines, add, setQuantity, remove } = useCart();
  const { sendPriceInquiry } = useContactMessages();

  const [activeProduct, setActiveProduct] = useState<any>(initialProduct);
  const [choice, setChoice] = useState<'decor' | 'compare' | null>(null);
  const [showReviews, setShowReviews] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showImageZoom, setShowImageZoom] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  const [imageSlide, setImageSlide] = useState(0);
  const [inquirySent, setInquirySent] = useState(false);
  const [inquiryLoading, setInquiryLoading] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isGeneratingAR, setIsGeneratingAR] = useState(false);
  const [arGlbUrl, setArGlbUrl] = useState<string | null>(null);
  const [arUsdzUrl, setArUsdzUrl] = useState<string | null>(null);
  const [arDimensions, setArDimensions] = useState<{ widthMeters: number; heightMeters: number }>({
    widthMeters: 1.5,
    heightMeters: 2.0,
  });
  const [showSingleProductARModal, setShowSingleProductARModal] = useState(false);
  const [showARSettings, setShowARSettings] = useState(false);
  const [placementMode, setPlacementMode] = useState<'floor' | 'wall'>('floor');
  const [surfacePreset, setSurfacePreset] = useState<'2.5' | '5' | '8' | 'custom'>('2.5');
  const [manualWidthM, setManualWidthM] = useState<string>('3');
  const [manualHeightM, setManualHeightM] = useState<string>('4');
  const [pattern, setPattern] = useState<'grid' | 'staggered' | 'herringbone' | 'basketweave' | 'random'>('grid');
  const [selectedVariantId, setSelectedVariantId] = useState<string>('');
  const [hasScrolledPastCta, setHasScrolledPastCta] = useState(false);
  const [showDesktopQRModal, setShowDesktopQRModal] = useState(false);
  const [copiedQrLink, setCopiedQrLink] = useState(false);
  const touchStartX = useRef<number | null>(null);
  const pageContainerRef = useRef<HTMLDivElement | null>(null);
  const primaryCtaRef = useRef<HTMLDivElement | null>(null);
  const handleLiveARRef = useRef<() => void>(() => {});
  const handleStickyCartRef = useRef<() => void>(() => {});

  useEffect(() => {
    if (!initialProduct) {
      setActiveProduct(null);
      return;
    }
    const cached = initialProduct.id ? fullProductDetailCache.get(initialProduct.id) : undefined;
    setActiveProduct(cached ? { ...initialProduct, ...cached, __fullHydrated: true } : initialProduct);
  }, [initialProduct?.id]);

  const product = activeProduct || initialProduct;

  useEffect(() => {
    const productId = product?.id;
    if (!isOpen || !localAuthMode || !productId || product?.__fullHydrated || product?.sellerId === 'system-preset') {
      return;
    }
    const cached = fullProductDetailCache.get(productId);
    if (cached) {
      setActiveProduct((prev: any) => (prev?.id === productId ? { ...prev, ...cached, __fullHydrated: true } : prev));
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/local-catalog/public-products/${encodeURIComponent(productId)}`);
        if (!res.ok || cancelled) return;
        const data = await res.json();
        const raw = data?.product;
        if (!raw || cancelled) return;
        const patch: Record<string, any> = {
          descriptionFa: raw.description_fa ?? raw.descriptionFa ?? '',
          descriptionEn: raw.description_en ?? raw.descriptionEn ?? '',
        };
        if (Array.isArray(raw.size_variants ?? raw.sizeVariants)) {
          patch.sizeVariants = raw.size_variants ?? raw.sizeVariants;
        }
        if ((raw.ar_aspect_ratio ?? raw.arAspectRatio) !== undefined) {
          patch.arAspectRatio = raw.ar_aspect_ratio ?? raw.arAspectRatio;
        }
        if (raw.unit_label_fa ?? raw.unitLabelFa) patch.unitLabelFa = raw.unit_label_fa ?? raw.unitLabelFa;
        if (raw.unit_label_en ?? raw.unitLabelEn) patch.unitLabelEn = raw.unit_label_en ?? raw.unitLabelEn;
        if (raw.max_order_qty ?? raw.maxOrderQty) patch.maxOrderQty = raw.max_order_qty ?? raw.maxOrderQty;

        fullProductDetailCache.set(productId, patch);
        setActiveProduct((prev: any) =>
          prev?.id === productId ? { ...prev, ...patch, __fullHydrated: true } : prev
        );
      } catch {
        // Keep slim bootstrap summary gracefully if detail fetch fails
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isOpen, product?.id, product?.__fullHydrated, product?.sellerId]);

  useEffect(() => {
    setImageFailed(false);
    setChoice(null);
    setShowReviews(false);
    setImageSlide(0);
    setInquirySent(false);
    setInquiryLoading(false);
    setToastMessage(null);
    setHasScrolledPastCta(false);
    setShowDesktopQRModal(false);
    setCopiedQrLink(false);
    const baseType = resolveBaseType(product?.categorySlug || product?.category, categories);
    setPlacementMode(baseType === 'wall-covering' || baseType === 'table-rug' ? 'wall' : 'floor');
    setSurfacePreset('2.5');
    setManualWidthM('3');
    setManualHeightM('4');
    setPattern('grid');
    setSelectedVariantId(
      Array.isArray(product?.sizeVariants) && product.sizeVariants.length > 0
        ? product.sizeVariants[0].id
        : ''
    );
    setShowARSettings(false);
    if (isOpen && product?.id) {
      loadProductReviews(product.id);
      recordRecentlyViewedProduct(product.id);
    }
  }, [product?.id, isOpen, categories, loadProductReviews]);

  const isFa = language === 'fa';
  const isHeaderVisible = useScrollHeaderVisible(product?.id);

  useEffect(() => {
    if (!isOpen || !product) {
      setHasScrolledPastCta(false);
      return;
    }

    const containerEl = pageContainerRef.current;

    const updateScrollState = () => {
      const ctaEl = primaryCtaRef.current;
      if (!ctaEl) {
        setHasScrolledPastCta(false);
        return;
      }
      const rect = ctaEl.getBoundingClientRect();
      // Once the main Add-to-Cart / Inquiry CTA scrolls out past the top of the viewport, activate sticky glow CTA
      setHasScrolledPastCta(rect.bottom < 72);
    };

    updateScrollState();

    let observer: IntersectionObserver | null = null;
    if (primaryCtaRef.current && typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        () => updateScrollState(),
        { root: containerEl, threshold: [0, 0.1, 0.5, 1] }
      );
      observer.observe(primaryCtaRef.current);
    }

    containerEl?.addEventListener('scroll', updateScrollState, { passive: true });
    window.addEventListener('resize', updateScrollState);

    return () => {
      observer?.disconnect();
      containerEl?.removeEventListener('scroll', updateScrollState);
      window.removeEventListener('resize', updateScrollState);
    };
  }, [isOpen, product?.id]);

  useEffect(() => {
    if (!isOpen || !product || showSingleProductARModal || showDesktopQRModal) {
      setMobileDockAction(null);
      return;
    }

    setMobileDockAction({
      id: 'product-live-ar',
      label: isGeneratingAR
        ? isFa
          ? 'آماده‌سازی...'
          : 'Preparing...'
        : isFa
        ? 'نمایش در محیط'
        : 'View in Room',
      loading: isGeneratingAR,
      disabled: isGeneratingAR,
      variant: 'ar',
      onClick: () => handleLiveARRef.current(),
    });

    return () => {
      setMobileDockAction(null);
    };
  }, [isOpen, product?.id, showSingleProductARModal, showDesktopQRModal, isGeneratingAR, isFa]);

  const orderingRules = product
    ? resolveProductOrderingRules(product, categories)
    : { priceInquiryOnly: false, showLastPriceOnInquiry: false, unitLabelFa: 'عدد', unitLabelEn: 'Unit', maxOrderQty: 99 };
  const sizeVariants: Array<{ id: string; label: string; widthCm: number; heightCm: number; price: number }> =
    Array.isArray(product?.sizeVariants) ? product.sizeVariants : [];
  const selectedVariant =
    sizeVariants.length > 0
      ? sizeVariants.find((v) => v.id === selectedVariantId) || sizeVariants[0]
      : undefined;
  const activePrice = selectedVariant ? selectedVariant.price : product?.price;
  const hasPrice =
    activePrice != null && Number.isFinite(Number(activePrice)) && Number(activePrice) > 0;
  const stockStatus = product ? getEffectiveStockStatus(product) : 'in_stock';
  const isOutOfStock = stockStatus !== 'in_stock';
  const selectedVariantKey = selectedVariant?.id || '';
  const cartLine = product
    ? lines.find((l) => l.productId === product.id && (l.variantId || '') === selectedVariantKey)
    : undefined;
  const cartQty = cartLine?.quantity ?? 0;
  const isInCart = cartQty > 0;
  const isInquiryOnlyCta = orderingRules.priceInquiryOnly || !hasPrice;

  useEffect(() => {
    if (!isOpen || !product || !hasScrolledPastCta || showSingleProductARModal || showDesktopQRModal) {
      setStickyCartDockAction(null);
      return;
    }

    if (isInquiryOnlyCta) {
      setStickyCartDockAction({
        id: 'product-sticky-inquiry',
        label: inquirySent
          ? isFa
            ? '✓ استعلام ثبت شد'
            : '✓ Sent'
          : inquiryLoading
          ? isFa
            ? 'در حال ارسال...'
            : 'Sending...'
          : isFa
          ? 'استعلام قیمت'
          : 'Inquire Price',
        active: true,
        disabled: inquirySent || inquiryLoading,
        loading: inquiryLoading,
        variant: 'inquiry',
        onClick: () => handleStickyCartRef.current(),
      });
    } else {
      setStickyCartDockAction({
        id: 'product-sticky-cart',
        label: isOutOfStock
          ? isFa
            ? 'ناموجود'
            : 'Out of stock'
          : isInCart
          ? isFa
            ? '✓ در سبد (مشاهده)'
            : '✓ In Cart'
          : isFa
          ? 'افزودن به سبد'
          : 'Add to Cart',
        active: true,
        inCart: isInCart,
        disabled: isOutOfStock,
        variant: 'cart',
        onClick: () => handleStickyCartRef.current(),
      });
    }

    return () => {
      setStickyCartDockAction(null);
    };
  }, [
    isOpen,
    product?.id,
    hasScrolledPastCta,
    showSingleProductARModal,
    showDesktopQRModal,
    isInquiryOnlyCta,
    isOutOfStock,
    isInCart,
    inquirySent,
    inquiryLoading,
    isFa,
  ]);

  const effectiveCatSlug = product ? getEffectiveProductCategorySlug(product, categories) : '';
  const visibleCatalogProducts = useMemo(
    () => (allProducts || []).filter((p) => isProductPubliclyVisible(p, suspendedSellerIdsSet)),
    [allProducts, suspendedSellerIdsSet]
  );

  const smartRelatedProducts = useMemo(
    () => buildSmartRelatedProducts(product, visibleCatalogProducts, categories, storeCollections, 4),
    [product, visibleCatalogProducts, categories, storeCollections]
  );

  const { recentProducts } = useRecentlyViewedProducts(visibleCatalogProducts, {
    excludeProductId: product?.id || null,
    limit: 4,
  });

  if (!isOpen || !product) return null;

  const title =
    (isFa ? product.titleFa || product.nameFa : product.titleEn || product.nameEn) ||
    product.titleFa ||
    product.nameFa ||
    product.title ||
    '';
  const sellerName = product.sellerName || product.seller_name || (isFa ? 'فروشگاه همکار' : 'Partner store');
  const seller =
    (product.sellerId ? sellerByUidMap.get(product.sellerId) : undefined) ||
    allUserProfiles.find(profile => profile.displayName === sellerName);
  const categoryDef = resolveCategoryDef(effectiveCatSlug, categories);
  const baseType = resolveBaseType(effectiveCatSlug, categories);
  const isRug = baseType === 'rug';
  const isRepeatable = baseType === 'floor-covering' || baseType === 'wall-covering';
  const officialCollection = product.collectionId
    ? storeCollections.find(c => c.id === product.collectionId)
    : undefined;
  const rating = getProductRating(product.id);
  const image = product.customTextureUrl || product.imageUrl;

  const effectiveWidthCm = selectedVariant?.widthCm ?? product.width;
  const effectiveHeightCm = selectedVariant?.heightCm ?? product.height;
  const tileWidthCm = effectiveWidthCm > 0 ? Number(effectiveWidthCm) : 60;
  const tileHeightCm = effectiveHeightCm > 0 ? Number(effectiveHeightCm) : 60;
  const parsedSurfaceWidthM =
    surfacePreset === 'custom'
      ? Math.max(0.5, Math.min(25, Number(manualWidthM) || 3))
      : Number(surfacePreset);
  const parsedSurfaceHeightM =
    surfacePreset === 'custom'
      ? Math.max(0.5, Math.min(25, Number(manualHeightM) || 4))
      : Number(surfacePreset);

  const discountInfo = resolveEffectiveDiscount({ ...product, price: activePrice }, storeCollections);
  const renewalDaysLeft = getRenewalRemainingDays(product);
  const renewableExpired = isRenewableExpired(product);
  const unitLabel = isFa ? orderingRules.unitLabelFa : orderingRules.unitLabelEn;
  const maxOrderCap = orderingRules.maxOrderQty ?? 99;
  const variantCartPayload = selectedVariant
    ? {
        variantId: selectedVariant.id,
        variantLabel: selectedVariant.label,
        widthCm: selectedVariant.widthCm,
        heightCm: selectedVariant.heightCm,
      }
    : undefined;

  const launchChoice = (chooseMore: boolean) => {
    if (choice === 'decor') onLaunchDecor(product, chooseMore);
    if (choice === 'compare') onLaunchAtelier(product, chooseMore);
    setChoice(null);
  };

  const sellerAllowsDirectChat = Boolean(
    seller && !seller.isSuspended && seller.allowDirectChat === true
  );

  const handleProductChat = () => {
    if (!user) {
      openAuthModal(
        isFa
          ? 'برای گفت‌وگو با فروشنده ابتدا وارد حساب کاربری خود شوید.'
          : 'Please sign in to chat with the seller.'
      );
      return;
    }
    if (user.isSuspended) {
      setToastMessage(
        user.banReason?.trim()
          ? isFa
            ? `حساب کاربری شما مسدود است و امکان ارسال پیام ندارید. دلیل: ${user.banReason.trim()}`
            : `Account suspended: ${user.banReason.trim()}`
          : isFa
          ? 'حساب کاربری شما مسدود است و امکان ارسال پیام ندارید.'
          : 'Your account is suspended.'
      );
      setTimeout(() => setToastMessage(null), 5000);
      return;
    }
    window.dispatchEvent(
      new CustomEvent('npv-open-chat', {
        detail: {
          productRef: {
            id: product.id,
            title,
            sellerName,
            sellerId: product.sellerId,
            imageUrl: image || '',
          },
          requestedSellerId: product.sellerId,
          requestedSellerName: sellerName,
          requestedSellerMode: true,
        },
      })
    );
  };

  const handlePriceInquiry = async () => {
    if (!user) {
      openAuthModal(isFa ? 'برای استعلام قیمت ابتدا وارد حساب کاربری شوید.' : 'Please sign in to request a price.');
      return;
    }
    if (user.isSuspended) {
      setToastMessage(
        user.banReason?.trim()
          ? isFa
            ? `حساب کاربری شما مسدود است و امکان ثبت استعلام ندارید. دلیل: ${user.banReason.trim()}`
            : `Account suspended: ${user.banReason.trim()}`
          : isFa
          ? 'حساب کاربری شما مسدود است و امکان ثبت استعلام ندارید.'
          : 'Your account is suspended.'
      );
      setTimeout(() => setToastMessage(null), 5000);
      return;
    }
    if (inquirySent || inquiryLoading) return;
    setInquiryLoading(true);

    const success = await sendPriceInquiry({
      id: product.id,
      title,
      sellerName,
      sellerId: product.sellerId,
      imageUrl: image,
    });

    setInquiryLoading(false);
    if (success) {
      setInquirySent(true);
      setToastMessage(
        sellerAllowsDirectChat
          ? isFa
            ? `درخواست استعلام قیمت شما ثبت شد و مستقیم برای غرفه «${sellerName}» ارسال گردید.`
            : `Your price inquiry was sent directly to ${sellerName}.`
          : isFa
          ? 'درخواست استعلام قیمت شما ثبت شد و به پشتیبانی مدیریت ارسال گردید.'
          : 'Your price inquiry has been submitted to admin.'
      );
      setTimeout(() => setToastMessage(null), 5000);
    }
  };

  const shareUrl = typeof window !== 'undefined' ? `${window.location.origin}${productPath(product, allUserProfiles, allProducts)}` : '';

  const handleCopyLink = () => {
    try {
      navigator.clipboard.writeText(shareUrl);
      setToastMessage(isFa ? 'لینک مستقیم محصول با موفقیت کپی شد.' : 'Product link copied to clipboard.');
      setTimeout(() => setToastMessage(null), 4000);
      setShowShareModal(false);
    } catch {
      setToastMessage(shareUrl);
    }
  };

  const brandDisplayName =
    (isFa ? siteSettings.brandNameFa : siteSettings.brandNameEn || siteSettings.brandNameFa) ||
    'dotVisionX';

  const handleShareNative = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title,
          text: isFa ? `مشاهده و پرو آنلاین ${title} در ${brandDisplayName}:` : `Check out ${title} on ${brandDisplayName}:`,
          url: shareUrl,
        });
        return;
      } catch {}
    }
    setShowShareModal(true);
  };

  const handleLiveARClick = async () => {
    if (isGeneratingAR) return;
    setIsGeneratingAR(true);
    setToastMessage(
      isFa
        ? 'در حال آماده‌سازی مدل سه‌بعدی و راه‌اندازی دوربین واقعیت افزوده...'
        : 'Preparing 3D model and launching AR camera...'
    );

    try {
      const { generateSingleProductAR, triggerAppleQuickLook } = await import('../utils/singleProductARExporter');
      const result = await generateSingleProductAR({
        ...product,
        width: effectiveWidthCm,
        height: effectiveHeightCm,
        arAspectRatio: product.arAspectRatio ?? null,
        title,
        imageUrl: image || '',
        placementMode,
        repeat: isRepeatable
          ? {
              surfaceSize: parsedSurfaceWidthM,
              surfaceWidthM: parsedSurfaceWidthM,
              surfaceHeightM: parsedSurfaceHeightM,
              tileWidth: tileWidthCm,
              tileHeight: tileHeightCm,
              pattern,
            }
          : undefined,
      });
      setIsGeneratingAR(false);
      setToastMessage(null);
      setArDimensions({ widthMeters: result.widthM, heightMeters: result.heightM });

      if (result.isApple && result.usdzUrl) {
        setArUsdzUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return result.usdzUrl!;
        });
        triggerAppleQuickLook(result.usdzUrl, image || '');
      } else if (result.glbUrl) {
        setArGlbUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return result.glbUrl!;
        });
        setShowSingleProductARModal(true);
      } else {
        onLaunchAR(product);
      }
    } catch (err) {
      console.error('AR Generation failed, falling back:', err);
      setIsGeneratingAR(false);
      setToastMessage(null);
      setToastMessage(isFa ? 'ساخت فایل واقعیت افزوده انجام نشد. لطفاً دوباره تلاش کنید.' : 'Could not create the AR model. Please try again.');
    }
  };

  const handleARTrigger = () => {
    if (!isMobileARCapable()) {
      setShowDesktopQRModal(true);
      return;
    }
    void handleLiveARClick();
  };

  handleLiveARRef.current = handleARTrigger;
  handleStickyCartRef.current = () => {
    if (isInquiryOnlyCta) {
      void handlePriceInquiry();
      return;
    }
    if (isOutOfStock) return;
    if (isInCart) {
      onOpenCart?.();
      return;
    }
    add(product.id, orderingRules.maxOrderQty, variantCartPayload);
  };

  return (
    <div ref={pageContainerRef} className="fixed inset-0 z-50 overflow-y-auto bg-[#f7f6f2] text-[#25332d]" dir={isFa ? 'rtl' : 'ltr'}>
      <SEO
        type="product"
        language={language}
        categoryDef={categoryDef}
        product={{
          id: product.id,
          nameFa: product.titleFa || product.nameFa || title,
          nameEn: product.titleEn || product.nameEn || title,
          type: effectiveCatSlug as any,
          descriptionFa: product.descriptionFa || product.description || '',
          descriptionEn: product.descriptionEn || product.description || product.descriptionFa || '',
          baseColor: '#ffffff',
          accentColor: '#304b3d',
          thumbnailGradient: '',
          imageUrl: image || '',
          customTextureUrl: image || '',
        }}
        price={hasPrice ? Number(activePrice) : null}
        priceInquiryOnly={orderingRules.priceInquiryOnly}
        stockStatus={stockStatus}
        sellerName={sellerName}
        image={image || undefined}
        url={productPath(product, allUserProfiles, allProducts)}
        ratingStats={
          rating.reviewCount > 0
            ? {
                avgRating: rating.avgRating,
                reviewCount: rating.reviewCount,
                reviews: (rating.reviews || []).slice(0, 5).map((r) => ({
                  author: r.userName || (isFa ? 'خریدار' : 'Buyer'),
                  comment: r.comment || '',
                  rating: r.rating,
                  date: r.createdAt
                    ? new Date(r.createdAt).toISOString().split('T')[0]
                    : new Date().toISOString().split('T')[0],
                })),
              }
            : undefined
        }
        seoEntityType="product"
        seoEntityKey={product.id}
      />
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-4 start-1/2 -translate-x-1/2 z-60 flex items-center gap-2 rounded-2xl bg-[#304b3d] px-5 py-3 text-xs font-bold text-white shadow-xl animate-fade-in">
          <Check size={16} />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Top Header */}
      <header className={`sticky top-0 z-10 border-b border-[#e4eae2] bg-[#f7f6f2]/95 backdrop-blur-md ${getScrollHeaderClass(isHeaderVisible)}`}>
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-8">
          <button type="button" onClick={onClose} className="flex min-h-11 shrink-0 items-center gap-1.5 text-xs sm:text-sm font-bold">
            {isFa ? <ArrowRight size={18} /> : <ArrowLeft size={18} />}
            {isFa ? 'بازگشت' : 'Back'}
          </button>
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <TopHeaderTools language={language} onOpenCart={onOpenCart} showCart={false} onAfterNavigate={onClose} />
            {/* Share Button in Header */}
            <button
              type="button"
              onClick={handleShareNative}
              aria-label={isFa ? 'اشتراک‌گذاری محصول' : 'Share product'}
              className="relative flex shrink-0 items-center gap-1.5 rounded-full border border-[#dce4db] bg-white px-2.5 sm:px-3 py-1.5 text-xs font-bold text-[#304b3d] hover:border-[#849a8d] transition"
            >
              <Share2 size={15} />
              <span className="hidden sm:inline">{isFa ? 'اشتراک' : 'Share'}</span>
            </button>

            {onOpenCart && (
              <button
                type="button"
                onClick={onOpenCart}
                aria-label={isFa ? 'سبد خرید' : 'Cart'}
                className="relative flex shrink-0 items-center gap-1.5 rounded-full border border-[#dce4db] bg-white px-2.5 sm:px-3 py-1.5 text-xs font-bold text-[#304b3d] hover:border-[#849a8d] transition"
              >
                <ShoppingBag size={15} />
                <span className="hidden sm:inline">{isFa ? 'سبد' : 'Cart'}</span>
              </button>
            )}
            <span className="text-xs font-bold text-[#78877e] hidden lg:inline whitespace-nowrap">
              {brandDisplayName}
            </span>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto flex max-w-6xl flex-col px-4 pb-28 pt-5 sm:px-8 sm:pt-8">
        <div className="grid gap-7 md:grid-cols-2 md:gap-12">
          {/* Left Column (Image & Compact Visualization Strip) */}
          <div>
            <div
              onTouchStart={event => {
                touchStartX.current = event.touches[0].clientX;
              }}
              onTouchEnd={event => {
                if (touchStartX.current !== null && Math.abs(event.changedTouches[0].clientX - touchStartX.current) > 40) {
                  setImageSlide(current => (current === 0 ? 1 : 0));
                }
                touchStartX.current = null;
              }}
              onClick={() => {
                if (image && !imageFailed) setShowImageZoom(true);
              }}
              className={`group relative flex aspect-square items-center justify-center overflow-hidden rounded-[26px] bg-[#e9eee7] shadow-xs ${
                image && !imageFailed ? 'cursor-zoom-in' : ''
              }`}
            >
              {image && !imageFailed ? (
                <>
                  <ResponsiveImage
                    src={image}
                    alt={title}
                    priority
                    proxyFallback
                    widths={[640, 800, 1200, 1600]}
                    defaultWidth={1200}
                    sizes="(max-width: 768px) 100vw, 50vw"
                    referrerPolicy="no-referrer"
                    className={`h-full w-full transition-transform duration-300 group-hover:scale-[1.02] ${
                      imageSlide === 0 ? 'object-cover' : 'object-contain'
                    }`}
                    onAllFailed={() => setImageFailed(true)}
                  />
                  <button
                    type="button"
                    onClick={e => {
                      e.stopPropagation();
                      setShowImageZoom(true);
                    }}
                    aria-label={isFa ? 'بزرگ‌نمایی تصویر محصول' : 'Zoom product image'}
                    className="absolute bottom-3 end-3 inline-flex min-h-9 items-center gap-1.5 rounded-full border border-white/40 bg-black/60 backdrop-blur-sm px-3.5 py-1.5 text-[11px] font-bold text-white shadow-sm hover:bg-black/80 transition cursor-pointer"
                  >
                    <ZoomIn size={14} />
                    <span>{isFa ? 'بزرگ‌نمایی' : 'Zoom'}</span>
                  </button>
                </>
              ) : (
                <ImageOff size={36} className="text-[#9aae9e]" />
              )}
            </div>

            {/* View Mode Switcher */}
            <div className="mt-3 flex justify-center gap-2">
              <button
                type="button"
                aria-pressed={imageSlide === 0}
                onClick={() => setImageSlide(0)}
                className={`min-h-10 rounded-full border px-4 text-xs font-bold transition ${
                  imageSlide === 0 ? 'bg-[#304b3d] text-white border-[#304b3d]' : 'bg-white border-[#dce4db]'
                }`}
              >
                {isFa ? 'نمای نزدیک' : 'Close view'}
              </button>
              <button
                type="button"
                aria-pressed={imageSlide === 1}
                onClick={() => setImageSlide(1)}
                className={`min-h-10 rounded-full border px-4 text-xs font-bold transition ${
                  imageSlide === 1 ? 'bg-[#304b3d] text-white border-[#304b3d]' : 'bg-white border-[#dce4db]'
                }`}
              >
                {isFa ? 'تصویر کامل' : 'Full image'}
              </button>
            </div>

            <ProductArToolbar
              isFa={isFa}
              isRug={isRug}
              isRepeatable={isRepeatable}
              isGeneratingAR={isGeneratingAR}
              showARSettings={showARSettings}
              onToggleARSettings={() => setShowARSettings((open) => !open)}
              onTriggerLiveAR={handleARTrigger}
              onChooseCompare={() => setChoice('compare')}
              onChooseDecor={() => setChoice('decor')}
              placementMode={placementMode}
              onChangePlacementMode={setPlacementMode}
              pattern={pattern}
              onChangePattern={setPattern}
              surfacePreset={surfacePreset}
              onChangeSurfacePreset={setSurfacePreset}
              manualWidthM={manualWidthM}
              onChangeManualWidthM={setManualWidthM}
              manualHeightM={manualHeightM}
              onChangeManualHeightM={setManualHeightM}
              tileWidthCm={tileWidthCm}
              tileHeightCm={tileHeightCm}
            />
          </div>

          {/* Right Column (Product Info, Price & Actions) */}
          <div>
            <p className="text-xs font-bold text-[#a18b67]">
              {isFa ? 'محصول فروشگاه همکار' : 'Partner store product'}
            </p>
            <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
              <h1 className="text-2xl font-black leading-snug sm:text-3xl text-[#1e2a24] flex-1 min-w-0">
                {title}
              </h1>
              <button
                type="button"
                onClick={handleProductChat}
                className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border border-[#304b3d]/25 bg-[#edf3ed] px-3.5 py-2 text-xs font-bold text-[#243b2f] transition hover:border-[#304b3d] hover:bg-[#dfe9df] active:scale-95 cursor-pointer"
              >
                <MessageSquare size={15} className="shrink-0 text-[#304b3d]" />
                <span>{isFa ? 'چت با فروشنده' : 'Chat with Seller'}</span>
              </button>
            </div>

            {sizeVariants.length > 0 && (
              <div className="mt-4 space-y-2">
                <p className="text-xs font-bold text-[#62756a]">
                  {isFa ? 'انتخاب سایز و ابعاد موجود:' : 'Select Available Size:'}
                </p>
                <div className="flex flex-wrap gap-2">
                  {sizeVariants.map((variant) => {
                    const isSelectedVar = selectedVariant?.id === variant.id;
                    return (
                      <button
                        key={variant.id}
                        type="button"
                        onClick={() => setSelectedVariantId(variant.id)}
                        className={`rounded-xl border px-3.5 py-2 text-start transition cursor-pointer ${
                          isSelectedVar
                            ? 'border-[#304b3d] bg-[#304b3d] text-white shadow-xs'
                            : 'border-[#dce4db] bg-white text-[#25332d] hover:border-[#304b3d]'
                        }`}
                      >
                        <span className="block text-xs font-black">{variant.label}</span>
                        <span className={`block text-[10px] tabular-nums mt-0.5 ${isSelectedVar ? 'text-emerald-100' : 'text-[#78877e]'}`}>
                          {variant.widthCm}×{variant.heightCm} {isFa ? 'سانتی‌متر' : 'cm'}
                          {!orderingRules.priceInquiryOnly && variant.price > 0
                            ? ` · ${variant.price.toLocaleString(isFa ? 'fa-IR' : 'en-US')} ${isFa ? 'تومان' : 'T'}`
                            : ''}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Seller & Favorite */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => onViewSellerBoutique?.(seller?.uid || sellerName)}
                className="flex items-center gap-2 text-sm font-bold text-[#446250] hover:underline"
              >
                <Store size={18} />
                <span>{sellerName}</span>
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleShareNative}
                  aria-label={isFa ? 'اشتراک‌گذاری' : 'Share'}
                  className="flex min-h-11 items-center gap-1.5 rounded-full border border-[#dce4db] bg-white px-3.5 text-xs font-bold text-[#304b3d] hover:border-[#849a8d] transition"
                >
                  <Share2 size={16} />
                  <span>{isFa ? 'اشتراک' : 'Share'}</span>
                </button>

                <button
                  type="button"
                  aria-pressed={favoriteIdSet.has(product.id)}
                  onClick={() => toggleFavorite(product.id)}
                  className="flex min-h-11 items-center gap-2 rounded-full border border-[#dce4db] bg-white px-4 text-xs font-bold hover:border-[#849a8d] transition"
                >
                  <Heart
                    size={17}
                    className={favoriteIdSet.has(product.id) ? 'fill-rose-500 text-rose-500' : ''}
                  />
                  <span>{isFa ? 'علاقه‌مندی' : 'Favorite'}</span>
                </button>
              </div>
            </div>

            {/* ============================================================== */}
            {/* PRICE & PRICE INQUIRY SECTION                                  */}
            {/* ============================================================== */}
            <div className="mt-6 rounded-2xl border border-[#e3e9e1] bg-white p-5 shadow-2xs">
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs font-bold text-[#78877e]">
                  {orderingRules.priceInquiryOnly
                    ? isFa
                      ? 'وضعیت قیمت در این دسته‌بندی'
                      : 'Category Pricing Policy'
                    : isFa
                    ? 'قیمت اعلام‌شده فروشگاه'
                    : 'Store price'}
                </p>
                {!orderingRules.priceInquiryOnly && hasPrice && discountInfo.hasDiscount ? (
                  <span className="rounded-xl bg-rose-600 px-2.5 py-0.5 text-[11px] font-black text-white tabular-nums">
                    {isFa
                      ? `${discountInfo.discountPercent.toLocaleString('fa-IR')}٪ تخفیف (${
                          discountInfo.source === 'collection' ? 'کالکشن' : 'محصول'
                        })`
                      : `${discountInfo.discountPercent}% OFF (${discountInfo.source})`}
                  </span>
                ) : orderingRules.priceInquiryOnly || !hasPrice ? (
                  <span className="rounded-xl bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                    {isFa ? 'نیازمند استعلام قیمت' : 'Price Inquiry Required'}
                  </span>
                ) : null}
              </div>

              {orderingRules.priceInquiryOnly || !hasPrice ? (
                <div className="mt-3 flex flex-col gap-2.5">
                  {orderingRules.priceInquiryOnly && orderingRules.showLastPriceOnInquiry && hasPrice ? (
                    <div className="rounded-xl border border-amber-200 bg-amber-50/75 p-3.5 text-xs leading-6 text-[#3d3420]">
                      <p className="font-bold">
                        {isFa
                          ? `آخرین قیمت ثبت‌شده برای این کالا ${Number(activePrice).toLocaleString('fa-IR')} تومان بوده ولی با توجه به تغییرات قیمت، برای داشتن قیمت جدید روی دکمه استعلام قیمت کلیک کنید.`
                          : `The last recorded price for this item was ${Number(activePrice).toLocaleString('en-US')} tomans, however due to price fluctuations please click the Price Inquiry button below for the latest quote.`}
                      </p>
                      <p className="mt-1.5 text-[11px] text-[#6d5c38]">
                        {sellerAllowsDirectChat
                          ? isFa
                            ? `درخواست شما مستقیم به چت غرفه «${sellerName}» ارسال می‌شود.`
                            : `Your inquiry will be sent directly to ${sellerName}.`
                          : isFa
                          ? 'درخواست شما برای بررسی و اعلام قیمت روز به مدیریت ارسال می‌شود.'
                          : 'Your inquiry will be routed to admin support.'}
                      </p>
                    </div>
                  ) : (
                    <p className="text-xs text-[#697870] leading-6">
                      {sellerAllowsDirectChat
                        ? isFa
                          ? `قیمت این محصول به صورت استعلامی ثبت شده است. با زدن دکمه زیر، درخواست شما مستقیم در چت غرفه «${sellerName}» ثبت می‌شود.`
                          : `Price is determined on demand. Click below to message ${sellerName} directly.`
                        : isFa
                        ? 'قیمت این محصول با توجه به تغییرات بازار یا ابعاد سفارشی به صورت استعلامی است. با زدن دکمه زیر، درخواست شما فوراً به پشتیبانی مدیریت ارسال می‌شود.'
                        : 'Price for this item is quoted on demand. Click below to submit an instant inquiry to admin support.'}
                    </p>
                  )}

                  <div ref={primaryCtaRef}>
                    <button
                      type="button"
                      disabled={inquirySent || inquiryLoading}
                      onClick={handlePriceInquiry}
                      className={`mt-1 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl px-5 text-sm font-bold transition shadow-xs cursor-pointer ${
                        inquirySent
                          ? 'bg-emerald-600 text-white cursor-default'
                          : 'bg-[#a18b67] text-white hover:bg-[#8f7956]'
                      }`}
                    >
                    {inquiryLoading ? (
                      <span className="flex items-center gap-2">
                        <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                        <span>{isFa ? 'در حال ارسال استعلام...' : 'Sending inquiry...'}</span>
                      </span>
                    ) : inquirySent ? (
                      <span className="flex items-center gap-2">
                        <Check size={18} />
                        <span>
                          {sellerAllowsDirectChat
                            ? isFa
                              ? '✓ درخواست استعلام مستقیم به غرفه ارسال شد'
                              : '✓ Price Inquiry Sent to Store'
                            : isFa
                            ? '✓ درخواست استعلام برای مدیریت ارسال شد'
                            : '✓ Price Inquiry Submitted to Admin'}
                        </span>
                      </span>
                    ) : (
                      <span className="flex items-center gap-2">
                        <MessageSquare size={17} />
                        <span>{isFa ? 'استعلام قیمت' : 'Inquire Price'}</span>
                      </span>
                    )}
                    </button>
                  </div>
                </div>
              ) : discountInfo.hasDiscount && discountInfo.originalPrice != null && discountInfo.finalPrice != null ? (
                <div className="mt-2 space-y-1.5">
                  <div className="flex flex-wrap items-baseline gap-3 tabular-nums">
                    <span className="text-sm font-bold text-[#8a998e] line-through">
                      {discountInfo.originalPrice.toLocaleString(isFa ? 'fa-IR' : 'en-US')} {isFa ? 'تومان' : 'tomans'}
                    </span>
                    <span className="text-2xl font-black text-rose-700">
                      {discountInfo.finalPrice.toLocaleString(isFa ? 'fa-IR' : 'en-US')} {isFa ? 'تومان' : 'tomans'}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-emerald-700 tabular-nums">
                    <span>
                      {isFa
                        ? `سود شما: ${discountInfo.savingsAmount.toLocaleString('fa-IR')} تومان`
                        : `You save ${discountInfo.savingsAmount.toLocaleString('en-US')} T`}
                    </span>
                    {discountInfo.endsAt && (
                      <span className="text-[#78877e]">
                        · {isFa ? 'اعتبار تا' : 'Ends'}: {new Date(discountInfo.endsAt).toLocaleDateString(isFa ? 'fa-IR' : 'en-US')}
                      </span>
                    )}
                  </div>
                </div>
              ) : (
                <p className="mt-2 text-2xl font-black text-[#304b3d] tabular-nums">
                  {Number(activePrice).toLocaleString(isFa ? 'fa-IR' : 'en-US')} {isFa ? 'تومان' : 'tomans'}
                  <span className="ms-2 text-xs font-bold text-[#78877e]">/ {unitLabel}</span>
                </p>
              )}
            </div>

            {/* Stock Status Notice Banner if Out of Stock */}
            {isOutOfStock && (
              <div
                className={`mt-4 rounded-2xl border p-3.5 text-xs font-bold leading-6 ${
                  stockStatus === 'out_of_stock_permanent' || renewableExpired
                    ? 'border-rose-200 bg-rose-50 text-rose-800'
                    : 'border-amber-200 bg-amber-50 text-amber-900'
                }`}
              >
                {stockStatus === 'out_of_stock_permanent'
                  ? isFa
                    ? 'این محصول به‌صورت دائمی ناموجود و از نمایش عمومی مشتریان مخفی شده است.'
                    : 'This product is permanently out of stock and hidden from public storefront.'
                  : renewableExpired
                  ? isFa
                    ? 'مهلت ۱ ماهه تمدید موجودی این محصول به پایان رسیده است و برای مشتریان نمایش داده نمی‌شود.'
                    : 'The 30-day renewal window for this out-of-stock item has expired.'
                  : isFa
                  ? `ناموجود موقت (در انتظار تمدید موجودی توسط فروشنده${renewalDaysLeft != null ? ` · ${renewalDaysLeft.toLocaleString('fa-IR')} روز تا پایان مهلت` : ''})`
                  : `Temporarily out of stock${renewalDaysLeft != null ? ` (${renewalDaysLeft} days remaining to restock)` : ''}`}
              </div>
            )}

            {/* Selection Basket Action + Toggleable Add/Cancel + Unit Stepper */}
            {!orderingRules.priceInquiryOnly && (
              <div className="mt-4 space-y-2">
                <div ref={primaryCtaRef} className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isOutOfStock}
                    onClick={() => {
                      if (isInCart) {
                        remove(product.id, selectedVariant?.id);
                      } else {
                        add(product.id, orderingRules.maxOrderQty, variantCartPayload);
                      }
                    }}
                    className={`min-h-12 flex-1 rounded-xl px-5 text-sm font-bold transition shadow-sm cursor-pointer ${
                      isOutOfStock
                        ? 'bg-[#dce4db] text-[#64756d] cursor-not-allowed'
                        : isInCart
                        ? 'border-2 border-[#304b3d] bg-[#edf5ef] text-[#243b2f] hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700'
                        : 'bg-[#304b3d] text-white hover:bg-[#405f4d]'
                    }`}
                  >
                    {isOutOfStock
                      ? isFa
                        ? 'در حال حاضر ناموجود است'
                        : 'Currently Out of Stock'
                      : isInCart
                      ? isFa
                        ? '✓ در سبد انتخاب (کلیک مجدد برای لغو)'
                        : '✓ In Basket (Click again to remove)'
                      : isFa
                      ? `افزودن به سبد انتخاب`
                      : `Add to selection basket`}
                  </button>

                  {!isOutOfStock && (
                    <div className="flex min-h-12 items-center rounded-xl border border-[#dce4db] bg-white px-1.5 shadow-2xs">
                      <button
                        type="button"
                        disabled={!isInCart}
                        onClick={() => {
                          if (cartQty <= 1) remove(product.id, selectedVariant?.id);
                          else setQuantity(product.id, cartQty - 1, orderingRules.maxOrderQty, selectedVariant?.id);
                        }}
                        aria-label={isFa ? 'کاهش تعداد' : 'Decrease quantity'}
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-[#304b3d] hover:bg-[#eef4ec] disabled:opacity-35 transition cursor-pointer"
                      >
                        <Minus size={15} />
                      </button>

                      <span className="min-w-16 px-2 text-center text-xs font-black text-[#1e2a24] tabular-nums">
                        {(cartQty || 0).toLocaleString(isFa ? 'fa-IR' : 'en-US')} {unitLabel}
                      </span>

                      <button
                        type="button"
                        disabled={cartQty >= maxOrderCap}
                        onClick={() => {
                          if (!isInCart) add(product.id, orderingRules.maxOrderQty, variantCartPayload);
                          else setQuantity(product.id, cartQty + 1, orderingRules.maxOrderQty, selectedVariant?.id);
                        }}
                        aria-label={isFa ? 'افزایش تعداد' : 'Increase quantity'}
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-[#304b3d] hover:bg-[#eef4ec] disabled:opacity-35 transition cursor-pointer"
                      >
                        <Plus size={15} />
                      </button>
                    </div>
                  )}

                  {isInCart && !isOutOfStock && onOpenCart && (
                    <button
                      type="button"
                      onClick={onOpenCart}
                      className="min-h-12 rounded-xl border border-[#304b3d] bg-white px-4 text-xs font-bold text-[#304b3d] hover:bg-[#edf4eb] transition cursor-pointer"
                    >
                      {isFa ? 'مشاهده سبد' : 'View Basket'}
                    </button>
                  )}
                </div>

                {!isOutOfStock && (
                  <p className="text-[11px] font-medium text-[#6e8074] tabular-nums">
                    {orderingRules.maxOrderQty === 1
                      ? isFa
                        ? `واحد سفارش: ${unitLabel} · محصول تک‌عددی (حداکثر ۱ ${unitLabel} در هر سفارش)`
                        : `Unit: ${unitLabel} · Unique piece (max 1 ${unitLabel} per order)`
                      : orderingRules.maxOrderQty != null
                      ? isFa
                        ? `واحد سفارش: ${unitLabel} · سقف مجاز: حداکثر ${orderingRules.maxOrderQty.toLocaleString('fa-IR')} ${unitLabel} در هر سفارش`
                        : `Unit: ${unitLabel} · Limit: max ${orderingRules.maxOrderQty} ${unitLabel} per order`
                      : isFa
                      ? `واحد محاسبه و سفارش: ${unitLabel}`
                      : `Order unit: ${unitLabel}`}
                  </p>
                )}
              </div>
            )}

            {/* Description */}
            <p className="mt-5 whitespace-pre-line text-sm leading-8 text-[#66786d]">
              {(isFa ? product.descriptionFa : product.descriptionEn || product.descriptionFa) ||
                (isFa ? 'توضیحاتی برای این محصول ثبت نشده است.' : 'No description provided.')}
            </p>

            {/* Specs Grid */}
            <div className="mt-6 grid grid-cols-2 gap-3">
              {categoryDef && (
                <div className="rounded-xl bg-white p-3 border border-[#edf2eb]">
                  <span className="block text-xs text-[#8b9b90]">{isFa ? 'دسته‌بندی' : 'Category'}</span>
                  <span className="mt-1 block text-sm font-bold">{isFa ? categoryDef.nameFa : categoryDef.nameEn}</span>
                </div>
              )}
              {officialCollection && (
                <div className="rounded-xl bg-white p-3 border border-[#edf2eb]">
                  <span className="block text-xs text-[#8b9b90]">{isFa ? 'کالکشن غرفه' : 'Store Collection'}</span>
                  <span className="mt-1 block text-sm font-bold">{isFa ? officialCollection.nameFa : officialCollection.nameEn || officialCollection.nameFa}</span>
                </div>
              )}
              {product.material && (
                <div className="rounded-xl bg-white p-3 border border-[#edf2eb]">
                  <span className="block text-xs text-[#8b9b90]">{isFa ? 'جنس' : 'Material'}</span>
                  <span className="mt-1 block text-sm font-bold">{product.material}</span>
                </div>
              )}
              {effectiveWidthCm > 0 && effectiveHeightCm > 0 && (
                <div className="rounded-xl bg-white p-3 border border-[#edf2eb]">
                  <span className="block text-xs text-[#8b9b90]">{isFa ? 'ابعاد' : 'Dimensions'}</span>
                  <span className="mt-1 block text-sm font-bold tabular-nums">
                    {effectiveWidthCm} × {effectiveHeightCm} {isFa ? 'سانتی‌متر' : 'cm'}
                  </span>
                </div>
              )}
              {product.color && (
                <div className="rounded-xl bg-white p-3 border border-[#edf2eb]">
                  <span className="block text-xs text-[#8b9b90]">{isFa ? 'رنگ' : 'Color'}</span>
                  <span className="mt-1 block text-sm font-bold">{product.color}</span>
                </div>
              )}
            </div>

            {/* Tags */}
            {Array.isArray(product.tags) && product.tags.filter((t: string) => !(officialCollection && t.startsWith('collection:'))).length > 0 && (
              <div className="mt-4 flex flex-wrap gap-2">
                {product.tags
                  .filter((t: string) => !(officialCollection && t.startsWith('collection:')))
                  .map((tag: string) => (
                    <span
                      key={tag}
                      className="rounded-full bg-white px-3 py-1 text-xs text-[#73877a] border border-[#e3e9e1]"
                    >
                      {tag.startsWith('collection:') ? `${isFa ? 'کالکشن' : 'Collection'}: ${tag.slice(11)}` : tag}
                    </span>
                  ))}
              </div>
            )}
          </div>
        </div>

        {/* Related Cross-Sell Pairings & Recently Viewed Products */}
        <RelatedProductsSection
          isFa={isFa}
          smartRelated={smartRelatedProducts}
          recentProducts={recentProducts}
          categories={categories}
          storeCollections={storeCollections}
          onSelectItem={(selected) => {
            setActiveProduct(selected);
            onSelectProduct?.(selected);
            pageContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />

        {/* Rich Customer Reviews Section (Rating Chart, Filters, Verified Buyer & Photos) */}
        <ProductReviewsSection
          reviews={rating.reviews}
          language={language}
          productTitle={title}
          onOpenReviewModal={() => setShowReviews(true)}
        />

        {/* Public Buyer Q&A Section */}
        <ProductQASection
          productId={product.id}
          sellerId={product.sellerId}
          language={language}
        />

        {seller?.companySlogan && (
          <p className="mt-8 text-xs text-[#78877e] border-t border-[#edf2ea] pt-4">{seller.companySlogan}</p>
        )}
      </main>

      {/* Product Image Zoom Lightbox */}
      <ProductImageZoomModal
        isOpen={showImageZoom}
        onClose={() => setShowImageZoom(false)}
        images={image ? [image] : []}
        title={title}
        isFa={isFa}
      />

      {/* Reviews Modal */}
      {showReviews && (
        <ProductReviewsModal
          isOpen
          onClose={() => setShowReviews(false)}
          productId={product.id}
          productTitle={title}
          sellerId={product.sellerId || 'system-preset'}
          sellerName={sellerName}
          language={language}
        />
      )}

      <ProductShareAndQrModals
        isFa={isFa}
        title={title}
        brandName={brandDisplayName}
        image={image}
        shareUrl={shareUrl}
        choice={choice}
        onLaunchChoice={launchChoice}
        onCloseChoice={() => setChoice(null)}
        showShareModal={showShareModal}
        onCloseShareModal={() => setShowShareModal(false)}
        onCopyLink={handleCopyLink}
        showDesktopQRModal={showDesktopQRModal}
        onCloseDesktopQRModal={() => setShowDesktopQRModal(false)}
        copiedQrLink={copiedQrLink}
        onCopyQrLink={() => {
          try {
            navigator.clipboard.writeText(shareUrl);
            setCopiedQrLink(true);
            setTimeout(() => setCopiedQrLink(false), 2000);
          } catch {}
        }}
        showSingleProductARModal={showSingleProductARModal}
        arGlbUrl={arGlbUrl}
        arUsdzUrl={arUsdzUrl}
        arDimensions={arDimensions}
        placementMode={placementMode}
        isRepeatable={isRepeatable}
        onCloseARModal={() => {
          setShowSingleProductARModal(false);
          if (arGlbUrl) URL.revokeObjectURL(arGlbUrl);
          setArGlbUrl(null);
        }}
      />
    </div>
  );
}
