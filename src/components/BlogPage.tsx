import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Search,
  Sparkles,
  User,
} from 'lucide-react';
import { Language } from '../types';
import { MagazineArticle } from '../types/database';
import { useCatalog, useEngagement } from '../contexts/AuthContext';
import { resolveSiteBrandLogo } from '../utils/siteCms';
import SEO from './SEO';
import NotFoundPage from './NotFoundPage';
import TopHeaderTools from './TopHeaderTools';
import SiteFooter from './common/SiteFooter';
import { getScrollHeaderClass, useScrollHeaderVisible } from '../utils/useScrollHeaderVisible';

interface BlogPageProps {
  language: Language;
  articleSlug?: string | null;
  onNavigate: (path: string) => void;
  onOpenCart?: () => void;
}

const BLOG_CATEGORIES = ['همه', 'راهنمای چیدمان', 'خرید هوشمند فرش', 'معماری مدرن', 'تکنولوژی و AR'];

function ArticleCover({
  src,
  alt,
  className = 'h-48',
}: {
  src?: string;
  alt: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className={`flex w-full items-center justify-center bg-[#e9eee7] text-[#6d8475] ${className}`}
      >
        <BookOpen size={30} strokeWidth={1.3} />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`w-full object-cover ${className}`}
    />
  );
}

function renderFormattedContent(content: string) {
  const blocks = content.split(/\n{2,}/).filter((b) => b.trim());
  return blocks.map((block, index) => {
    const trimmed = block.trim();
    if (trimmed.startsWith('### ')) {
      return (
        <h2 key={index} className="pt-3 text-base sm:text-lg font-black text-[#1f2d27]">
          {trimmed.replace(/^###\s+/, '')}
        </h2>
      );
    }
    const lines = trimmed.split('\n');
    if (lines.length > 1 && lines[0].startsWith('### ')) {
      return (
        <div key={index} className="pt-3 space-y-2">
          <h2 className="text-base sm:text-lg font-black text-[#1f2d27]">
            {lines[0].replace(/^###\s+/, '')}
          </h2>
          <p className="text-sm leading-8 text-[#3e4e46] whitespace-pre-line">
            {lines.slice(1).join('\n')}
          </p>
        </div>
      );
    }
    return (
      <p key={index} className="text-sm leading-8 text-[#3e4e46] whitespace-pre-line">
        {trimmed}
      </p>
    );
  });
}

export default function BlogPage({ language, articleSlug, onNavigate, onOpenCart }: BlogPageProps) {
  const isFa = language === 'fa';
  const isHeaderVisible = useScrollHeaderVisible(articleSlug);
  const { magazineArticles } = useEngagement();
  const { siteSettings } = useCatalog();
  const brandLogoSrc = resolveSiteBrandLogo(siteSettings);
  const brandName = isFa ? siteSettings.brandNameFa : siteSettings.brandNameEn;

  const [categoryFilter, setCategoryFilter] = useState<string>('همه');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [page, setPage] = useState<number>(1);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [totalArticles, setTotalArticles] = useState<number>(magazineArticles.length);
  const [serverArticles, setServerArticles] = useState<MagazineArticle[]>([]);
  const [allFetchedArticles, setAllFetchedArticles] = useState<MagazineArticle[] | null>(null);
  const [loadingList, setLoadingList] = useState<boolean>(false);
  const [loadingDetail, setLoadingDetail] = useState<boolean>(Boolean(articleSlug));

  // Fetch paginated list on /blog
  useEffect(() => {
    if (articleSlug) return;
    let active = true;
    setLoadingList(true);
    const params = new URLSearchParams({
      page: String(page),
      limit: '6',
      category: categoryFilter,
      search: searchQuery,
    });
    fetch(`/api/articles?${params.toString()}`)
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        if (data && data.status === 'success' && Array.isArray(data.articles)) {
          setServerArticles(data.articles);
          setTotalPages(data.totalPages || 1);
          setTotalArticles(data.total || data.articles.length);
        }
      })
      .catch(() => {
        // Fallback smoothly to context magazineArticles
      })
      .finally(() => {
        if (active) setLoadingList(false);
      });
    return () => {
      active = false;
    };
  }, [articleSlug, page, categoryFilter, searchQuery, magazineArticles.length]);

  // Ensure direct navigation to /blog/:slug has fresh server article data
  useEffect(() => {
    if (!articleSlug) {
      setLoadingDetail(false);
      return;
    }
    let active = true;
    setLoadingDetail(true);
    fetch('/api/articles?all=true')
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        if (data && Array.isArray(data.articles)) {
          setAllFetchedArticles(data.articles);
        }
      })
      .catch(() => {
        // Use magazineArticles from context
      })
      .finally(() => {
        if (active) setLoadingDetail(false);
      });
    return () => {
      active = false;
    };
  }, [articleSlug]);

  const combinedArticles = useMemo(() => {
    const map = new Map<string, MagazineArticle>();
    for (const item of magazineArticles) {
      map.set(item.id, item);
    }
    for (const item of allFetchedArticles || []) {
      map.set(item.id, item);
    }
    return Array.from(map.values());
  }, [magazineArticles, allFetchedArticles]);

  const displayedList = useMemo(() => {
    if (serverArticles.length > 0 || searchQuery || categoryFilter !== 'همه') {
      return serverArticles;
    }
    return combinedArticles;
  }, [serverArticles, combinedArticles, searchQuery, categoryFilter]);

  const activeArticle = useMemo(() => {
    if (!articleSlug) return null;
    const normalized = decodeURIComponent(articleSlug).trim().toLowerCase();
    return (
      combinedArticles.find(
        (art) =>
          (art.slug && art.slug.toLowerCase() === normalized) ||
          art.id.toLowerCase() === normalized
      ) || null
    );
  }, [articleSlug, combinedArticles]);

  const relatedArticles = useMemo(() => {
    if (!activeArticle) return [];
    return combinedArticles
      .filter((a) => a.id !== activeArticle.id)
      .slice(0, 3);
  }, [combinedArticles, activeArticle]);

  const handleLinkClick = (path: string, e: React.MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(path);
  };

  // Article Detail View (/blog/:slug)
  if (articleSlug) {
    if (loadingDetail && !activeArticle) {
      return (
        <main dir={isFa ? 'rtl' : 'ltr'} className="flex min-h-screen items-center justify-center bg-[#f7f6f2] p-8 text-[#25332d]">
          <div className="flex items-center gap-3 text-sm text-[#64756d]">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#304b3d] border-t-transparent" />
            <span>{isFa ? 'در حال بارگذاری مقاله...' : 'Loading article...'}</span>
          </div>
        </main>
      );
    }

    if (!activeArticle) {
      return <NotFoundPage language={language} reason="article" onNavigate={onNavigate} />;
    }

    const artSlug = activeArticle.slug || activeArticle.id;
    const artTitle = isFa ? activeArticle.titleFa : activeArticle.titleEn || activeArticle.titleFa;
    const artSummary = isFa
      ? activeArticle.summaryFa
      : activeArticle.summaryEn || activeArticle.summaryFa;
    const artContent = isFa
      ? activeArticle.contentFa
      : activeArticle.contentEn || activeArticle.contentFa;

    return (
      <div dir={isFa ? 'rtl' : 'ltr'} className="min-h-screen flex flex-col bg-[#f7f6f2] text-[#25332d]">
        <SEO
          title={`${artTitle} | ${isFa ? 'مجله تخصصی dotVisionX' : 'dotVisionX Magazine'}`}
          description={artSummary}
          keywords={activeArticle.targetKeywords}
          image={activeArticle.coverImage}
          type="article"
          language={language}
          url={typeof window !== 'undefined' ? window.location.href : undefined}
          article={{
            title: artTitle,
            description: artSummary,
            image: activeArticle.coverImage,
            author: activeArticle.author,
            publishedAt: activeArticle.publishedAt,
            keywords: activeArticle.targetKeywords,
            slug: artSlug,
            category: isFa ? activeArticle.categoryFa : activeArticle.categoryEn || activeArticle.categoryFa,
          }}
          breadcrumbs={[
            { name: isFa ? 'صفحه اصلی' : 'Home', url: '/' },
            { name: isFa ? 'مجله تخصصی dotVisionX' : 'dotVisionX Magazine', url: '/blog' },
            { name: artTitle, url: `/blog/${encodeURIComponent(artSlug)}` },
          ]}
        />

        <header className={`sticky top-0 z-20 border-b border-[#e6e9e2] bg-[#f7f6f2]/95 backdrop-blur-md ${getScrollHeaderClass(isHeaderVisible)}`}>
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3.5 sm:px-8">
            <a
              href="/blog"
              onClick={(e) => handleLinkClick('/blog', e)}
              className="inline-flex min-h-10 items-center gap-1.5 text-xs font-bold text-[#304b3d] hover:underline shrink-0"
            >
              <ArrowRight size={16} />
              <span>{isFa ? 'مجله' : 'Magazine'}</span>
            </a>

            <div className="flex items-center gap-2 shrink-0">
              <TopHeaderTools language={language} onOpenCart={onOpenCart} />
              <a
                href="/dotkala"
                onClick={(e) => handleLinkClick('/dotkala', e)}
                className="hidden sm:inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[#304b3d] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#243b2f]"
              >
                <span>{isFa ? 'دات‌کالا' : 'Dotkala'}</span>
                <ArrowLeft size={15} />
              </a>
            </div>
          </div>
        </header>

        <article className="mx-auto w-full flex-1 max-w-4xl px-5 pt-8 pb-12 sm:px-8 sm:pt-12 space-y-8">
          <header className="space-y-4">
            <p className="text-xs font-bold text-[#8a6f42] flex flex-wrap items-center gap-2 tabular-nums">
              <span>{activeArticle.categoryFa}</span>
              <span className="text-[#c0cbc2]">·</span>
              <span className="text-[#5d6e65] font-medium">{activeArticle.readTimeFa || '۵ دقیقه مطالعه'}</span>
              <span className="text-[#c0cbc2]">·</span>
              <span className="text-[#5d6e65] font-medium">{activeArticle.publishedAt}</span>
              {activeArticle.isAiGenerated && (
                <>
                  <span className="text-[#c0cbc2]">·</span>
                  <span className="inline-flex items-center gap-1 text-[#304b3d]">
                    <Sparkles size={13} />
                    <span>{isFa ? 'تحلیل هوشمند dotVisionX' : 'AI Editorial'}</span>
                  </span>
                </>
              )}
            </p>

            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black leading-[1.45] text-[#1f2d27]">
              {artTitle}
            </h1>

            <p className="text-sm sm:text-base leading-8 text-[#52635a]">{artSummary}</p>

            <div className="flex items-center gap-2 text-xs text-[#64756d] pt-1">
              <User size={14} className="text-[#304b3d]" />
              <span>{activeArticle.author || 'تیم تحریریه dotVisionX'}</span>
            </div>
          </header>

          <div className="overflow-hidden rounded-[24px] border border-[#dce4db] bg-white">
            <ArticleCover src={activeArticle.coverImage} alt={artTitle} className="h-64 sm:h-96" />
          </div>

          <div className="rounded-[24px] border border-[#dce4db] bg-white p-6 sm:p-10 space-y-5">
            {renderFormattedContent(artContent)}

            {activeArticle.targetKeywords && activeArticle.targetKeywords.length > 0 && (
              <div className="mt-8 border-t border-[#eceee9] pt-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#5d6e65]">
                <span className="font-bold text-[#25332d]">
                  {isFa ? 'کلیدواژه‌های مرتبط:' : 'Keywords:'}
                </span>
                {activeArticle.targetKeywords.map((kw, idx) => (
                  <span key={idx} className="text-[#304b3d]">
                    #{kw}
                  </span>
                ))}
              </div>
            )}
          </div>

          {relatedArticles.length > 0 && (
            <section className="pt-4 space-y-4">
              <h2 className="text-lg font-black text-[#1f2d27]">
                {isFa ? 'مقالات مرتبط در مجله dotVisionX' : 'Related Guides'}
              </h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                {relatedArticles.map((rel) => {
                  const slug = rel.slug || rel.id;
                  const path = `/blog/${encodeURIComponent(slug)}`;
                  return (
                    <a
                      key={rel.id}
                      href={path}
                      onClick={(e) => handleLinkClick(path, e)}
                      className="group overflow-hidden rounded-2xl border border-[#dce4db] bg-white transition hover:border-[#304b3d]"
                    >
                      <ArticleCover src={rel.coverImage} alt={rel.titleFa} className="h-36" />
                      <div className="p-4 space-y-1.5">
                        <p className="text-[11px] font-bold text-[#8a6f42]">{rel.categoryFa}</p>
                        <h3 className="text-xs font-black leading-6 text-[#25332d] group-hover:text-[#304b3d] line-clamp-2">
                          {rel.titleFa}
                        </h3>
                      </div>
                    </a>
                  );
                })}
              </div>
            </section>
          )}
        </article>
        <SiteFooter language={language} onNavigate={onNavigate} />
      </div>
    );
  }

  // Blog Index View (/blog)
  return (
    <div dir={isFa ? 'rtl' : 'ltr'} className="min-h-screen flex flex-col bg-[#f7f6f2] text-[#25332d]">
      <SEO
        title={isFa ? 'مجله تخصصی دکوراسیون و راهنمای خرید AR | dotVisionX' : 'dotVisionX Interior Design Magazine & AR Guides'}
        description={
          isFa
            ? 'مقالات تخصصی انتخاب فرش، کاغذدیواری، کف‌پوش و نحوه استفاده از شبیه‌ساز سه‌بعدی و واقعیت افزوده dotVisionX پیش از خرید.'
            : 'Read curated articles on choosing rugs, wall panels, parquet, and visualizing interior decor in 3D & AR.'
        }
        keywords={
          isFa
            ? ['مجله دکوراسیون dotVisionX', 'راهنمای خرید فرش', 'واقعیت افزوده دکوراسیون']
            : ['interior decor blog', 'rug buying guide', 'AR interior design']
        }
        language={language}
        url={typeof window !== 'undefined' ? window.location.href : undefined}
        breadcrumbs={[
          { name: isFa ? 'صفحه اصلی' : 'Home', url: '/' },
          { name: isFa ? 'مجله تخصصی dotVisionX' : 'dotVisionX Magazine', url: '/blog' },
        ]}
      />

      <header className={`sticky top-0 z-20 border-b border-[#e6e9e2] bg-[#f7f6f2]/95 backdrop-blur-md ${getScrollHeaderClass(isHeaderVisible)}`}>
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <a
            href="/"
            onClick={(e) => handleLinkClick('/', e)}
            className="flex shrink-0 items-center gap-2.5 text-sm font-black"
          >
            <img
              src={brandLogoSrc}
              alt={`لوگوی ${brandName}`}
              referrerPolicy="no-referrer"
              className="h-10 w-10 rounded-full object-cover border border-[#dce4db] shrink-0"
            />
            <span>
              {brandName}
            </span>
          </a>

          <nav className="hidden lg:flex items-center gap-6 text-xs font-bold text-[#617068]">
            <a href="/dotkala" onClick={(e) => handleLinkClick('/dotkala', e)} className="hover:text-[#25332d]">
              {isFa ? 'دات‌کالا' : 'Dotkala'}
            </a>
            <a href="/contact" onClick={(e) => handleLinkClick('/contact', e)} className="hover:text-[#25332d]">
              {isFa ? 'تماس' : 'Contact'}
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <TopHeaderTools language={language} onOpenCart={onOpenCart} />
            <a
              href="/dotkala"
              onClick={(e) => handleLinkClick('/dotkala', e)}
              className="hidden sm:inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[#304b3d] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#243b2f]"
            >
              <span>{isFa ? 'دات‌کالا' : 'Dotkala'}</span>
              <ArrowLeft size={15} />
            </a>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full flex-1 max-w-6xl px-5 pt-10 pb-12 sm:px-8 sm:pt-14 space-y-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end justify-between">
          <div className="space-y-2 max-w-2xl">
            <p className="text-xs font-bold text-[#8a6f42] flex items-center gap-1.5">
              <BookOpen size={15} />
              <span>{isFa ? 'مجله راهنمای خرید و چیدمان dotVisionX' : 'dotVisionX Editorial & Guides'}</span>
            </p>
            <h1 className="text-3xl sm:text-4xl font-black text-[#1f2d27]">
              {isFa ? 'دانشنامه انتخاب هوشمند دکوراسیون' : 'Smart Decor Guides & Articles'}
            </h1>
            <p className="text-xs sm:text-sm leading-7 text-[#596960] tabular-nums">
              {isFa
                ? `${totalArticles.toLocaleString('fa-IR')} مقاله و راهنمای تخصصی برای انتخاب دقیق فرش، دیوارپوش و کف‌پوش با شبیه‌ساز سه‌بعدی`
                : `${totalArticles} curated articles for smarter 3D and AR interior selection`}
            </p>
          </div>

          <label className="relative block w-full sm:w-72">
            <span className="sr-only">{isFa ? 'جستجو در مقالات' : 'Search articles'}</span>
            <Search
              size={16}
              className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[#78877e]"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder={isFa ? 'جستجو در عنوان یا کلیدواژه...' : 'Search articles...'}
              className="w-full min-h-11 rounded-xl border border-[#dce4db] bg-white pl-4 pr-10 text-xs text-[#25332d] outline-none focus:border-[#304b3d]"
            />
          </label>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
          {BLOG_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => {
                setCategoryFilter(cat);
                setPage(1);
              }}
              className={`min-h-9 shrink-0 rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer ${
                categoryFilter === cat
                  ? 'bg-[#304b3d] text-white'
                  : 'border border-[#dce4db] bg-white text-[#4c5e56] hover:border-[#304b3d]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Articles Grid */}
        {loadingList ? (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="rounded-[22px] border border-[#dce4db] bg-white p-4 space-y-3 animate-pulse"
              >
                <div className="h-44 w-full rounded-xl bg-[#e9eee7]" />
                <div className="h-3 w-1/3 rounded bg-[#e9eee7]" />
                <div className="h-4 w-5/6 rounded bg-[#e9eee7]" />
                <div className="h-3 w-full rounded bg-[#e9eee7]" />
              </div>
            ))}
          </div>
        ) : displayedList.length === 0 ? (
          <div className="rounded-[24px] border border-dashed border-[#dce4db] bg-white p-12 text-center space-y-3">
            <BookOpen size={28} className="mx-auto text-[#8a9a90]" />
            <p className="text-sm font-bold text-[#25332d]">
              {isFa ? 'مقاله‌ای با این جستجو یافت نشد.' : 'No matching articles found.'}
            </p>
            {(categoryFilter !== 'همه' || searchQuery) && (
              <button
                type="button"
                onClick={() => {
                  setCategoryFilter('همه');
                  setSearchQuery('');
                  setPage(1);
                }}
                className="text-xs font-bold text-[#304b3d] underline cursor-pointer"
              >
                {isFa ? 'نمایش همه مقالات' : 'Reset filters'}
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {displayedList.map((art) => {
              const slug = art.slug || art.id;
              const target = `/blog/${encodeURIComponent(slug)}`;
              const title = isFa ? art.titleFa : art.titleEn || art.titleFa;
              const summary = isFa ? art.summaryFa : art.summaryEn || art.summaryFa;
              return (
                <a
                  key={art.id}
                  href={target}
                  onClick={(e) => handleLinkClick(target, e)}
                  className="group flex flex-col overflow-hidden rounded-[22px] border border-[#dce4db] bg-white transition hover:-translate-y-0.5 hover:border-[#304b3d]"
                >
                  <div className="overflow-hidden bg-[#e9eee7]">
                    <ArticleCover
                      src={art.coverImage}
                      alt={title}
                      className="h-48 transition duration-500 group-hover:scale-[1.03]"
                    />
                  </div>
                  <div className="flex flex-1 flex-col justify-between p-5 space-y-3">
                    <div className="space-y-2">
                      <p className="text-[11px] font-bold text-[#8a6f42] flex flex-wrap items-center gap-1.5 tabular-nums">
                        <span>{art.categoryFa}</span>
                        <span className="text-[#c0cbc2]">·</span>
                        <span className="text-[#64756d] font-medium">{art.readTimeFa || '۵ دقیقه'}</span>
                      </p>
                      <h2 className="text-base font-black leading-7 text-[#1f2d27] group-hover:text-[#304b3d]">
                        {title}
                      </h2>
                      <p className="text-xs leading-6 text-[#5d6e65] line-clamp-2">{summary}</p>
                    </div>
                    <div className="flex items-center justify-between border-t border-[#eceee9] pt-3 text-xs font-bold text-[#304b3d] tabular-nums">
                      <span>{isFa ? 'مطالعه کامل مقاله' : 'Read Article'}</span>
                      <span className="text-[11px] font-medium text-[#78877e]">{art.publishedAt}</span>
                    </div>
                  </div>
                </a>
              );
            })}
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-[#dce4db] pt-5 text-xs tabular-nums">
            <button
              type="button"
              disabled={page <= 1 || loadingList}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="min-h-10 rounded-xl border border-[#dce4db] bg-white px-4 font-bold text-[#25332d] disabled:opacity-40 cursor-pointer"
            >
              {isFa ? 'صفحه قبل' : 'Previous'}
            </button>
            <span className="font-bold text-[#64756d]">
              {isFa
                ? `صفحه ${page.toLocaleString('fa-IR')} از ${totalPages.toLocaleString('fa-IR')}`
                : `Page ${page} of ${totalPages}`}
            </span>
            <button
              type="button"
              disabled={page >= totalPages || loadingList}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="min-h-10 rounded-xl border border-[#dce4db] bg-white px-4 font-bold text-[#25332d] disabled:opacity-40 cursor-pointer"
            >
              {isFa ? 'صفحه بعد' : 'Next'}
            </button>
          </div>
        )}
      </main>
      <SiteFooter language={language} onNavigate={onNavigate} />
    </div>
  );
}
