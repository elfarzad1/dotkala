/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { Suspense, lazy, useState, useMemo, useEffect, useRef } from 'react';
import { Category, Language } from './types';
import SEO from './components/SEO';
import Gateway from './components/Gateway';
import { useAuthModal, useAuthSession, useCatalog } from './contexts/AuthContext';
import { createSlug } from './utils/seo';
import { productPath, productIdFromPath, storePath, resolveProductPath, resolveStorePath } from './utils/productPath';
import { resolveBaseType, resolveCategoryDef, getEffectiveProductCategorySlug, CORE_BASE_TYPES } from './utils/productCategories';
import { isProductPubliclyVisible } from './utils/productVisibility';
import { trackPageVisit, TrackedPageType } from './utils/visitorTracker';
import { Code } from 'lucide-react';
import ErrorBoundary from './components/common/ErrorBoundary';
import { useLanguage } from './contexts/LanguageContext';

const AuthPortal = lazy(() => import('./components/AuthPortal'));
const IframeEmbedModal = lazy(() => import('./components/IframeEmbedModal'));
const ProductDetailsPage = lazy(() => import('./components/ProductDetailsPage'));
const DecorGateway = lazy(() => import('./components/DecorGateway'));
const BestProducts = lazy(() => import('./components/BestProducts'));
const FloatingChatWidget = lazy(() => import('./components/chat/FloatingChatWidget'));

const CategorySelection = lazy(() => import('./components/CategorySelection'));
const DashboardPanels = lazy(() => import('./components/DashboardPanels'));
const RugExpoSelectScreen = lazy(() => import('./components/RugExpoSelectScreen'));
const StudioARViewer = lazy(() => import('./components/StudioARViewer'));
const RugExpoViewer = lazy(() => import('./components/RugExpoViewer'));
const FinalSelectionTest = lazy(() => import('./components/FinalSelectionTest'));
const SelectDecorSceneStep = lazy(() => import('./components/premadeDecor/SelectDecorSceneStep'));
const PremadeDecorViewer = lazy(() => import('./components/premadeDecor/PremadeDecorViewer'));
const CompanyProductsScreen = lazy(() => import('./components/CompanyProductsScreen'));
const MarketplaceCatalog = lazy(() => import('./components/MarketplaceCatalog'));
const CartPage = lazy(() => import('./components/CartPage'));
const AboutPage = lazy(() => import('./components/AboutPage'));
const ContactPage = lazy(() => import('./components/ContactPage'));
const BlogPage = lazy(() => import('./components/BlogPage'));
const LegalPages = lazy(() => import('./components/LegalPages'));
const NotFoundPage = lazy(() => import('./components/NotFoundPage'));

type StaticPageRoute = 'about' | 'contact' | 'blog' | 'terms' | 'privacy' | 'return-policy' | null;
type NotFoundReason = 'page' | 'product' | 'store' | 'category' | 'article';

export default function App() {
  const {
    products,
    allProducts,
    productByIdMap,
    suspendedSellerIdsSet: suspendedSellerIds,
    selectBrand,
    clearBrandFilter,
    brandFilter,
    allUserProfiles,
    categories,
  } = useCatalog();
  const { user, loading } = useAuthSession();
  const { isAuthModalOpen, openAuthModal, closeAuthModal, authModalNotice } = useAuthModal();
  const toolCategories = ['rug-expo', 'premade-decor', 'final-selection-test'];
  const isCatalogSlug = (seg: string) =>
    !toolCategories.includes(seg) &&
    (CORE_BASE_TYPES.includes(seg as any) ||
      categories.some(c => c.slug.toLowerCase() === seg.toLowerCase()));
  const isKnownCategorySlug = (seg: string) =>
    toolCategories.includes(seg) || isCatalogSlug(seg);
  const categoryPathFor = (cat: string) =>
    isCatalogSlug(cat) ? `/dotkala/dotvisionx/${encodeURIComponent(cat)}` : `/${cat}`;
  const productPathFor = (product: any) => productPath(product, allUserProfiles, allProducts);
  const isAdmin = user?.role === 'admin';
  const isSeller = user?.role === 'seller';
  const publicProducts = useMemo(
    () => allProducts.filter((product) => isProductPubliclyVisible(product, suspendedSellerIds)),
    [allProducts, suspendedSellerIds]
  );
  const canViewProduct = (product: any) => {
    if (!product) return false;
    if (isAdmin) return true;
    if (isSeller && product.sellerId === user?.uid) return true;
    return isProductPubliclyVisible(product, suspendedSellerIds);
  };
  const [activeCategory, setActiveCategory] = useState<Category | null>(null);
  const [showSim, setShowSim] = useState<boolean>(false);
  const [showAccount, setShowAccount] = useState(false);
  useEffect(() => {
    const open = () => { if (user) setShowAccount(true); else openAuthModal(); };
    window.addEventListener('npv-open-account', open);
    return () => window.removeEventListener('npv-open-account', open);
  }, [user, openAuthModal]);
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [customWidth, setCustomWidth] = useState<number>(150);
  const [customHeight, setCustomHeight] = useState<number>(220);
  const [selectedExpoId, setSelectedExpoId] = useState<string>('');
  const { language, setLanguage, isFa, dir } = useLanguage();
  const [theme, setTheme] = useState<'light' | 'dark'>('light'); // Day/Light mode default
  const [finalTestStep, setFinalTestStep] = useState<'gallery' | 'sim'>('gallery');
  const [preselectedRugs, setPreselectedRugs] = useState<any[]>([]);
  const [premadeDecorStep, setPremadeDecorStep] = useState<'select-rugs' | 'select-decor' | 'viewer'>('select-rugs');
  const [premadeSelectedRugs, setPremadeSelectedRugs] = useState<any[]>([]);
  const [premadeDecorScene, setPremadeDecorScene] = useState<any | null>(null);
  const [isIframeModalOpen, setIsIframeModalOpen] = useState<boolean>(false);
  const [activeModalProduct, setActiveModalProduct] = useState<any | null>(null);
  const brandFilterRef = useRef(brandFilter);
  const selectBrandRef = useRef(selectBrand);
  const clearBrandFilterRef = useRef(clearBrandFilter);
  useEffect(() => {
    brandFilterRef.current = brandFilter;
    selectBrandRef.current = selectBrand;
    clearBrandFilterRef.current = clearBrandFilter;
  }, [brandFilter, selectBrand, clearBrandFilter]);
  const [storeId, setStoreId] = useState<string | null>(() => {
    const match = window.location.pathname.match(/^\/store\/([^/]+)\/?$/);
    return match ? decodeURIComponent(match[1]) : null;
  });
  const [selectionMode, setSelectionMode] = useState<'decor' | 'compare' | null>(null);
  const [selectionProducts, setSelectionProducts] = useState<any[]>([]);
  const [selectionOrigin, setSelectionOrigin] = useState<{ product: any; store: boolean; category: Category | null; storeId: string | null } | null>(null);
  const isGatewayLocation = () => {
    const params = new URLSearchParams(window.location.search);
    return (window.location.pathname === '/' || window.location.pathname === '/index.html') &&
      !['category', 'productId', 'p', 'productName', 'slug', 'product', 'seller', 'brand'].some(key => params.has(key));
  };
  const [showGateway, setShowGateway] = useState(isGatewayLocation);
  const isStoreLocation = () => {
    const params = new URLSearchParams(window.location.search);
    return (
      window.location.pathname === '/dotkala' ||
      window.location.pathname === '/dotkala/' ||
      window.location.pathname === '/decor' ||
      window.location.pathname === '/decor/'
    ) && !['category', 'productId', 'p', 'productName', 'slug', 'product', 'seller', 'brand'].some(key => params.has(key));
  };
  const [showStore, setShowStore] = useState(isStoreLocation);
  const isCartLocation = () => typeof window !== 'undefined' && (window.location.pathname === '/cart' || window.location.pathname === '/cart/');
  const [showCart, setShowCart] = useState(isCartLocation);
  const [bestCategory, setBestCategory] = useState<string | null>(() => { const match = window.location.pathname.match(/^\/(?:dotkala|decor)\/best-products(?:\/([^/]+))?\/?$/); return match ? (match[1] || '') : null; });
  const [staticPage, setStaticPage] = useState<StaticPageRoute>(() => {
    if (typeof window === 'undefined') return null;
    const p = window.location.pathname;
    if (p === '/about' || p === '/about/') return 'about';
    if (p === '/contact' || p === '/contact/') return 'contact';
    if (p === '/blog' || p === '/blog/' || /^\/blog\/[^/]+\/?$/.test(p)) return 'blog';
    if (p === '/terms' || p === '/terms/') return 'terms';
    if (p === '/privacy' || p === '/privacy/') return 'privacy';
    if (p === '/return-policy' || p === '/return-policy/') return 'return-policy';
    return null;
  });
  const [blogArticleSlug, setBlogArticleSlug] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const m = window.location.pathname.match(/^\/blog\/([^/]+)\/?$/);
    return m ? decodeURIComponent(m[1]) : null;
  });
  const [notFoundReason, setNotFoundReason] = useState<NotFoundReason | null>(null);

  useEffect(() => {
    const handleOpenProductById = (event: Event) => {
      const customEvent = event as CustomEvent<{ productId?: string }>;
      const targetId = customEvent.detail?.productId;
      if (!targetId) return;
      const candidate = productByIdMap.get(targetId) || products.find((item) => item.id === targetId);
      if (candidate && canViewProduct(candidate)) {
        setShowAccount(false);
        setShowGateway(false);
        setNotFoundReason(null);
        window.history.pushState(
          {
            npvProductPage: true,
            npvOrigin: { store: showStore, storeId, category: activeCategory, cart: showCart },
          },
          '',
          productPath(candidate, allUserProfiles, allProducts)
        );
        setActiveModalProduct(candidate);
      }
    };
    window.addEventListener('npv-open-product', handleOpenProductById);
    return () => window.removeEventListener('npv-open-product', handleOpenProductById);
  }, [allProducts, products, allUserProfiles, showStore, storeId, activeCategory, showCart, isAdmin, isSeller, user, suspendedSellerIds]);

  const navigateToPath = (path: string) => {
    if (typeof window === 'undefined') return;
    if (window.location.pathname + window.location.search !== path) {
      window.history.pushState({ npvNavigation: true }, '', path);
    }
    window.dispatchEvent(new PopStateEvent('popstate'));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    if (typeof window === 'undefined' || loading) return;
    const currentPath = window.location.pathname || '/';
    let pageType: TrackedPageType = 'other';
    let entityId: string | null = null;
    let entityTitle: string | null = null;

    if (showAccount) {
      pageType = 'dashboard';
      entityTitle = user?.role === 'admin' ? 'پنل مدیریت' : user?.role === 'seller' ? 'پنل فروشنده' : 'پنل کاربری';
    } else if (activeModalProduct) {
      pageType = 'product';
      entityId = activeModalProduct.id;
      entityTitle = activeModalProduct.titleFa || activeModalProduct.titleEn || null;
    } else if (showCart) {
      pageType = 'cart';
      entityTitle = 'سبد خرید';
    } else if (staticPage === 'blog') {
      pageType = 'blog';
      entityId = blogArticleSlug || null;
      entityTitle = blogArticleSlug ? `مقاله ${blogArticleSlug}` : 'مجله و وبلاگ';
    } else if (staticPage === 'about') {
      pageType = 'about';
      entityTitle = 'درباره ما';
    } else if (staticPage === 'contact') {
      pageType = 'contact';
      entityTitle = 'تماس با ما';
    } else if (staticPage === 'terms' || staticPage === 'privacy' || staticPage === 'return-policy') {
      pageType = 'legal';
      entityId = staticPage;
      entityTitle = staticPage;
    } else if (storeId) {
      pageType = 'store';
      entityId = storeId;
      const storeSeller = allUserProfiles.find((p) => p.uid === storeId);
      entityTitle = storeSeller?.displayName || storeSeller?.displayNameEn || storeId;
    } else if (activeCategory === 'rug-expo' || activeCategory === 'premade-decor' || activeCategory === 'final-selection-test' || showSim) {
      pageType = 'studio';
      entityId = selectedProductId || activeCategory || null;
      entityTitle = activeCategory || 'شبیه‌ساز سه‌بعدی';
    } else if (activeCategory || bestCategory !== null) {
      pageType = 'catalog';
      entityId = activeCategory || (bestCategory ? `best:${bestCategory}` : 'best');
      const catDef = categories.find((c) => c.slug === activeCategory);
      entityTitle = catDef?.nameFa || entityId;
    } else if (showGateway || showStore || currentPath === '/' || currentPath === '/dotkala' || currentPath === '/decor') {
      pageType = 'home';
      entityTitle = showStore ? 'بازار دات‌کالا' : 'صفحه اصلی';
    }

    const timer = window.setTimeout(() => {
      trackPageVisit({
        path: currentPath,
        pageType,
        entityId,
        entityTitle,
      });
    }, 280);
    return () => window.clearTimeout(timer);
  }, [
    loading,
    showGateway,
    showStore,
    showCart,
    showAccount,
    showSim,
    storeId,
    activeCategory,
    bestCategory,
    staticPage,
    blogArticleSlug,
    activeModalProduct?.id,
    selectedProductId,
    allUserProfiles,
    categories,
    user?.role,
  ]);

  useEffect(() => {
    const syncRoute = () => {
      if (typeof window === 'undefined') return;
      let pathname = window.location.pathname;
      if (pathname === '/decor' || pathname === '/decor/' || pathname.startsWith('/decor/')) {
        const migratedPath = pathname.replace(/^\/decor(?=\/|$)/, '/dotkala');
        window.history.replaceState(window.history.state, '', migratedPath + window.location.search);
        pathname = migratedPath;
      }
      const params = new URLSearchParams(window.location.search);
      const navigationState = window.history.state;

      const langParam = params.get('lang') as Language;
      if (langParam === 'en' || langParam === 'fa') {
        setLanguage(langParam);
      }

      if (navigationState?.npvSelection) {
        const selected = navigationState.npvSelection as { mode: 'decor' | 'compare'; ids: string[]; originId: string; store: boolean; category: Category | null; storeId: string | null };
        const available = (allProducts.length ? allProducts : products).filter(canViewProduct);
        const origin = available.find(item => item.id === selected.originId);
        setSelectionMode(selected.mode);
        setSelectionProducts(selected.ids.map(id => available.find(item => item.id === id)).filter(Boolean));
        if (origin) setSelectionOrigin({ product: origin, store: selected.store, category: selected.category, storeId: selected.storeId });
      } else {
        setSelectionMode(null);
      }

      // Reset transient route flags cleanly before resolving current URL
      setNotFoundReason(null);

      // Legacy ?article=slug support -> normalize to /blog/:slug
      const legacyArticleParam = params.get('article');
      if (legacyArticleParam && (pathname === '/' || pathname === '/index.html')) {
        const target = `/blog/${encodeURIComponent(legacyArticleParam)}`;
        window.history.replaceState(window.history.state, '', target);
        setStaticPage('blog');
        setBlogArticleSlug(legacyArticleParam);
        setShowGateway(false);
        setShowStore(false);
        setShowCart(false);
        setStoreId(null);
        setBestCategory(null);
        setActiveCategory(null);
        setShowSim(false);
        setActiveModalProduct(null);
        return;
      }

      // 0. Standalone info & blog pages (/about, /contact, /blog, /blog/:slug)
      if (pathname === '/about' || pathname === '/about/') {
        setStaticPage('about');
        setBlogArticleSlug(null);
        setShowGateway(false);
        setShowStore(false);
        setShowCart(false);
        setStoreId(null);
        setBestCategory(null);
        setActiveCategory(null);
        setShowSim(false);
        setActiveModalProduct(null);
        return;
      }
      if (pathname === '/contact' || pathname === '/contact/') {
        setStaticPage('contact');
        setBlogArticleSlug(null);
        setShowGateway(false);
        setShowStore(false);
        setShowCart(false);
        setStoreId(null);
        setBestCategory(null);
        setActiveCategory(null);
        setShowSim(false);
        setActiveModalProduct(null);
        return;
      }
      const blogMatch = pathname.match(/^\/blog(?:\/([^/]+))?\/?$/);
      if (blogMatch) {
        setStaticPage('blog');
        setBlogArticleSlug(blogMatch[1] ? decodeURIComponent(blogMatch[1]) : null);
        setShowGateway(false);
        setShowStore(false);
        setShowCart(false);
        setStoreId(null);
        setBestCategory(null);
        setActiveCategory(null);
        setShowSim(false);
        setActiveModalProduct(null);
        return;
      }
      if (pathname === '/terms' || pathname === '/terms/' || pathname === '/privacy' || pathname === '/privacy/' || pathname === '/return-policy' || pathname === '/return-policy/') {
        const cleanLegal = pathname.replace(/^\/+|\/+$/g, '') as 'terms' | 'privacy' | 'return-policy';
        setStaticPage(cleanLegal);
        setBlogArticleSlug(null);
        setShowGateway(false);
        setShowStore(false);
        setShowCart(false);
        setStoreId(null);
        setBestCategory(null);
        setActiveCategory(null);
        setShowSim(false);
        setActiveModalProduct(null);
        return;
      }
      setStaticPage(null);
      setBlogArticleSlug(null);

      // 1. Cart route
      if (pathname === '/cart' || pathname === '/cart/') {
        if (brandFilterRef.current) clearBrandFilterRef.current();
        setShowCart(true);
        setShowGateway(false);
        setShowStore(false);
        setStoreId(null);
        setBestCategory(null);
        setActiveCategory(null);
        setShowSim(false);
        setActiveModalProduct(null);
        return;
      }
      setShowCart(false);

      // 2. Best products route
      const bestMatch = pathname.match(/^\/dotkala\/best-products(?:\/([^/]+))?\/?$/);
      setBestCategory(bestMatch ? (bestMatch[1] || '') : null);
      if (bestMatch) {
        setShowGateway(false);
        setShowStore(false);
        setStoreId(null);
        setActiveCategory(null);
        setShowSim(false);
        return;
      }

      // 3. Product detail route (/dotkala/:store/:cat/:prod or /product/:id)
      const matchedProduct = resolveProductPath(pathname, allProducts, allUserProfiles);
      const canonicalProductId = productIdFromPath(pathname);
      const productRouteMatch = pathname.match(/^\/product\/([^/]+)\/?$/);
      const isDecorProductRoute = /^\/dotkala\/[^/]+\/[^/]+\/[^/]+\/?$/.test(pathname);
      if (productRouteMatch || canonicalProductId || matchedProduct || isDecorProductRoute) {
        const lookupId = canonicalProductId || (productRouteMatch ? decodeURIComponent(productRouteMatch[1]) : '');
        const candidate =
          matchedProduct ||
          (lookupId ? (allProducts.length ? allProducts : products).find(item => item.id === lookupId) : undefined);
        const product = candidate && canViewProduct(candidate) ? candidate : null;
        const origin = navigationState?.npvOrigin;
        if (origin) {
          setShowGateway(false);
          setShowStore(origin.store);
          setStoreId(origin.storeId);
          setActiveCategory(origin.category);
          setShowSim(false);
        }
        if (product) {
          const canonical = productPath(product, allUserProfiles, allProducts);
          if (pathname !== canonical) {
            window.history.replaceState(window.history.state, '', canonical);
          }
          if (!origin) {
            setShowGateway(false);
            setShowStore(false);
            setStoreId(null);
          }
          setActiveModalProduct(product);
        } else if (!loading) {
          setShowGateway(false);
          setShowStore(false);
          setStoreId(null);
          setActiveModalProduct(null);
          setNotFoundReason('product');
        }
        return;
      }
      setActiveModalProduct(null);

      // 4. Root gateway & Decor mall gateway & Studio
      const gateway = isGatewayLocation();
      setShowGateway(gateway);
      const store = isStoreLocation();
      setShowStore(store);
      if (gateway || store || pathname === '/dotkala/studio' || pathname === '/dotkala/studio/') {
        setStoreId(null);
        setActiveCategory(null);
        setShowSim(false);
        if (brandFilterRef.current) clearBrandFilterRef.current();
        return;
      }

      // 5. Catalog category route (/dotkala/dotvisionx/:slug or legacy /dotkala/npv/:slug)
      const motherCategory = pathname.match(/^\/dotkala\/(?:dotvisionx|npv)\/([^/]+)\/?$/);
      if (motherCategory) {
        const catSlug = decodeURIComponent(motherCategory[1]);
        if (isCatalogSlug(catSlug)) {
          setStoreId(null);
          setShowGateway(false);
          setShowStore(false);
          setActiveCategory(catSlug as Category);
          const simActive = params.get('view') === 'sim' || Boolean(navigationState?.npvSim);
          setShowSim(simActive);
          const pid = params.get('productId') || params.get('p') || navigationState?.productId;
          if (simActive && pid) {
            setSelectedProductId(pid);
            const pool = allProducts.length ? allProducts : products;
            const simProduct = pool.find((item: any) => item.id === pid);
            if (simProduct && canViewProduct(simProduct)) {
              if (simProduct.width) setCustomWidth(simProduct.width);
              if (simProduct.height) setCustomHeight(simProduct.height);
            }
          }
        } else if (!loading) {
          setStoreId(null);
          setShowGateway(false);
          setShowStore(false);
          setActiveCategory(null);
          setNotFoundReason('category');
        }
        return;
      }

      // 6. Storefront routes (/dotkala/:storeSlug, /dotkala/:store--uid, /store/:uidOrSlug)
      const resolvedStore = resolveStorePath(pathname, allUserProfiles);
      const newStoreMatch = pathname.match(/^\/dotkala\/[^/]+--([^/]+)(?:\/([^/]+))?\/?$/);
      const storeMatch = pathname.match(/^\/store\/([^/]+)\/?$/);
      const decorStoreOnlyMatch = pathname.match(/^\/dotkala\/([^/]+)(?:\/([^/]+))?\/?$/);

      if (resolvedStore || newStoreMatch || storeMatch || decorStoreOnlyMatch) {
        let matchedSeller: any = resolvedStore && !resolvedStore.isSuspended ? resolvedStore : undefined;
        if (!matchedSeller && newStoreMatch) {
          const uid = decodeURIComponent(newStoreMatch[1]);
          matchedSeller = allUserProfiles.find(profile => profile.uid === uid && profile.role === 'seller' && !profile.isSuspended);
        }
        if (!matchedSeller && storeMatch) {
          const raw = decodeURIComponent(storeMatch[1]);
          matchedSeller = allUserProfiles.find(
            p =>
              p.role === 'seller' &&
              !p.isSuspended &&
              (p.uid === raw ||
                createSlug(p.displayNameEn || '') === createSlug(raw) ||
                createSlug(p.displayName || '') === createSlug(raw))
          );
        }
        if (!matchedSeller && decorStoreOnlyMatch) {
          const storeSeg = decodeURIComponent(decorStoreOnlyMatch[1]);
          if (storeSeg !== 'dotvisionx' && storeSeg !== 'npv' && storeSeg !== 'best-products' && storeSeg !== 'studio') {
            matchedSeller = allUserProfiles.find(
              p =>
                p.role === 'seller' &&
                !p.isSuspended &&
                (p.uid === storeSeg ||
                  createSlug(p.displayNameEn || '') === createSlug(storeSeg) ||
                  createSlug(p.displayName || '') === createSlug(storeSeg))
            );
          }
        }

        if (matchedSeller) {
          setStoreId(matchedSeller.uid);
          setShowGateway(false);
          setShowStore(false);
          setActiveCategory(null);
          setShowSim(false);
          if (newStoreMatch) {
            const rawSuffixSeg = newStoreMatch[2] ? decodeURIComponent(newStoreMatch[2]) : '';
            const suffix = rawSuffixSeg && isCatalogSlug(rawSuffixSeg) ? `/${rawSuffixSeg}` : '';
            const target = storePath(matchedSeller, allUserProfiles) + suffix;
            if (pathname !== target) window.history.replaceState(window.history.state, '', target);
          }
        } else if (!loading) {
          setStoreId(null);
          setShowGateway(false);
          setShowStore(false);
          setActiveCategory(null);
          setNotFoundReason('store');
        }
        return;
      }

      setStoreId(null);

      // 7. Direct category/tool path or legacy product/seller query & segment links
      const catParam = params.get('category') as Category;
      const prodIdParam = params.get('productId') || params.get('p');
      const prodNameParam = params.get('productName') || params.get('slug') || params.get('product');
      const sellerParam = params.get('seller') || params.get('brand');

      const decodedPath = decodeURIComponent(pathname);
      const pathSegments = ['/dotkala', '/dotkala/', '/dotkala/studio', '/dotkala/studio/', '/decor', '/decor/', '/decor/studio', '/decor/studio/', '/cart', '/cart/'].includes(decodedPath)
        ? []
        : decodedPath.replace(/^\/+|\/+$/g, '').split('/').filter(Boolean);

      if (pathSegments.length === 2 && isKnownCategorySlug(pathSegments[0])) {
        const seller = allUserProfiles.find(
          profile =>
            profile.role === 'seller' &&
            !profile.isSuspended &&
            [profile.displayName, profile.displayNameEn, profile.uid].some(
              name => name && createSlug(name) === createSlug(pathSegments[1])
            )
        );
        if (seller) {
          selectBrandRef.current(seller.displayName);
          setActiveCategory(pathSegments[0] as Category);
          setShowGateway(false);
          setShowStore(false);
        } else if (!loading) {
          setShowGateway(false);
          setShowStore(false);
          setNotFoundReason('store');
        }
        return;
      }

      if (pathSegments.length === 1) {
        const seg = pathSegments[0];
        if (isKnownCategorySlug(seg)) {
          setActiveCategory(seg as Category);
          setShowGateway(false);
          setShowStore(false);
          if (seg === 'final-selection-test') {
            setFinalTestStep(navigationState?.npvStep === 'sim' ? 'sim' : 'gallery');
          }
          if (seg === 'premade-decor') {
            setPremadeDecorStep(
              navigationState?.npvStep === 'viewer'
                ? 'viewer'
                : navigationState?.npvStep === 'select-decor'
                ? 'select-decor'
                : 'select-rugs'
            );
          }
          if (params.get('view') === 'sim' || navigationState?.npvSim) {
            setShowSim(true);
            if (navigationState?.productId || prodIdParam) {
              setSelectedProductId(navigationState?.productId || prodIdParam || '');
            }
          } else if (!prodIdParam && !prodNameParam) {
            setShowSim(false);
            return;
          }
        }
        if (seg === 'p' || seg === 'index.html' || seg === 'assets' || seg === 'api') {
          return;
        }
      }

      // Build combined visible products array
      let combinedProducts: any[] = [];
      if (allProducts && allProducts.length > 0) {
        combinedProducts = allProducts.filter(canViewProduct);
      } else if (products && products.length > 0) {
        combinedProducts = products.filter(canViewProduct);
      }

      const pathSellerSlug = pathSegments.length >= 2 ? pathSegments[0] : (pathSegments.length === 1 && !isKnownCategorySlug(pathSegments[0]) ? pathSegments[0] : '');
      const pathProductSlug = pathSegments.length >= 2 ? pathSegments[1] : (pathSegments.length === 1 && !isKnownCategorySlug(pathSegments[0]) ? pathSegments[0] : '');

      const targetProdId = prodIdParam || (pathProductSlug && pathProductSlug.startsWith('prod-') ? pathProductSlug : '');
      const targetProductSlug = prodNameParam || (pathSegments.length >= 2 ? pathProductSlug : (prodIdParam ? '' : pathProductSlug));
      const targetSellerSlug = sellerParam || pathSellerSlug;

      let foundProduct: any = null;
      if (targetProdId) {
        foundProduct = combinedProducts.find((p: any) => p.id === targetProdId);
      }

      if (!foundProduct && targetProductSlug && (pathSegments.length >= 2 || prodNameParam || prodIdParam)) {
        const normProdSlug = createSlug(targetProductSlug);
        const normSellerSlug = targetSellerSlug ? createSlug(targetSellerSlug) : '';

        if (normSellerSlug) {
          foundProduct = combinedProducts.find((p: any) => {
            const pTitleEnSlug = createSlug(p.titleEn || p.title_en || '');
            const pTitleFaSlug = createSlug(p.titleFa || p.title_fa || p.title || '');
            const pIdSlug = createSlug(p.id);
            const matchesProd = normProdSlug === pTitleEnSlug || normProdSlug === pTitleFaSlug || normProdSlug === pIdSlug;
            if (!matchesProd) return false;
            const sNameEnSlug = createSlug(p.sellerNameEn || p.seller_name_en || '');
            const sNameFaSlug = createSlug(p.sellerName || p.seller_name || '');
            return normSellerSlug === sNameEnSlug || normSellerSlug === sNameFaSlug;
          });
        }

        if (!foundProduct) {
          foundProduct = combinedProducts.find((p: any) => {
            const pTitleEnSlug = createSlug(p.titleEn || p.title_en || '');
            const pTitleFaSlug = createSlug(p.titleFa || p.title_fa || p.title || '');
            const pIdSlug = createSlug(p.id);
            return normProdSlug === pTitleEnSlug || normProdSlug === pTitleFaSlug || normProdSlug === pIdSlug;
          });
        }
      }

      if (foundProduct) {
        setSelectedProductId(foundProduct.id);
        if (foundProduct.width) setCustomWidth(foundProduct.width);
        if (foundProduct.height) setCustomHeight(foundProduct.height);

        const cat: Category = getEffectiveProductCategorySlug(foundProduct, categories) || catParam || 'rug';
        const seller = foundProduct.sellerName || foundProduct.seller_name || targetSellerSlug;
        if (seller && selectBrandRef.current) selectBrandRef.current(seller);

        setShowGateway(false);
        setShowStore(false);
        setActiveCategory(cat);
        if (params.get('view') === 'sim' || navigationState?.npvSim) {
          setShowSim(true);
        } else {
          setActiveModalProduct(foundProduct);
        }
        return;
      }

      // If explicit productId/productName query was given and product doesn't exist
      if ((prodIdParam || prodNameParam) && !loading) {
        setShowGateway(false);
        setShowStore(false);
        setNotFoundReason('product');
        return;
      }

      // Check if targetSellerSlug matches an ACTUAL active seller or visible product's seller
      if (targetSellerSlug) {
        const normSellerSlug = createSlug(targetSellerSlug);
        const compactSeller = normSellerSlug.replace(/[\s_-]+/g, '');
        const matchedProfile = allUserProfiles.find(u => {
          if (u.role !== 'seller' || u.isSuspended) return false;
          const dFa = (u.displayName || '').toLowerCase().trim();
          const dEn = (u.displayNameEn || '').toLowerCase().trim();
          const uId = (u.uid || '').toLowerCase().trim();
          return (
            dFa === targetSellerSlug.toLowerCase().trim() ||
            dEn === targetSellerSlug.toLowerCase().trim() ||
            uId === targetSellerSlug.toLowerCase().trim() ||
            createSlug(dFa) === normSellerSlug ||
            createSlug(dEn) === normSellerSlug ||
            dFa.replace(/[\s_-]+/g, '') === compactSeller ||
            dEn.replace(/[\s_-]+/g, '') === compactSeller
          );
        });

        if (matchedProfile) {
          window.history.replaceState(window.history.state, '', storePath(matchedProfile, allUserProfiles));
          setStoreId(matchedProfile.uid);
          setShowGateway(false);
          setShowStore(false);
          setActiveCategory(null);
          setShowSim(false);
          return;
        }

        // If path has unmatched segments (not a real seller, category, or product)
        if (!loading && pathSegments.length >= 1) {
          setShowGateway(false);
          setShowStore(false);
          setActiveCategory(null);
          setNotFoundReason('page');
        }
        return;
      }

      if (catParam) {
        if (isKnownCategorySlug(catParam)) {
          setShowGateway(false);
          setShowStore(false);
          setActiveCategory(catParam);
          if (catParam === 'final-selection-test') {
            setFinalTestStep(navigationState?.npvStep === 'sim' ? 'sim' : 'gallery');
          }
        } else if (!loading) {
          setShowGateway(false);
          setShowStore(false);
          setNotFoundReason('category');
        }
        return;
      }

      // Any remaining unrecognized path -> 404
      if (!loading && pathSegments.length >= 1) {
        setShowGateway(false);
        setShowStore(false);
        setActiveCategory(null);
        setNotFoundReason('page');
      }
    };

    syncRoute();
    window.addEventListener('popstate', syncRoute);
    return () => window.removeEventListener('popstate', syncRoute);
  }, [loading, products, allProducts, allUserProfiles, categories, user]);

  const bgClass = theme === 'light' ? 'bg-[#fbfcff]' : 'bg-[#030303]';

  const activeRawProduct = useMemo(() => {
    if (!selectedProductId || !allProducts) return null;
    return allProducts.find(p => p.id === selectedProductId) || null;
  }, [selectedProductId, allProducts]);

  // Find active product for dynamic SEO tags
  const activeProduct = useMemo(() => {
    if (!selectedProductId || !products) return null;
    const found = products.find(p => p.id === selectedProductId);
    if (!found) return null;
    return {
      id: found.id,
      nameFa: found.title,
      nameEn: found.titleEn || found.title,
      type: (found.type || 'carpet') as any,
      descriptionFa: found.description || '',
      descriptionEn: found.descriptionEn || found.description || '',
      baseColor: '#ffffff',
      accentColor: '#000000',
      thumbnailGradient: '',
      imageUrl: found.imageUrl,
      customTextureUrl: found.imageUrl
    };
  }, [selectedProductId, products]);

  const handleSelectCategory = (cat: Category | null, replace = false) => {
    setStoreId(null);
    setShowCart(false);
    if (!cat) {
      if (brandFilter) clearBrandFilter();
      window.history.pushState({ npvNavigation: true }, '', '/dotkala');
      setShowStore(true);
      setActiveCategory(null);
      setShowSim(false);
      return;
    }
    setShowStore(false);
    setActiveCategory(cat);
    setShowSim(false);
    setSelectedProductId('');
    setSelectedExpoId('');
    if (cat === 'final-selection-test') {
      setFinalTestStep('gallery');
    }
    if (cat === 'premade-decor') {
      setPremadeDecorStep('select-rugs');
      setPremadeSelectedRugs([]);
      setPremadeDecorScene(null);
    }

    if (typeof window !== 'undefined') {
      const targetPath = cat ? categoryPathFor(cat) : '/dotkala';
      if (window.location.pathname !== targetPath) {
        if (replace) window.history.replaceState({ ...window.history.state, category: cat }, '', targetPath);
        else window.history.pushState({ category: cat, npvNavigation: true }, '', targetPath);
      }
    }
  };

  const openProductDetails = (product: any) => {
    window.history.pushState({ npvProductPage: true, npvOrigin: { store: showStore, storeId, category: activeCategory, cart: showCart } }, '', productPath(product, allUserProfiles, allProducts));
    setActiveModalProduct(product);
  };

  const closeProductDetails = () => {
    if (window.history.state?.npvProductPage) window.history.back();
    else if (showCart) {
      setActiveModalProduct(null);
    } else {
      window.history.replaceState({}, '', '/dotkala');
      setActiveModalProduct(null);
      setActiveCategory(null);
      setShowStore(true);
    }
  };

  const leaveProductDetails = (path: string) => {
    if (window.location.pathname.startsWith('/product/') || productIdFromPath(window.location.pathname) || resolveProductPath(window.location.pathname, allProducts, allUserProfiles)) window.history.pushState({ npvNavigation: true }, '', path);
  };

  // Launch handlers from ProductActionModal
  const handleLaunchAR = (prod: any) => {
    setStoreId(null);
    setShowStore(false);
    setShowCart(false);
    setActiveModalProduct(null);
    setSelectedProductId(prod.id);
    if (prod.width) setCustomWidth(prod.width);
    if (prod.height) setCustomHeight(prod.height);
    const cat: Category = getEffectiveProductCategorySlug(prod, categories) || 'rug';
    setActiveCategory(cat);
    setShowSim(true);
    window.history.pushState({ npvNavigation: true, npvSim: true, productId: prod.id, category: cat }, '', `${categoryPathFor(cat)}?view=sim&productId=${encodeURIComponent(prod.id)}`);
  };

  const beginProductSelection = (prod: any, mode: 'decor' | 'compare') => {
    const category: Category = getEffectiveProductCategorySlug(prod, categories) || 'rug';
    setSelectionOrigin({ product: prod, store: showStore, category: activeCategory, storeId });
    setStoreId(null);
    setShowCart(false);
    setSelectionProducts([prod]);
    setSelectionMode(mode);
    setActiveModalProduct(null);
    setShowStore(false);
    setActiveCategory(category);
    setShowSim(false);
    window.history.pushState({ npvNavigation: true, npvSelection: { mode, ids: [prod.id], originId: prod.id, store: showStore, category: activeCategory, storeId } }, '', categoryPathFor(category));
  };

  const handleLaunchDecor = (prod: any, chooseMore = false) => {
    if (chooseMore) { beginProductSelection(prod, 'decor'); return; }
    setStoreId(null);
    setShowStore(false);
    setShowCart(false);
    setActiveModalProduct(null);
    setPremadeSelectedRugs([prod]);
    setPremadeDecorStep('select-decor');
    setActiveCategory('premade-decor');
    window.history.pushState({ npvNavigation: true, npvStep: 'select-decor', category: 'premade-decor' }, '', '/premade-decor');
  };

  const handleLaunchDecorBatch = (prods: any[]) => {
    const selected = (Array.isArray(prods) ? prods : [prods]).filter(Boolean).slice(0, 5);
    if (selected.length === 0) return;
    setStoreId(null);
    setShowStore(false);
    setShowCart(false);
    setActiveModalProduct(null);
    setPremadeSelectedRugs(selected);
    setPremadeDecorStep('select-decor');
    setActiveCategory('premade-decor');
    window.history.pushState({ npvNavigation: true, npvStep: 'select-decor', category: 'premade-decor' }, '', '/premade-decor');
  };

  const handleLaunchAtelier = (prod: any, chooseMore = false) => {
    if (chooseMore) { beginProductSelection(prod, 'compare'); return; }
    setStoreId(null);
    setShowStore(false);
    setShowCart(false);
    setActiveModalProduct(null);
    setPreselectedRugs([{ ...prod, nameFa: prod.nameFa || prod.titleFa, nameEn: prod.nameEn || prod.titleEn, customTextureUrl: prod.customTextureUrl || prod.imageUrl }]);
    setSelectedProductId(prod.id);
    setFinalTestStep('sim');
    setActiveCategory('final-selection-test');
    window.history.pushState({ npvNavigation: true, npvStep: 'sim', category: 'final-selection-test' }, '', '/final-selection-test');
  };

  const handleLaunchAtelierBatch = (prods: any[]) => {
    const selected = (Array.isArray(prods) ? prods : [prods]).filter(Boolean).slice(0, 5);
    if (selected.length === 0) return;
    const normalized = selected.map((item) => ({
      ...item,
      nameFa: item.nameFa || item.titleFa,
      nameEn: item.nameEn || item.titleEn,
      customTextureUrl: item.customTextureUrl || item.imageUrl,
    }));
    setStoreId(null);
    setShowStore(false);
    setShowCart(false);
    setActiveModalProduct(null);
    setPreselectedRugs(normalized);
    setSelectedProductId(normalized[0].id);
    setFinalTestStep('sim');
    setActiveCategory('final-selection-test');
    window.history.pushState({ npvNavigation: true, npvStep: 'sim', category: 'final-selection-test' }, '', '/final-selection-test');
  };

  const handleLaunch3DSim = (prod: any) => {
    setStoreId(null);
    setShowStore(false);
    setShowCart(false);
    setActiveModalProduct(null);
    setSelectedProductId(prod.id);
    if (prod.width) setCustomWidth(prod.width);
    if (prod.height) setCustomHeight(prod.height);
    const cat: Category = getEffectiveProductCategorySlug(prod, categories) || 'rug';
    setActiveCategory(cat);
    setShowSim(true);
    window.history.pushState({ npvNavigation: true, npvSim: true, productId: prod.id, category: cat }, '', `${categoryPathFor(cat)}?view=sim&productId=${encodeURIComponent(prod.id)}`);
  };

  const openStorefront = (sellerName: string) => {
    const seller = allUserProfiles.find(profile => profile.role === 'seller' && (profile.uid === sellerName || profile.displayName === sellerName || profile.displayNameEn === sellerName));
    if (!seller) return;
    if (brandFilter) clearBrandFilter();
    window.history.pushState({ npvNavigation: true, storeId: seller.uid }, '', storePath(seller, allUserProfiles));
    setShowGateway(false);
    setShowStore(false);
    setShowCart(false);
    setActiveModalProduct(null);
    setStoreId(seller.uid);
    setActiveCategory(null);
    setShowSim(false);
  };

  const openCartPage = () => {
    if (brandFilter) clearBrandFilter();
    if (typeof window !== 'undefined') {
      window.history.pushState({ npvNavigation: true }, '', '/cart');
    }
    setShowCart(true);
    setShowGateway(false);
    setShowStore(false);
    setStoreId(null);
    setActiveCategory(null);
    setShowSim(false);
    setActiveModalProduct(null);
  };

  const leaveCartToStore = () => {
    if (window.history.state?.npvNavigation) {
      window.history.back();
    } else {
      window.history.pushState({ npvNavigation: true }, '', '/dotkala');
      setShowCart(false);
      setShowStore(true);
    }
  };

  const handleViewSellerBoutique = openStorefront;
  const goBackToStore = () => {
    if (window.history.state?.npvNavigation) window.history.back();
    else {
      window.history.replaceState({}, '', '/dotkala');
      setStoreId(null);
      setActiveCategory(null);
      setShowCart(false);
      setShowStore(true);
      setShowGateway(false);
    }
  };

  const accountPanel = showAccount && user && (
    <ErrorBoundary section="DashboardPanels" fallbackTitle="خطا در نمایش پنل کاربری" fallbackTitleEn="Failed to load account panel" onReset={() => setShowAccount(false)}>
      <Suspense fallback={<div dir={dir} className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950 text-white">{isFa ? 'در حال آماده‌سازی پنل...' : 'Preparing panel...'}</div>}>
        <DashboardPanels
          accountMode
          language={language}
          theme={theme}
          onClose={() => setShowAccount(false)}
          onOpenStore={openStorefront}
          onOpenProduct={(prod) => {
            setShowAccount(false);
            openProductDetails(prod);
          }}
          onLaunchSim={(category, presetId) => {
            setShowAccount(false);
            setShowGateway(false);
            setShowStore(false);
            setShowCart(false);
            setStoreId(null);
            setActiveCategory(category);
            setShowSim(false);
            window.history.pushState({ npvNavigation: true }, '', categoryPathFor(category));
            localStorage.setItem('npv_active_preset_id', presetId);
          }}
        />
      </Suspense>
    </ErrorBoundary>
  );

  if (notFoundReason) {
    return (
      <>
        <Suspense fallback={<div role="status" dir={dir} className="flex min-h-screen items-center justify-center bg-[#f7f6f2] text-sm text-[#78877e]">{isFa ? 'در حال بارگذاری...' : 'Loading...'}</div>}>
          <NotFoundPage language={language} reason={notFoundReason} onNavigate={navigateToPath} />
        </Suspense>
        {isAuthModalOpen && <Suspense fallback={null}><AuthPortal onClose={closeAuthModal} language={language} noticeMessage={authModalNotice} /></Suspense>}
        {accountPanel}
        <Suspense fallback={null}><FloatingChatWidget language={language} /></Suspense>
      </>
    );
  }

  if (staticPage) {
    return (
      <>
        <Suspense fallback={<div role="status" dir={dir} className="flex min-h-screen items-center justify-center bg-[#f7f6f2] text-sm text-[#78877e]">{isFa ? 'در حال بارگذاری...' : 'Loading...'}</div>}>
          {staticPage === 'about' ? (
            <AboutPage language={language} onNavigate={navigateToPath} onOpenCart={openCartPage} />
          ) : staticPage === 'contact' ? (
            <ContactPage language={language} onNavigate={navigateToPath} onOpenCart={openCartPage} />
          ) : staticPage === 'terms' || staticPage === 'privacy' || staticPage === 'return-policy' ? (
            <LegalPages page={staticPage} language={language} onNavigate={navigateToPath} onOpenCart={openCartPage} />
          ) : (
            <BlogPage language={language} articleSlug={blogArticleSlug} onNavigate={navigateToPath} onOpenCart={openCartPage} />
          )}
        </Suspense>
        {isAuthModalOpen && <Suspense fallback={null}><AuthPortal onClose={closeAuthModal} language={language} noticeMessage={authModalNotice} /></Suspense>}
        {accountPanel}
        <Suspense fallback={null}><FloatingChatWidget language={language} /></Suspense>
      </>
    );
  }

  if (bestCategory !== null) {
    return <><Suspense fallback={<div role="status" dir={dir} className="flex min-h-screen items-center justify-center bg-[#f7f6f2] text-sm text-[#78877e]">{isFa ? 'در حال بارگذاری...' : 'Loading...'}</div>}><BestProducts language={language} products={publicProducts} selectedCategory={bestCategory || null} onSelectCategory={category => { window.history.pushState({ npvNavigation: true }, '', `/dotkala/best-products/${category}`); setBestCategory(category); }} onProduct={openProductDetails} onOpenCart={openCartPage} onBack={() => { const path = bestCategory ? '/dotkala/best-products' : '/dotkala'; window.history.replaceState({ npvNavigation: true }, '', path); setBestCategory(bestCategory ? '' : null); if (!bestCategory) setShowStore(true); }} /></Suspense>
      {activeModalProduct && <Suspense fallback={null}><ProductDetailsPage isOpen={!!activeModalProduct} onClose={closeProductDetails} product={activeModalProduct} onSelectProduct={setActiveModalProduct} language={language} theme={theme} onLaunchAR={value => { setBestCategory(null); handleLaunchAR(value); }} onLaunchDecor={(product, more) => { setBestCategory(null); handleLaunchDecor(product, more); }} onLaunchAtelier={(product, more) => { setBestCategory(null); handleLaunchAtelier(product, more); }} onLaunch3DSim={value => { setBestCategory(null); handleLaunch3DSim(value); }} onViewSellerBoutique={value => { setBestCategory(null); handleViewSellerBoutique(value); }} onOpenCart={() => { setBestCategory(null); openCartPage(); }} /></Suspense>}
      {isAuthModalOpen && <Suspense fallback={null}><AuthPortal onClose={closeAuthModal} language={language} noticeMessage={authModalNotice} /></Suspense>}{accountPanel}<Suspense fallback={null}><FloatingChatWidget language={language} /></Suspense></>;
  }

  if (showGateway) {
    return <><Gateway onNavigate={navigateToPath} onEnterStore={() => {
      window.history.pushState({ npvNavigation: true }, '', '/dotkala');
      setShowGateway(false);
      setShowStore(true);
      setShowCart(false);
    }} /></>;
  }

  if (showCart) {
    return (
      <div className={`min-h-screen ${bgClass} ${theme === 'dark' ? 'dark' : ''}`}>
        <SEO category="cart" language={language} noIndex={true} />
        <ErrorBoundary section="CartPage" fallbackTitle="خطا در نمایش سبد خرید" fallbackTitleEn="Failed to load cart">
          <Suspense fallback={<div role="status" dir={dir} className="flex min-h-screen items-center justify-center bg-[#f7f6f2] text-sm text-[#78877e]">{isFa ? 'در حال آماده‌سازی سبد انتخاب...' : 'Preparing your cart...'}</div>}>
            <CartPage
              language={language}
              onBack={leaveCartToStore}
              onOpenProduct={openProductDetails}
              onLaunch3DSim={(prod) => {
                setShowCart(false);
                handleLaunch3DSim(prod);
              }}
              onLaunchAtelier={(prods) => {
                setShowCart(false);
                handleLaunchAtelierBatch(prods);
              }}
              onLaunchDecor={(prods) => {
                setShowCart(false);
                handleLaunchDecorBatch(prods);
              }}
              onOpenStore={openStorefront}
              onContinueShopping={leaveCartToStore}
            />
          </Suspense>
        </ErrorBoundary>
        {activeModalProduct && (
          <Suspense fallback={null}>
            <ProductDetailsPage
              isOpen={!!activeModalProduct}
              onClose={closeProductDetails}
              product={activeModalProduct} onSelectProduct={setActiveModalProduct}
              language={language}
              theme={theme}
              onLaunchAR={handleLaunchAR}
              onLaunchDecor={handleLaunchDecor}
              onLaunchAtelier={handleLaunchAtelier}
              onLaunch3DSim={handleLaunch3DSim}
              onViewSellerBoutique={handleViewSellerBoutique}
              onOpenCart={openCartPage}
            />
          </Suspense>
        )}
        {isAuthModalOpen && <Suspense fallback={null}><AuthPortal onClose={closeAuthModal} language={language} noticeMessage={authModalNotice} /></Suspense>}
        {accountPanel}
        <Suspense fallback={null}><FloatingChatWidget language={language} /></Suspense>
      </div>
    );
  }

  if (showStore) {
    return <>
      <Suspense fallback={<div role="status" dir={dir} className="flex min-h-screen items-center justify-center bg-[#f7f6f2] text-sm text-[#78877e]">{isFa ? 'در حال بارگذاری فروشگاه...' : 'Loading storefront...'}</div>}>
        <DecorGateway
          onNavigate={navigateToPath}
          onOpenBestProducts={() => { window.history.pushState({ npvNavigation: true }, '', '/dotkala/best-products'); setShowStore(false); setBestCategory(''); }}
          onOpenAccount={() => setShowAccount(true)}
          onOpenCart={openCartPage}
          onSelectCategory={(category) => {
            if (brandFilter) clearBrandFilter();
            setShowStore(false);
            setShowCart(false);
            setActiveCategory(category);
            setShowSim(false);
            if (category === 'final-selection-test') setFinalTestStep('gallery');
            if (category === 'premade-decor') {
              setPremadeDecorStep('select-rugs');
              setPremadeSelectedRugs([]);
              setPremadeDecorScene(null);
            }
            window.history.pushState({ category, npvNavigation: true }, '', categoryPathFor(category));
          }}
          onSelectBrand={(name) => {
            openStorefront(name);
          }}
          onOpenStudio={() => {
            if (brandFilter) clearBrandFilter();
            window.history.pushState({ npvNavigation: true }, '', '/dotkala/studio');
            setShowStore(false);
            setShowCart(false);
            setActiveCategory(null);
            setShowSim(false);
          }}
          onOpenProduct={openProductDetails}
        />
      </Suspense>
      {activeModalProduct && (
        <Suspense fallback={null}>
          <ProductDetailsPage
            isOpen={!!activeModalProduct}
            onClose={closeProductDetails}
            product={activeModalProduct} onSelectProduct={setActiveModalProduct}
            language={language}
            theme={theme}
            onLaunchAR={handleLaunchAR}
            onLaunchDecor={handleLaunchDecor}
            onLaunchAtelier={handleLaunchAtelier}
            onLaunch3DSim={handleLaunch3DSim}
            onViewSellerBoutique={handleViewSellerBoutique}
            onOpenCart={openCartPage}
          />
        </Suspense>
      )}
      {isAuthModalOpen && <Suspense fallback={null}><AuthPortal onClose={closeAuthModal} language={language} noticeMessage={authModalNotice} /></Suspense>}
      {accountPanel}
      <Suspense fallback={null}><FloatingChatWidget language={language} /></Suspense>
    </>;
  }

  if (storeId) {
    const storefront = allUserProfiles.find(profile => profile.uid === storeId && profile.role === 'seller' && !profile.isSuspended);
    return <><Suspense fallback={<div role="status" dir={dir} className="flex min-h-screen items-center justify-center bg-[#f7f6f2] text-sm text-[#78877e]">{isFa ? 'در حال آماده‌سازی فروشگاه...' : 'Loading storefront...'}</div>}>
      {loading ? (
        <main dir={dir} className="flex min-h-screen items-center justify-center bg-[#f7f6f2] p-8 text-[#25332d]">
          <div className="flex items-center gap-3 text-sm text-[#78877e]">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#304b3d] border-t-transparent" />
            <span>{isFa ? 'در حال آماده‌سازی اطلاعات فروشگاه...' : 'Loading storefront details...'}</span>
          </div>
        </main>
      ) : storefront ? (
        <MarketplaceCatalog key={storefront.uid} storefront={storefront} category="rug" language={language} products={publicProducts.filter(product => product.sellerId === storefront.uid)} onBack={goBackToStore} onOpenProduct={openProductDetails} onOpenAccount={() => setShowAccount(true)} onOpenCart={openCartPage} onOpenTool={tool => { selectBrand(storefront.displayName); setStoreId(null); setActiveCategory(tool); setShowSim(false); if (tool === 'final-selection-test') setFinalTestStep('gallery'); if (tool === 'premade-decor') { setPremadeSelectedRugs([]); setPremadeDecorStep('select-rugs'); } window.history.pushState({ npvNavigation: true, npvStoreId: storefront.uid }, '', `/${tool}`); }} />
      ) : (
        <NotFoundPage language={language} reason="store" onNavigate={navigateToPath} />
      )}
    </Suspense>{activeModalProduct && <Suspense fallback={null}><ProductDetailsPage isOpen={!!activeModalProduct} onClose={closeProductDetails} product={activeModalProduct} onSelectProduct={setActiveModalProduct} language={language} theme={theme} onLaunchAR={handleLaunchAR} onLaunchDecor={handleLaunchDecor} onLaunchAtelier={handleLaunchAtelier} onLaunch3DSim={handleLaunch3DSim} onViewSellerBoutique={handleViewSellerBoutique} onOpenCart={openCartPage} /></Suspense>}{isAuthModalOpen && <Suspense fallback={null}><AuthPortal onClose={closeAuthModal} language={language} noticeMessage={authModalNotice} /></Suspense>}{accountPanel}<Suspense fallback={null}><FloatingChatWidget language={language} /></Suspense></>;
  }

  return (
    <div className={`fixed inset-0 w-screen h-screen ${language === 'fa' ? 'lang-fa' : 'lang-en'} ${(activeCategory === null || activeCategory === 'final-selection-test' || !showSim) ? 'overflow-y-auto' : 'overflow-hidden'} ${bgClass} ${theme === 'dark' ? 'dark' : ''} select-none transition-colors duration-300`}>
      {/* Dynamic Meta Tags Manager */}
      {!activeModalProduct && (
        <SEO
          category={activeCategory}
          categoryDef={activeCategory ? resolveCategoryDef(activeCategory, categories) : null}
          product={activeProduct}
          price={activeRawProduct?.price ?? null}
          stockStatus={activeRawProduct?.stockStatus}
          sellerName={activeRawProduct?.sellerName}
          language={language}
          seoEntityType={activeProduct ? 'product' : activeCategory ? 'category' : 'page'}
          seoEntityKey={activeProduct ? activeProduct.id : activeCategory || '/dotkala/studio'}
        />
      )}

      {/* Floating Embed Code Button for Admin & Sellers */}
      {(isAdmin || isSeller) && (
        <button
          onClick={() => setIsIframeModalOpen(true)}
          title={language === 'fa' ? 'دریافت کد آی‌فریم برای قرار دادن در وب‌سایت (iFrame Embed)' : 'Get iFrame Embed Code'}
          className="fixed bottom-20 left-4 z-50 flex items-center gap-2 px-3 py-2 rounded-full bg-slate-900/90 hover:bg-slate-800 border border-sky-500/30 text-sky-400 text-xs shadow-lg backdrop-blur-md transition-all hover:scale-105 cursor-pointer"
        >
          <Code className="w-3.5 h-3.5 text-sky-400" />
          <span className="font-semibold hidden sm:inline">{language === 'fa' ? 'کد Embed آی‌فریم' : 'iFrame Code'}</span>
        </button>
      )}

      {/* iFrame Embed Modal */}
      {isIframeModalOpen && (
        <Suspense fallback={null}>
          <IframeEmbedModal
            isOpen={isIframeModalOpen}
            onClose={() => setIsIframeModalOpen(false)}
            language={language}
          />
        </Suspense>
      )}
      <Suspense fallback={<div role="status" className="flex min-h-screen items-center justify-center text-sm text-slate-500">{language === 'fa' ? 'در حال آماده‌سازی...' : 'Loading...'}</div>}>
      {activeCategory === null ? (
        <CategorySelection
          onOpenAccount={() => setShowAccount(true)}
          onOpenCart={openCartPage}
          onSelectCategory={handleSelectCategory}
          onOpenProductModal={openProductDetails}
          onNavigate={navigateToPath}
          language={language}
          setLanguage={setLanguage}
          theme={theme}
          setTheme={setTheme}
        />
      ) : activeCategory === 'premade-decor' ? (
        premadeDecorStep === 'select-rugs' ? (
          <MarketplaceCatalog
            category="rug"
            language={language}
            products={publicProducts}
            onBack={goBackToStore}
            onOpenProduct={openProductDetails}
            onOpenAccount={() => setShowAccount(true)}
            onOpenCart={openCartPage}
            selection={{
              products: premadeSelectedRugs,
              onToggle: (product) =>
                setPremadeSelectedRugs((current) =>
                  current.some((item) => item.id === product.id)
                    ? current.filter((item) => item.id !== product.id)
                    : current.length < 5
                    ? [...current, product]
                    : current
                ),
              onFinish: () => {
                if (!premadeSelectedRugs.length) return;
                window.history.pushState({ npvNavigation: true, npvStep: 'select-decor' }, '', '?step=select-decor');
                setPremadeDecorStep('select-decor');
              },
            }}
          />
        ) : premadeDecorStep === 'select-decor' ? (
          <SelectDecorSceneStep
            onBack={() => window.history.state?.npvStep ? window.history.back() : setPremadeDecorStep('select-rugs')}
            onSelectScene={(scene) => {
              setPremadeDecorScene(scene);
              window.history.pushState({ npvNavigation: true, npvStep: 'viewer' }, '', '?step=viewer');
              setPremadeDecorStep('viewer');
            }}
            language={language}
            theme={theme}
            selectedRugsCount={premadeSelectedRugs.length}
          />
        ) : (
          <ErrorBoundary section="PremadeDecorViewer" fallbackTitle="خطا در اجرای نمایشگر دکوراسیون سه‌بعدی">
            <PremadeDecorViewer
              scene={premadeDecorScene}
              selectedRugs={premadeSelectedRugs}
              onBack={() => window.history.state?.npvStep ? window.history.back() : setPremadeDecorStep('select-decor')}
              language={language}
              theme={theme}
            />
          </ErrorBoundary>
        )
      ) : activeCategory === 'final-selection-test' ? (
        finalTestStep === 'gallery' ? (
          <CompanyProductsScreen
            initialSelectedItems={preselectedRugs}
            onBackHome={goBackToStore}
            onProceedTo3DSim={(selected) => {
              setPreselectedRugs(selected);
              window.history.pushState({ npvNavigation: true, npvStep: 'sim' }, '', '?step=sim');
              setFinalTestStep('sim');
            }}
            language={language}
            setLanguage={setLanguage}
            theme={theme}
            setTheme={setTheme}
          />
        ) : (
          <ErrorBoundary section="FinalSelectionTest" fallbackTitle="خطا در اجرای شبیه‌ساز سه‌بعدی">
            <FinalSelectionTest
              onBack={(selected) => { setPreselectedRugs(selected); if (window.history.state?.npvStep) window.history.back(); else setFinalTestStep('gallery'); }}
              language={language}
              setLanguage={setLanguage}
              theme={theme}
              setTheme={setTheme}
              initialProductId={selectedProductId}
              initialSelectedRugs={preselectedRugs}
            />
          </ErrorBoundary>
        )
      ) : !showSim ? (
        activeCategory === 'rug-expo' ? (
          <RugExpoSelectScreen
            onBack={goBackToStore}
            onLaunchExpo={(expoId, width, height) => {
              setSelectedProductId(expoId);
              setCustomWidth(width);
              setCustomHeight(height);
              setSelectedExpoId(expoId);
              window.history.pushState({ npvNavigation: true, npvSim: true, productId: expoId }, '', `${categoryPathFor('rug-expo')}?view=sim`);
              setShowSim(true);
            }}
            language={language}
            theme={theme}
            onOpenCart={openCartPage}
          />
        ) : (
          <MarketplaceCatalog
            category={activeCategory}
            language={language}
            products={publicProducts}
            onBack={() => {
              if (selectionMode && selectionOrigin) {
                setSelectionMode(null);
                if (window.history.state?.npvSelection) {
                  window.history.back();
                } else {
                  setShowStore(selectionOrigin.store);
                  setStoreId(selectionOrigin.storeId);
                  setActiveCategory(selectionOrigin.category);
                  setActiveModalProduct(selectionOrigin.product);
                  window.history.replaceState({ npvProductPage: true, npvOrigin: selectionOrigin }, '', productPath(selectionOrigin.product, allUserProfiles, allProducts));
                }
                return;
              }
              goBackToStore();
            }}
            onSelectCategory={(cat) => handleSelectCategory(cat, true)}
            onOpenProduct={openProductDetails}
            onOpenAccount={() => setShowAccount(true)}
            onOpenCart={openCartPage}
            selection={selectionMode ? {
              products: selectionProducts,
              onToggle: product => setSelectionProducts(current => { const next = current.some(item => item.id === product.id) ? current.filter(item => item.id !== product.id) : current.length < 5 ? [...current, product] : current; if (window.history.state?.npvSelection) window.history.replaceState({ ...window.history.state, npvSelection: { ...window.history.state.npvSelection, ids: next.map(item => item.id) } }, ''); return next; }),
              onFinish: () => {
                if (selectionMode === 'decor') {
                  setPremadeSelectedRugs(selectionProducts);
                  setPremadeDecorStep('select-decor');
                  setActiveCategory('premade-decor');
                  window.history.pushState({ npvNavigation: true, npvStep: 'select-decor' }, '', '/premade-decor');
                } else {
                  setPreselectedRugs(selectionProducts.map(item => ({ ...item, nameFa: item.nameFa || item.titleFa, nameEn: item.nameEn || item.titleEn, customTextureUrl: item.customTextureUrl || item.imageUrl })));
                  setSelectedProductId(selectionProducts[0]?.id || '');
                  setFinalTestStep('sim');
                  setActiveCategory('final-selection-test');
                  window.history.pushState({ npvNavigation: true, npvStep: 'sim' }, '', '/final-selection-test');
                }
                setSelectionMode(null);
              }
            } : undefined}
          />
        )
      ) : (() => {
        const handleExitSim = () => {
          if (window.history.state?.npvSim) {
            window.history.back();
          } else {
            setShowSim(false);
            window.history.replaceState({ ...window.history.state, npvSim: false }, '', categoryPathFor(activeCategory || 'rug'));
          }
        };
        if (activeCategory === 'rug-expo') {
          return (
            <ErrorBoundary section="RugExpoViewer" fallbackTitle="خطا در اجرای نمایشگاه سه‌بعدی" onReset={handleExitSim}>
              <RugExpoViewer
                onBack={handleExitSim}
                language={language}
                setLanguage={setLanguage}
                theme={theme}
                setTheme={setTheme}
                initialExpoId={selectedExpoId}
              />
            </ErrorBoundary>
          );
        }
        const simBaseType = resolveBaseType(activeCategory, categories);
        return (
          <ErrorBoundary section={`Viewer3D:${simBaseType}`} fallbackTitle="خطا در اجرای شبیه‌ساز سه‌بعدی" onReset={handleExitSim}>
            <StudioARViewer
              simBaseType={simBaseType}
              onBack={handleExitSim}
              language={language}
              setLanguage={setLanguage}
              theme={theme}
              setTheme={setTheme}
              defaultWidth={customWidth}
              defaultHeight={customHeight}
              initialProductId={selectedProductId}
            />
          </ErrorBoundary>
        );
      })()}
      </Suspense>

      {/* Product Quick-Action & Visualization Studio Modal */}
      {activeModalProduct && (
        <Suspense fallback={null}>
          <ProductDetailsPage
            isOpen={!!activeModalProduct}
            onClose={closeProductDetails}
            product={activeModalProduct} onSelectProduct={setActiveModalProduct}
            language={language}
            theme={theme}
            onLaunchAR={handleLaunchAR}
            onLaunchDecor={handleLaunchDecor}
            onLaunchAtelier={handleLaunchAtelier}
            onLaunch3DSim={handleLaunch3DSim}
            onViewSellerBoutique={handleViewSellerBoutique}
            onOpenCart={openCartPage}
          />
        </Suspense>
      )}

      {isAuthModalOpen && (
        <Suspense fallback={null}>
          <AuthPortal
            onClose={closeAuthModal}
            language={language}
            noticeMessage={authModalNotice}
          />
        </Suspense>
      )}
      {accountPanel}
      <Suspense fallback={null}><FloatingChatWidget language={language} /></Suspense>
    </div>
  );
}
