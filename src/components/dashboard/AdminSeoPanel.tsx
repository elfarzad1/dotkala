import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  ExternalLink,
  FileCode2,
  FileText,
  Globe,
  KeyRound,
  RefreshCw,
  Save,
  Search,
  Server,
  ShieldAlert,
  Sparkles,
  Tag,
  Terminal,
  Trash2,
  Upload,
} from 'lucide-react';
import { CategoryDefinition } from '../../types/database';
import {
  CATEGORY_SEO_DATA,
  ClientSeoOverride,
  invalidateSeoOverridesCache,
} from '../../utils/seo';
import { getAuthHeaders } from '../../utils/authHeaders';
import { useAuth } from '../../contexts/AuthContext';
import { isProductPubliclyVisible } from '../../utils/productVisibility';
import {
  INPUT_LIMITS,
  sanitizeTypedInput,
  hasDisruptivePattern,
  isSafeHttpOrRelativeUrl,
} from '../../utils/inputSanitizer';

interface SeoOverviewResponse {
  generatedAt: string;
  baseUrl: string;
  geminiConfig?: {
    connected: boolean;
    model: string;
    siteNameFa: string;
    siteNameEn: string;
    publicSiteUrl: string;
  };
  endpoints: {
    sitemapUrl: string;
    robotsUrl: string;
    rssUrl: string;
  };
  robotsText: string;
  sitemapSummary: {
    totalUrls: number;
    staticUrls: number;
    categoryUrls: number;
    storeUrls: number;
    productUrls: number;
    articleUrls: number;
    sampleUrls: Array<{ loc: string; changefreq: string; priority: string }>;
  };
  catalogMetrics: {
    approvedProducts: number;
    inStockProducts: number;
    pendingProducts: number;
    activeStores: number;
    activeCategories: number;
    priceInquiryCategories: number;
    articlesCount: number;
    qualityGaps: {
      productsMissingDescFa: number;
      productsMissingTitleEn: number;
      productsMissingDimensions: number;
      productsMissingHashtags: number;
      categoriesMissingDescFa: number;
      storesMissingLogo: number;
    };
  };
  entities: {
    categories: Array<{
      id: string;
      slug: string;
      nameFa: string;
      nameEn: string;
      descriptionFa?: string | null;
      descriptionEn?: string | null;
      productCount: number;
      priceInquiryOnly: boolean;
      unitLabelFa: string;
    }>;
    stores: Array<{
      uid: string;
      displayName: string;
      displayNameEn: string;
      slug: string;
      hasLogo: boolean;
      productCount: number;
      allowDirectChat: boolean;
    }>;
    products: Array<{
      id: string;
      titleFa: string;
      titleEn: string;
      slug: string;
      categorySlug: string;
      price: number | null;
      sellerName: string;
      stockStatus: string;
      hasDescriptionFa: boolean;
      hasDimensions: boolean;
      tagsCount: number;
      updatedAt?: number;
    }>;
    articles: Array<{
      id: string;
      title: string;
      slug: string;
      category: string;
      excerpt?: string;
      publishedAt: number;
    }>;
  };
}

interface SeoAuditReport {
  healthScore?: number;
  summaryFa?: string;
  technicalChecklist?: Array<{ title: string; status: string; detail: string }>;
  newFeatureSuggestions?: Array<{ title: string; impact: string; description: string }>;
  keywordStrategy?: Array<{ keyword: string; intent: string; volumeEstimate: string; targetPage: string }>;
  next24hActionPlan?: string[];
  error?: string;
}

interface AdminSeoPanelProps {
  isFa: boolean;
  categories: CategoryDefinition[];
  onNavigateToTab: (
    tab:
      | 'oversight'
      | 'analytics'
      | 'moderation'
      | 'catalog'
      | 'stock'
      | 'categories'
      | 'banners'
      | 'upload'
      | 'maintenance'
      | 'logs'
      | 'seo'
  ) => void;
  onNotify: (message: string, isError?: boolean) => void;
  onGenerateArticle?: (topic: string, category?: string) => Promise<any>;
}

interface VpsSeoDiagnosticsResult {
  checkedAt: string;
  vpsStatus: 'healthy' | 'blocked_or_sanctioned' | 'degraded';
  geminiConfigured: boolean;
  geminiBaseUrl: string;
  geminiModel: string;
  geminiApiCheck: {
    status: 'ok' | 'missing_key' | 'sanctioned_403' | 'network_blocked' | 'auth_401' | 'error';
    httpStatus?: number;
    latencyMs?: number;
    detailFa: string;
  };
  ports: {
    geminiPort443: { host: string; port: number; reachable: boolean; resolvedIp?: string; latencyMs: number; error?: string };
    translatePort443: { host: string; port: number; reachable: boolean; resolvedIp?: string; latencyMs: number; error?: string };
  };
  infrastructure: {
    dbMode: 'postgres' | 'preview-disk';
    publicSiteUrl: string;
    ogDefaultImageExists: boolean;
    ssrEnabled: boolean;
    sitemapReady: boolean;
    robotsReady: boolean;
  };
  recommendationFa: string;
}

interface SsrPreviewResponse {
  statusCode: number;
  title: string;
  description: string;
  canonicalUrl: string;
  ogType: string;
  ogImage: string;
  locale: string;
  siteName: string;
  noIndex: boolean;
  schemas: any[];
  semanticHeading: string;
  semanticParagraph: string;
}

const SESSION_ADMIN_GEMINI_KEY = 'npv_admin_session_gemini_key';

export default function AdminSeoPanel({
  isFa,
  categories,
  onNavigateToTab,
  onNotify,
  onGenerateArticle,
}: AdminSeoPanelProps) {
  const { allProducts, allUserProfiles, activeCategories, magazineArticles, refreshMagazineArticles } = useAuth();
  const [overview, setOverview] = useState<SeoOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [entityType, setEntityType] = useState<'homepage' | 'category' | 'store' | 'product' | 'article'>('homepage');
  const [selectedEntityId, setSelectedEntityId] = useState<string>('');

  const [auditLoading, setAuditLoading] = useState(false);
  const [auditReport, setAuditReport] = useState<SeoAuditReport | null>(null);
  const [optimizingMeta, setOptimizingMeta] = useState(false);
  const [optimizedMeta, setOptimizedMeta] = useState<{
    model?: string;
    optimizedTitleFa?: string;
    optimizedTitleEn?: string;
    metaDescriptionFa?: string;
    metaDescriptionEn?: string;
    ogTitle?: string;
    ogDescription?: string;
    focusKeywords?: string[];
    improvementNotesFa?: string[];
  } | null>(null);

  const [articleTopic, setArticleTopic] = useState('');
  const [articleCategory, setArticleCategory] = useState<string>(categories[0]?.slug || 'rug');
  const [articleGenerating, setArticleGenerating] = useState(false);

  // VPS Port Diagnostics State
  const [diagnostics, setDiagnostics] = useState<VpsSeoDiagnosticsResult | null>(null);
  const [diagLoading, setDiagLoading] = useState(false);

  // SEO Overrides CRUD State
  const [savedOverrides, setSavedOverrides] = useState<ClientSeoOverride[]>([]);
  const [overrideSaving, setOverrideSaving] = useState(false);
  const [overrideTitleFa, setOverrideTitleFa] = useState('');
  const [overrideDescFa, setOverrideDescFa] = useState('');
  const [overrideTitleEn, setOverrideTitleEn] = useState('');
  const [overrideDescEn, setOverrideDescEn] = useState('');
  const [overrideOgImage, setOverrideOgImage] = useState('');
  const [overrideNoIndex, setOverrideNoIndex] = useState(false);

  // SSR Bot Preview State
  const [ssrPathInput, setSsrPathInput] = useState('/');
  const [ssrPreviewLoading, setSsrPreviewLoading] = useState(false);
  const [ssrPreviewData, setSsrPreviewData] = useState<SsrPreviewResponse | null>(null);

  // Admin-System / Offline-VPS Mode State
  const [offlineModeType, setOfflineModeType] = useState<'article' | 'meta'>('article');
  const [offlineTopic, setOfflineTopic] = useState('');
  const [offlineCategory, setOfflineCategory] = useState<string>(categories[0]?.nameFa || 'فرش');
  const [offlineStoreName, setOfflineStoreName] = useState('');
  const [promptLoading, setPromptLoading] = useState(false);
  const [promptContext, setPromptContext] = useState<{
    stores: string[];
    categories: string[];
    products: string[];
    prompt: string;
    jsonSchemaExample: Record<string, unknown>;
  } | null>(null);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [browserGeminiKey, setBrowserGeminiKey] = useState<string>(() =>
    typeof window !== 'undefined' ? window.sessionStorage.getItem(SESSION_ADMIN_GEMINI_KEY) || '' : ''
  );
  const [browserModel, setBrowserModel] = useState('gemini-2.5-flash');
  const [browserRunning, setBrowserRunning] = useState(false);
  const [importJsonText, setImportJsonText] = useState('');
  const [importingJson, setImportingJson] = useState(false);

  const buildLocalPreviewOverview = (geminiStatus?: SeoOverviewResponse['geminiConfig']): SeoOverviewResponse => {
    const baseUrl =
      geminiStatus?.publicSiteUrl ||
      (typeof window !== 'undefined' ? window.location.origin : 'https://dotvisionx.com');
    const suspendedIds = new Set<string>(
      allUserProfiles.filter((u: any) => u.role === 'seller' && u.isSuspended).map((u: any) => String(u.uid))
    );
    const approved = allProducts.filter((p) => p.approved !== false);
    const visible = allProducts.filter((p) => isProductPubliclyVisible(p, suspendedIds));
    const pending = allProducts.filter((p) => p.approved === false);
    const activeStoresList = allUserProfiles.filter((u) => u.role === 'seller' && !u.isSuspended);
    const cats = activeCategories.length > 0 ? activeCategories : categories.filter((c) => c.isActive !== false);

    return {
      generatedAt: new Date().toISOString(),
      baseUrl,
      geminiConfig: geminiStatus || {
        connected: false,
        model: 'gemini-4-hydrogen',
        siteNameFa: 'dotVisionX',
        siteNameEn: 'dotVisionX',
        publicSiteUrl: baseUrl,
      },
      endpoints: {
        sitemapUrl: `${baseUrl}/sitemap.xml`,
        robotsUrl: `${baseUrl}/robots.txt`,
        rssUrl: `${baseUrl}/rss.xml`,
      },
      robotsText: `User-agent: *\nAllow: /\nDisallow: /api/\n\nUser-agent: Googlebot\nAllow: /\n\nSitemap: ${baseUrl}/sitemap.xml`,
      sitemapSummary: {
        totalUrls: 7 + cats.length + activeStoresList.length + visible.length + magazineArticles.length,
        staticUrls: 7,
        categoryUrls: cats.length,
        storeUrls: activeStoresList.length,
        productUrls: visible.length,
        articleUrls: magazineArticles.length,
        sampleUrls: [
          { loc: `${baseUrl}/`, changefreq: 'daily', priority: '1.0' },
          { loc: `${baseUrl}/dotkala`, changefreq: 'daily', priority: '0.95' },
          ...cats.slice(0, 6).map((c) => ({
            loc: `${baseUrl}/dotkala/dotvisionx/${encodeURIComponent(c.slug)}`,
            changefreq: 'daily',
            priority: '0.9',
          })),
        ],
      },
      catalogMetrics: {
        approvedProducts: approved.length,
        inStockProducts: visible.length,
        pendingProducts: pending.length,
        activeStores: activeStoresList.length,
        activeCategories: cats.length,
        priceInquiryCategories: cats.filter((c) => Boolean(c.priceInquiryOnly)).length,
        articlesCount: magazineArticles.length,
        qualityGaps: {
          productsMissingDescFa: approved.filter((p) => !String(p.descriptionFa || '').trim()).length,
          productsMissingTitleEn: approved.filter((p) => !String(p.titleEn || '').trim()).length,
          productsMissingDimensions: approved.filter((p) => !(Number(p.width) > 0 && Number(p.height) > 0)).length,
          productsMissingHashtags: approved.filter((p) => !Array.isArray(p.tags) || p.tags.length === 0).length,
          categoriesMissingDescFa: cats.filter((c) => !String(c.descriptionFa || '').trim()).length,
          storesMissingLogo: activeStoresList.filter((s) => !String(s.companyLogo || '').trim()).length,
        },
      },
      entities: {
        categories: cats.map((c) => ({
          id: c.slug,
          slug: c.slug,
          nameFa: c.nameFa,
          nameEn: c.nameEn,
          descriptionFa: c.descriptionFa || null,
          descriptionEn: c.descriptionEn || null,
          productCount: visible.filter((p) => (p.categorySlug || p.category) === c.slug).length,
          priceInquiryOnly: Boolean(c.priceInquiryOnly),
          unitLabelFa: c.unitLabelFa || 'متر مربع',
        })),
        stores: activeStoresList.slice(0, 25).map((s) => ({
          uid: s.uid,
          displayName: s.displayName,
          displayNameEn: s.displayNameEn || '',
          slug: s.uid,
          hasLogo: Boolean(String(s.companyLogo || '').trim()),
          productCount: visible.filter((p) => p.sellerId === s.uid).length,
          allowDirectChat: Boolean(s.allowDirectChat),
        })),
        products: visible.slice(0, 25).map((p) => ({
          id: p.id,
          titleFa: p.titleFa,
          titleEn: p.titleEn,
          slug: p.id,
          categorySlug: String(p.categorySlug || p.category || 'rug'),
          price: p.price ?? null,
          sellerName: p.sellerName || '',
          stockStatus: p.stockStatus || 'in_stock',
          hasDescriptionFa: Boolean(String(p.descriptionFa || '').trim()),
          hasDimensions: Number(p.width) > 0 && Number(p.height) > 0,
          tagsCount: Array.isArray(p.tags) ? p.tags.length : 0,
        })),
        articles: magazineArticles.slice(0, 20).map((a) => ({
          id: a.id,
          title: a.titleFa,
          slug: a.slug || a.id,
          category: a.categoryFa,
          excerpt: a.summaryFa,
          publishedAt: Date.now(),
        })),
      },
    };
  };

  const loadSeoOverview = async () => {
    setLoading(true);
    setLoadError(null);
    let publicGeminiStatus: SeoOverviewResponse['geminiConfig'] | undefined;
    try {
      const statusRes = await fetch('/api/seo/status');
      if (statusRes.ok) {
        const statusData = await statusRes.json().catch(() => null);
        if (statusData) {
          publicGeminiStatus = {
            connected: Boolean(statusData.geminiConfigured),
            model: String(statusData.model || 'gemini-4-hydrogen'),
            siteNameFa: String(statusData.siteNameFa || 'dotVisionX'),
            siteNameEn: String(statusData.siteNameEn || 'dotVisionX'),
            publicSiteUrl: String(statusData.publicSiteUrl || ''),
          };
        }
      }
    } catch {
      // Ignore optional status check failure
    }

    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/admin/seo-overview', { credentials: 'same-origin', headers });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || `HTTP ${res.status}`);
      }
      if (data?.entities?.products?.length === 0 && allProducts.length > 0) {
        const localFallback = buildLocalPreviewOverview(data.geminiConfig || publicGeminiStatus);
        setOverview({
          ...data,
          catalogMetrics: localFallback.catalogMetrics,
          entities: localFallback.entities,
        });
      } else {
        setOverview(data);
      }
    } catch (err: any) {
      const msg = err?.message || (isFa ? 'خطا در دریافت داده‌های زنده سئو' : 'Failed to load live SEO telemetry');
      setLoadError(msg);
      setOverview(buildLocalPreviewOverview(publicGeminiStatus));
    } finally {
      setLoading(false);
    }
  };

  const loadVpsDiagnostics = async () => {
    setDiagLoading(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/admin/seo-diagnostics', { credentials: 'same-origin', headers });
      const data = await res.json().catch(() => null);
      if (res.ok && data) {
        setDiagnostics(data);
      }
    } catch {
      // Ignore transient probe error
    } finally {
      setDiagLoading(false);
    }
  };

  const loadSeoOverridesList = async () => {
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/admin/seo-overrides', { credentials: 'same-origin', headers });
      const data = await res.json().catch(() => null);
      if (res.ok && Array.isArray(data?.overrides)) {
        setSavedOverrides(data.overrides);
      }
    } catch {
      // Non-fatal
    }
  };

  const runSsrCrawlerPreview = async (targetPath?: string) => {
    const pathToTest = (targetPath ?? ssrPathInput).trim() || '/';
    setSsrPathInput(pathToTest);
    setSsrPreviewLoading(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(`/api/admin/seo-ssr-preview?path=${encodeURIComponent(pathToTest)}`, {
        credentials: 'same-origin',
        headers,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      setSsrPreviewData(data);
    } catch (err: any) {
      onNotify(err?.message || (isFa ? 'خطا در شبیه‌سازی خروجی ربات.' : 'Failed to load SSR bot preview.'), true);
    } finally {
      setSsrPreviewLoading(false);
    }
  };

  useEffect(() => {
    loadSeoOverview();
    loadVpsDiagnostics();
    loadSeoOverridesList();
    runSsrCrawlerPreview('/');
  }, []);

  useEffect(() => {
    setOptimizedMeta(null);
  }, [entityType, selectedEntityId]);

  useEffect(() => {
    if (!overview) return;
    if (entityType === 'category' && !overview.entities.categories.some((c) => c.id === selectedEntityId)) {
      setSelectedEntityId(overview.entities.categories[0]?.id || '');
    } else if (entityType === 'store' && !overview.entities.stores.some((s) => s.uid === selectedEntityId)) {
      setSelectedEntityId(overview.entities.stores[0]?.uid || '');
    } else if (entityType === 'product' && !overview.entities.products.some((p) => p.id === selectedEntityId)) {
      setSelectedEntityId(overview.entities.products[0]?.id || '');
    } else if (entityType === 'article' && !overview.entities.articles.some((a) => a.id === selectedEntityId)) {
      setSelectedEntityId(overview.entities.articles[0]?.id || '');
    }
  }, [entityType, overview, selectedEntityId]);

  const entityPreview = useMemo(() => {
    const baseUrl = overview?.baseUrl || (typeof window !== 'undefined' ? window.location.origin : 'https://dotvisionx.com');
    const cleanBase = baseUrl.replace(/\/+$/, '');

    if (!overview || entityType === 'homepage') {
      const title = isFa
        ? 'دیوار پوش و کف پوش dotVisionX | شبیه‌ساز سه‌بعدی دکوراسیون و واقعیت افزوده'
        : 'dotVisionX Wall & Floor Coverings | 3D & AR Interior Visualizer';
      const description = isFa
        ? `پلتفرم تخصصی شبیه‌سازی سه‌بعدی و واقعیت افزوده (${overview?.catalogMetrics.approvedProducts ?? 0} محصول فعال از ${overview?.catalogMetrics.activeStores ?? 0} فروشگاه همکار در ${overview?.catalogMetrics.activeCategories ?? 0} دسته‌بندی).`
        : `Interactive 3D & AR platform with ${overview?.catalogMetrics.approvedProducts ?? 0} approved products across ${overview?.catalogMetrics.activeStores ?? 0} stores.`;
      const url = `${cleanBase}/`;
      const schema = {
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        name: title,
        url,
        description,
        inLanguage: isFa ? 'fa-IR' : 'en-US',
      };
      return { title, description, url, schema, entityNameFa: 'dotVisionX', entityNameEn: 'dotVisionX', sellerName: '', categoryName: '' };
    }

    if (entityType === 'category') {
      const cat =
        overview.entities.categories.find((c) => c.id === selectedEntityId) || overview.entities.categories[0];
      if (!cat) {
        return {
          title: isFa ? 'دسته‌بندی یافت نشد' : 'Category not found',
          description: '',
          url: `${cleanBase}/dotkala/dotvisionx`,
          schema: {},
          entityNameFa: '',
          entityNameEn: '',
          sellerName: '',
          categoryName: '',
        };
      }
      const preset = CATEGORY_SEO_DATA[cat.slug];
      const title = isFa
        ? `${cat.nameFa} | ${preset?.titleFa || 'شبیه‌ساز دکوراسیون dotVisionX'}`
        : `${cat.nameEn} | dotVisionX 3D Visualizer`;
      const description =
        (isFa ? cat.descriptionFa : cat.descriptionEn) ||
        (isFa ? preset?.descFa : preset?.descEn) ||
        (isFa
          ? `مشاهده ${cat.productCount} محصول تاییدشده در دسته‌بندی ${cat.nameFa} با شبیه‌سازی سه‌بعدی و AR.`
          : `Browse ${cat.productCount} approved items in ${cat.nameEn}.`);
      const url = `${cleanBase}/dotkala/dotvisionx/${cat.slug}`;
      const schema = {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: title,
        description,
        url,
        numberOfItems: cat.productCount,
      };
      return { title, description, url, schema, entityNameFa: cat.nameFa, entityNameEn: cat.nameEn, sellerName: '', categoryName: cat.nameFa };
    }

    if (entityType === 'store') {
      const st = overview.entities.stores.find((s) => s.uid === selectedEntityId) || overview.entities.stores[0];
      if (!st) {
        return {
          title: isFa ? 'فروشگاه یافت نشد' : 'Store not found',
          description: '',
          url: `${cleanBase}/dotkala`,
          schema: {},
          entityNameFa: '',
          entityNameEn: '',
          sellerName: '',
          categoryName: '',
        };
      }
      const title = isFa ? `غرفه ${st.displayName} | پاساژ دکوراسیون dotVisionX` : `${st.displayNameEn || st.displayName} | dotVisionX`;
      const description = isFa
        ? `مشاهده ${st.productCount} محصول رسمی و شبیه‌سازی سه‌بعدی طرح‌های فروشگاه ${st.displayName}.`
        : `Explore ${st.productCount} products from ${st.displayNameEn || st.displayName}.`;
      const url = `${cleanBase}/store/${st.slug}`;
      const schema = {
        '@context': 'https://schema.org',
        '@type': 'Store',
        name: st.displayName,
        alternateName: st.displayNameEn || undefined,
        url,
      };
      return { title, description, url, schema, entityNameFa: st.displayName, entityNameEn: st.displayNameEn, sellerName: st.displayName, categoryName: '' };
    }

    if (entityType === 'product') {
      const p = overview.entities.products.find((item) => item.id === selectedEntityId) || overview.entities.products[0];
      if (!p) {
        return {
          title: isFa ? 'محصولی ثبت نشده است' : 'No products',
          description: '',
          url: `${cleanBase}/dotkala/dotvisionx`,
          schema: {},
          entityNameFa: '',
          entityNameEn: '',
          sellerName: '',
          categoryName: '',
        };
      }
      const title = isFa ? `${p.titleFa} | ${p.sellerName || 'dotVisionX'}` : `${p.titleEn || p.titleFa} | dotVisionX`;
      const description = isFa
        ? `مشاهده سه‌بعدی و AR ${p.titleFa} از فروشگاه ${p.sellerName || 'dotVisionX Prime'}${p.price != null ? ` · قیمت ${p.price.toLocaleString('fa-IR')} تومان` : ' · استعلام قیمت'}`
        : `3D & AR preview of ${p.titleEn || p.titleFa} by ${p.sellerName || 'dotVisionX Prime'}.`;
      const url = `${cleanBase}/product/${p.id}`;
      const schema: Record<string, any> = {
        '@context': 'https://schema.org',
        '@type': 'Product',
        name: p.titleFa,
        alternateName: p.titleEn || undefined,
        brand: { '@type': 'Brand', name: p.sellerName || 'dotVisionX' },
        ...(p.price != null && Number(p.price) > 0
          ? {
              offers: {
                '@type': 'Offer',
                url,
                priceCurrency: 'IRR',
                price: String(Math.round(Number(p.price) * 10)),
                availability: p.stockStatus === 'in_stock' ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
              },
            }
          : {}),
      };
      return { title, description, url, schema, entityNameFa: p.titleFa, entityNameEn: p.titleEn, sellerName: p.sellerName, categoryName: p.categorySlug };
    }

    const art = overview.entities.articles.find((a) => a.id === selectedEntityId) || overview.entities.articles[0];
    if (!art) {
      return {
        title: isFa ? 'هنوز مقاله‌ای منتشر نشده است' : 'No published articles yet',
        description: '',
        url: `${cleanBase}/blog`,
        schema: {},
        entityNameFa: '',
        entityNameEn: '',
        sellerName: '',
        categoryName: '',
      };
    }
    const url = `${cleanBase}/blog/${art.slug}`;
    const schema = {
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: art.title,
      articleSection: art.category,
      datePublished: !Number.isNaN(Date.parse(String(art.publishedAt))) ? new Date(art.publishedAt).toISOString().split('T')[0] : new Date().toISOString().split('T')[0],
      url,
    };
    return {
      title: `${art.title} | مجله dotVisionX`,
      description: art.excerpt || art.title,
      url,
      schema,
      entityNameFa: art.title,
      entityNameEn: '',
      sellerName: '',
      categoryName: art.category,
    };
  }, [overview, entityType, selectedEntityId, isFa]);

  const handleRunAudit = async () => {
    setAuditLoading(true);
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/seo-audit', {
        method: 'POST',
        headers,
        credentials: 'same-origin',
        body: JSON.stringify({
          siteName: 'dotVisionX Wall & Floor Coverings',
          currentUrl: overview?.baseUrl || (typeof window !== 'undefined' ? window.location.origin : ''),
          pageTitle: entityPreview.title,
          metaDescription: entityPreview.description,
          language: isFa ? 'fa' : 'en',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || `HTTP ${res.status}`);
      }
      setAuditReport(data);
      onNotify(isFa ? 'تحلیل هوشمند سئو با Gemini انجام شد.' : 'Gemini SEO audit completed.');
    } catch (err: any) {
      onNotify(err?.message || (isFa ? 'اجرای تحلیل سئو ناموفق بود.' : 'SEO audit failed.'), true);
    } finally {
      setAuditLoading(false);
    }
  };

  const handleOptimizeMeta = async () => {
    setOptimizingMeta(true);
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/admin/seo-optimize-meta', {
        method: 'POST',
        headers,
        credentials: 'same-origin',
        body: JSON.stringify({
          entityType,
          currentTitle: entityPreview.title,
          currentDescription: entityPreview.description,
          url: entityPreview.url,
          entityNameFa: entityPreview.entityNameFa,
          entityNameEn: entityPreview.entityNameEn,
          sellerName: entityPreview.sellerName,
          categoryName: entityPreview.categoryName,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || `HTTP ${res.status}`);
      }
      setOptimizedMeta(data);
      if (data.optimizedTitleFa) setOverrideTitleFa(data.optimizedTitleFa);
      if (data.metaDescriptionFa) setOverrideDescFa(data.metaDescriptionFa);
      if (data.optimizedTitleEn) setOverrideTitleEn(data.optimizedTitleEn);
      if (data.metaDescriptionEn) setOverrideDescEn(data.metaDescriptionEn);
      onNotify(isFa ? 'پیشنهاد متاتگ و کلیدواژه بهینه با Gemini تولید شد.' : 'Optimized meta tags generated via Gemini.');
    } catch (err: any) {
      onNotify(err?.message || (isFa ? 'تولید متاتگ بهینه ناموفق بود.' : 'Meta optimization failed.'), true);
    } finally {
      setOptimizingMeta(false);
    }
  };

  const mappedOverrideTarget = useMemo(() => {
    const mappedType: ClientSeoOverride['entityType'] = entityType === 'homepage' ? 'page' : entityType;
    const mappedKey = entityType === 'homepage' ? '/' : selectedEntityId || '/';
    return { entityType: mappedType, entityKey: mappedKey };
  }, [entityType, selectedEntityId]);

  useEffect(() => {
    const existing = savedOverrides.find(
      (o) => o.entityType === mappedOverrideTarget.entityType && o.entityKey === mappedOverrideTarget.entityKey
    );
    if (existing) {
      setOverrideTitleFa(existing.titleFa || '');
      setOverrideDescFa(existing.descriptionFa || '');
      setOverrideTitleEn(existing.titleEn || '');
      setOverrideDescEn(existing.descriptionEn || '');
      setOverrideOgImage(existing.ogImage || '');
      setOverrideNoIndex(Boolean(existing.noIndex));
    } else {
      setOverrideTitleFa('');
      setOverrideDescFa('');
      setOverrideTitleEn('');
      setOverrideDescEn('');
      setOverrideOgImage('');
      setOverrideNoIndex(false);
    }
  }, [mappedOverrideTarget.entityType, mappedOverrideTarget.entityKey, savedOverrides]);

  const handleSaveSeoOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      hasDisruptivePattern(overrideTitleFa) ||
      hasDisruptivePattern(overrideDescFa) ||
      hasDisruptivePattern(overrideTitleEn) ||
      hasDisruptivePattern(overrideDescEn)
    ) {
      onNotify(isFa ? 'کاراکترهای غیرمجاز در متاتگ سئو وجود دارد.' : 'Invalid characters detected in SEO override.', true);
      return;
    }
    if (overrideOgImage.trim() && !isSafeHttpOrRelativeUrl(overrideOgImage)) {
      onNotify(isFa ? 'آدرس تصویر og:image معتبر نیست.' : 'Invalid og:image URL.', true);
      return;
    }
    setOverrideSaving(true);
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/admin/seo-overrides', {
        method: 'PUT',
        headers,
        credentials: 'same-origin',
        body: JSON.stringify({
          entityType: mappedOverrideTarget.entityType,
          entityKey: mappedOverrideTarget.entityKey,
          titleFa: sanitizeTypedInput(overrideTitleFa, 160).trim() || null,
          descriptionFa: sanitizeTypedInput(overrideDescFa, 400, { multiline: true }).trim() || null,
          titleEn: sanitizeTypedInput(overrideTitleEn, 160).trim() || null,
          descriptionEn: sanitizeTypedInput(overrideDescEn, 400, { multiline: true }).trim() || null,
          ogImage: sanitizeTypedInput(overrideOgImage, INPUT_LIMITS.url).trim() || null,
          noIndex: overrideNoIndex,
          focusKeywords: optimizedMeta?.focusKeywords || [],
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      invalidateSeoOverridesCache();
      await loadSeoOverridesList();
      onNotify(isFa ? 'تنظیمات سئو ذخیره و در خروجی SSR و سایت اعمال شد.' : 'SEO override saved and activated.');
    } catch (err: any) {
      onNotify(err?.message || (isFa ? 'ذخیره تنظیمات سئو ناموفق بود.' : 'Failed to save SEO override.'), true);
    } finally {
      setOverrideSaving(false);
    }
  };

  const handleDeleteSeoOverride = async (id: string) => {
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(`/api/admin/seo-overrides/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers,
        credentials: 'same-origin',
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d?.error || `HTTP ${res.status}`);
      }
      invalidateSeoOverridesCache();
      await loadSeoOverridesList();
      onNotify(isFa ? 'تنظیم سئو حذف شد و به حالت پیش‌فرض کاتالوگ برگشت.' : 'SEO override deleted.');
    } catch (err: any) {
      onNotify(err?.message || (isFa ? 'حذف تنظیم سئو ناموفق بود.' : 'Failed to delete SEO override.'), true);
    }
  };

  const handleFetchPromptContext = async () => {
    setPromptLoading(true);
    try {
      const headers = await getAuthHeaders();
      const qs = new URLSearchParams({
        mode: offlineModeType,
        topic: offlineTopic.trim(),
        category: offlineCategory.trim(),
        storeName: offlineStoreName.trim(),
        entityType: mappedOverrideTarget.entityType,
        entityKey: mappedOverrideTarget.entityKey,
      });
      const res = await fetch(`/api/admin/seo-prompt-context?${qs.toString()}`, {
        headers,
        credentials: 'same-origin',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      setPromptContext(data);
      onNotify(isFa ? 'پرامپت کاتالوگ‌محور و ساختار JSON آماده شد.' : 'Catalog prompt & JSON schema ready.');
    } catch (err: any) {
      onNotify(err?.message || (isFa ? 'دریافت پرامپت کاتالوگ ناموفق بود.' : 'Failed to build prompt context.'), true);
    } finally {
      setPromptLoading(false);
    }
  };

  const handleCopyPromptBundle = () => {
    if (!promptContext) return;
    const bundle = `${promptContext.prompt}\n\n${JSON.stringify(promptContext.jsonSchemaExample, null, 2)}`;
    navigator.clipboard?.writeText(bundle);
    setCopiedPrompt(true);
    setTimeout(() => setCopiedPrompt(false), 2000);
  };

  const handleRunOnAdminBrowser = async () => {
    const trimmedKey = browserGeminiKey.trim();
    if (!trimmedKey) {
      onNotify(isFa ? 'ابتدا کلید موقت Gemini خود را در کادر سیستم ادمین وارد کنید.' : 'Enter your session Gemini API key first.', true);
      return;
    }
    if (typeof window !== 'undefined') {
      window.sessionStorage.setItem(SESSION_ADMIN_GEMINI_KEY, trimmedKey);
    }
    setBrowserRunning(true);
    try {
      let ctx = promptContext;
      if (!ctx) {
        const headers = await getAuthHeaders();
        const qs = new URLSearchParams({
          mode: offlineModeType,
          topic: offlineTopic.trim(),
          category: offlineCategory.trim(),
          storeName: offlineStoreName.trim(),
          entityType: mappedOverrideTarget.entityType,
          entityKey: mappedOverrideTarget.entityKey,
        });
        const ctxRes = await fetch(`/api/admin/seo-prompt-context?${qs.toString()}`, { headers, credentials: 'same-origin' });
        if (!ctxRes.ok) throw new Error(isFa ? 'دریافت اطلاعات کاتالوگ ناموفق بود.' : 'Prompt context fetch failed.');
        ctx = await ctxRes.json();
        setPromptContext(ctx);
      }

      const fullPrompt = `${ctx!.prompt}\n\n${JSON.stringify(ctx!.jsonSchemaExample, null, 2)}`;
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(browserModel)}:generateContent`;
      const geminiRes = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': trimmedKey,
        },
        body: JSON.stringify({
          contents: [{ parts: [{ text: fullPrompt }] }],
          generationConfig: { responseMimeType: 'application/json' },
        }),
      });
      const geminiJson = await geminiRes.json().catch(() => ({}));
      if (!geminiRes.ok) {
        const apiMsg = geminiJson?.error?.message || `Gemini HTTP ${geminiRes.status}`;
        throw new Error(apiMsg);
      }
      const rawText = geminiJson?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      const cleaned = rawText.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
      const parsed = JSON.parse(cleaned);
      setImportJsonText(JSON.stringify(parsed, null, 2));
      onNotify(isFa ? 'خروجی مستقیم از مرورگر ادمین تولید شد. پیش‌نمایش JSON را بررسی و دکمه «ثبت در دیتابیس» را بزنید.' : 'Generated directly from Admin browser. Review JSON and publish.');
    } catch (err: any) {
      onNotify(err?.message || (isFa ? 'اجرای مستقیم در مرورگر ادمین ناموفق بود.' : 'Direct browser Gemini execution failed.'), true);
    } finally {
      setBrowserRunning(false);
    }
  };

  const handleImportJsonToVps = async () => {
    const cleaned = importJsonText.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
    if (!cleaned) return;
    let parsed: any;
    try {
      parsed = JSON.parse(cleaned);
    } catch {
      onNotify(isFa ? 'متن واردشده JSON معتبر نیست. لطفاً ساختار براکت‌ها را بررسی کنید.' : 'Invalid JSON syntax.', true);
      return;
    }

    setImportingJson(true);
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/admin/seo-import-json', {
        method: 'POST',
        headers,
        credentials: 'same-origin',
        body: JSON.stringify(parsed),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);

      if (data.kind === 'seo_override') {
        invalidateSeoOverridesCache();
        await loadSeoOverridesList();
        onNotify(isFa ? 'تنظیم سئو (JSON) در دیتابیس سرور ذخیره و اعمال شد.' : 'SEO override imported to server database.');
      } else {
        await refreshMagazineArticles();
        await loadSeoOverview();
        onNotify(isFa ? `مقاله «${data.article?.titleFa || ''}» منتشر و به Sitemap/RSS اضافه شد.` : 'Article imported and published.');
      }
      setImportJsonText('');
    } catch (err: any) {
      onNotify(err?.message || (isFa ? 'ثبت JSON در سرور ناموفق بود.' : 'JSON import failed.'), true);
    } finally {
      setImportingJson(false);
    }
  };

  const handleCreateSeoArticle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!articleTopic.trim()) return;
    setArticleGenerating(true);
    try {
      if (onGenerateArticle) {
        await onGenerateArticle(articleTopic.trim(), articleCategory);
      } else {
        const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
        const res = await fetch('/api/generate-seo-article', {
          method: 'POST',
          headers,
          credentials: 'same-origin',
          body: JSON.stringify({ topic: articleTopic.trim(), category: articleCategory }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      }
      setArticleTopic('');
      onNotify(isFa ? 'مقاله تخصصی سئو با Gemini تولید و به Sitemap/RSS اضافه شد.' : 'Article generated and indexed.');
      await loadSeoOverview();
    } catch (err: any) {
      onNotify(err?.message || (isFa ? 'تولید مقاله ناموفق بود.' : 'Article generation failed.'), true);
    } finally {
      setArticleGenerating(false);
    }
  };

  if (loading && !overview) {
    return (
      <div className="rounded-2xl border border-[#dce4db] bg-white p-10 text-center text-xs text-[#64756d]">
        <RefreshCw className="w-5 h-5 animate-spin mx-auto text-[#304b3d] mb-2" />
        <span>{isFa ? 'در حال واکشی اطلاعات زنده سئو از سرور و PostgreSQL...' : 'Fetching live SEO telemetry from PostgreSQL...'}</span>
      </div>
    );
  }

  if (loadError && !overview) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center space-y-3">
        <AlertTriangle className="w-6 h-6 text-rose-600 mx-auto" />
        <p className="text-xs font-bold text-rose-800">{loadError}</p>
        <button
          type="button"
          onClick={loadSeoOverview}
          className="min-h-10 px-4 py-2 rounded-xl bg-[#304b3d] text-white text-xs font-bold cursor-pointer"
        >
          {isFa ? 'تلاش مجدد' : 'Retry'}
        </button>
      </div>
    );
  }

  const metrics = overview?.catalogMetrics;
  const gaps = metrics?.qualityGaps;
  const totalGaps = gaps
    ? gaps.productsMissingDescFa +
      gaps.productsMissingTitleEn +
      gaps.productsMissingDimensions +
      gaps.productsMissingHashtags +
      gaps.categoriesMissingDescFa +
      gaps.storesMissingLogo
    : 0;

  return (
    <div className="space-y-5">
      {loadError && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              {isFa
                ? `وضعیت اتصال سرور سئو: ${loadError} (نمایش آمار کاتالوگ محلی فعال است)`
                : `Server SEO session note: ${loadError} (showing catalog preview)`}
            </span>
          </div>
          <button
            type="button"
            onClick={loadSeoOverview}
            className="rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-bold text-amber-900 hover:bg-amber-100 cursor-pointer"
          >
            {isFa ? 'تلاش مجدد' : 'Retry'}
          </button>
        </div>
      )}

      {/* Header & Live Endpoints Bar */}
      <div className="rounded-2xl border border-[#dce4db] bg-white p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-[#eceee9]">
          <div>
            <h3 className="text-sm font-black text-[#25332d] flex flex-wrap items-center gap-2">
              <Globe className="w-4 h-4 text-[#304b3d]" />
              <span>{isFa ? 'مرکز تخصصی سئو، ساختار Schema و پایش محتوا (متصل به Gemini)' : 'Dedicated Gemini SEO, Schema & Content Workspace'}</span>
              {overview?.geminiConfig && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-black ${
                    overview.geminiConfig.connected
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                      : 'border-amber-300 bg-amber-50 text-amber-800'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      overview.geminiConfig.connected ? 'bg-emerald-600' : 'bg-amber-600'
                    }`}
                  />
                  <span>
                    {overview.geminiConfig.connected
                      ? `Gemini متصل (${overview.geminiConfig.model})`
                      : 'نیازمند تنظیم GEMINI_API_KEY در .env'}
                  </span>
                </span>
              )}
            </h3>
            <p className="text-xs text-[#64756d] mt-0.5 tabular-nums">
              {isFa
                ? `اتصال امن سمت سرور از طریق .env (GEMINI_API_KEY و GEMINI_SEO_MODEL) · آخرین بروزرسانی: ${overview ? new Date(overview.generatedAt).toLocaleTimeString('fa-IR') : '—'}`
                : `Secure server-side .env Gemini integration · Updated: ${overview ? new Date(overview.generatedAt).toLocaleTimeString('en-US') : '—'}`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={loadSeoOverview}
              disabled={loading}
              className="min-h-10 px-3.5 py-2 rounded-xl border border-[#dce4db] bg-[#f7f6f2] hover:border-[#304b3d] text-xs font-bold text-[#25332d] flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>{isFa ? 'بروزرسانی آمار زنده' : 'Refresh Live Data'}</span>
            </button>

            <button
              type="button"
              onClick={handleRunAudit}
              disabled={auditLoading}
              className="min-h-10 px-4 py-2 rounded-xl bg-[#304b3d] hover:bg-[#24392e] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <Sparkles className={`w-3.5 h-3.5 ${auditLoading ? 'animate-spin' : ''}`} />
              <span>{auditLoading ? (isFa ? 'در حال تحلیل با Gemini...' : 'Running Gemini Audit...') : isFa ? 'تحلیل هوشمند سئو با Gemini' : 'Run Gemini SEO Audit'}</span>
            </button>
          </div>
        </div>

        {/* Real DB KPIs */}
        {metrics && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
            <div className="rounded-xl border border-[#dce4db] bg-[#f7f6f2] p-3.5">
              <span className="text-[11px] font-bold text-[#64756d] block">
                {isFa ? 'محصولات ایندکس‌شده / موجود' : 'Approved / In-Stock Products'}
              </span>
              <div className="text-xl font-black text-[#25332d] mt-1">
                {metrics.approvedProducts.toLocaleString(isFa ? 'fa-IR' : 'en-US')}{' '}
                <span className="text-xs font-bold text-[#304b3d]">
                  ({metrics.inStockProducts.toLocaleString(isFa ? 'fa-IR' : 'en-US')} {isFa ? 'موجود' : 'in stock'})
                </span>
              </div>
              {metrics.pendingProducts > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigateToTab('moderation')}
                  className="mt-1 text-[11px] font-bold text-amber-700 hover:underline cursor-pointer"
                >
                  {isFa
                    ? `${metrics.pendingProducts.toLocaleString('fa-IR')} محصول در صف تایید ←`
                    : `${metrics.pendingProducts} pending moderation →`}
                </button>
              )}
            </div>

            <div className="rounded-xl border border-[#dce4db] bg-[#f7f6f2] p-3.5">
              <span className="text-[11px] font-bold text-[#64756d] block">
                {isFa ? 'فروشگاه‌ها و دسته‌های فعال' : 'Active Stores & Categories'}
              </span>
              <div className="text-xl font-black text-[#25332d] mt-1">
                {metrics.activeStores.toLocaleString(isFa ? 'fa-IR' : 'en-US')}{' '}
                <span className="text-xs font-bold text-[#64756d]">
                  {isFa ? 'غرفه · ' : 'stores · '}
                  {metrics.activeCategories.toLocaleString(isFa ? 'fa-IR' : 'en-US')} {isFa ? 'دسته' : 'cats'}
                </span>
              </div>
              <span className="text-[11px] text-[#64756d] block mt-1">
                {isFa
                  ? `${metrics.priceInquiryCategories.toLocaleString('fa-IR')} دسته در حالت استعلام قیمت`
                  : `${metrics.priceInquiryCategories} price-inquiry categories`}
              </span>
            </div>

            <div className="rounded-xl border border-[#dce4db] bg-[#f7f6f2] p-3.5">
              <span className="text-[11px] font-bold text-[#64756d] block">
                {isFa ? 'آدرس‌های موجود در Sitemap' : 'Live Sitemap URLs'}
              </span>
              <div className="text-xl font-black text-[#304b3d] mt-1">
                {(overview?.sitemapSummary.totalUrls ?? 0).toLocaleString(isFa ? 'fa-IR' : 'en-US')}
              </div>
              <span className="text-[11px] text-[#64756d] block mt-1">
                {isFa
                  ? `${overview?.sitemapSummary.productUrls ?? 0} محصول · ${overview?.sitemapSummary.storeUrls ?? 0} غرفه · ${metrics.articlesCount} مقاله`
                  : `${overview?.sitemapSummary.productUrls ?? 0} products · ${overview?.sitemapSummary.storeUrls ?? 0} stores · ${metrics.articlesCount} articles`}
              </span>
            </div>

            <div className="rounded-xl border border-[#dce4db] bg-[#f7f6f2] p-3.5">
              <span className="text-[11px] font-bold text-[#64756d] block">
                {isFa ? 'خروجی‌های استاندارد خزنده گوگل' : 'Live Crawler Endpoints'}
              </span>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {[
                  { label: 'sitemap.xml', href: '/sitemap.xml' },
                  { label: 'robots.txt', href: '/robots.txt' },
                  { label: 'rss.xml', href: '/rss.xml' },
                ].map((ep) => (
                  <a
                    key={ep.label}
                    href={ep.href}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-[#dce4db] bg-white px-2.5 py-1 text-[11px] font-mono font-bold text-[#304b3d] hover:border-[#304b3d]"
                  >
                    <span>{ep.label}</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* VPS Port 443, Gemini API & SSR Infrastructure Diagnostics */}
      <div className="rounded-2xl border border-[#dce4db] bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#eceee9]">
          <div>
            <h4 className="text-sm font-black text-[#25332d] flex items-center gap-2">
              <Server className="w-4 h-4 text-[#304b3d]" />
              <span>{isFa ? 'پایش زنده پورت ۴۴۳ سرور VPS، اتصال Gemini و زیرساخت SSR' : 'VPS Port 443, Gemini & SSR Diagnostics'}</span>
            </h4>
            <p className="text-xs text-[#64756d] mt-0.5">
              {isFa
                ? 'تشخیص مستقیم مشکلات شبکه، تحریم آی‌پی ۴۰۳ یا فیلترینگ پورت ۴۴۳ در سرور VPS و فعال‌سازی مسیر جایگزین'
                : 'Live TCP port 443 and API status verification for your VPS environment.'}
            </p>
          </div>
          <button
            type="button"
            onClick={loadVpsDiagnostics}
            disabled={diagLoading}
            className="min-h-10 px-3.5 py-2 rounded-xl border border-[#dce4db] bg-[#f7f6f2] hover:border-[#304b3d] text-xs font-bold text-[#25332d] flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${diagLoading ? 'animate-spin' : ''}`} />
            <span>{isFa ? 'بررسی مجدد پورت VPS' : 'Re-check VPS Ports'}</span>
          </button>
        </div>

        {diagnostics ? (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs tabular-nums">
              <div className="rounded-xl border border-[#dce4db] bg-[#fbfbf9] p-3 space-y-1">
                <span className="text-[11px] font-bold text-[#64756d] block">
                  {isFa ? `پورت ${diagnostics.ports.geminiPort443.port} Gemini` : `Gemini Port ${diagnostics.ports.geminiPort443.port}`}
                </span>
                <div className={`text-sm font-black flex items-center gap-1.5 ${diagnostics.ports.geminiPort443.reachable ? 'text-emerald-700' : 'text-rose-700'}`}>
                  {diagnostics.ports.geminiPort443.reachable ? <CheckCircle2 className="w-4 h-4" /> : <ShieldAlert className="w-4 h-4" />}
                  <span>{diagnostics.ports.geminiPort443.reachable ? (isFa ? 'باز و قابل دسترس' : 'Reachable') : (isFa ? 'مسدود / Timeout' : 'Blocked')}</span>
                </div>
                <div className="text-[10px] font-mono text-[#64756d] truncate" dir="ltr">
                  {diagnostics.ports.geminiPort443.host} ({diagnostics.ports.geminiPort443.latencyMs}ms)
                </div>
              </div>

              <div className="rounded-xl border border-[#dce4db] bg-[#fbfbf9] p-3 space-y-1">
                <span className="text-[11px] font-bold text-[#64756d] block">
                  {isFa ? 'پورت ۴۴۳ سرویس ترجمه' : 'Translate Port 443'}
                </span>
                <div className={`text-sm font-black flex items-center gap-1.5 ${diagnostics.ports.translatePort443.reachable ? 'text-emerald-700' : 'text-amber-700'}`}>
                  {diagnostics.ports.translatePort443.reachable ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
                  <span>{diagnostics.ports.translatePort443.reachable ? (isFa ? 'باز' : 'Open') : (isFa ? 'محدود' : 'Restricted')}</span>
                </div>
                <div className="text-[10px] font-mono text-[#64756d]" dir="ltr">
                  translate.googleapis.com ({diagnostics.ports.translatePort443.latencyMs}ms)
                </div>
              </div>

              <div className="rounded-xl border border-[#dce4db] bg-[#fbfbf9] p-3 space-y-1">
                <span className="text-[11px] font-bold text-[#64756d] block">
                  {isFa ? 'وضعیت API جمنای در سرور' : 'Server Gemini API'}
                </span>
                <div
                  className={`text-sm font-black ${
                    diagnostics.geminiApiCheck.status === 'ok'
                      ? 'text-emerald-700'
                      : diagnostics.geminiApiCheck.status === 'sanctioned_403' || diagnostics.geminiApiCheck.status === 'network_blocked'
                        ? 'text-rose-700'
                        : 'text-amber-700'
                  }`}
                >
                  {diagnostics.geminiApiCheck.status === 'ok'
                    ? isFa ? 'متصل و عملیاتی' : 'Operational'
                    : diagnostics.geminiApiCheck.status === 'sanctioned_403'
                      ? isFa ? 'محدودیت ۴۰۳ آی‌پی سرور' : '403 Geo-Sanctioned'
                      : diagnostics.geminiApiCheck.status === 'missing_key'
                        ? isFa ? 'کلید تنظیم نشده' : 'Missing Key'
                        : diagnostics.geminiApiCheck.status === 'auth_401'
                          ? isFa ? 'کلید نامعتبر' : 'Invalid Key'
                          : isFa ? 'عدم دسترسی شبکه' : 'Network Blocked'}
                </div>
                <p className="text-[10px] text-[#4c5e56] line-clamp-2">{diagnostics.geminiApiCheck.detailFa}</p>
              </div>

              <div className="rounded-xl border border-[#dce4db] bg-[#fbfbf9] p-3 space-y-1">
                <span className="text-[11px] font-bold text-[#64756d] block">
                  {isFa ? 'زیرساخت SSR و تصویر OG' : 'SSR & OG Infrastructure'}
                </span>
                <div className="text-xs font-black text-[#25332d] flex flex-wrap gap-1">
                  <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-emerald-800">SSR ✓</span>
                  <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-emerald-800">Sitemap ✓</span>
                  <span className={`rounded px-1.5 py-0.5 ${diagnostics.infrastructure.ogDefaultImageExists ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                    og-default.jpg {diagnostics.infrastructure.ogDefaultImageExists ? '✓' : '!'}
                  </span>
                </div>
                <div className="text-[10px] text-[#64756d]">
                  DB: <span className="font-mono font-bold">{diagnostics.infrastructure.dbMode}</span>
                </div>
              </div>
            </div>

            <div
              className={`rounded-xl border px-4 py-3 text-xs leading-6 ${
                diagnostics.vpsStatus === 'healthy'
                  ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
                  : 'border-amber-200 bg-amber-50/80 text-amber-950'
              }`}
            >
              <strong className="font-black">{isFa ? 'تشخیص خودکار سرور: ' : 'Server Diagnosis: '}</strong>
              {diagnostics.recommendationFa}
            </div>
          </>
        ) : (
          <div className="text-xs text-[#64756d]">
            {diagLoading ? (isFa ? 'در حال تست پورت‌های ۴۴۳ سرور...' : 'Testing VPS port 443...') : isFa ? 'اطلاعات پایش هنوز دریافت نشده است.' : 'Diagnostics unavailable.'}
          </div>
        )}
      </div>

      {/* Live Content & Metadata Health Gaps */}
      {gaps && (
        <div className="rounded-2xl border border-[#dce4db] bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#eceee9]">
            <div>
              <h4 className="text-sm font-black text-[#25332d] flex items-center gap-2">
                {totalGaps === 0 ? (
                  <CheckCircle2 className="w-4 h-4 text-[#285e3c]" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                )}
                <span>{isFa ? 'پایش واقعی نقایص متادیتا و سئو محتوا' : 'Live Metadata & Content Quality Gaps'}</span>
              </h4>
              <p className="text-xs text-[#64756d] mt-0.5">
                {isFa
                  ? 'بررسی خودکار رکوردهای فعال دیتابیس برای یافتن فیلدهای خالی مؤثر بر سئو و ریچ‌اسنیپت گوگل'
                  : 'Real-time scan of approved catalog entities for missing SEO attributes.'}
              </p>
            </div>
            <span className="rounded-full border border-[#dce4db] bg-[#f7f6f2] px-3 py-1 text-xs font-black text-[#25332d] tabular-nums">
              {totalGaps === 0
                ? isFa
                  ? 'بدون خطای متادیتا ✓'
                  : 'Zero metadata gaps ✓'
                : isFa
                ? `${totalGaps.toLocaleString('fa-IR')} مورد نیازمند تکمیل`
                : `${totalGaps} items need attention`}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            {[
              {
                label: isFa ? 'محصولات فاقد توضیحات فارسی' : 'Products missing FA description',
                count: gaps.productsMissingDescFa,
                actionTab: 'catalog' as const,
                actionLabel: isFa ? 'ویرایش در کاتالوگ' : 'Edit in Catalog',
              },
              {
                label: isFa ? 'محصولات فاقد عنوان انگلیسی (Slug سئو)' : 'Products missing English title',
                count: gaps.productsMissingTitleEn,
                actionTab: 'catalog' as const,
                actionLabel: isFa ? 'تکمیل در کاتالوگ' : 'Fix in Catalog',
              },
              {
                label: isFa ? 'محصولات فاقد ابعاد ثبت‌شده' : 'Products missing dimensions',
                count: gaps.productsMissingDimensions,
                actionTab: 'catalog' as const,
                actionLabel: isFa ? 'تکمیل ابعاد' : 'Edit Dimensions',
              },
              {
                label: isFa ? 'محصولات بدون هشتگ تخصصی' : 'Products without hashtags',
                count: gaps.productsMissingHashtags,
                actionTab: 'catalog' as const,
                actionLabel: isFa ? 'افزودن هشتگ' : 'Add Hashtags',
              },
              {
                label: isFa ? 'دسته‌بندی‌های فاقد توضیحات سئو' : 'Categories missing description',
                count: gaps.categoriesMissingDescFa,
                actionTab: 'categories' as const,
                actionLabel: isFa ? 'مدیریت دسته‌ها' : 'Edit Categories',
              },
              {
                label: isFa ? 'فروشگاه‌های فعال بدون لوگو' : 'Active stores missing logo',
                count: gaps.storesMissingLogo,
                actionTab: 'oversight' as const,
                actionLabel: isFa ? 'گزارش غرفه‌ها' : 'Store Oversight',
              },
            ].map((item) => (
              <div
                key={item.label}
                className={`rounded-xl border p-3.5 flex items-center justify-between gap-2 ${
                  item.count > 0 ? 'border-amber-200 bg-amber-50/50' : 'border-[#dce4db] bg-[#fbfbf9]'
                }`}
              >
                <div className="space-y-1">
                  <span className="font-bold text-[#25332d] block">{item.label}</span>
                  <span
                    className={`text-sm font-black tabular-nums ${
                      item.count > 0 ? 'text-amber-800' : 'text-[#285e3c]'
                    }`}
                  >
                    {item.count.toLocaleString(isFa ? 'fa-IR' : 'en-US')} {isFa ? 'مورد' : 'items'}
                  </span>
                </div>
                {item.count > 0 && (
                  <button
                    type="button"
                    onClick={() => onNavigateToTab(item.actionTab)}
                    className="rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-amber-900 hover:bg-amber-100 cursor-pointer shrink-0"
                  >
                    {item.actionLabel}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Real Entity SERP + Schema Inspector & Robots/Sitemap Verification */}
      {overview && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Real Entity SERP + Schema JSON-LD */}
          <div className="lg:col-span-7 rounded-2xl border border-[#dce4db] bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#eceee9]">
              <h4 className="text-sm font-black text-[#25332d] flex items-center gap-2">
                <Search className="w-4 h-4 text-[#304b3d]" />
                <span>{isFa ? 'پیش‌نمایش واقعی در گوگل و Schema JSON-LD' : 'Live SERP & JSON-LD Schema Inspector'}</span>
              </h4>
              <button
                type="button"
                onClick={handleOptimizeMeta}
                disabled={optimizingMeta}
                className="min-h-9 px-3 py-1.5 rounded-xl bg-[#304b3d] hover:bg-[#24392e] text-white text-[11px] font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Sparkles className={`w-3.5 h-3.5 ${optimizingMeta ? 'animate-spin' : ''}`} />
                <span>
                  {optimizingMeta
                    ? isFa ? 'در حال بهینه‌سازی...' : 'Optimizing...'
                    : isFa ? 'پیشنهاد متا و کلمات کلیدی با Gemini' : 'Optimize Meta with Gemini'}
                </span>
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'homepage', fa: 'صفحه اصلی', en: 'Home' },
                  { id: 'category', fa: `دسته‌ها (${overview.entities.categories.length})`, en: `Categories (${overview.entities.categories.length})` },
                  { id: 'store', fa: `غرفه‌ها (${overview.entities.stores.length})`, en: `Stores (${overview.entities.stores.length})` },
                  { id: 'product', fa: `محصولات (${overview.entities.products.length})`, en: `Products (${overview.entities.products.length})` },
                  { id: 'article', fa: `مجله (${overview.entities.articles.length})`, en: `Articles (${overview.entities.articles.length})` },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setEntityType(t.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer tabular-nums ${
                    entityType === t.id
                      ? 'bg-[#304b3d] text-white border-[#304b3d]'
                      : 'bg-[#f7f6f2] text-[#4c5e56] border-[#dce4db] hover:border-[#304b3d]'
                  }`}
                >
                  {isFa ? t.fa : t.en}
                </button>
              ))}
            </div>

            {entityType !== 'homepage' && (
              <select
                value={selectedEntityId}
                onChange={(e) => setSelectedEntityId(e.target.value)}
                className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 text-xs font-bold text-[#25332d]"
              >
                {entityType === 'category' &&
                  overview.entities.categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nameFa} ({c.slug}) — {c.productCount} کالا
                    </option>
                  ))}
                {entityType === 'store' &&
                  overview.entities.stores.map((s) => (
                    <option key={s.uid} value={s.uid}>
                      {s.displayName} (/dotkala/{s.slug}) — {s.productCount} کالا
                    </option>
                  ))}
                {entityType === 'product' &&
                  overview.entities.products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.titleFa} ({p.sellerName})
                    </option>
                  ))}
                {entityType === 'article' &&
                  overview.entities.articles.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.title}
                    </option>
                  ))}
              </select>
            )}

            {/* Google Search Result Card Preview */}
            <div className="rounded-xl border border-[#e3e9e1] bg-[#fbfbf9] p-4 space-y-1.5" dir="ltr">
              <div className="text-[11px] font-mono text-[#304b3d] truncate">{entityPreview.url}</div>
              <div className="text-base font-black text-[#1a0dab] leading-snug" dir={isFa ? 'rtl' : 'ltr'}>
                {entityPreview.title}
              </div>
              <p className="text-xs text-[#4d5156] leading-relaxed" dir={isFa ? 'rtl' : 'ltr'}>
                {entityPreview.description}
              </p>
            </div>

            {/* Schema JSON-LD */}
            <div className="space-y-1.5">
              <span className="text-xs font-bold text-[#4c5e56] flex items-center gap-1.5">
                <FileCode2 className="w-3.5 h-3.5 text-[#304b3d]" />
                <span>{isFa ? 'خروجی واقعی Schema JSON-LD برای این صفحه:' : 'Generated JSON-LD Schema:'}</span>
              </span>
              <pre
                dir="ltr"
                className="max-h-56 overflow-auto rounded-xl border border-[#dce4db] bg-[#f7f6f2] p-3 text-[11px] font-mono text-[#25332d]"
              >
                {JSON.stringify(entityPreview.schema, null, 2)}
              </pre>
            </div>

            {optimizedMeta && (
              <div className="rounded-xl border border-[#bdd1c3] bg-[#f2f8f4] p-4 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-black text-[#243b2f] flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-[#304b3d]" />
                    <span>{isFa ? 'خروجی بهینه‌شده Gemini برای گوگل' : 'Gemini Optimized SEO Tags'}</span>
                  </span>
                  {optimizedMeta.model && (
                    <span className="font-mono text-[10px] text-[#304b3d] bg-white px-2 py-0.5 rounded-md border border-[#dce4db]">
                      {optimizedMeta.model}
                    </span>
                  )}
                </div>
                {optimizedMeta.optimizedTitleFa && (
                  <div>
                    <span className="text-[10px] font-bold text-[#64756d] block">{isFa ? 'Title پیشنهادی (فارسی):' : 'Suggested Title (FA):'}</span>
                    <p className="font-black text-[#1a0dab] mt-0.5">{optimizedMeta.optimizedTitleFa}</p>
                  </div>
                )}
                {optimizedMeta.metaDescriptionFa && (
                  <div>
                    <span className="text-[10px] font-bold text-[#64756d] block">{isFa ? 'Meta Description (فارسی):' : 'Meta Description (FA):'}</span>
                    <p className="text-[#25332d] leading-6 mt-0.5">{optimizedMeta.metaDescriptionFa}</p>
                  </div>
                )}
                {Array.isArray(optimizedMeta.focusKeywords) && optimizedMeta.focusKeywords.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {optimizedMeta.focusKeywords.map((kw, idx) => (
                      <span key={idx} className="rounded-lg bg-white border border-[#dce4db] px-2 py-0.5 text-[11px] font-bold text-[#304b3d]">
                        #{kw}
                      </span>
                    ))}
                  </div>
                )}
                {Array.isArray(optimizedMeta.improvementNotesFa) && optimizedMeta.improvementNotesFa.length > 0 && (
                  <ul className="list-disc list-inside text-[11px] text-[#4c5e56] space-y-0.5 pt-1">
                    {optimizedMeta.improvementNotesFa.map((note, idx) => (
                      <li key={idx}>{note}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {/* Save SEO Override Form (Persisted to DB & Applied to SSR + Client Meta) */}
            <form onSubmit={handleSaveSeoOverride} className="rounded-xl border border-[#dce4db] bg-[#f7f6f2] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h5 className="text-xs font-black text-[#25332d] flex items-center gap-1.5">
                  <Save className="w-3.5 h-3.5 text-[#304b3d]" />
                  <span>{isFa ? 'ذخیره و اعمال متاتگ سفارشی روی سایت و خروجی ربات‌ها' : 'Save Custom SEO Override'}</span>
                </h5>
                <span className="font-mono text-[10px] rounded-md bg-white px-2 py-0.5 border border-[#dce4db] text-[#304b3d]" dir="ltr">
                  {mappedOverrideTarget.entityType}:{mappedOverrideTarget.entityKey}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <label className="space-y-1 block">
                  <span className="text-[11px] font-bold text-[#4c5e56] flex justify-between">
                    <span>{isFa ? 'Title سئو (فارسی)' : 'SEO Title (FA)'}</span>
                    <span className="font-mono text-[10px]">{overrideTitleFa.length}/60</span>
                  </span>
                  <input
                    type="text"
                    maxLength={160}
                    value={overrideTitleFa}
                    onChange={(e) => setOverrideTitleFa(sanitizeTypedInput(e.target.value, 160))}
                    placeholder={entityPreview.title}
                    className="w-full min-h-9 rounded-lg border border-[#dce4db] bg-white px-2.5 text-xs text-[#25332d]"
                  />
                </label>

                <label className="space-y-1 block">
                  <span className="text-[11px] font-bold text-[#4c5e56]">
                    {isFa ? 'تصویر اشتراک‌گذاری اختصاصی (og:image URL)' : 'Custom og:image URL'}
                  </span>
                  <input
                    type="text"
                    dir="ltr"
                    maxLength={INPUT_LIMITS.url}
                    value={overrideOgImage}
                    onChange={(e) => setOverrideOgImage(sanitizeTypedInput(e.target.value, INPUT_LIMITS.url))}
                    placeholder="https://dotvisionx.com/og-default.jpg"
                    className="w-full min-h-9 rounded-lg border border-[#dce4db] bg-white px-2.5 text-xs text-[#25332d] font-mono"
                  />
                </label>

                <label className="space-y-1 block sm:col-span-2">
                  <span className="text-[11px] font-bold text-[#4c5e56] flex justify-between">
                    <span>{isFa ? 'توضیحات متا (Meta Description فارسی)' : 'Meta Description (FA)'}</span>
                    <span className="font-mono text-[10px]">{overrideDescFa.length}/155</span>
                  </span>
                  <textarea
                    rows={2}
                    maxLength={400}
                    value={overrideDescFa}
                    onChange={(e) => setOverrideDescFa(sanitizeTypedInput(e.target.value, 400, { multiline: true }))}
                    placeholder={entityPreview.description}
                    className="w-full rounded-lg border border-[#dce4db] bg-white p-2 text-xs text-[#25332d]"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <label className="inline-flex items-center gap-2 text-xs font-bold text-[#4c5e56] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={overrideNoIndex}
                    onChange={(e) => setOverrideNoIndex(e.target.checked)}
                    className="rounded border-[#dce4db]"
                  />
                  <span>{isFa ? 'عدم ایندکس در گوگل (noindex)' : 'Mark noindex'}</span>
                </label>

                <button
                  type="submit"
                  disabled={overrideSaving}
                  className="min-h-9 px-4 py-1.5 rounded-xl bg-[#304b3d] hover:bg-[#24392e] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{overrideSaving ? (isFa ? 'در حال ذخیره...' : 'Saving...') : isFa ? 'ذخیره و اعمال روی سایت' : 'Save & Apply Override'}</span>
                </button>
              </div>
            </form>

            {/* Saved SEO Overrides List */}
            {savedOverrides.length > 0 && (
              <div className="rounded-xl border border-[#dce4db] bg-white p-3.5 space-y-2 text-xs">
                <span className="font-black text-[#25332d] block">
                  {isFa ? `تنظیمات سئو ذخیره‌شده (${savedOverrides.length} مورد)` : `Saved SEO Overrides (${savedOverrides.length})`}
                </span>
                <div className="max-h-36 overflow-y-auto space-y-1.5">
                  {savedOverrides.map((ov) => (
                    <div
                      key={ov.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-[#eceee9] bg-[#fbfbf9] px-2.5 py-1.5"
                    >
                      <div className="min-w-0">
                        <div className="font-mono text-[10px] text-[#304b3d] font-bold" dir="ltr">
                          {ov.entityType}:{ov.entityKey}
                          {ov.noIndex ? ' [noindex]' : ''}
                        </div>
                        <div className="truncate text-[11px] font-bold text-[#25332d]">
                          {ov.titleFa || ov.descriptionFa || '—'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteSeoOverride(ov.id)}
                        className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer shrink-0"
                        title={isFa ? 'حذف تنظیم سئو' : 'Delete override'}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right: Live Sitemap Sample, Robots.txt & SEO Article Publisher */}
          <div className="lg:col-span-5 space-y-5">
            <div className="rounded-2xl border border-[#dce4db] bg-white p-5 space-y-3">
              <h4 className="text-sm font-black text-[#25332d] flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#304b3d]" />
                <span>{isFa ? 'وضعیت خروجی Robots.txt و نمونه URLهای Sitemap' : 'Live robots.txt & Sitemap URLs'}</span>
              </h4>

              <pre
                dir="ltr"
                className="rounded-xl border border-[#dce4db] bg-[#f7f6f2] p-3 text-[11px] font-mono text-[#25332d] overflow-x-auto"
              >
                {overview.robotsText}
              </pre>

              <div className="space-y-1.5">
                <span className="text-[11px] font-bold text-[#4c5e56] block">
                  {isFa ? 'نمونه URLهای تاییدشده در Sitemap زنده:' : 'Verified live Sitemap URLs:'}
                </span>
                <div className="max-h-40 overflow-y-auto space-y-1" dir="ltr">
                  {overview.sitemapSummary.sampleUrls.map((u) => (
                    <div
                      key={u.loc}
                      className="flex items-center justify-between gap-2 rounded-lg border border-[#eceee9] bg-[#fbfbf9] px-2.5 py-1.5 text-[11px] font-mono"
                    >
                      <span className="truncate text-[#25332d]">{u.loc}</span>
                      <span className="text-[#304b3d] font-bold shrink-0">p:{u.priority}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Publish Real SEO Magazine Article */}
            <form onSubmit={handleCreateSeoArticle} className="rounded-2xl border border-[#dce4db] bg-white p-5 space-y-3">
              <h4 className="text-sm font-black text-[#25332d] flex items-center gap-2">
                <Tag className="w-4 h-4 text-[#304b3d]" />
                <span>{isFa ? 'انتشار مقاله تخصصی مجله دکوراسیون (ثبت واقعی در RSS و Sitemap)' : 'Publish Indexed SEO Article'}</span>
              </h4>
              <input
                type="text"
                required
                maxLength={200}
                value={articleTopic}
                onChange={(e) => setArticleTopic(sanitizeTypedInput(e.target.value, 200))}
                placeholder={isFa ? 'مثال: راهنمای ست کردن فرش دستباف تبریز با دکوراسیون مدرن' : 'e.g. Guide to choosing Tabriz handmade rugs'}
                className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 text-xs text-[#25332d]"
              />
              <div className="flex items-center gap-2">
                <select
                  value={articleCategory}
                  onChange={(e) => setArticleCategory(e.target.value)}
                  className="flex-1 min-h-10 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 text-xs font-bold text-[#25332d]"
                >
                  {categories.map((cat) => (
                    <option key={cat.slug} value={cat.slug}>
                      {isFa ? cat.nameFa : cat.nameEn}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  disabled={articleGenerating || !articleTopic.trim()}
                  className="min-h-10 px-4 rounded-xl bg-[#304b3d] hover:bg-[#24392e] text-white text-xs font-bold disabled:opacity-50 cursor-pointer shrink-0"
                >
                  {articleGenerating ? (isFa ? 'در حال تولید...' : 'Generating...') : isFa ? 'تولید و انتشار' : 'Generate & Publish'}
                </button>
              </div>
            </form>

            {/* SSR Bot Crawler Live Inspector */}
            <div className="rounded-2xl border border-[#dce4db] bg-white p-5 space-y-3">
              <h4 className="text-sm font-black text-[#25332d] flex items-center gap-2">
                <Eye className="w-4 h-4 text-[#304b3d]" />
                <span>{isFa ? 'تست خروجی خزنده گوگل / تلگرام (SSR HTML Preview)' : 'SSR Crawler & Telegram Bot Preview'}</span>
              </h4>
              <div className="flex items-center gap-2" dir="ltr">
                <input
                  type="text"
                  maxLength={200}
                  value={ssrPathInput}
                  onChange={(e) => setSsrPathInput(sanitizeTypedInput(e.target.value, 200))}
                  placeholder="/product/... or /blog/..."
                  className="flex-1 min-h-9 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 text-xs font-mono text-[#25332d]"
                />
                <button
                  type="button"
                  onClick={() => runSsrCrawlerPreview()}
                  disabled={ssrPreviewLoading}
                  className="min-h-9 px-3.5 rounded-xl bg-[#304b3d] text-white text-xs font-bold cursor-pointer disabled:opacity-60 shrink-0"
                >
                  {ssrPreviewLoading ? '...' : isFa ? 'بررسی خروجی ربات' : 'Inspect SSR'}
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5 text-[10px]" dir="ltr">
                {['/', '/dotkala', '/terms', '/product/nonexistent-test-404'].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => runSsrCrawlerPreview(preset)}
                    className="rounded-md border border-[#dce4db] bg-[#f7f6f2] px-2 py-0.5 font-mono text-[#4c5e56] hover:border-[#304b3d] cursor-pointer"
                  >
                    {preset}
                  </button>
                ))}
              </div>

              {ssrPreviewData && (
                <div className="rounded-xl border border-[#e3e9e1] bg-[#fbfbf9] p-3 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2" dir="ltr">
                    <span
                      className={`rounded-md px-2 py-0.5 font-mono text-[10px] font-black ${
                        ssrPreviewData.statusCode === 404 ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      HTTP {ssrPreviewData.statusCode}
                    </span>
                    <span className="font-mono text-[10px] text-[#4c5e56]">
                      {ssrPreviewData.noIndex ? 'noindex, nofollow' : 'index, follow'}
                    </span>
                  </div>
                  <div className="font-black text-[#1a0dab] text-xs">{ssrPreviewData.title}</div>
                  <p className="text-[11px] text-[#4d5156] line-clamp-2">{ssrPreviewData.description}</p>
                  <div className="text-[10px] font-mono text-[#304b3d] truncate" dir="ltr">
                    canonical: {ssrPreviewData.canonicalUrl}
                  </div>
                  <div className="text-[10px] font-mono text-[#64756d] truncate" dir="ltr">
                    og:image: {ssrPreviewData.ogImage}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Admin-System / Offline-VPS Mode (No VPS Port 443 Dependency) */}
      <div className="rounded-2xl border border-[#dce4db] bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#eceee9]">
          <div>
            <h4 className="text-sm font-black text-[#25332d] flex items-center gap-2">
              <Terminal className="w-4 h-4 text-[#304b3d]" />
              <span>{isFa ? 'حالت سیستم ادمین (تولید مقاله و متای سئو بدون وابستگی به پورت VPS)' : 'Admin-System Mode (VPS-Port-Independent SEO & Magazine Engine)'}</span>
            </h4>
            <p className="text-xs text-[#64756d] mt-0.5">
              {isFa
                ? 'در صورت فیلتر یا تحریم پورت ۴۴۳ روی VPS، اطلاعات کاتالوگ سایت را در قالب پرامپت دقیق بگیرید، با سیستم شخصی یا مرورگر خودتان اجرا کنید و خروجی JSON را مستقیماً در دیتابیس سرور ثبت نمایید.'
                : 'Generate catalog-aware prompts from VPS DB, run in your local admin browser or external tool, and import clean JSON straight back into VPS.'}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {(['article', 'meta'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setOfflineModeType(m)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                  offlineModeType === m
                    ? 'bg-[#304b3d] text-white border-[#304b3d]'
                    : 'bg-[#f7f6f2] text-[#4c5e56] border-[#dce4db]'
                }`}
              >
                {m === 'article' ? (isFa ? 'مقاله مجله' : 'Magazine Article') : isFa ? 'متاتگ صفحه' : 'Page Meta Override'}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5 text-xs">
          <input
            type="text"
            maxLength={200}
            value={offlineTopic}
            onChange={(e) => setOfflineTopic(sanitizeTypedInput(e.target.value, 200))}
            placeholder={
              offlineModeType === 'article'
                ? isFa ? 'موضوع مقاله (مثلاً راهنمای فرش مدرن پذیرایی)' : 'Article topic'
                : isFa ? 'توضیح کوتاه صفحه هدف' : 'Target page note'
            }
            className="md:col-span-2 min-h-10 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 text-xs text-[#25332d]"
          />
          <input
            type="text"
            maxLength={INPUT_LIMITS.shortLabel}
            value={offlineCategory}
            onChange={(e) => setOfflineCategory(sanitizeTypedInput(e.target.value, INPUT_LIMITS.shortLabel))}
            placeholder={isFa ? 'دسته‌بندی (مثلاً فرش)' : 'Category'}
            className="min-h-10 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 text-xs text-[#25332d]"
          />
          <button
            type="button"
            onClick={handleFetchPromptContext}
            disabled={promptLoading}
            className="min-h-10 px-4 rounded-xl bg-[#304b3d] hover:bg-[#24392e] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
          >
            {promptLoading ? (isFa ? 'در حال آماده‌سازی...' : 'Loading...') : isFa ? 'دریافت پرامپت کاتالوگ از سرور' : 'Build Catalog Prompt'}
          </button>
        </div>

        {promptContext && (
          <div className="rounded-xl border border-[#dce4db] bg-[#f7f6f2] p-4 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-[#25332d]">
                {isFa
                  ? `کاتالوگ خوانده‌شده از سرور: ${promptContext.stores.length} غرفه · ${promptContext.categories.length} دسته · ${promptContext.products.length} محصول`
                  : `Live DB context: ${promptContext.stores.length} stores · ${promptContext.categories.length} categories · ${promptContext.products.length} products`}
              </span>
              <button
                type="button"
                onClick={handleCopyPromptBundle}
                className="min-h-9 px-3 rounded-lg border border-[#304b3d] bg-white text-[#304b3d] font-bold flex items-center gap-1.5 cursor-pointer"
              >
                {copiedPrompt ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedPrompt ? (isFa ? 'پرامپت و اسکیما کپی شد!' : 'Copied!') : isFa ? 'کپی پرامپت کامل + اسکیما' : 'Copy Prompt + Schema'}</span>
              </button>
            </div>
            <pre className="max-h-40 overflow-auto rounded-lg border border-[#dce4db] bg-white p-3 text-[11px] leading-relaxed whitespace-pre-wrap text-[#25332d]">
              {`${promptContext.prompt}\n\n${JSON.stringify(promptContext.jsonSchemaExample, null, 2)}`}
            </pre>
          </div>
        )}

        {/* Option A: Direct Execution from Admin's Own Browser (Key stored only in sessionStorage, never sent to VPS) */}
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-3 text-xs">
          <div className="flex items-center gap-2 font-black text-[#243b2f]">
            <KeyRound className="w-4 h-4 text-[#304b3d]" />
            <span>{isFa ? 'اجرای مستقیم از مرورگر سیستم ادمین (کلید فقط در sessionStorage مرورگر شما می‌ماند و به VPS ارسال نمی‌شود)' : 'Run Directly from Admin Browser (Session-Only Key)'}</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-12 gap-2">
            <input
              type="password"
              dir="ltr"
              value={browserGeminiKey}
              onChange={(e) => {
                setBrowserGeminiKey(e.target.value);
                if (typeof window !== 'undefined') {
                  window.sessionStorage.setItem(SESSION_ADMIN_GEMINI_KEY, e.target.value);
                }
              }}
              placeholder="AIza... (Session-only Gemini API Key on Admin PC)"
              className="md:col-span-6 min-h-10 rounded-xl border border-[#dce4db] bg-white px-3 text-xs font-mono text-[#25332d]"
            />
            <select
              dir="ltr"
              value={browserModel}
              onChange={(e) => setBrowserModel(e.target.value)}
              className="md:col-span-3 min-h-10 rounded-xl border border-[#dce4db] bg-white px-3 text-xs font-mono text-[#25332d]"
            >
              <option value="gemini-2.5-flash">gemini-2.5-flash</option>
              <option value="gemini-2.5-pro">gemini-2.5-pro</option>
              <option value="gemini-2.0-flash">gemini-2.0-flash</option>
            </select>
            <button
              type="button"
              onClick={handleRunOnAdminBrowser}
              disabled={browserRunning}
              className="md:col-span-3 min-h-10 px-4 rounded-xl bg-[#243b2f] hover:bg-[#192b21] text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <Sparkles className={`w-3.5 h-3.5 ${browserRunning ? 'animate-spin' : ''}`} />
              <span>{browserRunning ? (isFa ? 'در حال اجرا...' : 'Running...') : isFa ? 'اجرا با اینترنت ادمین' : 'Run from Admin Browser'}</span>
            </button>
          </div>
        </div>

        {/* Option B: Paste & Publish JSON Straight to VPS DB */}
        <div className="space-y-2 text-xs">
          <label className="font-bold text-[#25332d] block">
            {isFa ? 'ثبت مستقیم خروجی JSON (مقاله مجله یا متاتگ سئو) در دیتابیس سایت:' : 'Import & Publish JSON to VPS Database:'}
          </label>
          <textarea
            dir="ltr"
            rows={5}
            maxLength={60000}
            value={importJsonText}
            onChange={(e) => setImportJsonText(e.target.value.slice(0, 60000))}
            placeholder='{"kind":"article","titleFa":"...","slug":"...","contentFa":"..."}'
            className="w-full rounded-xl border border-[#dce4db] bg-[#f7f6f2] p-3 text-xs font-mono text-[#25332d]"
          />
          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleImportJsonToVps}
              disabled={importingJson || !importJsonText.trim()}
              className="min-h-10 px-5 rounded-xl bg-[#304b3d] hover:bg-[#24392e] text-white font-bold flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Upload className="w-4 h-4" />
              <span>{importingJson ? (isFa ? 'در حال ثبت...' : 'Importing...') : isFa ? 'ثبت مستقیم در دیتابیس سایت' : 'Publish JSON to Server'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Live Audit Report Results */}
      {auditReport && (
        <div className="rounded-2xl border border-[#dce4db] bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#eceee9]">
            <div>
              <h4 className="text-sm font-black text-[#25332d]">
                {isFa ? 'گزارش تحلیل تخصصی سئو (مبتنی بر داده‌های سرور)' : 'Server-Backed Technical SEO Audit Report'}
              </h4>
              {auditReport.summaryFa && <p className="text-xs text-[#4c5e56] mt-1 leading-6">{auditReport.summaryFa}</p>}
            </div>
            {typeof auditReport.healthScore === 'number' && (
              <div className="rounded-2xl border border-[#bdd1c3] bg-[#edf5ef] px-4 py-2 text-center tabular-nums">
                <span className="text-[10px] font-bold text-[#285e3c] block">{isFa ? 'امتیاز سلامت سئو' : 'SEO Score'}</span>
                <span className="text-xl font-black text-[#285e3c]">
                  {auditReport.healthScore.toLocaleString(isFa ? 'fa-IR' : 'en-US')} / {isFa ? '۱۰۰' : '100'}
                </span>
              </div>
            )}
          </div>

          {Array.isArray(auditReport.technicalChecklist) && auditReport.technicalChecklist.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {auditReport.technicalChecklist.map((item, idx) => (
                <div key={idx} className="rounded-xl border border-[#dce4db] bg-[#fbfbf9] p-3 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2 font-black text-[#25332d]">
                    <span>{item.title}</span>
                    <span className="text-[10px] rounded-md bg-[#eef3ec] px-2 py-0.5 text-[#304b3d]">
                      {item.status}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#64756d] leading-5">{item.detail}</p>
                </div>
              ))}
            </div>
          )}

          {Array.isArray(auditReport.keywordStrategy) && auditReport.keywordStrategy.length > 0 && (
            <div className="space-y-2">
              <h5 className="text-xs font-black text-[#25332d]">{isFa ? 'کلمات کلیدی پیشنهادی برای صفحات فعلی' : 'Target Keyword Strategy'}</h5>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {auditReport.keywordStrategy.map((kw, idx) => (
                  <div key={idx} className="rounded-xl border border-[#dce4db] bg-[#f7f6f2] p-3 text-[11px] space-y-1">
                    <div className="font-black text-[#25332d]">{kw.keyword}</div>
                    <div className="text-[#64756d]">
                      {kw.intent} · <span className="font-bold text-[#304b3d]">{kw.volumeEstimate}</span>
                    </div>
                    <div className="font-mono text-[10px] text-[#4c5e56]" dir="ltr">
                      {kw.targetPage}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {Array.isArray(auditReport.next24hActionPlan) && auditReport.next24hActionPlan.length > 0 && (
            <div className="rounded-xl border border-[#dce4db] bg-[#f7f6f2] p-3.5 space-y-1.5 text-xs">
              <span className="font-black text-[#25332d] block">{isFa ? 'اقدامات اولویت‌دار بعدی:' : 'Priority Next Actions:'}</span>
              <ul className="list-disc list-inside space-y-1 text-[#4c5e56]">
                {auditReport.next24hActionPlan.map((step, idx) => (
                  <li key={idx}>{step}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
