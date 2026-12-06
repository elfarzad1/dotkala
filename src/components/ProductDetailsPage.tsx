import { useEffect, useMemo, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  ArrowLeft,
  ArrowRight,
  Box,
  Camera,
  Check,
  Copy,
  Heart,
  ImageOff,
  Layers,
  LayoutGrid,
  MessageSquare,
  QrCode,
  Share2,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Store,
  ChevronLeft,
  ChevronRight,
  Send,
  Minus,
  Plus,
  X,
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
import AndroidAREngine from './arcamera/AndroidAREngine';
import { getScrollHeaderClass, useScrollHeaderVisible } from '../utils/useScrollHeaderVisible';
import ResponsiveImage from './common/ResponsiveImage';
import {
  resolveBaseType,
  resolveCategoryDef,
  getEffectiveProductCategorySlug,
  resolveProductOrderingRules,
} from '../utils/productCategories';
import { setMobileDockAction, setStickyCartDockAction } from '../utils/mobileBottomDock';

function isMobileARCapable(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = (navigator.userAgent || navigator.vendor || (window as any).opera || '').toLowerCase();
  const isAndroidOrIOS = /android|iphone|ipad|ipod/.test(ua);
  const isIPadOS = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  const isCoarsePointer =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  return isAndroidOrIOS || isIPadOS || (isCoarsePointer && navigator.maxTouchPoints > 0);
}
import {
  getEffectiveStockStatus,
  getRenewalRemainingDays,
  isProductPubliclyVisible,
  isRenewableExpired,
} from '../utils/productVisibility';
import { resolveEffectiveDiscount } from '../utils/discount';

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
  } = useCatalog();
  const { getProductRating, loadProductReviews } = useReviews();
  const { lines, add, setQuantity, remove } = useCart();
  const { sendPriceInquiry } = useContactMessages();

  const [activeProduct, setActiveProduct] = useState<any>(initialProduct);
  const [choice, setChoice] = useState<'decor' | 'compare' | null>(null);
  const [showReviews, setShowReviews] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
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
  const relatedProducts = useMemo(() => {
    if (!product) return [];
    const curId = product.id;
    const curSellerId = product.sellerId;
    return (allProducts || [])
      .filter(
        p =>
          p.id !== curId &&
          isProductPubliclyVisible(p, suspendedSellerIdsSet) &&
          (getEffectiveProductCategorySlug(p, categories) === effectiveCatSlug || p.sellerId === curSellerId)
      )
      .slice(0, 8);
  }, [allProducts, product?.id, product?.sellerId, effectiveCatSlug, categories, suspendedSellerIdsSet]);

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

  const handleShareNative = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title,
          text: isFa ? `مشاهده و پرو آنلاین ${title} در پاساژ دکوراسیون dotVisionX:` : `Check out ${title} on dotVisionX Decor:`,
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
              {isFa ? 'دات‌کالا' : 'Dotkala'}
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
              className="flex aspect-square items-center justify-center overflow-hidden rounded-[26px] bg-[#e9eee7] shadow-xs"
            >
              {image && !imageFailed ? (
                <ResponsiveImage
                  src={image}
                  alt={title}
                  priority
                  proxyFallback
                  widths={[640, 800, 1200, 1600]}
                  defaultWidth={1200}
                  sizes="(max-width: 768px) 100vw, 50vw"
                  referrerPolicy="no-referrer"
                  className={`h-full w-full ${imageSlide === 0 ? 'object-cover' : 'object-contain'}`}
                  onAllFailed={() => setImageFailed(true)}
                />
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

            {/* ============================================================== */}
            {/* HIGHLIGHTED LIVE ROOM VIEW & STUDIO TOOLBAR (UNDER IMAGE)      */}
            {/* ============================================================== */}
            <div className="mt-5 rounded-[24px] border-2 border-[#304b3d]/30 bg-gradient-to-b from-white via-[#f7faf6] to-[#ebf2e9] p-4 sm:p-5 shadow-md">
              <div className="flex items-center justify-between gap-2 mb-3">
                <span className="text-xs font-black text-[#243b2f] flex items-center gap-1.5">
                  <Sparkles size={16} className="text-[#a18b67]" />
                  <span>{isFa ? 'نمایش زنده در محیط واقعی منزل' : 'Live Room View & 3D Studio'}</span>
                </span>
                <span className="rounded-lg bg-[#304b3d] px-2.5 py-0.5 text-[10px] font-black text-white">
                  {isFa ? 'پرو هوشمند' : 'Live View'}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {/* 1. Live Room View (Primary Highlight) */}
                <button
                  type="button"
                  onClick={handleARTrigger}
                  disabled={isGeneratingAR}
                  className="flex min-h-13 shrink-0 items-center gap-2.5 rounded-xl border-2 border-[#304b3d] bg-gradient-to-r from-[#243b2f] via-[#304b3d] to-[#3f5f4d] px-3.5 py-2.5 text-start text-xs font-black text-white shadow-sm hover:brightness-105 active:scale-[0.99] transition disabled:opacity-60 cursor-pointer"
                >
                  {isGeneratingAR ? (
                    <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin shrink-0" />
                  ) : (
                    <Camera size={20} className="text-amber-200 shrink-0" />
                  )}
                  <div>
                    <span className="block">
                      {isGeneratingAR
                        ? (isFa ? 'در حال آماده‌سازی نمایش...' : 'Preparing view...')
                        : (isFa ? 'نمایش در محیط شما' : 'View in Your Space')}
                    </span>
                    <span className="block text-[10px] font-medium text-emerald-100">
                      {isFa ? 'مشاهده زنده محصول با دوربین گوشی' : 'Instant camera preview'}
                    </span>
                  </div>
                </button>

                {/* 2. Compare Atelier */}
                <button
                  type="button"
                  onClick={() => setChoice('compare')}
                  className="flex min-h-13 shrink-0 items-center gap-2.5 rounded-xl border border-[#b9cbbd] bg-white px-3.5 py-2.5 text-start text-xs font-bold text-[#25332d] shadow-2xs hover:border-[#304b3d] hover:bg-[#f4f8f3] transition cursor-pointer"
                >
                  <Layers size={19} className="text-[#304b3d] shrink-0" />
                  <div>
                    <span className="block">{isFa ? 'آتلیه و مقایسه طرح‌ها' : 'Compare Atelier'}</span>
                    <span className="block text-[10px] font-normal text-[#6d7f74]">
                      {isFa ? 'بررسی هم‌زمان چند محصول' : 'Compare with others'}
                    </span>
                  </div>
                </button>

                {/* 3. Room Decor Fitting (for Rugs) */}
                {isRug && (
                  <button
                    type="button"
                    onClick={() => setChoice('decor')}
                    className="flex min-h-13 shrink-0 items-center gap-2.5 rounded-xl border border-[#b9cbbd] bg-white px-3.5 py-2.5 text-start text-xs font-bold text-[#25332d] shadow-2xs hover:border-[#304b3d] hover:bg-[#f4f8f3] transition cursor-pointer"
                  >
                    <LayoutGrid size={19} className="text-[#8a6f42] shrink-0" />
                    <div>
                      <span className="block">{isFa ? 'پرو در دکور آماده' : 'Room Scene Fitting'}</span>
                      <span className="block text-[10px] font-normal text-[#6d7f74]">
                        {isFa ? 'زیر پایه مبل و سالن' : 'In furnished scene'}
                      </span>
                    </div>
                  </button>
                )}

                {/* 4. Layout Mode Settings (renamed from 3D Simulator) */}
                <button
                  type="button"
                  onClick={() => setShowARSettings(open => !open)}
                  aria-expanded={showARSettings}
                  className={`flex min-h-13 shrink-0 items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-start text-xs font-bold shadow-2xs transition cursor-pointer ${
                    showARSettings
                      ? 'border-[#304b3d] bg-[#edf5ef] text-[#243b2f]'
                      : 'border-[#b9cbbd] bg-white text-[#25332d] hover:border-[#304b3d] hover:bg-[#f4f8f3]'
                  }`}
                >
                  <Box size={19} className="text-[#304b3d] shrink-0" />
                  <div>
                    <span className="block">{isFa ? 'تغییر حالت چیدمان و اندازه' : 'Layout Mode & Surface Size'}</span>
                    <span className="block text-[10px] font-normal text-[#6d7f74]">
                      {isFa ? 'تنظیم جهت نمایش، چیدمان و متراژ' : 'Configure placement, layout & size'}
                    </span>
                  </div>
                </button>
              </div>
              {showARSettings && <div className="mt-4 space-y-4 rounded-xl border border-[#dce4db] bg-[#f7f9f6] p-4">
                <div>
                  <p className="mb-2 text-xs font-bold">{isFa ? 'جهت نمایش در فضای شما' : 'Placement in your space'}</p>
                  <div className="grid grid-cols-2 gap-2">
                    {(['floor', 'wall'] as const).map(mode => <button type="button" key={mode} aria-pressed={placementMode === mode} onClick={() => setPlacementMode(mode)} className={`min-h-11 rounded-xl border px-3 text-xs font-bold ${placementMode === mode ? 'border-[#304b3d] bg-[#304b3d] text-white' : 'border-[#dce4db] bg-white'}`}>{mode === 'floor' ? (isFa ? 'افقی (زمین)' : 'Horizontal (floor)') : (isFa ? 'عمودی (دیوار)' : 'Vertical (wall)')}</button>)}
                  </div>
                </div>
                {isRepeatable && <>
                  <label className="block text-xs font-bold">{isFa ? 'نوع چیدمان' : 'Layout pattern'}
                    <select value={pattern} onChange={e => setPattern(e.target.value as typeof pattern)} className="mt-2 min-h-11 w-full rounded-xl border border-[#dce4db] bg-white px-3">
                      <option value="grid">{isFa ? 'ساده' : 'Grid'}</option><option value="staggered">{isFa ? 'آجری' : 'Staggered'}</option><option value="herringbone">{isFa ? 'جناغی' : 'Herringbone'}</option><option value="basketweave">{isFa ? 'حصیری' : 'Basketweave'}</option><option value="random">{isFa ? 'تصادفی' : 'Random'}</option>
                    </select>
                  </label>
                  <label className="block text-xs font-bold">{isFa ? 'اندازه سطح ساخته‌شده' : 'Generated surface size'}
                    <select value={surfacePreset} onChange={e => setSurfacePreset(e.target.value as '2.5' | '5' | '8' | 'custom')} className="mt-2 min-h-11 w-full rounded-xl border border-[#dce4db] bg-white px-3">
                      {[2.5, 5, 8].map(size => <option key={size} value={String(size)}>{size} × {size} {isFa ? 'متر' : 'm'}</option>)}
                      <option value="custom">{isFa ? 'اندازه دستی (دلخواه)' : 'Manual custom size'}</option>
                    </select>
                  </label>
                  {surfacePreset === 'custom' && (
                    <div className="grid grid-cols-2 gap-2">
                      <label className="text-xs font-bold">
                        {isFa ? 'عرض سطح (متر)' : 'Surface width (m)'}
                        <input
                          type="number"
                          step="0.1"
                          min="0.5"
                          max="25"
                          value={manualWidthM}
                          onChange={e => setManualWidthM(e.target.value)}
                          className="mt-1.5 min-h-11 w-full rounded-xl border border-[#dce4db] bg-white px-3 tabular-nums"
                        />
                      </label>
                      <label className="text-xs font-bold">
                        {isFa ? 'طول / ارتفاع سطح (متر)' : 'Surface length (m)'}
                        <input
                          type="number"
                          step="0.1"
                          min="0.5"
                          max="25"
                          value={manualHeightM}
                          onChange={e => setManualHeightM(e.target.value)}
                          className="mt-1.5 min-h-11 w-full rounded-xl border border-[#dce4db] bg-white px-3 tabular-nums"
                        />
                      </label>
                    </div>
                  )}
                  <div className="rounded-xl border border-[#dce4db] bg-white px-3.5 py-2.5 text-xs flex items-center justify-between gap-2">
                    <span className="font-bold text-[#617368]">
                      {isFa ? 'اندازه استاندارد تایل / رول ثبت‌شده:' : 'Registered Tile / Roll Size:'}
                    </span>
                    <span className="font-black text-[#243b2f] tabular-nums">
                      {tileWidthCm.toLocaleString(isFa ? 'fa-IR' : 'en-US')} × {tileHeightCm.toLocaleString(isFa ? 'fa-IR' : 'en-US')} {isFa ? 'سانتی‌متر' : 'cm'}
                    </span>
                  </div>
                </>}
                <p className="text-xs text-[#526e5c]">{isFa ? 'این تنظیمات هنگام انتخاب «نمایش در محیط شما» اعمال می‌شوند.' : 'These settings apply when you start View in Your Space.'}</p>
              </div>}
            </div>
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

        {/* Related & Recommended Products Section */}
        {relatedProducts.length > 0 && (
          <section className="mt-12 border-t border-[#e3e9e1] pt-8">
            <div className="flex items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-xl font-black text-[#1e2a24]">
                  {isFa ? 'محصولات مشابه و پیشنهادی' : 'Related & Recommended'}
                </h2>
                <p className="mt-1 text-xs text-[#78877e]">
                  {isFa
                    ? 'طرح‌های هماهنگ از همین دسته‌بندی و غرفه برای مقایسه و انتخاب'
                    : 'Matching items from this category and boutique for comparison'}
                </p>
              </div>
              <span className="text-xs font-bold text-[#304b3d] bg-[#edf2ea] px-3 py-1 rounded-full">
                {relatedProducts.length} {isFa ? 'طرح مشابه' : 'items'}
              </span>
            </div>

            <div className="-mx-2 flex gap-3.5 overflow-x-auto px-2 pb-2 scrollbar-none">
              {relatedProducts.map(relItem => {
                const relTitle = isFa ? (relItem.titleFa || relItem.nameFa || relItem.title) : (relItem.titleEn || relItem.nameEn || relItem.title);
                const relImg = relItem.customTextureUrl || relItem.imageUrl;
                const relRules = resolveProductOrderingRules(relItem, categories);
                const relHasPrice = relItem.price != null && Number.isFinite(Number(relItem.price)) && Number(relItem.price) > 0;
                const relDisc = resolveEffectiveDiscount(relItem, storeCollections);

                return (
                  <button
                    key={relItem.id}
                    type="button"
                    onClick={() => {
                      setActiveProduct(relItem);
                      onSelectProduct?.(relItem);
                      pageContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="relative flex w-44 sm:w-52 shrink-0 flex-col overflow-hidden rounded-2xl border border-[#e4ebe2] bg-white text-start transition-all duration-200 hover:-translate-y-1 hover:border-[#859c8e] hover:shadow-md group"
                  >
                    {!relRules.priceInquiryOnly && relDisc.hasDiscount && (
                      <span className="absolute start-2 top-2 z-10 rounded-lg bg-rose-600 px-2 py-0.5 text-[10px] font-black text-white shadow-sm tabular-nums">
                        {isFa ? `${relDisc.discountPercent.toLocaleString('fa-IR')}٪` : `-${relDisc.discountPercent}%`}
                      </span>
                    )}
                    <div className="aspect-square w-full overflow-hidden bg-[#eef3ec]">
                      {relImg ? (
                        <ResponsiveImage
                          src={relImg}
                          alt={relTitle}
                          widths={[160, 320, 480]}
                          defaultWidth={320}
                          sizes="210px"
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-[#9aae9e]">
                          <ImageOff size={24} />
                        </div>
                      )}
                    </div>
                    <div className="flex flex-1 flex-col p-3">
                      <span className="line-clamp-1 text-xs font-black text-[#1e2a24] group-hover:text-[#304b3d]">
                        {relTitle}
                      </span>
                      <span className="mt-1 line-clamp-1 text-[11px] text-[#78877e]">
                        {relItem.sellerName || (isFa ? 'فروشگاه همکار' : 'Partner')}
                      </span>
                      <div className="mt-2.5 pt-2 border-t border-[#f0f4ee] flex items-center justify-between">
                        {!relRules.priceInquiryOnly && relHasPrice ? (
                          relDisc.hasDiscount && relDisc.originalPrice != null && relDisc.finalPrice != null ? (
                            <span className="flex flex-wrap items-center gap-1.5 tabular-nums">
                              <span className="text-[10px] text-[#8a998e] line-through">
                                {relDisc.originalPrice.toLocaleString(isFa ? 'fa-IR' : 'en-US')}
                              </span>
                              <span className="text-xs font-black text-rose-700">
                                {relDisc.finalPrice.toLocaleString(isFa ? 'fa-IR' : 'en-US')} {isFa ? 'تومان' : 'T'}
                              </span>
                            </span>
                          ) : (
                            <span className="text-xs font-bold text-[#304b3d] tabular-nums">
                              {Number(relItem.price).toLocaleString(isFa ? 'fa-IR' : 'en-US')} {isFa ? 'تومان' : 'T'}
                            </span>
                          )
                        ) : (
                          <span className="text-[10px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md">
                            {isFa ? 'استعلام قیمت' : 'Inquiry'}
                          </span>
                        )}
                        <span className="text-[10px] text-[#52705e] font-bold group-hover:underline">
                          {isFa ? 'مشاهده' : 'View'}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* Reviews Section */}
        <section className="mt-12 border-t border-[#e3e9e1] pt-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-black text-[#1e2a24]">{isFa ? 'نظر کاربران' : 'Reviews'}</h2>
              <p className="mt-1 text-xs text-[#78877e] tabular-nums">
                {rating.reviewCount
                  ? `${rating.avgRating.toFixed(1)} / 5 · ${rating.reviewCount} ${isFa ? 'نظر' : 'reviews'}`
                  : isFa
                  ? 'هنوز نظری ثبت نشده است.'
                  : 'No reviews yet.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowReviews(true)}
              className="min-h-11 rounded-full border border-[#dce4db] bg-white px-5 text-xs font-bold hover:bg-[#edf2ea] transition"
            >
              {isFa ? 'ثبت و مشاهده نظرات' : 'Read and write reviews'}
            </button>
          </div>

          <div className="mt-5 grid gap-3 md:grid-cols-2">
            {rating.reviews.slice(0, 4).map(review => (
              <article key={review.id} className="rounded-2xl border border-[#e3e9e1] bg-white p-4">
                <div className="flex justify-between gap-3 text-xs font-bold">
                  <span>{review.userName}</span>
                  <span className="tabular-nums">{review.rating} / 5</span>
                </div>
                <p className="mt-2.5 whitespace-pre-line text-sm leading-7 text-[#66786d]">{review.comment}</p>
              </article>
            ))}
          </div>
        </section>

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

      {/* Choice Modal (Choose more or just this) */}
      {choice && (
        <div
          className="fixed inset-0 z-[80] flex items-end justify-center bg-black/50 p-4 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="choice-title"
        >
          <div className="w-full max-w-md rounded-[24px] bg-white p-6 shadow-xl">
            <h2 id="choice-title" className="text-lg font-black text-[#1e2a24]">
              {isFa ? 'محصولات دیگری هم اضافه می‌کنید؟' : 'Add more products?'}
            </h2>
            <p className="mt-3 text-sm leading-7 text-[#73877a]">
              {isFa
                ? 'این محصول در انتخاب شما می‌ماند؛ می‌توانید تا چهار محصول دیگر از همین دسته اضافه کنید.'
                : 'This product stays selected. You can add up to four more from the same category.'}
            </p>
            <div className="mt-6 grid gap-2">
              <button
                type="button"
                onClick={() => launchChoice(true)}
                className="min-h-12 rounded-xl bg-[#304b3d] px-4 text-sm font-bold text-white hover:bg-[#253b30] transition"
              >
                {isFa ? 'بله، انتخاب محصولات دیگر' : 'Yes, choose more'}
              </button>
              <button
                type="button"
                onClick={() => launchChoice(false)}
                className="min-h-12 rounded-xl border border-[#dce4db] px-4 text-sm font-bold hover:bg-[#edf2ea] transition"
              >
                {isFa ? 'نه، فقط همین محصول' : 'No, just this product'}
              </button>
              <button
                type="button"
                onClick={() => setChoice(null)}
                className="min-h-11 text-xs text-[#78877e] hover:underline"
              >
                {isFa ? 'انصراف' : 'Cancel'}
              </button>
            </div>
          </div>
        </div>
      )}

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

      {/* Share Modal Dialog */}
      {showShareModal && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-[24px] bg-white p-5 shadow-2xl text-start">
            <div className="flex items-center justify-between border-b border-[#edf2ea] pb-3">
              <h3 className="text-sm font-black text-[#1e2a24] flex items-center gap-2">
                <Share2 size={16} className="text-[#304b3d]" />
                <span>{isFa ? 'اشتراک‌گذاری محصول' : 'Share Product'}</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowShareModal(false)}
                className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 transition"
              >
                ✕
              </button>
            </div>

            <p className="mt-3 text-xs leading-5 text-[#6c7d72]">
              {isFa
                ? 'لینک پرو و مشخصات این کالا را با دوستان، طراح دکوراسیون یا شبکه‌های اجتماعی به اشتراک بگذارید:'
                : 'Share this product AR simulation and specs with friends or clients:'}
            </p>

            <div className="mt-4 space-y-2">
              {/* Copy link */}
              <button
                type="button"
                onClick={handleCopyLink}
                className="flex w-full items-center justify-between rounded-xl border border-[#dfe7dc] bg-[#f8faf7] p-3 text-xs font-bold text-[#2d4235] hover:bg-[#ebf2e9] transition"
              >
                <span className="flex items-center gap-2">
                  <Copy size={16} className="text-[#304b3d]" />
                  <span>{isFa ? 'کپی لینک مستقیم محصول' : 'Copy Direct Link'}</span>
                </span>
                <span className="text-[11px] text-[#708477]">{isFa ? 'کلیک کنید' : 'Click'}</span>
              </button>

              {/* WhatsApp */}
              <a
                href={`https://api.whatsapp.com/send?text=${encodeURIComponent(
                  `${title}\n${isFa ? 'پرو و مشخصات کامل در dotVisionX:' : 'View on dotVisionX Decor:'}\n${shareUrl}`
                )}`}
                target="_blank"
                rel="noreferrer"
                className="flex w-full items-center justify-between rounded-xl border border-[#cbe4d1] bg-[#f0faf2] p-3 text-xs font-bold text-[#1f663b] hover:bg-[#e2f5e7] transition"
              >
                <span className="flex items-center gap-2">
                  <Send size={16} className={`text-emerald-600 ${isFa ? '-scale-x-100' : ''}`} />
                  <span>{isFa ? 'ارسال در واتس‌اپ' : 'Share via WhatsApp'}</span>
                </span>
                <span className="text-[11px] text-emerald-600">WhatsApp</span>
              </a>

              {/* Telegram */}
              <a
                href={`https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(
                  `${title} - ${isFa ? 'پرو آنلاین با AR در پاساژ dotVisionX' : 'dotVisionX Decor Online AR Visualizer'}`
                )}`}
                target="_blank"
                rel="noreferrer"
                className="flex w-full items-center justify-between rounded-xl border border-[#cbe1f0] bg-[#f0f7fc] p-3 text-xs font-bold text-[#1f4e73] hover:bg-[#e1f0fa] transition"
              >
                <span className="flex items-center gap-2">
                  <Send size={16} className={`text-sky-600 ${isFa ? '-scale-x-100' : ''}`} />
                  <span>{isFa ? 'ارسال در تلگرام' : 'Share via Telegram'}</span>
                </span>
                <span className="text-[11px] text-sky-600">Telegram</span>
              </a>
            </div>
          </div>
        </div>
      )}
      {/* Desktop QR Code Modal for Scanning on Smartphone AR */}
      {showDesktopQRModal && (
        <div
          className="fixed inset-0 z-[999] flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowDesktopQRModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-sm rounded-[28px] border border-[#dce4db] bg-white p-6 text-[#25332d] shadow-2xl space-y-4"
          >
            <button
              type="button"
              onClick={() => setShowDesktopQRModal(false)}
              aria-label={isFa ? 'بستن' : 'Close'}
              className="absolute top-4 left-4 flex h-9 w-9 items-center justify-center rounded-full bg-[#f4f7f4] text-[#4c5e56] hover:bg-[#e5ede5] transition cursor-pointer"
            >
              <X size={18} />
            </button>

            <div className="text-center space-y-1.5 pt-1">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#edf3ed] border border-[#dce4db] text-[#304b3d]">
                <QrCode size={24} />
              </div>
              <h3 className="text-base font-black text-[#1e2a24]">
                {isFa ? 'اسکن کد برای نمایش زنده در محیط' : 'Scan QR to View in Your Room'}
              </h3>
              <p className="text-xs leading-6 text-[#64756d]">
                {isFa
                  ? 'برای دیدن محصول در فضای واقعی، دوربین گوشی خود را روی کد زیر بگیرید تا صفحه با قابلیت نمایش زنده روی موبایل باز شود:'
                  : 'Scan this QR code with your smartphone camera to preview this product live in your real room:'}
              </p>
            </div>

            <div className="flex items-center gap-3 rounded-2xl border border-[#e3e9e1] bg-[#f7faf6] p-2.5">
              {image && (
                <img
                  src={image}
                  alt={title}
                  className="h-11 w-11 shrink-0 rounded-xl object-cover border border-[#dce4db]"
                />
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-black text-[#1e2a24]">{title}</p>
                <p className="truncate text-[10px] font-medium text-[#64756d]" dir="ltr">
                  {shareUrl}
                </p>
              </div>
            </div>

            <div className="flex flex-col items-center justify-center rounded-2xl border border-[#dce4db] bg-white p-4 shadow-inner">
              <QRCodeSVG
                value={shareUrl || (typeof window !== 'undefined' ? window.location.href : '')}
                size={200}
                level="M"
                includeMargin
              />
              <span className="mt-1.5 flex items-center gap-1.5 text-[10px] font-bold text-[#52635a]">
                <Smartphone size={13} className="text-[#304b3d]" />
                <span>{isFa ? 'اسکن با دوربین گوشی هوشمند' : 'Scan with Smartphone Camera'}</span>
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                try {
                  navigator.clipboard.writeText(shareUrl);
                  setCopiedQrLink(true);
                  setTimeout(() => setCopiedQrLink(false), 2000);
                } catch {}
              }}
              className="flex w-full min-h-11 items-center justify-center gap-2 rounded-xl bg-[#304b3d] px-4 text-xs font-bold text-white shadow-sm hover:bg-[#243b2f] transition active:scale-[0.98] cursor-pointer"
            >
              {copiedQrLink ? <Check size={15} /> : <Copy size={15} />}
              <span>
                {copiedQrLink
                  ? isFa
                    ? 'لینک صفحه کپی شد!'
                    : 'Link Copied!'
                  : isFa
                  ? 'کپی لینک صفحه برای ارسال به گوشی'
                  : 'Copy Page Link for Mobile'}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Full-Screen Android / WebXR High-Resolution AR Engine Modal */}
      {showSingleProductARModal && arGlbUrl && (
        <div className="fixed inset-0 z-[999] bg-slate-950/95 backdrop-blur-xl flex flex-col p-3 md:p-6">
          <div className="flex items-center justify-between gap-3 pb-3 mb-2 border-b border-slate-800 text-white shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <Camera className="w-5 h-5 text-amber-300 shrink-0" />
              <h3 className="text-sm font-black text-white truncate">
                {title || (isFa ? 'پرو زنده سه‌بعدی و واقعیت افزوده' : 'Live 3D & AR Preview')}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowSingleProductARModal(false);
                if (arGlbUrl) URL.revokeObjectURL(arGlbUrl);
                setArGlbUrl(null);
              }}
              className="min-h-10 px-4 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-bold border border-slate-700 transition cursor-pointer shrink-0"
            >
              {isFa ? 'بستن' : 'Close'}
            </button>
          </div>
          <div className="flex-1 min-h-0 w-full rounded-2xl overflow-hidden border border-slate-800 relative bg-slate-900 shadow-2xl">
            <AndroidAREngine
              gltfUrl={arGlbUrl}
              usdzUrl={arUsdzUrl}
              title={title}
              dimensions={arDimensions}
              placementMode={placementMode}
              category={`${placementMode === 'wall' ? 'wall' : 'floor'}-${isRepeatable ? 'repeatable' : 'non-repeatable'}`}
              arExposure={1.08}
              arToneMapping="neutral"
              arShadowIntensity={1.15}
              arEnvironmentImage="neutral"
              isLight={false}
              isFa={isFa}
              className="w-full h-full"
            />
          </div>
        </div>
      )}
    </div>
  );
}
