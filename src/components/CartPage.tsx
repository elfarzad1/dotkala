import React, { useState, useMemo, useEffect, useRef } from 'react';
import { localAuthMode } from '../lib/localAuth';
import {
  ArrowLeft,
  ArrowRight,
  Trash2,
  Plus,
  Minus,
  ShoppingBag,
  Store,
  Layers3,
  Images,
  Box,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Truck,
  MapPin,
  CheckCircle,
  FileText,
  Printer,
  Phone,
  User,
  X,
  ShieldCheck,
  Check,
  Sparkles,
  TicketPercent,
  AlertTriangle,
  LogIn,
} from 'lucide-react';
import { Language } from '../types';
import { ProductItem, UserAddress, DiscountCoupon } from '../types/database';
import { useCart, type CartLine } from '../contexts/CartContext';
import { useAuthModal, useAuthSession, useCatalog } from '../contexts/AuthContext';
import { createSlug } from '../utils/seo';
import { showAppToast } from './common/Toast';
import AddressMapPicker from './common/AddressMapPicker';
import { validateFullAddressInput, validateReceiptNumber } from '../utils/addressValidation';
import { logServerEvent } from '../utils/serverLogger';
import { secureGetItem, secureSetItem } from '../utils/secureStorage';
import {
  getEffectiveProductCategorySlug,
  resolveBaseType,
  resolveCategoryDef,
  resolveProductOrderingRules,
} from '../utils/productCategories';
import { resolveEffectiveDiscount } from '../utils/discount';
import { calculateCouponDiscount } from '../utils/coupon';
import { getScrollHeaderClass, useScrollHeaderVisible } from '../utils/useScrollHeaderVisible';
import { INPUT_LIMITS, sanitizeTypedInput, hasDisruptivePattern } from '../utils/inputSanitizer';

function createOrderRequestKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

interface CartPageProps {
  language: Language;
  onBack: () => void;
  onOpenProduct: (product: ProductItem) => void;
  onLaunch3DSim: (product: ProductItem) => void;
  onLaunchAtelier?: (products: ProductItem[]) => void;
  onLaunchDecor?: (products: ProductItem[]) => void;
  onOpenStore?: (storeIdentifier: string) => void;
  onContinueShopping?: () => void;
}



export default function CartPage({
  language,
  onBack,
  onOpenProduct,
  onLaunch3DSim,
  onLaunchAtelier,
  onLaunchDecor,
  onOpenStore,
  onContinueShopping,
}: CartPageProps) {
  const { lines, setQuantity, remove, clear } = useCart();
  const { user, loading, isPreviewMode } = useAuthSession();
  const { openAuthModal } = useAuthModal();
  const { products, productByIdMap, allUserProfiles, categories, storeCollections, refreshProducts } = useCatalog();
  const isFa = language === 'fa';
  const isHeaderVisible = useScrollHeaderVisible();

  const cartProducts = useMemo(
    () =>
      lines
        .map((line) => {
          const product = productByIdMap.get(line.productId);
          return { line, product };
        })
        .filter((item): item is { line: CartLine; product: ProductItem } =>
          Boolean(item.product)
        ),
    [lines, productByIdMap]
  );

  // Group cart items by effective category slug
  const groupedCart = useMemo(() => {
    const groups = new Map<string, typeof cartProducts>();
    for (const item of cartProducts) {
      const catSlug = getEffectiveProductCategorySlug(item.product, categories);
      const list = groups.get(catSlug) || [];
      list.push(item);
      groups.set(catSlug, list);
    }
    const orderedSlugs: string[] = [
      ...categories.map((c) => c.slug).filter((slug) => groups.has(slug)),
      ...Array.from(groups.keys()).filter((slug) => !categories.some((c) => c.slug === slug)),
    ];
    return orderedSlugs.map((slug) => {
      const def = resolveCategoryDef(slug, categories);
      const label = def ? (isFa ? def.nameFa : def.nameEn) : slug;
      return {
        category: slug,
        label,
        items: groups.get(slug) || [],
      };
    });
  }, [cartProducts, categories, isFa]);

  const rugProducts = useMemo(
    () =>
      cartProducts
        .filter(({ product }) => resolveBaseType(product.categorySlug || product.category, categories) === 'rug')
        .map((cp) => cp.product),
    [cartProducts, categories]
  );

  const totalQuantity = lines.reduce((acc, l) => acc + l.quantity, 0);

  const resolveLineUnitPrice = (line: CartLine, product: ProductItem): number | null => {
    const matchedVariant = line.variantId
      ? product.sizeVariants?.find((v) => v.id === line.variantId)
      : undefined;
    if (matchedVariant && Number.isFinite(matchedVariant.price)) {
      return matchedVariant.price;
    }
    return product.price ?? null;
  };

  const totalOriginalPrice = cartProducts.reduce((acc, { line, product }) => {
    const unitRaw = resolveLineUnitPrice(line, product);
    if (unitRaw != null && Number.isFinite(unitRaw)) {
      return acc + unitRaw * line.quantity;
    }
    return acc;
  }, 0);

  const totalPrice = cartProducts.reduce((acc, { line, product }) => {
    const unitRaw = resolveLineUnitPrice(line, product);
    const disc = resolveEffectiveDiscount({ ...product, price: unitRaw }, storeCollections);
    if (disc.finalPrice != null && Number.isFinite(disc.finalPrice)) {
      return acc + disc.finalPrice * line.quantity;
    }
    return acc;
  }, 0);

  const totalDiscountSavings = Math.max(0, totalOriginalPrice - totalPrice);

  const inquiryBlockedItems = useMemo(
    () =>
      cartProducts.filter(({ line, product }) => {
        const rules = resolveProductOrderingRules(product, categories);
        const unitRaw = resolveLineUnitPrice(line, product);
        return rules.priceInquiryOnly || unitRaw == null;
      }),
    [cartProducts, categories]
  );
  const hasInquiryOnlyItems = inquiryBlockedItems.length > 0;

  // Interactive decision prompt + up-to-5 selection state
  const [wantsFinalSelection, setWantsFinalSelection] = useState<'ask' | 'atelier' | 'decor'>('ask');
  const [selectedAtelierCategory, setSelectedAtelierCategory] = useState<string>(() =>
    groupedCart[0]?.category || 'rug'
  );
  const [selectedAtelierIds, setSelectedAtelierIds] = useState<string[]>([]);
  const [selectedDecorIds, setSelectedDecorIds] = useState<string[]>([]);

  // Keep defaults synced sensibly when cart items load or change
  useEffect(() => {
    if (groupedCart.length > 0 && !groupedCart.some((g) => g.category === selectedAtelierCategory)) {
      setSelectedAtelierCategory(groupedCart[0].category);
    }
  }, [groupedCart, selectedAtelierCategory]);

  useEffect(() => {
    const categoryItems =
      groupedCart.find((g) => g.category === selectedAtelierCategory)?.items.map((i) => i.product.id) || [];
    setSelectedAtelierIds((prev) => {
      const valid = prev.filter((id) => categoryItems.includes(id));
      if (valid.length > 0) return valid.slice(0, 5);
      return categoryItems.slice(0, 5);
    });
  }, [groupedCart, selectedAtelierCategory]);

  useEffect(() => {
    const validRugs = rugProducts.map((r) => r.id);
    setSelectedDecorIds((prev) => {
      const kept = prev.filter((id) => validRugs.includes(id));
      if (kept.length > 0) return kept.slice(0, 5);
      return validRugs.slice(0, 5);
    });
  }, [rugProducts]);

  const toggleAtelierItem = (productId: string) => {
    setSelectedAtelierIds((prev) => {
      if (prev.includes(productId)) {
        return prev.filter((id) => id !== productId);
      }
      if (prev.length >= 5) {
        showAppToast({
          type: 'warning',
          title: isFa ? 'سقف انتخاب ۵ مدل پر شده است' : 'Maximum 5 models allowed',
          message: isFa
            ? 'در ابزار انتخاب نهایی حداکثر ۵ مدل هم‌زمان قابل بررسی است. ابتدا یکی را از انتخاب خارج کنید.'
            : 'Final Selection supports up to 5 models at a time. Deselect one item first.',
        });
        return prev;
      }
      return [...prev, productId];
    });
  };

  const toggleDecorRug = (productId: string) => {
    setSelectedDecorIds((prev) => {
      if (prev.includes(productId)) {
        return prev.filter((id) => id !== productId);
      }
      if (prev.length >= 5) {
        showAppToast({
          type: 'warning',
          title: isFa ? 'سقف انتخاب ۵ فرش پر شده است' : 'Maximum 5 rugs allowed',
          message: isFa
            ? 'در دکور آماده می‌توانید حداکثر ۵ فرش را برای تست هم‌زمان انتخاب کنید.'
            : 'Premade Decor accepts up to 5 rugs at once.',
        });
        return prev;
      }
      return [...prev, productId];
    });
  };

  const handleLaunchSelectedAtelier = () => {
    const activeItems =
      groupedCart
        .find((g) => g.category === selectedAtelierCategory)
        ?.items.map((i) => i.product)
        .filter((p) => selectedAtelierIds.includes(p.id)) || [];

    if (activeItems.length === 0) {
      showAppToast({
        type: 'warning',
        title: isFa ? 'مدلی انتخاب نشده است' : 'No models selected',
        message: isFa
          ? 'لطفاً بین ۱ تا ۵ مدل از این دسته‌بندی را برای ورود به انتخاب نهایی تیک بزنید.'
          : 'Please choose 1 to 5 models from this category to launch Final Selection.',
      });
      return;
    }

    onLaunchAtelier?.(activeItems.slice(0, 5));
  };

  const handleLaunchSelectedDecor = () => {
    const chosenRugs = rugProducts.filter((r) => selectedDecorIds.includes(r.id));
    if (chosenRugs.length === 0) {
      showAppToast({
        type: 'warning',
        title: isFa ? 'فرشی انتخاب نشده است' : 'No rugs selected',
        message: isFa
          ? 'لطفاً بین ۱ تا ۵ فرش را برای آزمایش در دکور آماده انتخاب کنید.'
          : 'Please choose 1 to 5 rugs to test in Premade Decor.',
      });
      return;
    }

    onLaunchDecor?.(chosenRugs.slice(0, 5));
  };

  // Checkout Modal State
  const [showCheckout, setShowCheckout] = useState(false);
  const [checkoutStep, setCheckoutStep] = useState<'address' | 'payment' | 'invoice'>('address');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const orderRequest = useRef<string | null>(null);
  const [orderId, setOrderId] = useState('');
  const [orderDate, setOrderDate] = useState('');
  const [orderSummarySnapshot, setOrderSummarySnapshot] = useState<{
    items: typeof cartProducts;
    subtotalAmount?: number;
    couponCode?: string | null;
    couponDiscountAmount?: number;
    totalPrice: number;
    totalQuantity: number;
  } | null>(null);

  // Saved Addresses & Coupon State
  const [savedAddresses, setSavedAddresses] = useState<UserAddress[]>([]);
  const [selectedSavedAddressId, setSelectedSavedAddressId] = useState<string>('');
  const [saveAddressToBook, setSaveAddressToBook] = useState(false);

  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{
    coupon: DiscountCoupon;
    cappedByMax: boolean;
  } | null>(null);
  const [couponValidating, setCouponValidating] = useState(false);
  const [couponError, setCouponError] = useState('');

  const [recipientName, setRecipientName] = useState(user?.displayName || '');
  const [recipientPhone, setRecipientPhone] = useState(user?.phoneNumber || '');
  const [province, setProvince] = useState('تهران');
  const [city, setCity] = useState('تهران');
  const [address, setAddress] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [deliverySlot, setDeliverySlot] = useState('morning');
  const lastCartUidRef = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    const currentUid = user?.uid ?? null;
    if (lastCartUidRef.current === currentUid) return;
    lastCartUidRef.current = currentUid;
    setRecipientName(user?.displayName || '');
    setRecipientPhone(user?.phoneNumber || '');
    if (!currentUid) {
      setAddress('');
      setPostalCode('');
      setLatitude(null);
      setLongitude(null);
    }
  }, [user?.uid, user?.displayName, user?.phoneNumber]);

  // Fetch buyer saved addresses when signed in
  useEffect(() => {
    let active = true;
    if (!user) {
      setSavedAddresses([]);
      setSelectedSavedAddressId('');
      return;
    }
    const loadSavedAddresses = async () => {
      try {
        let list: UserAddress[] = [];
        if (localAuthMode) {
          const res = await fetch('/api/local-addresses');
          if (res.ok) {
            const data = await res.json();
            list = Array.isArray(data.addresses) ? data.addresses : [];
          }
        } else if (isPreviewMode) {
          const local = await secureGetItem<UserAddress[]>(`npv_addresses_${user.uid}`, []);
          list = Array.isArray(local) ? local : [];
        }
        if (!active) return;
        setSavedAddresses(list);
        const defAddr = list.find((a) => a.isDefault) || list[0];
        if (defAddr && !address) {
          setSelectedSavedAddressId(defAddr.id);
          setRecipientName(defAddr.recipientName);
          setRecipientPhone(defAddr.recipientPhone);
          setProvince(defAddr.province);
          setCity(defAddr.city);
          setAddress(defAddr.address);
          setPostalCode(defAddr.postalCode || '');
          setLatitude(typeof defAddr.latitude === 'number' && Number.isFinite(defAddr.latitude) ? defAddr.latitude : null);
          setLongitude(typeof defAddr.longitude === 'number' && Number.isFinite(defAddr.longitude) ? defAddr.longitude : null);
          setSaveAddressToBook(false);
        }
      } catch {}
    };
    void loadSavedAddresses();
    return () => {
      active = false;
    };
  }, [user?.uid, isPreviewMode]);

  const applySavedAddress = (item: UserAddress) => {
    setSelectedSavedAddressId(item.id);
    setRecipientName(item.recipientName);
    setRecipientPhone(item.recipientPhone);
    setProvince(item.province);
    setCity(item.city);
    setAddress(item.address);
    setPostalCode(item.postalCode || '');
    setLatitude(typeof item.latitude === 'number' && Number.isFinite(item.latitude) ? item.latitude : null);
    setLongitude(typeof item.longitude === 'number' && Number.isFinite(item.longitude) ? item.longitude : null);
    setSaveAddressToBook(false);
  };

  // Compute live capped coupon deduction against current cart totalPrice
  const couponEval = useMemo(() => {
    if (!appliedCoupon || totalPrice <= 0) {
      return { discountAmount: 0, finalTotal: totalPrice, cappedByMax: false, valid: false };
    }
    return calculateCouponDiscount(appliedCoupon.coupon, totalPrice);
  }, [appliedCoupon, totalPrice]);

  useEffect(() => {
    if (appliedCoupon && totalPrice > 0 && !couponEval.valid) {
      setAppliedCoupon(null);
      setCouponError(
        isFa
          ? `حداقل مبلغ سبد برای کد ${appliedCoupon.coupon.code} رعایت نشده است.`
          : `Cart total no longer meets the minimum for ${appliedCoupon.coupon.code}.`
      );
    }
  }, [appliedCoupon, totalPrice, couponEval.valid, isFa]);

  const couponDiscountAmount = appliedCoupon && couponEval.valid ? couponEval.discountAmount : 0;
  const finalPayableTotal = Math.max(0, totalPrice - couponDiscountAmount);

  const resetPendingOrderKey = () => {
    orderRequest.current = null;
    try {
      sessionStorage.removeItem('npv_pending_order_key');
    } catch {}
  };

  const handleApplyCoupon = async () => {
    const code = couponInput.trim().toUpperCase();
    if (!code) {
      setCouponError(isFa ? 'لطفاً کد تخفیف را وارد کنید.' : 'Enter a coupon code.');
      return;
    }
    if (!user) {
      showAppToast({
        type: 'info',
        title: isFa ? 'ورود برای استفاده از کد تخفیف' : 'Sign in required',
        message: isFa
          ? 'برای اعمال کد تخفیف (۱ بار برای هر پروفایل) ابتدا وارد حساب کاربری خود شوید.'
          : 'Please sign in to apply a coupon code.',
      });
      openAuthModal?.();
      return;
    }
    setCouponValidating(true);
    setCouponError('');
    try {
      if (localAuthMode) {
        const res = await fetch('/api/local-coupons/validate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code, subtotal: totalPrice }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || (isFa ? 'کد تخفیف معتبر نیست.' : 'Invalid coupon.'));
        }
        setAppliedCoupon({ coupon: data.coupon, cappedByMax: Boolean(data.cappedByMax) });
        setCouponInput(data.coupon.code);
        resetPendingOrderKey();
        showAppToast({
          type: 'success',
          title: isFa ? `کد تخفیف ${data.coupon.code} اعمال شد` : `Coupon ${data.coupon.code} applied`,
          message: isFa
            ? `${Number(data.discountAmount).toLocaleString('fa-IR')} تومان از مبلغ فاکتور کسر گردید.`
            : `${Number(data.discountAmount).toLocaleString('en-US')} T discounted.`,
        });
      } else {
        const allCoupons = await secureGetItem<DiscountCoupon[]>('npv_coupons', []);
        const found = (Array.isArray(allCoupons) ? allCoupons : []).find((c) => c.code.toUpperCase() === code);
        if (!found) throw new Error(isFa ? 'کد تخفیف واردشده یافت نشد.' : 'Coupon not found.');
        const nowMs = Date.now();
        if (!found.isActive) throw new Error(isFa ? 'این کد تخفیف غیرفعال است.' : 'Coupon is disabled.');
        if (found.startsAt != null && nowMs < found.startsAt) {
          throw new Error(isFa ? 'زمان اعتبار این کد هنوز آغاز نشده است.' : 'Coupon not active yet.');
        }
        if (found.expiresAt != null && nowMs > found.expiresAt) {
          throw new Error(isFa ? 'مهلت این کد تخفیف به پایان رسیده است.' : 'Coupon expired.');
        }
        const redemptions = await secureGetItem<Array<{ couponId: string; userId: string }>>(
          'npv_coupon_redemptions',
          []
        );
        if (redemptions.some((r) => r.couponId === found.id && r.userId === user.uid)) {
          throw new Error(
            isFa
              ? 'شما قبلاً از این کد تخفیف استفاده کرده‌اید (محدودیت یک بار برای هر حساب کاربری).'
              : 'Coupon already used by this profile.'
          );
        }
        const calc = calculateCouponDiscount(found, totalPrice);
        if (!calc.valid) {
          throw new Error(
            calc.reason === 'min_order_not_met'
              ? isFa
                ? `حداقل مبلغ سبد برای این کد ${found.minOrderAmount.toLocaleString('fa-IR')} تومان است.`
                : `Min order amount is ${found.minOrderAmount}`
              : isFa
              ? 'امکان اعمال این کد وجود ندارد.'
              : 'Cannot apply coupon.'
          );
        }
        setAppliedCoupon({ coupon: found, cappedByMax: calc.cappedByMax });
        setCouponInput(found.code);
        resetPendingOrderKey();
        showAppToast({
          type: 'success',
          title: isFa ? `کد تخفیف ${found.code} اعمال شد` : `Coupon ${found.code} applied`,
          message: isFa
            ? `${calc.discountAmount.toLocaleString('fa-IR')} تومان از مبلغ فاکتور کسر گردید.`
            : `${calc.discountAmount.toLocaleString('en-US')} T discounted.`,
        });
      }
    } catch (err: any) {
      setCouponError(err?.message || (isFa ? 'کد تخفیف معتبر نیست.' : 'Invalid coupon.'));
    } finally {
      setCouponValidating(false);
    }
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    setCouponError('');
    resetPendingOrderKey();
  };

  const [paymentMethod, setPaymentMethod] = useState<'online' | 'card_to_card' | 'cod'>(localAuthMode ? 'cod' : 'online');
  const [receiptNumber, setReceiptNumber] = useState('');
  const [savingCheckoutAddress, setSavingCheckoutAddress] = useState(false);

  const handleProceedToPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      showAppToast({
        type: 'info',
        title: isFa ? 'ابتدا وارد حساب کاربری خود شوید' : 'Sign in required',
        message: isFa ? 'برای ثبت آدرس و نهایی‌سازی سفارش باید وارد حساب خود شوید.' : 'Please sign in first.',
      });
      openAuthModal?.();
      return;
    }

    if (
      hasDisruptivePattern(recipientName) ||
      hasDisruptivePattern(city) ||
      hasDisruptivePattern(address)
    ) {
      showAppToast({
        type: 'warning',
        title: isFa ? 'کاراکترهای غیرمجاز در فرم آدرس' : 'Invalid characters in checkout address',
      });
      return;
    }

    const validation = validateFullAddressInput({
      label:
        savedAddresses.find((a) => a.id === selectedSavedAddressId)?.label ||
        (isFa ? 'آدرس سفارش' : 'Checkout Address'),
      recipientName,
      recipientPhone,
      province,
      city,
      address,
      postalCode,
      latitude,
      longitude,
    });
    if (!validation.valid || !validation.data) {
      showAppToast({
        type: 'warning',
        title: isFa ? 'تکمیل اطلاعات آدرس الزامی است' : 'Complete Address Required',
        message: validation.error || '',
      });
      return;
    }

    setSavingCheckoutAddress(true);
    try {
      const addrPayload = {
        ...validation.data,
        isDefault: savedAddresses.length === 0 || Boolean(saveAddressToBook),
      };
      const existingSelected = savedAddresses.find((a) => a.id === selectedSavedAddressId);
      const needsCreate = !existingSelected;
      const needsPatch =
        existingSelected &&
        (existingSelected.recipientName !== validation.data.recipientName ||
          existingSelected.recipientPhone !== validation.data.recipientPhone ||
          existingSelected.province !== validation.data.province ||
          existingSelected.city !== validation.data.city ||
          existingSelected.address !== validation.data.address ||
          (existingSelected.postalCode || '') !== validation.data.postalCode ||
          Number(existingSelected.latitude ?? NaN) !== validation.data.latitude ||
          Number(existingSelected.longitude ?? NaN) !== validation.data.longitude);

      if (localAuthMode) {
        if (needsCreate || needsPatch) {
          const res = await fetch(
            needsPatch && existingSelected
              ? `/api/local-addresses/${encodeURIComponent(existingSelected.id)}`
              : '/api/local-addresses',
            {
              method: needsPatch ? 'PATCH' : 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(addrPayload),
            }
          );
          const data = await res.json().catch(() => ({}));
          if (!res.ok || !data.address) {
            throw new Error(data.error || (isFa ? 'ذخیره آدرس در دفترچه ناموفق بود.' : 'Could not save address.'));
          }
          if (needsPatch && existingSelected) {
            setSavedAddresses((prev) => prev.map((a) => (a.id === existingSelected.id ? data.address : a)));
            setSelectedSavedAddressId(data.address.id);
          } else {
            setSavedAddresses((prev) => [data.address, ...prev]);
            setSelectedSavedAddressId(data.address.id);
          }
          setSaveAddressToBook(false);
        }
      } else if (isPreviewMode) {
        const now = Date.now();
        if (needsCreate) {
          const newAddr: UserAddress = {
            id: `addr-${now}`,
            userId: user.uid,
            ...addrPayload,
            createdAt: now,
            updatedAt: now,
          };
          const next = [newAddr, ...savedAddresses];
          await secureSetItem(`npv_addresses_${user.uid}`, next, 'persistent');
          setSavedAddresses(next);
          setSelectedSavedAddressId(newAddr.id);
        } else if (needsPatch && existingSelected) {
          const updatedAddr: UserAddress = {
            ...existingSelected,
            ...addrPayload,
            updatedAt: now,
          };
          const next = savedAddresses.map((a) => (a.id === existingSelected.id ? updatedAddr : a));
          await secureSetItem(`npv_addresses_${user.uid}`, next, 'persistent');
          setSavedAddresses(next);
          setSelectedSavedAddressId(updatedAddr.id);
        }
      }

      setRecipientName(validation.data.recipientName);
      setRecipientPhone(validation.data.recipientPhone);
      setPostalCode(validation.data.postalCode);
      setLatitude(validation.data.latitude);
      setLongitude(validation.data.longitude);
      setCheckoutStep('payment');
    } catch (err: any) {
      showAppToast({
        type: 'error',
        title: isFa ? 'خطا در ثبت آدرس ارسال' : 'Address save error',
        message: err?.message || '',
      });
    } finally {
      setSavingCheckoutAddress(false);
    }
  };

  const handleFinalizeOrder = async () => {
    if (!user) {
      showAppToast({
        type: 'info',
        title: isFa ? 'ورود به حساب الزامی است' : 'Sign in required',
        message: isFa ? 'برای ثبت نهایی سفارش ابتدا وارد حساب کاربری خود شوید.' : 'Please sign in to place order.',
      });
      openAuthModal?.();
      return;
    }

    if (user.isSuspended) {
      showAppToast({
        type: 'error',
        title: isFa ? 'امکان ثبت سفارش وجود ندارد' : 'Order Blocked',
        message: user.banReason?.trim()
          ? isFa
            ? `حساب کاربری شما مسدود است. دلیل: ${user.banReason.trim()}`
            : `Account suspended: ${user.banReason.trim()}`
          : isFa
          ? 'حساب کاربری شما مسدود شده است.'
          : 'Your account has been suspended.',
      });
      return;
    }

    if (!selectedSavedAddressId) {
      showAppToast({
        type: 'warning',
        title: isFa ? 'انتخاب آدرس و موقعیت مکانی الزامی است' : 'Saved address required',
      });
      setCheckoutStep('address');
      return;
    }

    const addrCheck = validateFullAddressInput({
      recipientName,
      recipientPhone,
      province,
      city,
      address,
      postalCode,
      latitude,
      longitude,
    });
    if (!addrCheck.valid || !addrCheck.data) {
      showAppToast({
        type: 'warning',
        title: isFa ? 'اطلاعات آدرس ناقص است' : 'Incomplete address',
        message: addrCheck.error || '',
      });
      setCheckoutStep('address');
      return;
    }

    let cleanedReceipt = '';
    if (paymentMethod === 'card_to_card') {
      const receiptCheck = validateReceiptNumber(receiptNumber);
      if (!receiptCheck.valid) {
        showAppToast({
          type: 'warning',
          title: isFa ? 'شماره پیگیری کارت‌به‌کارت نامعتبر است' : 'Invalid receipt number',
          message: receiptCheck.error,
        });
        return;
      }
      cleanedReceipt = receiptCheck.normalized;
    }

    if (hasInquiryOnlyItems) {
      showAppToast({
        type: 'warning',
        title: isFa ? 'وجود کالای نیازمند استعلام قیمت' : 'Price Inquiry Items in Cart',
        message: isFa
          ? 'یک یا چند کالا در سبد خرید در حالت استعلام قیمت هستند. ابتدا برای آن‌ها استعلام قیمت بفرستید یا از سبد حذف کنید.'
          : 'One or more cart items require a price inquiry. Please remove them or send an inquiry before checkout.',
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const nowMs = Date.now();
      let generatedOrderId = `DVX-DEMO-${createOrderRequestKey()}`;
      const nowStr = new Date(nowMs).toLocaleDateString(isFa ? 'fa-IR' : 'en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
      const verifiedAddr = addrCheck.data;
      const shippingText = `${verifiedAddr.province}، ${verifiedAddr.city} - ${verifiedAddr.address} (کد پستی: ${verifiedAddr.postalCode})`;

      const initialStatus = paymentMethod === 'card_to_card' ? 'pending_payment' : 'submitted';
      const initialPaymentStatus = paymentMethod === 'card_to_card' ? 'pending_verification' : 'cod_pending';

      const orderRecord = {
        id: `ord-${nowMs}-${Math.random().toString(36).substring(2, 6)}`,
        invoice_number: generatedOrderId,
        user_id: user.uid,
        customer_name: verifiedAddr.recipientName,
        customer_phone: verifiedAddr.recipientPhone,
        shipping_address: shippingText,
        address_id: selectedSavedAddressId,
        shipping_latitude: verifiedAddr.latitude,
        shipping_longitude: verifiedAddr.longitude,
        shipping_postal_code: verifiedAddr.postalCode,
        payment_method: paymentMethod,
        payment_status: initialPaymentStatus,
        receipt_number: cleanedReceipt || null,
        notes: `روش پرداخت: ${paymentMethod}${cleanedReceipt ? ` · کد رهگیری: ${cleanedReceipt}` : ''}`,
        subtotal_amount: totalPrice,
        coupon_code: appliedCoupon?.coupon.code || null,
        coupon_discount_amount: couponDiscountAmount,
        total_amount: finalPayableTotal,
        status: initialStatus,
        created_at: nowMs,
      };

      if (cartProducts.length === 0 || cartProducts.length !== lines.length) {
        throw new Error(isFa ? 'سبد خرید نامعتبر است؛ کالاها را دوباره بررسی کنید.' : 'Please check the items in your cart.');
      }
      if (localAuthMode) {
        const payload = {
          addressId: selectedSavedAddressId,
          customerName: orderRecord.customer_name,
          customerPhone: orderRecord.customer_phone,
          shippingAddress: orderRecord.shipping_address,
          paymentMethod,
          receiptNumber: cleanedReceipt,
          ...(appliedCoupon?.coupon.code ? { couponCode: appliedCoupon.coupon.code } : {}),
          items: cartProducts.map(({ line, product }) => {
            const unitRaw = resolveLineUnitPrice(line, product);
            const disc = resolveEffectiveDiscount({ ...product, price: unitRaw }, storeCollections);
            return {
              product_id: product.id,
              quantity: line.quantity,
              expected_price: disc.finalPrice ?? unitRaw,
              ...(line.variantId ? { variant_id: line.variantId } : {}),
            };
          }),
        };
        if (!orderRequest.current) {
          try { orderRequest.current = sessionStorage.getItem('npv_pending_order_key'); } catch {}
        }
        if (!orderRequest.current) {
          orderRequest.current = createOrderRequestKey();
          try { sessionStorage.setItem('npv_pending_order_key', orderRequest.current); } catch {}
        }
        const response = await fetch('/api/local-orders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...payload, requestKey: orderRequest.current }) });
        const data = await response.json().catch(() => ({}));
        const reqSuffix = typeof data?.requestId === 'string' && data.requestId.trim()
          ? (isFa ? ` (کد پیگیری: ${data.requestId.trim()})` : ` (Trace ID: ${data.requestId.trim()})`)
          : '';
        if (response.status === 401 || data.code === 'AUTH_REQUIRED') {
          openAuthModal?.();
          throw new Error(data.error || (isFa ? 'لطفاً ابتدا وارد حساب کاربری خود شوید.' : 'Please sign in first.'));
        }
        if (response.status === 409 && data.code === 'ORDER_PRICE_CHANGED') {
          resetPendingOrderKey();
          await refreshProducts().catch(() => {});
          setIsSubmitting(false);
          setShowCheckout(false);
          showAppToast({
            type: 'warning',
            title: isFa ? 'قیمت یا موجودی سبد خرید تغییر کرد' : 'Cart prices or stock changed',
            message: (data.error || (isFa ? 'سبد خرید با قیمت‌های جدید بروزرسانی شد.' : 'Prices updated. Please review and try again.')) + reqSuffix,
          });
          return;
        }
        if (data.code === 'ORDER_REQUEST_MISMATCH') throw new Error((isFa ? 'درخواست قبلی با اطلاعات دیگری ثبت شده است. برای جلوگیری از سفارش تکراری، وضعیت سفارش را از مدیر فروشگاه پیگیری کنید.' : 'A previous request was placed with different details. Contact the store to check its status.') + reqSuffix);
        if (!response.ok || !data.invoice_number || typeof data.total_amount !== 'number') {
          if (response.status >= 500) {
            fetch('/api/client-errors', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                source: 'CartPage.checkout',
                name: 'OrderSubmitHttpError',
                message: `HTTP ${response.status}: ${data?.error || 'Order failed'} (requestId=${data?.requestId || 'none'})`,
                route: window.location.pathname,
              }),
              keepalive: true,
            }).catch(() => {});
          }
          throw new Error(`${data.error || (isFa ? 'ثبت سفارش ناموفق بود.' : 'Order could not be placed.')}${reqSuffix}`);
        }
        generatedOrderId = data.invoice_number;
        orderRecord.subtotal_amount = typeof data.subtotal_amount === 'number' ? data.subtotal_amount : totalPrice;
        orderRecord.coupon_code = data.coupon_code || null;
        orderRecord.coupon_discount_amount = typeof data.coupon_discount_amount === 'number' ? data.coupon_discount_amount : 0;
        orderRecord.total_amount = data.total_amount;
        orderRequest.current = null;
        try { sessionStorage.removeItem('npv_pending_order_key'); } catch {}
      } else if (isPreviewMode) {
        const previewOrderRecord = {
          ...orderRecord,
          items: cartProducts.map(({ line, product }) => {
            const unitRaw = resolveLineUnitPrice(line, product);
            const disc = resolveEffectiveDiscount({ ...product, price: unitRaw }, storeCollections);
            return {
              id: `${orderRecord.id}-${product.id}-${line.variantId || 'base'}`,
              order_id: orderRecord.id,
              product_id: product.id,
              product_title: product.title,
              variant_id: line.variantId || null,
              variant_label: line.variantLabel || null,
              quantity: line.quantity,
              unit_price: disc.finalPrice ?? unitRaw,
            };
          }),
        };
        if (appliedCoupon && user) {
          const allCoupons = await secureGetItem<DiscountCoupon[]>('npv_coupons', []);
          const currentCoupon = allCoupons.find((c) => c.id === appliedCoupon.coupon.id);
          if (!currentCoupon || !currentCoupon.isActive) {
            throw new Error(isFa ? 'این کد تخفیف دیگر فعال نیست.' : 'Coupon is no longer active.');
          }
          const redemptions = await secureGetItem<
            Array<{ id: string; couponId: string; userId: string; orderId: string; discountAmount: number; redeemedAt: number }>
          >('npv_coupon_redemptions', []);
          if (currentCoupon.maxTotalUses && redemptions.filter((r) => r.couponId === currentCoupon.id).length >= currentCoupon.maxTotalUses) {
            throw new Error(isFa ? 'ظرفیت استفاده از این کد تخفیف تکمیل شده است.' : 'Coupon total limit reached.');
          }
          if (redemptions.some((r) => r.couponId === currentCoupon.id && r.userId === user.uid)) {
            throw new Error(
              isFa
                ? 'شما قبلاً از این کد تخفیف استفاده کرده‌اید (محدودیت یک بار برای هر حساب کاربری).'
                : 'Coupon already used by this profile.'
            );
          }
          const calc = calculateCouponDiscount(currentCoupon, totalPrice);
          if (!calc.valid) {
            throw new Error(isFa ? 'امکان اعمال این کد تخفیف برای سبد فعلی وجود ندارد.' : 'Coupon not valid for current cart.');
          }
          await secureSetItem(
            'npv_coupon_redemptions',
            [
              {
                id: `red-${nowMs}-${Math.random().toString(36).slice(2, 6)}`,
                couponId: currentCoupon.id,
                userId: user.uid,
                orderId: orderRecord.id,
                discountAmount: calc.discountAmount,
                redeemedAt: nowMs,
              },
              ...redemptions,
            ],
            'persistent'
          );
          await secureSetItem(
            'npv_coupons',
            allCoupons.map((c) =>
              c.id === currentCoupon.id
                ? {
                    ...c,
                    usedCount: (c.usedCount || 0) + 1,
                    totalDiscounted: (c.totalDiscounted || 0) + calc.discountAmount,
                  }
                : c
            ),
            'persistent'
          );
        }
        const existingLocal = await secureGetItem<any[]>('npv_orders', []);
        if (
          cleanedReceipt &&
          existingLocal.some(
            (o) =>
              o.receipt_number &&
              String(o.receipt_number).trim().toUpperCase() === cleanedReceipt.toUpperCase() &&
              o.status !== 'cancelled' &&
              o.payment_status !== 'rejected'
          )
        ) {
          throw new Error(isFa ? 'این شماره رسید پرداخت قبلاً برای سفارش دیگری ثبت شده است.' : 'Duplicate receipt number.');
        }
        await secureSetItem('npv_orders', [previewOrderRecord, ...existingLocal], 'persistent');
        const saved = await secureGetItem<any[]>('npv_orders', []);
        if (!saved.some(order => order.id === orderRecord.id)) throw new Error(isFa ? 'ذخیره سفارش آزمایشی ناموفق بود.' : 'Could not save the preview order.');
      } else {
        throw new Error(isFa ? 'سامانه ثبت سفارش محلی فعال نیست.' : 'The local order service is not enabled.');
      }

      setOrderId(generatedOrderId);
      setOrderDate(nowStr);
      setOrderSummarySnapshot({
        items: [...cartProducts],
        subtotalAmount: orderRecord.subtotal_amount,
        couponCode: orderRecord.coupon_code,
        couponDiscountAmount: orderRecord.coupon_discount_amount,
        totalPrice: orderRecord.total_amount,
        totalQuantity,
      });
      setIsSubmitting(false);
      setCheckoutStep('invoice');
      logServerEvent({
        category: 'order',
        action: 'ORDER_INVOICE_CREATED',
        message: `ثبت پیش‌فاکتور ${generatedOrderId} (${totalQuantity} کالا، مبلغ ${orderRecord.total_amount.toLocaleString('fa-IR')} تومان)`,
        actorId: user?.uid,
        actorName: verifiedAddr.recipientName || user?.displayName,
        actorRole: user?.role || 'visitor',
        targetId: generatedOrderId,
        targetType: 'order',
        metadata: {
          subtotal: orderRecord.subtotal_amount,
          couponCode: orderRecord.coupon_code,
          couponDiscount: orderRecord.coupon_discount_amount,
          totalPrice: orderRecord.total_amount,
          totalQuantity,
          paymentMethod,
          province: verifiedAddr.province,
          city: verifiedAddr.city,
        },
      });
      setAppliedCoupon(null);
      setCouponInput('');
      setCouponError('');
      clear();
      showAppToast({
        type: 'success',
        title: isFa ? 'سفارش با موفقیت ثبت شد' : 'Order placed successfully',
        message: isFa ? `شماره فاکتور: ${generatedOrderId}` : `Invoice #${generatedOrderId}`,
      });
    } catch (err: any) {
      setIsSubmitting(false);
      showAppToast({ type: 'error', title: isFa ? 'ثبت سفارش ناموفق بود' : 'Order could not be placed', message: err?.message || (isFa ? 'دوباره تلاش کنید.' : 'Please try again.') });
    }
  };

  return (
    <main dir={isFa ? 'rtl' : 'ltr'} className="min-h-screen bg-[#f7f6f2] text-[#25332d] pb-28">
      {/* Top Header */}
      <header className={`sticky top-0 z-30 border-b border-[#e5ebe3] bg-[#f7f6f2]/95 backdrop-blur-md ${getScrollHeaderClass(isHeaderVisible)}`}>
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="flex h-10 w-10 items-center justify-center rounded-full border border-[#d8e0d6] bg-white text-[#304b3d] shadow-sm transition hover:bg-[#edf2ea] cursor-pointer"
              aria-label={isFa ? 'بازگشت' : 'Back'}
            >
              {isFa ? <ArrowRight size={18} /> : <ArrowLeft size={18} />}
            </button>
            <div>
              <p className="text-[11px] font-bold text-[#839389]">
                {isFa ? 'پاساژ دکوراسیون dotVisionX' : 'dotVisionX Decor Marketplace'}
              </p>
              <h1 className="text-base font-black sm:text-lg">
                {isFa ? 'سبد خرید و مقایسه انتخاب نهایی' : 'Shopping Cart & Final Selection'}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {cartProducts.length > 0 && (
              <button
                type="button"
                onClick={clear}
                className="flex items-center gap-1.5 rounded-full border border-[#f0d5d5] bg-white px-3.5 py-2 text-xs font-bold text-rose-600 transition hover:bg-rose-50 cursor-pointer"
              >
                <Trash2 size={14} />
                <span className="hidden sm:inline">{isFa ? 'تخلیه سبد' : 'Clear Basket'}</span>
              </button>
            )}
            <div className="flex items-center gap-1.5 rounded-full bg-[#e7ede4] px-3.5 py-1.5 text-xs font-black text-[#304b3d] tabular-nums">
              <ShoppingBag size={14} />
              <span>
                {totalQuantity.toLocaleString(isFa ? 'fa-IR' : 'en-US')} {isFa ? 'کالا' : 'items'}
              </span>
            </div>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 pt-6 sm:px-8 sm:pt-8">
        {loading && cartProducts.length === 0 ? (
          <div className="flex min-h-[40vh] items-center justify-center">
            <div className="flex items-center gap-3 text-sm text-[#78877e]">
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#304b3d] border-t-transparent" />
              <span>{isFa ? 'در حال بارگذاری سبد خرید...' : 'Loading cart items...'}</span>
            </div>
          </div>
        ) : cartProducts.length === 0 ? (
          /* Empty State */
          <div className="mx-auto max-w-xl rounded-[28px] border border-[#e5ebe3] bg-white p-8 text-center sm:p-12 shadow-sm">
            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl bg-[#edf2ea] text-[#304b3d]">
              <ShoppingBag size={36} />
            </div>
            <h2 className="mt-6 text-xl font-black sm:text-2xl">
              {isFa ? 'سبد خرید شما خالیست' : 'Your cart is empty'}
            </h2>
            <p className="mt-3 text-xs sm:text-sm leading-7 text-[#738579]">
              {isFa
                ? 'طرح‌های دلخواه خود از فرش، تابلوفرش، کف‌پوش و دیوارپوش را انتخاب کرده و به سبد اضافه کنید تا دسته‌بندی شوند و بتوانید تا ۵ مدل را در انتخاب نهایی یا دکور آماده آزمایش کنید.'
                : 'Browse our catalog and add your favorite items to test up to 5 models in Final Selection or Premade Decor.'}
            </p>

            <div className="mt-8 flex flex-wrap justify-center gap-2.5">
              <button
                type="button"
                onClick={onContinueShopping || onBack}
                className="rounded-full bg-[#304b3d] px-6 py-3 text-xs sm:text-sm font-bold text-white shadow transition hover:bg-[#3d5e4d] cursor-pointer"
              >
                {isFa ? 'ورود به پاساژ دکوراسیون' : 'Explore Marketplace'}
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Persistent Cart-to-Checkout Progress Stepper */}
            <nav
              aria-label={isFa ? 'مراحل تکمیل خرید' : 'Shopping & checkout progress'}
              className="rounded-2xl border border-[#dce4db] bg-white p-3 sm:p-4 shadow-xs"
            >
              <ol className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                {([
                  {
                    key: 'cart',
                    num: isFa ? '۱' : '1',
                    label: isFa ? 'بررسی سبد خرید' : 'Cart Review',
                    active: !showCheckout,
                    done: showCheckout,
                  },
                  {
                    key: 'address',
                    num: isFa ? '۲' : '2',
                    label: isFa ? 'مشخصات و آدرس' : 'Address',
                    active: showCheckout && checkoutStep === 'address',
                    done: showCheckout && checkoutStep !== 'address',
                  },
                  {
                    key: 'payment',
                    num: isFa ? '۳' : '3',
                    label: isFa ? 'شیوه پرداخت' : 'Payment',
                    active: showCheckout && checkoutStep === 'payment',
                    done: showCheckout && checkoutStep === 'invoice',
                  },
                  {
                    key: 'invoice',
                    num: isFa ? '۴' : '4',
                    label: isFa ? 'فاکتور نهایی' : 'Invoice',
                    active: false,
                    done: showCheckout && checkoutStep === 'invoice',
                  },
                ] as const).map((step) => (
                  <li
                    key={step.key}
                    className={`flex items-center gap-2 rounded-xl px-3 py-2 transition ${
                      step.active
                        ? 'bg-[#304b3d] text-white font-black shadow-xs'
                        : step.done
                        ? 'bg-emerald-50 text-emerald-800 font-bold border border-emerald-200'
                        : 'bg-[#f8faf7] text-[#6d7f74] font-semibold'
                    }`}
                  >
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-black tabular-nums ${
                        step.active
                          ? 'bg-white text-[#304b3d]'
                          : step.done
                          ? 'bg-emerald-600 text-white'
                          : 'bg-[#e3e9e1] text-[#52655a]'
                      }`}
                    >
                      {step.done ? '✓' : step.num}
                    </span>
                    <span className="truncate">{step.label}</span>
                  </li>
                ))}
              </ol>
            </nav>

            {/* Interactive Question Banner: Final Selection & Premade Decor Reuse (max 5 items) */}
            <section className="rounded-3xl border border-[#cde0d3] bg-white p-5 sm:p-6 shadow-sm space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs font-black text-[#304b3d]">
                    <Sparkles size={16} />
                    <span>
                      {isFa
                        ? 'آیا می‌خواهید از ویژگی انتخاب نهایی یا دکور آماده روی کالاهای سبد استفاده کنید؟'
                        : 'Would you like to test your cart items in Final Selection or Premade Decor?'}
                    </span>
                  </div>
                  <p className="text-xs text-[#697c70] leading-6">
                    {isFa
                      ? 'ابزار انتخاب نهایی و دکور آماده هر کدام حداکثر ۵ مدل را هم‌زمان دریافت می‌کنند. یکی از گزینه‌های زیر را انتخاب کرده و تا ۵ طرح موردنظر را تیک بزنید.'
                      : 'Both Final Selection and Premade Decor support up to 5 models at once. Pick a tool below and select up to 5 items.'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {onLaunchAtelier && (
                    <button
                      type="button"
                      onClick={() =>
                        setWantsFinalSelection((prev) => (prev === 'atelier' ? 'ask' : 'atelier'))
                      }
                      className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-black transition cursor-pointer ${
                        wantsFinalSelection === 'atelier'
                          ? 'bg-[#304b3d] text-white shadow-sm'
                          : 'border border-[#cfe0d5] bg-[#f1f6f2] text-[#284235] hover:bg-[#e5efe8]'
                      }`}
                    >
                      <Layers3 size={15} />
                      <span>{isFa ? 'بله، انتخاب نهایی (تا ۵ مدل)' : 'Use Final Selection (max 5)'}</span>
                    </button>
                  )}

                  {onLaunchDecor && rugProducts.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setWantsFinalSelection((prev) => (prev === 'decor' ? 'ask' : 'decor'))
                      }
                      className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-black transition cursor-pointer ${
                        wantsFinalSelection === 'decor'
                          ? 'bg-[#8a6f42] text-white shadow-sm'
                          : 'border border-[#e3d9c6] bg-[#faf7f0] text-[#6d542d] hover:bg-[#f3ece0]'
                      }`}
                    >
                      <Images size={15} />
                      <span>{isFa ? 'دکور آماده برای فرش‌ها (تا ۵ فرش)' : 'Premade Decor for Rugs (max 5)'}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Step Picker for Final Selection (up to 5 same-category items) */}
              {wantsFinalSelection === 'atelier' && (
                <div className="rounded-2xl border border-[#dce4db] bg-[#f8faf7] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-bold text-[#617368] ml-1">
                        {isFa ? 'دسته‌بندی مورد نظر:' : 'Category:'}
                      </span>
                      {groupedCart.map((group) => (
                        <button
                          key={group.category}
                          type="button"
                          onClick={() => setSelectedAtelierCategory(group.category)}
                          className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer tabular-nums ${
                            selectedAtelierCategory === group.category
                              ? 'bg-[#304b3d] text-white'
                              : 'border border-[#dce4db] bg-white text-[#33443a] hover:bg-[#eef3ee]'
                          }`}
                        >
                          {group.label} ({group.items.length.toLocaleString(isFa ? 'fa-IR' : 'en-US')})
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="text-xs font-black text-[#304b3d] tabular-nums">
                        {selectedAtelierIds.length.toLocaleString(isFa ? 'fa-IR' : 'en-US')} از{' '}
                        {(5).toLocaleString(isFa ? 'fa-IR' : 'en-US')} مدل انتخاب‌شده
                      </span>
                      <button
                        type="button"
                        onClick={handleLaunchSelectedAtelier}
                        className="rounded-xl bg-[#304b3d] px-4 py-2 text-xs font-black text-white hover:bg-[#243b2f] transition shadow-sm cursor-pointer"
                      >
                        {isFa ? 'ورود به انتخاب نهایی' : 'Launch Final Selection'}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {(groupedCart.find((g) => g.category === selectedAtelierCategory)?.items || []).map(
                      ({ product }) => {
                        const checked = selectedAtelierIds.includes(product.id);
                        return (
                          <button
                            key={product.id}
                            type="button"
                            onClick={() => toggleAtelierItem(product.id)}
                            className={`flex items-center gap-3 rounded-xl border p-2.5 text-start transition cursor-pointer ${
                              checked
                                ? 'border-[#304b3d] bg-white shadow-xs'
                                : 'border-[#e4eae2] bg-white/70 opacity-75 hover:opacity-100'
                            }`}
                          >
                            <span
                              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                                checked
                                  ? 'border-[#304b3d] bg-[#304b3d] text-white'
                                  : 'border-[#c8d4c9] bg-white'
                              }`}
                            >
                              {checked && <Check size={12} />}
                            </span>
                            {product.imageUrl && (
                              <img
                                src={product.imageUrl}
                                alt=""
                                className="h-10 w-10 shrink-0 rounded-lg object-cover"
                              />
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-bold text-[#25332d]">
                                {isFa ? product.titleFa : product.titleEn || product.titleFa}
                              </p>
                              <p className="truncate text-[10px] text-[#78877e]">
                                {product.sellerName || 'dotVisionX Prime'}
                              </p>
                            </div>
                          </button>
                        );
                      }
                    )}
                  </div>
                </div>
              )}

              {/* Step Picker for Premade Decor (up to 5 rugs) */}
              {wantsFinalSelection === 'decor' && rugProducts.length > 0 && (
                <div className="rounded-2xl border border-[#e5dcc9] bg-[#fcfaf5] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-black text-[#6d542d]">
                        {isFa
                          ? 'انتخاب تا ۵ فرش برای مشاهده مجدد در دکور آماده'
                          : 'Pick up to 5 rugs for Premade Decor'}
                      </p>
                      <p className="text-[11px] text-[#837053] mt-0.5">
                        {isFa
                          ? 'فرش‌هایی را که می‌خواهید در سالن آماده امتحان کنید تیک بزنید (حداکثر ۵ فرش).'
                          : 'Check up to 5 rugs from your cart to test in room scenes.'}
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="text-xs font-black text-[#6d542d] tabular-nums">
                        {isFa
                          ? `${selectedDecorIds.length.toLocaleString('fa-IR')} از ${(5).toLocaleString('fa-IR')} فرش انتخاب‌شده`
                          : `${selectedDecorIds.length} of 5 rugs selected`}
                      </span>
                      <button
                        type="button"
                        onClick={handleLaunchSelectedDecor}
                        className="rounded-xl bg-[#8a6f42] px-4 py-2 text-xs font-black text-white hover:bg-[#735b34] transition shadow-sm cursor-pointer"
                      >
                        {isFa ? 'ورود به دکور آماده' : 'Open in Premade Decor'}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {rugProducts.map((rug) => {
                      const checked = selectedDecorIds.includes(rug.id);
                      return (
                        <button
                          key={rug.id}
                          type="button"
                          onClick={() => toggleDecorRug(rug.id)}
                          className={`flex items-center gap-3 rounded-xl border p-2.5 text-start transition cursor-pointer ${
                            checked
                              ? 'border-[#8a6f42] bg-white shadow-xs'
                              : 'border-[#ece4d4] bg-white/70 opacity-75 hover:opacity-100'
                          }`}
                        >
                          <span
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                              checked
                                ? 'border-[#8a6f42] bg-[#8a6f42] text-white'
                                : 'border-[#d5cab4] bg-white'
                            }`}
                          >
                            {checked && <Check size={12} />}
                          </span>
                          {rug.imageUrl && (
                            <img
                              src={rug.imageUrl}
                              alt=""
                              className="h-10 w-10 shrink-0 rounded-lg object-cover"
                            />
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-bold text-[#25332d]">
                              {isFa ? rug.titleFa : rug.titleEn || rug.titleFa}
                            </p>
                            <p className="truncate text-[10px] text-[#78877e]">
                              {rug.sellerName || 'dotVisionX Prime'}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>

            {/* Category-Grouped Cart Items + Sidebar */}
            <div className="grid gap-8 lg:grid-cols-12">
              {/* Categorized Products List */}
              <div className="space-y-6 lg:col-span-8">
                {groupedCart.map((group) => (
                  <section key={group.category} className="space-y-3">
                    <div className="flex items-center justify-between border-b border-[#e2e9df] pb-2 px-1">
                      <h2 className="text-sm font-black text-[#25332d] flex items-center gap-2">
                        <span>{group.label}</span>
                        <span className="text-xs font-bold text-[#78877e] tabular-nums">
                          · {group.items.length.toLocaleString(isFa ? 'fa-IR' : 'en-US')}{' '}
                          {isFa ? 'طرح' : 'items'}
                        </span>
                      </h2>

                      <div className="flex items-center gap-2">
                        {resolveBaseType(group.category, categories) === 'rug' && onLaunchDecor && (
                          <button
                            type="button"
                            onClick={() => {
                              setWantsFinalSelection('decor');
                              if (group.items.length <= 5) {
                                onLaunchDecor(group.items.map((i) => i.product));
                              }
                            }}
                            className="text-[11px] font-bold text-[#8a6f42] hover:underline cursor-pointer"
                          >
                            {isFa ? 'تست در دکور آماده ←' : 'Premade Decor →'}
                          </button>
                        )}
                        {onLaunchAtelier && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedAtelierCategory(group.category);
                              setWantsFinalSelection('atelier');
                            }}
                            className="text-[11px] font-bold text-[#304b3d] hover:underline cursor-pointer"
                          >
                            {isFa ? 'انتخاب نهایی این دسته ←' : 'Compare category →'}
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="space-y-3">
                      {group.items.map(({ line, product }) => {
                        const seller = allUserProfiles.find(
                          (u) => u.uid === product.sellerId || u.displayName === product.sellerName
                        );
                        const sellerSlug =
                          createSlug(seller?.displayNameEn || '') ||
                          seller?.uid ||
                          createSlug(product.sellerName || '') ||
                          'store';
                        const matchedVariant = line.variantId
                          ? product.sizeVariants?.find((v) => v.id === line.variantId)
                          : undefined;
                        const baseUnitPrice = resolveLineUnitPrice(line, product);
                        const disc = resolveEffectiveDiscount({ ...product, price: baseUnitPrice }, storeCollections);
                        const itemRules = resolveProductOrderingRules(product, categories);
                        const unitLabel = isFa ? itemRules.unitLabelFa : itemRules.unitLabelEn;
                        const maxQty = itemRules.maxOrderQty;
                        const atMaxQty = maxQty != null && line.quantity >= maxQty;
                        const activeUnitPrice = disc.finalPrice ?? baseUnitPrice;
                        const variantLabel = matchedVariant?.label || line.variantLabel;
                        const displayWidthCm = matchedVariant?.widthCm ?? line.widthCm ?? product.width;
                        const displayHeightCm = matchedVariant?.heightCm ?? line.heightCm ?? product.height;
                        const formattedPrice = itemRules.priceInquiryOnly
                          ? isFa
                            ? 'نیازمند استعلام قیمت'
                            : 'Price Inquiry Only'
                          : activeUnitPrice != null && Number.isFinite(activeUnitPrice)
                            ? `${(activeUnitPrice * line.quantity).toLocaleString(
                                isFa ? 'fa-IR' : 'en-US'
                              )} ${isFa ? 'تومان' : 'tomans'}`
                            : isFa
                            ? 'استعلام قیمت از فروشگاه'
                            : 'Price on request';

                        const formattedOriginalPrice =
                          !itemRules.priceInquiryOnly && disc.hasDiscount && disc.originalPrice != null
                            ? `${(disc.originalPrice * line.quantity).toLocaleString(
                                isFa ? 'fa-IR' : 'en-US'
                              )} ${isFa ? 'تومان' : 'tomans'}`
                            : null;

                        const unitPrice =
                          !itemRules.priceInquiryOnly && activeUnitPrice != null && Number.isFinite(activeUnitPrice)
                            ? `${activeUnitPrice.toLocaleString(isFa ? 'fa-IR' : 'en-US')} ${
                                isFa ? 'تومان' : 'tomans'
                              }`
                            : null;

                        return (
                          <article
                            key={`${line.productId}::${line.variantId || ''}`}
                            className="group relative overflow-hidden rounded-2xl border border-[#e4ebe2] bg-white p-4 sm:p-5 shadow-sm transition hover:border-[#b8cdbf]"
                          >
                            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                              <button
                                type="button"
                                onClick={() => onOpenProduct(product)}
                                className="relative h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-[#eff3ee] text-start cursor-pointer"
                                title={isFa ? 'مشاهده مشخصات کامل محصول' : 'View details'}
                              >
                                {!itemRules.priceInquiryOnly && disc.hasDiscount && (
                                  <span className="absolute start-1 top-1 z-10 rounded-lg bg-rose-600 px-1.5 py-0.5 text-[10px] font-black text-white shadow-xs tabular-nums">
                                    {isFa ? `${disc.discountPercent.toLocaleString('fa-IR')}٪` : `-${disc.discountPercent}%`}
                                  </span>
                                )}
                                {product.imageUrl ? (
                                  <img
                                    src={product.imageUrl}
                                    alt={isFa ? product.titleFa : product.titleEn || product.titleFa}
                                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                                    loading="lazy"
                                  />
                                ) : (
                                  <div className="flex h-full w-full items-center justify-center text-xs text-[#8c9c91]">
                                    {isFa ? 'بدون تصویر' : 'No image'}
                                  </div>
                                )}
                              </button>

                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => onOpenProduct(product)}
                                    className="text-start text-sm sm:text-base font-black hover:text-[#304b3d] transition cursor-pointer"
                                  >
                                    {isFa ? product.titleFa : product.titleEn || product.titleFa}
                                  </button>
                                  {variantLabel && (
                                    <span className="rounded-lg border border-[#cfe0d5] bg-[#eef5ef] px-2 py-0.5 text-[11px] font-bold text-[#2f4b3c]">
                                      {variantLabel}
                                    </span>
                                  )}
                                </div>

                                <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-[#738579]">
                                  {product.sellerName && (
                                    <button
                                      type="button"
                                      onClick={() => onOpenStore?.(sellerSlug)}
                                      className="inline-flex items-center gap-1 font-bold text-[#435c4e] hover:text-[#304b3d] hover:underline cursor-pointer"
                                    >
                                      <Store size={13} />
                                      <span>{product.sellerName}</span>
                                    </button>
                                  )}

                                  {displayWidthCm && displayHeightCm && (
                                    <span className="tabular-nums">
                                      {displayWidthCm} × {displayHeightCm} {isFa ? 'سانتی‌متر' : 'cm'}
                                    </span>
                                  )}

                                  {product.material && <span>· {product.material}</span>}

                                  {maxQty != null && (
                                    <span className="rounded-md bg-[#eef3ec] px-2 py-0.5 text-[10px] font-bold text-[#304b3d] tabular-nums">
                                      {isFa
                                        ? maxQty === 1
                                          ? `تک‌عددی (حداکثر ۱ ${unitLabel})`
                                          : `سقف سفارش: ${maxQty.toLocaleString('fa-IR')} ${unitLabel}`
                                        : `Max ${maxQty} ${unitLabel}`}
                                    </span>
                                  )}
                                </div>

                                {itemRules.priceInquiryOnly && (
                                  <p className="mt-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] font-bold text-amber-800 leading-5">
                                    {isFa
                                      ? 'این کالا در دسته‌بندی استعلام قیمت است و امکان تسویه آنلاین مستقیم ندارد؛ از صفحه محصول استعلام قیمت بگیرید یا از سبد حذف کنید.'
                                      : 'This category requires a price inquiry and cannot be checked out directly.'}
                                  </p>
                                )}

                                <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 border-t border-[#f1f5ee] pt-3">
                                  <div className="flex items-center gap-2">
                                    <span className="text-xs text-[#8c9c91]">
                                      {isFa ? `مقدار (${unitLabel}):` : `Qty (${unitLabel}):`}
                                    </span>
                                    <div className="flex items-center rounded-xl border border-[#dbe3d9] bg-[#f8faf7] p-0.5">
                                      <button
                                        type="button"
                                        onClick={() => setQuantity(line.productId, line.quantity - 1, maxQty, line.variantId)}
                                        className="flex h-7 w-7 items-center justify-center rounded-lg text-[#304b3d] hover:bg-white transition cursor-pointer"
                                        aria-label={isFa ? 'کاهش تعداد' : 'Decrease quantity'}
                                      >
                                        <Minus size={13} />
                                      </button>
                                      <span className="min-w-10 px-1 text-center text-xs font-bold tabular-nums">
                                        {line.quantity.toLocaleString(isFa ? 'fa-IR' : 'en-US')} {unitLabel}
                                      </span>
                                      <button
                                        type="button"
                                        disabled={atMaxQty}
                                        onClick={() => setQuantity(line.productId, line.quantity + 1, maxQty, line.variantId)}
                                        className="flex h-7 w-7 items-center justify-center rounded-lg text-[#304b3d] hover:bg-white transition cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                                        aria-label={isFa ? 'افزایش تعداد' : 'Increase quantity'}
                                      >
                                        <Plus size={13} />
                                      </button>
                                    </div>
                                    {unitPrice && line.quantity > 1 && (
                                      <span className="text-[11px] text-[#91a096] tabular-nums">
                                        ({unitPrice} {isFa ? `هر ${unitLabel}` : `per ${unitLabel}`})
                                      </span>
                                    )}
                                  </div>

                                  <div className="flex flex-wrap items-center gap-2 tabular-nums">
                                    {formattedOriginalPrice && (
                                      <span className="text-xs font-bold text-[#8a998e] line-through">
                                        {formattedOriginalPrice}
                                      </span>
                                    )}
                                    <span
                                      className={`text-sm font-black ${
                                        itemRules.priceInquiryOnly
                                          ? 'rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-1 text-xs text-amber-800'
                                          : formattedOriginalPrice
                                          ? 'text-rose-700'
                                          : 'text-[#22362b]'
                                      }`}
                                    >
                                      {formattedPrice}
                                    </span>
                                  </div>
                                </div>
                              </div>
                            </div>

                            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#f1f5ee] pt-2.5">
                              <div className="flex items-center gap-3">
                                <button
                                  type="button"
                                  onClick={() => onOpenProduct(product)}
                                  className="flex items-center gap-1 text-xs font-bold text-[#456150] hover:text-[#263c31] transition cursor-pointer"
                                >
                                  <span>{isFa ? 'مشخصات محصول' : 'Details'}</span>
                                  {isFa ? <ChevronLeft size={14} /> : <ChevronRight size={14} />}
                                </button>

                                <button
                                  type="button"
                                  onClick={() => onLaunch3DSim(product)}
                                  className="flex items-center gap-1 rounded-lg bg-[#edf3ea] px-2.5 py-1 text-[11px] font-bold text-[#304b3d] hover:bg-[#dfecdc] transition cursor-pointer"
                                >
                                  <Box size={13} />
                                  <span>{isFa ? 'شبیه‌ساز سه‌بعدی' : '3D Studio'}</span>
                                </button>
                              </div>

                              <button
                                type="button"
                                onClick={() => remove(line.productId, line.variantId)}
                                className="flex items-center gap-1 text-xs text-rose-500 hover:text-rose-700 transition cursor-pointer"
                                aria-label={isFa ? 'حذف از سبد' : 'Remove item'}
                              >
                                <Trash2 size={13} />
                                <span className="text-[11px]">{isFa ? 'حذف' : 'Remove'}</span>
                              </button>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  </section>
                ))}
              </div>

              {/* Sidebar Summary */}
              <div className="space-y-4 lg:col-span-4">
                <div className="rounded-3xl border border-[#e4ebe2] bg-white p-5 sm:p-6 shadow-sm">
                  <h3 className="text-base font-black text-[#263c31]">
                    {isFa ? 'خلاصه سبد خرید' : 'Order Summary'}
                  </h3>

                  <div className="mt-4 space-y-2.5 text-xs text-[#6e8074]">
                    {groupedCart.map((g) => (
                      <div key={g.category} className="flex justify-between">
                        <span>{g.label}:</span>
                        <span className="font-bold text-[#25332d] tabular-nums">
                          {g.items.length.toLocaleString(isFa ? 'fa-IR' : 'en-US')}{' '}
                          {isFa ? 'مدل' : 'models'}
                        </span>
                      </div>
                    ))}
                    <div className="flex justify-between border-t border-[#f1f5ee] pt-2">
                      <span>{isFa ? 'مجموع تعداد اقلام:' : 'Total Item Count:'}</span>
                      <span className="font-bold text-[#25332d] tabular-nums">
                        {totalQuantity.toLocaleString(isFa ? 'fa-IR' : 'en-US')}
                      </span>
                    </div>
                    {totalDiscountSavings > 0 && (
                      <>
                        <div className="flex justify-between text-[#8a998e] tabular-nums">
                          <span>{isFa ? 'مبلغ قبل از تخفیف:' : 'Original Total:'}</span>
                          <span className="line-through">
                            {totalOriginalPrice.toLocaleString(isFa ? 'fa-IR' : 'en-US')} {isFa ? 'تومان' : 'tomans'}
                          </span>
                        </div>
                        <div className="flex justify-between font-bold text-rose-700 tabular-nums">
                          <span>{isFa ? 'سود شما از تخفیف‌ها:' : 'Total Discount Savings:'}</span>
                          <span>
                            −{totalDiscountSavings.toLocaleString(isFa ? 'fa-IR' : 'en-US')} {isFa ? 'تومان' : 'tomans'}
                          </span>
                        </div>
                      </>
                    )}
                    {couponDiscountAmount > 0 && appliedCoupon && (
                      <div className="flex justify-between font-bold text-emerald-700 tabular-nums">
                        <span>
                          {isFa
                            ? `کد تخفیف (${appliedCoupon.coupon.code}):`
                            : `Coupon (${appliedCoupon.coupon.code}):`}
                        </span>
                        <span>
                          −{couponDiscountAmount.toLocaleString(isFa ? 'fa-IR' : 'en-US')} {isFa ? 'تومان' : 'tomans'}
                        </span>
                      </div>
                    )}
                    <div className="border-t border-[#edf2ea] pt-2.5 flex justify-between text-sm font-black text-[#22362b]">
                      <span>{isFa ? 'مجموع قابل پرداخت:' : 'Total Payable:'}</span>
                      <span className="tabular-nums">
                        {totalPrice > 0
                          ? `${finalPayableTotal.toLocaleString(isFa ? 'fa-IR' : 'en-US')} ${
                              isFa ? 'تومان' : 'tomans'
                            }`
                          : isFa
                          ? 'نیازمند استعلام'
                          : 'Price on request'}
                      </span>
                    </div>
                  </div>

                  {/* Discount Coupon Input Box */}
                  {totalPrice > 0 && !hasInquiryOnlyItems && (
                    <div className="mt-4 border-t border-[#edf2ea] pt-4 space-y-2">
                      <label className="flex items-center gap-1.5 text-xs font-bold text-[#304b3d]">
                        <TicketPercent size={15} />
                        <span>{isFa ? 'کد تخفیف / کوپن دارید؟' : 'Have a discount coupon?'}</span>
                      </label>
                      {appliedCoupon ? (
                        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono font-black text-emerald-900" dir="ltr">
                              {appliedCoupon.coupon.code}
                            </span>
                            <button
                              type="button"
                              onClick={handleRemoveCoupon}
                              className="text-[11px] font-bold text-rose-700 hover:underline cursor-pointer"
                            >
                              {isFa ? 'حذف کد' : 'Remove'}
                            </button>
                          </div>
                          <p className="text-[11px] text-emerald-800 tabular-nums">
                            {appliedCoupon.coupon.discountType === 'percent'
                              ? isFa
                                ? `${appliedCoupon.coupon.discountValue.toLocaleString('fa-IR')}٪ تخفیف${
                                    appliedCoupon.coupon.maxDiscountAmount
                                      ? ` (تا سقف ${appliedCoupon.coupon.maxDiscountAmount.toLocaleString('fa-IR')} تومان)`
                                      : ''
                                  } · ${couponDiscountAmount.toLocaleString('fa-IR')} تومان کسر شد`
                                : `${appliedCoupon.coupon.discountValue}% off · -${couponDiscountAmount.toLocaleString('en-US')} T`
                              : isFa
                              ? `${couponDiscountAmount.toLocaleString('fa-IR')} تومان تخفیف اعمال شد`
                              : `-${couponDiscountAmount.toLocaleString('en-US')} T applied`}
                          </p>
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          <div className="flex gap-1.5">
                            <input
                              type="text"
                              maxLength={INPUT_LIMITS.couponCode}
                              value={couponInput}
                              onChange={(e) => {
                                setCouponInput(
                                  sanitizeTypedInput(e.target.value, INPUT_LIMITS.couponCode)
                                    .replace(/\s+/g, '')
                                    .toUpperCase()
                                );
                                if (couponError) setCouponError('');
                              }}
                              placeholder={isFa ? 'کد تخفیف را وارد کنید...' : 'Enter coupon code...'}
                              dir="ltr"
                              className="flex-1 min-h-10 rounded-xl border border-[#dfe7dc] bg-[#f8faf7] px-3 text-xs font-mono uppercase outline-none focus:border-[#304b3d] focus:ring-2 focus:ring-[#304b3d]/15"
                            />
                            <button
                              type="button"
                              disabled={couponValidating}
                              onClick={() => void handleApplyCoupon()}
                              className="min-h-10 rounded-xl bg-[#304b3d] px-4 text-xs font-bold text-white hover:bg-[#253b30] disabled:opacity-50 transition cursor-pointer shrink-0"
                            >
                              {couponValidating ? '...' : isFa ? 'اعمال' : 'Apply'}
                            </button>
                          </div>
                          {couponError && (
                            <p role="alert" className="text-[11px] font-bold text-rose-600">
                              {couponError}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Quick Smart Shortcuts */}
                  <div className="mt-5 border-t border-[#edf2ea] pt-4 space-y-2">
                    <span className="block text-[11px] font-bold text-[#8a998e]">
                      {isFa ? 'شروع سریع تست و مقایسه (تا ۵ مدل):' : 'Quick Visualization (up to 5):'}
                    </span>

                    {onLaunchAtelier && (
                      <button
                        type="button"
                        onClick={() => {
                          setWantsFinalSelection('atelier');
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="flex w-full items-center justify-between gap-2 rounded-xl border border-[#d7e4d5] bg-[#f0f6ee] p-3 text-start text-xs font-bold text-[#2a4537] transition hover:bg-[#e4ede1] cursor-pointer"
                      >
                        <span className="flex items-center gap-2">
                          <Layers3 size={16} className="text-[#3d5e4d]" />
                          <span>{isFa ? 'انتخاب تا ۵ مدل برای مقایسه نهایی' : 'Pick up to 5 for Atelier'}</span>
                        </span>
                        <span className="text-[10px] font-black text-[#304b3d] tabular-nums">
                          {isFa ? `${selectedAtelierIds.length.toLocaleString('fa-IR')}/۵` : `${selectedAtelierIds.length}/5`}
                        </span>
                      </button>
                    )}

                    {onLaunchDecor && rugProducts.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setWantsFinalSelection('decor');
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="flex w-full items-center justify-between gap-2 rounded-xl border border-[#e5dcc9] bg-[#fcfaf5] p-3 text-start text-xs font-bold text-[#6d542d] transition hover:bg-[#f4eee0] cursor-pointer"
                      >
                        <span className="flex items-center gap-2">
                          <Images size={16} className="text-[#8a6f42]" />
                          <span>{isFa ? 'تست مجدد فرش‌ها در دکور آماده' : 'Test Rugs in Premade Decor'}</span>
                        </span>
                        <span className="text-[10px] font-black text-[#8a6f42] tabular-nums">
                          {isFa ? `${selectedDecorIds.length.toLocaleString('fa-IR')}/۵` : `${selectedDecorIds.length}/5`}
                        </span>
                      </button>
                    )}
                  </div>

                  <div className="mt-5 space-y-2">
                    {hasInquiryOnlyItems && (
                      <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs font-bold text-amber-900 leading-5">
                        <p>
                          {isFa
                            ? `${inquiryBlockedItems.length.toLocaleString('fa-IR')} کالا در سبد شما نیازمند استعلام قیمت است. برای تکمیل خرید آنلاین، ابتدا از صفحه محصول استعلام قیمت بگیرید یا موارد استعلامی را از سبد حذف کنید.`
                            : `${inquiryBlockedItems.length} item(s) in your cart require a price inquiry before direct checkout.`}
                        </p>
                      </div>
                    )}

                    {!user && !hasInquiryOnlyItems && (
                      <div className="rounded-xl border border-[#cfe0d5] bg-[#f4f8f4] p-3 text-xs text-[#284235] leading-5 space-y-1">
                        <p className="font-black flex items-center gap-1.5">
                          <LogIn size={14} className="text-[#304b3d]" />
                          <span>{isFa ? 'ورود به حساب کاربری پیش از ثبت سفارش' : 'Sign in required before checkout'}</span>
                        </p>
                        <p className="text-[11px] text-[#55675d]">
                          {isFa
                            ? 'برای انتخاب آدرس دقیق روی نقشه، درج کد پستی و پیگیری سفارش وارد حساب خود شوید (اقلام سبد محفوظ می‌مانند).'
                            : 'Sign in to pin your address on the map and track your order (cart items stay saved).'}
                        </p>
                      </div>
                    )}

                    <button
                      type="button"
                      disabled={hasInquiryOnlyItems}
                      onClick={() => {
                        if (hasInquiryOnlyItems) {
                          showAppToast({
                            type: 'warning',
                            title: isFa ? 'وجود کالای نیازمند استعلام قیمت' : 'Price Inquiry Items in Cart',
                            message: isFa
                              ? 'برای ادامه ثبت سفارش آنلاین، ابتدا کالاهای دارای استعلام قیمت را از سبد حذف کنید.'
                              : 'Remove price-inquiry items to proceed with direct checkout.',
                          });
                          return;
                        }
                        if (!user) {
                          showAppToast({
                            type: 'info',
                            title: isFa ? 'ابتدا وارد حساب کاربری خود شوید' : 'Sign in required',
                            message: isFa
                              ? 'ثبت سفارش فقط پس از ورود به حساب کاربری و ثبت آدرس امکان‌پذیر است.'
                              : 'Please sign in before checking out.',
                          });
                          openAuthModal?.();
                          return;
                        }
                        if (user.isSuspended) {
                          showAppToast({
                            type: 'error',
                            title: isFa ? 'امکان ثبت سفارش وجود ندارد' : 'Account Suspended',
                            message: user.banReason?.trim()
                              ? isFa
                                ? `حساب کاربری شما مسدود است. دلیل: ${user.banReason.trim()}`
                                : `Account suspended: ${user.banReason.trim()}`
                              : isFa
                              ? 'حساب کاربری شما مسدود شده است.'
                              : 'Your account is suspended.',
                          });
                          return;
                        }
                        setShowCheckout(true);
                        setCheckoutStep('address');
                      }}
                      className="flex w-full min-h-12 items-center justify-center gap-2 rounded-xl bg-[#304b3d] py-3 text-xs sm:text-sm font-bold text-white shadow-md transition hover:bg-[#253b30] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      {!user ? <LogIn size={17} /> : <CheckCircle size={17} />}
                      <span>
                        {hasInquiryOnlyItems
                          ? isFa
                            ? 'ابتدا کالاهای استعلامی را حذف کنید'
                            : 'Remove Inquiry Items to Checkout'
                          : !user
                          ? isFa
                            ? 'ورود به حساب و ثبت آدرس سفارش'
                            : 'Sign In & Proceed to Checkout'
                          : isFa
                          ? 'انتخاب آدرس، نقشه و ثبت سفارش'
                          : 'Proceed to Checkout'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={onContinueShopping || onBack}
                      className="w-full rounded-xl border border-[#dce4db] bg-white py-2.5 text-xs font-bold text-[#446250] hover:bg-[#edf2ea] transition cursor-pointer"
                    >
                      {isFa ? 'ادامه خرید در پاساژ' : 'Continue Shopping'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Multi-step Checkout Modal */}
      {showCheckout && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="my-8 w-full max-w-xl rounded-[28px] border border-[#dce4db] bg-white p-5 sm:p-7 shadow-2xl text-start">
            <div className="flex items-center justify-between border-b border-[#edf2ea] pb-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#edf3eb] text-[#304b3d]">
                  <FileText size={20} />
                </div>
                <div>
                  <h2 className="text-base font-black text-[#1e2a24]">
                    {checkoutStep === 'invoice'
                      ? isFa
                        ? 'فاکتور رسمی الکترونیک'
                        : 'Official Digital Invoice'
                      : isFa
                      ? 'تسویه‌حساب و نهایی‌سازی سفارش'
                      : 'Checkout & Order Finalization'}
                  </h2>
                  <p className="text-[11px] text-[#78877e]">
                    {checkoutStep === 'address' &&
                      (isFa ? 'مرحله ۱ از ۳: مشخصات تحویل‌گیرنده و آدرس' : 'Step 1 of 3: Shipping details')}
                    {checkoutStep === 'payment' &&
                      (isFa ? 'مرحله ۲ از ۳: شیوه پرداخت و تسویه' : 'Step 2 of 3: Payment method')}
                    {checkoutStep === 'invoice' &&
                      (isFa ? 'مرحله ۳ از ۳: سفارش با موفقیت ثبت شد' : 'Step 3 of 3: Order placed')}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowCheckout(false)}
                aria-label={isFa ? 'بستن' : 'Close'}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 transition cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {/* 3-Step Visual Checkout Stepper Bar */}
            <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl border border-[#e3e9e1] bg-[#f8faf7] p-2.5 text-[11px]" aria-label={isFa ? 'مراحل تسویه‌حساب' : 'Checkout progress'}>
              {([
                { id: 'address', num: isFa ? '۱' : '1', label: isFa ? 'مشخصات و آدرس' : 'Address' },
                { id: 'payment', num: isFa ? '۲' : '2', label: isFa ? 'شیوه پرداخت' : 'Payment' },
                { id: 'invoice', num: isFa ? '۳' : '3', label: isFa ? 'فاکتور نهایی' : 'Invoice' },
              ] as const).map((step, idx) => {
                const currentIdx = checkoutStep === 'address' ? 0 : checkoutStep === 'payment' ? 1 : 2;
                const isDone = idx < currentIdx || (checkoutStep === 'invoice' && idx === 2);
                const isActive = idx === currentIdx && checkoutStep !== 'invoice';
                return (
                  <div
                    key={step.id}
                    className={`flex items-center gap-2 rounded-xl px-2.5 py-2 transition ${
                      isActive
                        ? 'bg-[#304b3d] text-white font-black shadow-xs'
                        : isDone
                        ? 'bg-emerald-50 text-emerald-800 font-bold border border-emerald-200'
                        : 'text-[#84958c] font-semibold'
                    }`}
                  >
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-black tabular-nums ${
                        isActive
                          ? 'bg-white text-[#304b3d]'
                          : isDone
                          ? 'bg-emerald-600 text-white'
                          : 'bg-[#e5ebe4] text-[#64756d]'
                      }`}
                    >
                      {isDone ? '✓' : step.num}
                    </span>
                    <span className="truncate">{step.label}</span>
                  </div>
                );
              })}
            </div>

            {checkoutStep === 'address' && (
              <form onSubmit={handleProceedToPayment} className="mt-5 space-y-4 text-xs">
                {user && savedAddresses.length > 0 && (
                  <div className="space-y-2 rounded-2xl border border-[#dce4db] bg-[#f8faf7] p-3">
                    <div className="flex items-center justify-between">
                      <span className="font-black text-[#304b3d] flex items-center gap-1.5">
                        <MapPin size={14} />
                        <span>{isFa ? 'انتخاب سریع از دفترچه آدرس‌ها:' : 'Saved Addresses:'}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedSavedAddressId('');
                          setAddress('');
                          setPostalCode('');
                          setLatitude(null);
                          setLongitude(null);
                          setSaveAddressToBook(true);
                        }}
                        className="text-[11px] font-bold text-[#304b3d] hover:underline cursor-pointer"
                      >
                        {isFa ? '+ آدرس جدید' : '+ New Address'}
                      </button>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2 max-h-36 overflow-y-auto">
                      {savedAddresses.map((sa) => {
                        const active = selectedSavedAddressId === sa.id;
                        const missingGeoOrPostal =
                          typeof sa.latitude !== 'number' ||
                          typeof sa.longitude !== 'number' ||
                          !sa.postalCode ||
                          !/^\d{10}$/.test(sa.postalCode.trim());
                        return (
                          <button
                            key={sa.id}
                            type="button"
                            onClick={() => applySavedAddress(sa)}
                            className={`rounded-xl border p-2.5 text-start transition cursor-pointer ${
                              active
                                ? 'border-[#304b3d] bg-[#edf3eb]'
                                : 'border-[#dce4db] bg-white hover:border-[#859c8e]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1 font-black text-[#1e2a24]">
                              <span>{sa.label}</span>
                              {missingGeoOrPostal ? (
                                <span className="inline-flex items-center gap-0.5 text-[10px] text-amber-700">
                                  <AlertTriangle size={11} />
                                  {isFa ? 'تکمیل نقشه' : 'Update'}
                                </span>
                              ) : sa.isDefault ? (
                                <span className="text-[10px] text-[#304b3d]">
                                  {isFa ? 'پیش‌فرض' : 'Default'}
                                </span>
                              ) : null}
                            </div>
                            <p className="mt-1 line-clamp-1 text-[11px] text-[#55675d]">
                              {sa.province}، {sa.city} — {sa.address}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block font-bold text-[#304b3d] mb-1">
                      {isFa ? 'نام و نام خانوادگی تحویل‌گیرنده *' : 'Recipient Name *'}
                    </label>
                    <div className="relative">
                      <User size={15} className="absolute start-3 top-1/2 -translate-y-1/2 text-[#8b9b90]" />
                      <input
                        type="text"
                        required
                        maxLength={INPUT_LIMITS.name}
                        value={recipientName}
                        onChange={(e) => setRecipientName(sanitizeTypedInput(e.target.value, INPUT_LIMITS.name))}
                        placeholder={isFa ? 'مثال: علی احمدی' : 'e.g. Ali Ahmadi'}
                        className="w-full rounded-xl border border-[#dfe7dc] bg-[#f8faf7] py-2.5 ps-9 pe-3 outline-none focus:border-[#304b3d] focus:ring-2 focus:ring-[#304b3d]/15 transition"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-[#304b3d] mb-1">
                      {isFa ? 'شماره تماس همراه *' : 'Phone Number *'}
                    </label>
                    <div className="relative">
                      <Phone size={15} className="absolute start-3 top-1/2 -translate-y-1/2 text-[#8b9b90]" />
                      <input
                        type="tel"
                        required
                        maxLength={INPUT_LIMITS.phone}
                        value={recipientPhone}
                        onChange={(e) => setRecipientPhone(sanitizeTypedInput(e.target.value, INPUT_LIMITS.phone))}
                        placeholder={isFa ? '۰۹۱۲۳۴۵۶۷۸۹' : '09123456789'}
                        className="w-full rounded-xl border border-[#dfe7dc] bg-[#f8faf7] py-2.5 ps-9 pe-3 outline-none focus:border-[#304b3d] focus:ring-2 focus:ring-[#304b3d]/15 transition tabular-nums"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block font-bold text-[#304b3d] mb-1">
                      {isFa ? 'استان *' : 'Province *'}
                    </label>
                    <select
                      value={province}
                      onChange={(e) => setProvince(e.target.value)}
                      className="w-full rounded-xl border border-[#dfe7dc] bg-[#f8faf7] p-2.5 outline-none focus:border-[#304b3d] focus:ring-2 focus:ring-[#304b3d]/15 transition"
                    >
                      <option value="تهران">تهران</option>
                      <option value="اصفهان">اصفهان</option>
                      <option value="خراسان رضوی">خراسان رضوی</option>
                      <option value="فارس">فارس</option>
                      <option value="آذربایجان شرقی">آذربایجان شرقی</option>
                      <option value="مازندران">مازندران</option>
                      <option value="گیلان">گیلان</option>
                      <option value="البرز">البرز</option>
                      <option value="خوزستان">خوزستان</option>
                      <option value="قم">قم</option>
                      <option value="سایر">سایر استان‌ها</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-[#304b3d] mb-1">
                      {isFa ? 'شهر *' : 'City *'}
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={INPUT_LIMITS.city}
                      value={city}
                      onChange={(e) => setCity(sanitizeTypedInput(e.target.value, INPUT_LIMITS.city))}
                      placeholder={isFa ? 'مثال: تهران' : 'City name'}
                      className="w-full rounded-xl border border-[#dfe7dc] bg-[#f8faf7] p-2.5 outline-none focus:border-[#304b3d] focus:ring-2 focus:ring-[#304b3d]/15 transition"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-[#304b3d] mb-1">
                    {isFa ? 'آدرس دقیق پستی، پلاک و واحد *' : 'Full Postal Address *'}
                  </label>
                  <div className="relative">
                    <MapPin size={15} className="absolute start-3 top-3 text-[#8b9b90]" />
                    <textarea
                      rows={2}
                      required
                      maxLength={INPUT_LIMITS.address}
                      value={address}
                      onChange={(e) =>
                        setAddress(sanitizeTypedInput(e.target.value, INPUT_LIMITS.address, { multiline: true }))
                      }
                      placeholder={isFa ? 'حداقل ۱۲ کاراکتر شامل خیابان، کوچه، پلاک و واحد...' : 'Street address, building, unit...'}
                      className="w-full resize-none rounded-xl border border-[#dfe7dc] bg-[#f8faf7] py-2.5 ps-9 pe-3 outline-none focus:border-[#304b3d] focus:ring-2 focus:ring-[#304b3d]/15 transition"
                    />
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block font-bold text-[#304b3d] mb-1">
                      {isFa ? 'کد پستی ۱۰ رقمی *' : '10-Digit Postal Code *'}
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={INPUT_LIMITS.postalCode}
                      value={postalCode}
                      onChange={(e) => setPostalCode(sanitizeTypedInput(e.target.value, INPUT_LIMITS.postalCode))}
                      placeholder={isFa ? 'مثلاً ۱۴۱۵۵۶۳۱۱۱' : '10-digit code'}
                      className="w-full rounded-xl border border-[#dfe7dc] bg-[#f8faf7] p-2.5 outline-none focus:border-[#304b3d] focus:ring-2 focus:ring-[#304b3d]/15 transition tabular-nums"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-[#304b3d] mb-1">
                      {isFa ? 'بازه زمانی تحویل' : 'Delivery Slot'}
                    </label>
                    <select
                      value={deliverySlot}
                      onChange={(e) => setDeliverySlot(e.target.value)}
                      className="w-full rounded-xl border border-[#dfe7dc] bg-[#f8faf7] p-2.5 outline-none focus:border-[#708f7c] transition"
                    >
                      <option value="morning">{isFa ? 'صبح (۹ تا ۱۳)' : 'Morning'}</option>
                      <option value="afternoon">{isFa ? 'عصر (۱۴ تا ۱۹)' : 'Afternoon'}</option>
                      <option value="express">{isFa ? 'هماهنگی تلفنی قبل از ارسال' : 'Call first'}</option>
                    </select>
                  </div>
                </div>

                <AddressMapPicker
                  latitude={latitude}
                  longitude={longitude}
                  onChange={({ latitude: lat, longitude: lng }) => {
                    setLatitude(lat);
                    setLongitude(lng);
                  }}
                  language={language}
                  cityHint={city}
                  heightClassName="h-52 sm:h-60"
                />

                <p className="text-[11px] text-[#55675d]">
                  {selectedSavedAddressId
                    ? isFa
                      ? 'در صورت تغییر مشخصات یا موقعیت نقشه، این آدرس در دفترچه حساب شما نیز بروزرسانی خواهد شد.'
                      : 'Changes made here will also update this saved address.'
                    : isFa
                    ? 'این آدرس به همراه موقعیت نقشه و کد پستی در دفترچه آدرس‌های حساب شما ذخیره می‌شود.'
                    : 'This address will be saved to your account address book.'}
                </p>

                <div className="mt-6 flex justify-end gap-2 pt-3 border-t border-[#edf2ea]">
                  <button
                    type="button"
                    onClick={() => setShowCheckout(false)}
                    className="rounded-xl border border-[#dce4db] px-4 py-2.5 text-xs font-bold text-[#75877c] hover:bg-[#f3f7f1] transition cursor-pointer"
                  >
                    {isFa ? 'انصراف' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    disabled={savingCheckoutAddress}
                    className="flex items-center gap-1.5 rounded-xl bg-[#304b3d] px-6 py-2.5 text-xs font-bold text-white hover:bg-[#253b30] disabled:opacity-50 transition shadow-sm cursor-pointer"
                  >
                    <span>
                      {savingCheckoutAddress
                        ? isFa
                          ? 'در حال ثبت آدرس...'
                          : 'Saving address...'
                        : isFa
                        ? 'ذخیره آدرس و ادامه به پرداخت'
                        : 'Save Address & Continue'}
                    </span>
                    {isFa ? <ChevronLeft size={16} /> : <ChevronRight size={16} />}
                  </button>
                </div>
              </form>
            )}

            {checkoutStep === 'payment' && (
              <div className="mt-5 space-y-4 text-xs">
                <p className="text-[#6d7e73] leading-5">
                  {isFa ? 'لطفاً شیوه پرداخت و تسویه حساب سفارش خود را انتخاب نمایید:' : 'Choose payment method:'}
                </p>

                <div className="space-y-2.5">
                  {!localAuthMode && <label
                    onClick={() => setPaymentMethod('online')}
                    className={`flex items-start gap-3 rounded-2xl border p-4 cursor-pointer transition ${
                      paymentMethod === 'online'
                        ? 'border-[#304b3d] bg-[#f2f7f0]'
                        : 'border-[#e3e9e1] bg-white hover:bg-[#fcfdfb]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      checked={paymentMethod === 'online'}
                      onChange={() => setPaymentMethod('online')}
                      className="mt-1"
                    />
                    <div className="flex-1">
                      <div className="flex items-center justify-between">
                        <span className="font-black text-[#25332d] flex items-center gap-1.5">
                          <CreditCard size={16} className="text-[#304b3d]" />
                          <span>{isFa ? 'درگاه پرداخت اینترنتی شتاب' : 'Online Payment (Shetab)'}</span>
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-[#718277]">
                        {isFa
                          ? 'اتصال به درگاه بانکی شتاب و صدور کد ارجاع رسمی.'
                          : 'Secure online checkout with digital receipt.'}
                      </p>
                    </div>
                  </label>}

                  <label
                    onClick={() => setPaymentMethod('card_to_card')}
                    className={`flex items-start gap-3 rounded-2xl border p-4 cursor-pointer transition ${
                      paymentMethod === 'card_to_card'
                        ? 'border-[#304b3d] bg-[#f2f7f0]'
                        : 'border-[#e3e9e1] bg-white hover:bg-[#fcfdfb]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      checked={paymentMethod === 'card_to_card'}
                      onChange={() => setPaymentMethod('card_to_card')}
                      className="mt-1"
                    />
                    <div className="flex-1">
                      <span className="font-black text-[#25332d]">
                        {isFa ? 'کارت به کارت / واریز به حساب رسمی' : 'Bank Transfer'}
                      </span>
                      <p className="mt-1 text-[11px] text-[#718277]">
                        {isFa
                          ? 'واریز به شماره حساب رسمی و درج شماره پیگیری یکتا (سفارش پس از تایید واحد مالی وارد مرحله پردازش می‌شود).'
                          : 'Direct transfer with unique receipt reference number.'}
                      </p>
                      {paymentMethod === 'card_to_card' && (
                        <input
                          type="text"
                          required
                          maxLength={64}
                          value={receiptNumber}
                          onChange={(e) => setReceiptNumber(sanitizeTypedInput(e.target.value, 64))}
                          placeholder={isFa ? 'شماره پیگیری / ارجاع الزامی (حداقل ۴ کاراکتر)...' : 'Required receipt reference number...'}
                          className="mt-3 w-full rounded-xl border border-[#dfe7dc] bg-white p-2.5 text-xs outline-none focus:border-[#304b3d] focus:ring-2 focus:ring-[#304b3d]/15 tabular-nums"
                        />
                      )}
                    </div>
                  </label>

                  <label
                    onClick={() => setPaymentMethod('cod')}
                    className={`flex items-start gap-3 rounded-2xl border p-4 cursor-pointer transition ${
                      paymentMethod === 'cod'
                        ? 'border-[#304b3d] bg-[#f2f7f0]'
                        : 'border-[#e3e9e1] bg-white hover:bg-[#fcfdfb]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      checked={paymentMethod === 'cod'}
                      onChange={() => setPaymentMethod('cod')}
                      className="mt-1"
                    />
                    <div className="flex-1">
                      <span className="font-black text-[#25332d] flex items-center gap-1.5">
                        <Truck size={16} className="text-[#304b3d]" />
                        <span>{isFa ? 'پرداخت در محل' : 'Cash on Delivery'}</span>
                      </span>
                      <p className="mt-1 text-[11px] text-[#718277]">
                        {isFa ? 'تسویه پس از تحویل و رویت محصول.' : 'Pay upon physical delivery.'}
                      </p>
                    </div>
                  </label>
                </div>

                <div className="rounded-2xl bg-[#edf3ea] p-4 text-xs font-bold text-[#2a4537] space-y-1.5">
                  {couponDiscountAmount > 0 && appliedCoupon && (
                    <>
                      <div className="flex items-center justify-between text-[11px] font-medium text-[#526e5c] tabular-nums">
                        <span>{isFa ? 'جمع اقلام:' : 'Subtotal:'}</span>
                        <span>
                          {totalPrice.toLocaleString(isFa ? 'fa-IR' : 'en-US')} {isFa ? 'تومان' : 'tomans'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px] font-bold text-emerald-700 tabular-nums">
                        <span>
                          {isFa
                            ? `کد تخفیف (${appliedCoupon.coupon.code}):`
                            : `Coupon (${appliedCoupon.coupon.code}):`}
                        </span>
                        <span>
                          −{couponDiscountAmount.toLocaleString(isFa ? 'fa-IR' : 'en-US')} {isFa ? 'تومان' : 'tomans'}
                        </span>
                      </div>
                    </>
                  )}
                  <div className="flex items-center justify-between">
                    <span>{isFa ? 'مبلغ قابل پرداخت فاکتور:' : 'Total Payable Amount:'}</span>
                    <span className="text-sm font-black tabular-nums">
                      {totalPrice > 0
                        ? `${finalPayableTotal.toLocaleString(isFa ? 'fa-IR' : 'en-US')} ${isFa ? 'تومان' : 'tomans'}`
                        : isFa
                        ? 'نیازمند استعلام ابعاد'
                        : 'To be confirmed'}
                    </span>
                  </div>
                </div>

                <div className="mt-6 flex justify-between gap-2 pt-3 border-t border-[#edf2ea]">
                  <button
                    type="button"
                    onClick={() => setCheckoutStep('address')}
                    className="flex items-center gap-1 rounded-xl border border-[#dce4db] px-4 py-2.5 text-xs font-bold text-[#75877c] hover:bg-[#f3f7f1] transition cursor-pointer"
                  >
                    {isFa ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
                    <span>{isFa ? 'بازگشت به آدرس' : 'Back'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={handleFinalizeOrder}
                    className="flex items-center gap-2 rounded-xl bg-[#304b3d] px-6 py-2.5 text-xs font-bold text-white hover:bg-[#253b30] disabled:opacity-50 transition shadow-md cursor-pointer"
                  >
                    {isSubmitting ? (
                      <span className="flex items-center gap-2">
                        <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                        <span>{isFa ? 'در حال ثبت...' : 'Processing...'}</span>
                      </span>
                    ) : (
                      <>
                        <ShieldCheck size={16} />
                        <span>{isFa ? 'تایید و ثبت نهایی سفارش' : 'Confirm Order'}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}

            {checkoutStep === 'invoice' && orderSummarySnapshot && (
              <div className="mt-5 space-y-4 text-xs">
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-center">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-600 text-white shadow-md mb-2">
                    <Check size={24} />
                  </div>
                  <h3 className="text-sm font-black text-emerald-900">
                    {isFa ? 'سفارش شما با موفقیت ثبت شد!' : 'Order Placed Successfully!'}
                  </h3>
                  <p className="mt-1 text-[11px] text-emerald-700">
                    {isFa ? 'اطلاعات سفارش جهت هماهنگی ارسال ثبت گردید.' : 'Your order has been registered.'}
                  </p>
                </div>

                <div className="rounded-2xl border border-[#dce4db] bg-[#fafbfa] p-4 text-xs space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e5ebe3] pb-3">
                    <div>
                      <span className="block text-[10px] text-[#78877e]">
                        {isFa ? 'شماره فاکتور:' : 'Invoice No:'}
                      </span>
                      <span className="font-mono text-sm font-black text-[#1e2a24]">{orderId}</span>
                    </div>
                    <div className="text-end">
                      <span className="block text-[10px] text-[#78877e]">{isFa ? 'تاریخ ثبت:' : 'Date:'}</span>
                      <span className="font-bold text-[#1e2a24]">{orderDate}</span>
                    </div>
                  </div>

                  <div className="space-y-2">
                    {orderSummarySnapshot.items.map(({ line, product: p }) => {
                      const matchedVar = line.variantId ? p.sizeVariants?.find((v) => v.id === line.variantId) : undefined;
                      const unitRaw = matchedVar?.price ?? p.price;
                      const d = resolveEffectiveDiscount({ ...p, price: unitRaw }, storeCollections);
                      const finalUnit = d.finalPrice ?? unitRaw;
                      const varLabel = matchedVar?.label || line.variantLabel;
                      return (
                      <div
                        key={`${line.productId}::${line.variantId || ''}`}
                        className="flex items-center justify-between rounded-xl bg-white p-2.5 border border-[#e8eee6]"
                      >
                        <div className="flex items-center gap-2.5">
                          <img
                            src={p.customTextureUrl || p.imageUrl}
                            alt=""
                            className="h-9 w-9 rounded-lg object-cover"
                          />
                          <div>
                            <span className="block font-bold text-[#1e2a24] line-clamp-1">
                              {isFa ? p.titleFa || p.nameFa : p.titleEn || p.nameEn}
                              {varLabel ? ` (${varLabel})` : ''}
                            </span>
                            <span className="text-[10px] text-[#78877e]">
                              {p.sellerName || (isFa ? 'غرفه همکار' : 'Partner')} ·{' '}
                              {line.quantity.toLocaleString(isFa ? 'fa-IR' : 'en-US')}{' '}
                              {isFa ? 'عدد' : 'pcs'}
                              {d.hasDiscount ? ` · ${d.discountPercent}%` : ''}
                            </span>
                          </div>
                        </div>
                        <span className="font-bold text-[#304b3d] tabular-nums">
                          {finalUnit
                            ? `${(finalUnit * line.quantity).toLocaleString(isFa ? 'fa-IR' : 'en-US')} ${
                                isFa ? 'تومان' : 'T'
                              }`
                            : isFa
                            ? 'استعلامی'
                            : 'Inquiry'}
                        </span>
                      </div>
                      );
                    })}
                  </div>

                  <div className="border-t border-[#e5ebe3] pt-3 space-y-1 tabular-nums">
                    {orderSummarySnapshot.couponDiscountAmount && orderSummarySnapshot.couponDiscountAmount > 0 ? (
                      <>
                        <div className="flex justify-between text-[#6e8074]">
                          <span>{isFa ? 'جمع قبل از کد تخفیف:' : 'Subtotal:'}</span>
                          <span>
                            {(orderSummarySnapshot.subtotalAmount || orderSummarySnapshot.totalPrice).toLocaleString(
                              isFa ? 'fa-IR' : 'en-US'
                            )}{' '}
                            {isFa ? 'تومان' : 'T'}
                          </span>
                        </div>
                        <div className="flex justify-between font-bold text-emerald-700">
                          <span>
                            {isFa
                              ? `تخفیف کوپن (${orderSummarySnapshot.couponCode || ''}):`
                              : `Coupon (${orderSummarySnapshot.couponCode || ''}):`}
                          </span>
                          <span>
                            −{orderSummarySnapshot.couponDiscountAmount.toLocaleString(isFa ? 'fa-IR' : 'en-US')}{' '}
                            {isFa ? 'تومان' : 'T'}
                          </span>
                        </div>
                      </>
                    ) : null}
                    <div className="flex justify-between text-sm font-black text-[#1e2a24]">
                      <span>{isFa ? 'مبلغ نهایی فاکتور:' : 'Final Total:'}</span>
                      <span>
                        {orderSummarySnapshot.totalPrice.toLocaleString(isFa ? 'fa-IR' : 'en-US')}{' '}
                        {isFa ? 'تومان' : 'T'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-5 flex items-center justify-between gap-3 pt-3 border-t border-[#edf2ea]">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="flex items-center gap-1.5 rounded-xl border border-[#dce4db] bg-white px-4 py-2.5 text-xs font-bold text-[#304b3d] hover:bg-[#edf2ea] transition cursor-pointer"
                  >
                    <Printer size={15} />
                    <span>{isFa ? 'چاپ فاکتور رسمی' : 'Print Invoice'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowCheckout(false);
                      onContinueShopping?.();
                    }}
                    className="rounded-xl bg-[#304b3d] px-6 py-2.5 text-xs font-bold text-white hover:bg-[#253b30] transition shadow-md cursor-pointer"
                  >
                    {isFa ? 'بازگشت به پاساژ دکوراسیون' : 'Continue Shopping'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
