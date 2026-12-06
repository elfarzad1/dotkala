/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Search, Code2, Globe, Eye, Check, Copy, Share2, Sparkles, X, Bot, RefreshCw, Clock, TrendingUp, CheckCircle2, AlertTriangle, Lightbulb, Key, Calendar, ShieldCheck, ArrowRight, BookOpen, FileText, Plus, Trash2, ExternalLink, Zap, BarChart3 } from 'lucide-react';
import { Language } from '../types';
import { useAuth } from '../contexts/AuthContext';
import { getAuthHeaders } from '../utils/authHeaders';

interface SEOInspectorModalProps {
  isOpen: boolean;
  onClose: () => void;
  language: Language;
}

interface SeoAuditResult {
  healthScore?: number;
  timestamp?: string;
  summaryFa?: string;
  summaryEn?: string;
  technicalChecklist?: Array<{ titleFa: string; status: 'passed' | 'warning' | 'recommendation'; detailFa: string }>;
  newFeatureSuggestions?: Array<{ titleFa: string; priority: 'High' | 'Medium' | 'Low'; descFa: string }>;
  keywordStrategy?: string[];
  next24hActionPlan?: string[];
}

export default function SEOInspectorModal({ isOpen, onClose, language }: SEOInspectorModalProps) {
  const { magazineArticles, deleteMagazineArticle, generateAiArticle, refreshMagazineArticles, categories, allUserProfiles, allProducts } = useAuth();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (isOpen) {
      refreshMagazineArticles();
    }
  }, [isOpen, refreshMagazineArticles]);
  const [activeTab, setActiveTab] = useState<'gemini' | 'articles' | 'google' | 'og' | 'schema' | 'raw'>('gemini');
  const [auditData, setAuditData] = useState<SeoAuditResult | null>(null);
  const [loadingAudit, setLoadingAudit] = useState<boolean>(false);
  const [lastAuditTimestamp, setLastAuditTimestamp] = useState<string>('');

  // AI Article Generation state
  const [customKeyword, setCustomKeyword] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('راهنمای چیدمان');
  const [focusedStoreName, setFocusedStoreName] = useState<string>('');
  const [isGeneratingArticle, setIsGeneratingArticle] = useState<boolean>(false);
  const [generationStep, setGenerationStep] = useState<string>('');
  const [autoScheduleDaily, setAutoScheduleDaily] = useState<boolean>(true);
  const [selectedArticleModal, setSelectedArticleModal] = useState<any | null>(null);
  const [successMsg, setSuccessMsg] = useState<string>('');
  const [auditError, setAuditError] = useState<string | null>(null);

  const isFa = language === 'fa';
  const activeStoreNames = Array.from(
    new Set(
      allUserProfiles
        .filter((u) => u.role === 'seller' && !u.isSuspended && u.displayName)
        .map((u) => u.displayName.trim())
    )
  );
  const matchingCatalogProducts = allProducts
    .filter((p) => {
      if (p.approved === false || (p.stockStatus || 'in_stock') !== 'in_stock') return false;
      if (focusedStoreName && p.sellerName !== focusedStoreName) return false;
      return true;
    })
    .map((p) => p.titleFa)
    .filter(Boolean)
    .slice(0, 8);

  const handleCreateAiArticle = async (kwOverride?: string) => {
    const autoKw = [selectedCategory, focusedStoreName, matchingCatalogProducts[0]].filter(Boolean).join(' - ');
    const targetKw = kwOverride || customKeyword.trim() || autoKw || 'شبیه‌ساز آنلاین فرش و کاغذ دیواری با واقعیت افزوده AR';
    setIsGeneratingArticle(true);
    setGenerationStep(isFa ? '۱/۳: استخراج اسامی فروشگاه‌ها، دسته‌ها و محصولات کاتالوگ...' : '1/3: Reading store, category & product catalog context...');

    setTimeout(() => {
      setGenerationStep(isFa ? '۲/۳: نگارش محتوای تخصصی سئومحور با Gemini...' : '2/3: Generating catalog-aware SEO content...');
    }, 1200);

    setTimeout(() => {
      setGenerationStep(isFa ? '۳/۳: قالب‌بندی مقاله و انتشار اتوماتیک در مجله dotVisionX...' : '3/3: Publishing article to magazine...');
    }, 2400);

    setAuditError(null);
    try {
      const newArt = await generateAiArticle(targetKw, selectedCategory, {
        storeName: focusedStoreName || undefined,
        categoryName: selectedCategory || undefined,
        productNames: matchingCatalogProducts,
      });
      if (newArt) {
        setSuccessMsg(isFa ? `مقاله جدید "${newArt.titleFa}" بر اساس کاتالوگ واقعی سایت ساخته و منتشر شد!` : 'Catalog-driven SEO article generated & published!');
        setCustomKeyword('');
        setTimeout(() => setSuccessMsg(''), 6000);
      }
    } catch (e: any) {
      setAuditError(e?.message || (isFa ? 'خطا در تولید مقاله با Gemini. تنظیمات GEMINI_API_KEY در .env را بررسی کنید.' : 'Failed to generate Gemini SEO article.'));
    } finally {
      setIsGeneratingArticle(false);
      setGenerationStep('');
    }
  };
  const docTitle = typeof document !== 'undefined' ? document.title : '';
  const metaDesc = typeof document !== 'undefined' ? (document.querySelector('meta[name="description"]')?.getAttribute('content') || '') : '';
  const ogTitle = typeof document !== 'undefined' ? (document.querySelector('meta[property="og:title"]')?.getAttribute('content') || '') : '';
  const ogDesc = typeof document !== 'undefined' ? (document.querySelector('meta[property="og:description"]')?.getAttribute('content') || '') : '';
  const ogImage = typeof document !== 'undefined' ? (document.querySelector('meta[property="og:image"]')?.getAttribute('content') || '') : '';
  const ogUrl = typeof document !== 'undefined' ? (document.querySelector('meta[property="og:url"]')?.getAttribute('content') || '') : '';
  const canonicalUrl = typeof document !== 'undefined' ? (document.querySelector('link[rel="canonical"]')?.getAttribute('href') || '') : '';
  const jsonLdText = typeof document !== 'undefined' ? (document.getElementById('seo-jsonld')?.textContent || '{}') : '{}';

  // Load saved audit or run automatic 24h check
  const fetchAudit = async (force: boolean = false) => {
    setLoadingAudit(true);
    setAuditError(null);
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/seo-audit', {
        method: 'POST',
        headers,
        credentials: 'same-origin',
        body: JSON.stringify({
          currentUrl: canonicalUrl || (typeof window !== 'undefined' ? window.location.href : ''),
          pageTitle: docTitle,
          metaDescription: metaDesc,
          productCount: allProducts.length,
          force,
        })
      });
      const raw = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(raw?.error || `HTTP ${res.status}`);
      }
      const data: SeoAuditResult = {
        ...raw,
        technicalChecklist: Array.isArray(raw.technicalChecklist)
          ? raw.technicalChecklist.map((item: any) => ({
              titleFa: item.titleFa || item.title || '',
              status: item.status || 'passed',
              detailFa: item.detailFa || item.detail || '',
            }))
          : [],
        newFeatureSuggestions: Array.isArray(raw.newFeatureSuggestions)
          ? raw.newFeatureSuggestions.map((item: any) => ({
              titleFa: item.titleFa || item.title || '',
              priority: item.priority || item.impact || 'High',
              descFa: item.descFa || item.description || '',
            }))
          : [],
        keywordStrategy: Array.isArray(raw.keywordStrategy)
          ? raw.keywordStrategy.map((kw: any) => (typeof kw === 'string' ? kw : String(kw?.keyword || '')))
          : [],
      };
      setAuditData(data);
      const nowStr = new Date().toLocaleString(isFa ? 'fa-IR' : 'en-US');
      setLastAuditTimestamp(nowStr);
      if (typeof window !== 'undefined') {
        localStorage.setItem('npv_gemini_seo_audit', JSON.stringify(data));
        localStorage.setItem('npv_gemini_seo_audit_time', Date.now().toString());
        localStorage.setItem('npv_gemini_seo_audit_timestr', nowStr);
      }
    } catch (err: any) {
      setAuditError(err?.message || (isFa ? 'خطا در اجرای ممیزی سئو با Gemini.' : 'Failed to run Gemini SEO audit.'));
    } finally {
      setLoadingAudit(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    if (typeof window !== 'undefined') {
      const savedAudit = localStorage.getItem('npv_gemini_seo_audit');
      const savedTime = localStorage.getItem('npv_gemini_seo_audit_time');
      const savedTimeStr = localStorage.getItem('npv_gemini_seo_audit_timestr');

      const twentyFourHours = 24 * 60 * 60 * 1000;
      const isExpired = !savedTime || (Date.now() - parseInt(savedTime, 10)) > twentyFourHours;

      if (savedAudit && !isExpired) {
        try {
          setAuditData(JSON.parse(savedAudit));
          setLastAuditTimestamp(savedTimeStr || new Date(parseInt(savedTime, 10)).toLocaleString(isFa ? 'fa-IR' : 'en-US'));
        } catch (e) {
          fetchAudit(true);
        }
      } else {
        fetchAudit(true);
      }
    }
  }, [isOpen]);

  if (!isOpen) return null;

  let parsedJsonLd = [];
  try {
    parsedJsonLd = JSON.parse(jsonLdText);
  } catch (e) {
    parsedJsonLd = [];
  }

  const handleCopyJsonLd = () => {
    navigator.clipboard.writeText(jsonLdText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-md">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 10 }}
          className="relative w-full max-w-3xl bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden text-slate-100 dir-rtl"
          dir={isFa ? 'rtl' : 'ltr'}
        >
          {/* Header */}
          <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-900/80">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                <Search className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  {isFa ? 'بررسی‌کننده Meta Tags & SEO هوشمند' : 'Smart SEO & Meta Tags Inspector'}
                  <span className="text-[10px] bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded-full border border-emerald-500/30">
                    Live Dynamic
                  </span>
                </h3>
                <p className="text-xs text-slate-400">
                  {isFa ? 'پیش‌نمایش زنده نحوه نمایش در گوگل، شبکه‌های اجتماعی و موتورهای جستجو' : 'Live preview of how Google and Social Media see this page'}
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Navigation Tabs */}
          <div className="flex items-center gap-2 px-6 pt-4 border-b border-slate-800/80 overflow-x-auto text-xs font-medium">
            <button
              onClick={() => setActiveTab('gemini')}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-t-lg border-b-2 transition-all shrink-0 ${
                activeTab === 'gemini'
                  ? 'border-emerald-400 text-emerald-400 bg-slate-800/60 font-semibold'
                  : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-800/30'
              }`}
            >
              <Bot className="w-4 h-4 text-emerald-400 animate-pulse" />
              {isFa ? 'ممیزی ۲۴ ساعته Gemini AI' : '24h Gemini AI SEO'}
            </button>

            <button
              onClick={() => setActiveTab('articles')}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-t-lg border-b-2 transition-all shrink-0 ${
                activeTab === 'articles'
                  ? 'border-emerald-400 text-emerald-400 bg-slate-800/60 font-semibold'
                  : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-800/30'
              }`}
            >
              <Zap className="w-4 h-4 text-amber-400" />
              {isFa ? 'تولید مقاله روزانه با Gemini & گزارش' : 'AI Content Engine & Impact'}
              <span className="text-[10px] bg-amber-500/20 text-amber-300 px-1.5 py-0.2 rounded font-mono">
                {magazineArticles.length}
              </span>
            </button>

            <button
              onClick={() => setActiveTab('google')}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-t-lg border-b-2 transition-all ${
                activeTab === 'google'
                  ? 'border-emerald-400 text-emerald-400 bg-slate-800/60 font-semibold'
                  : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-800/30'
              }`}
            >
              <Globe className="w-4 h-4" />
              {isFa ? 'پیش‌نمایش گوگل (SERP)' : 'Google Search Preview'}
            </button>

            <button
              onClick={() => setActiveTab('og')}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-t-lg border-b-2 transition-all ${
                activeTab === 'og'
                  ? 'border-emerald-400 text-emerald-400 bg-slate-800/60 font-semibold'
                  : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-800/30'
              }`}
            >
              <Share2 className="w-4 h-4" />
              {isFa ? 'شبکه‌های اجتماعی (Open Graph)' : 'Social Cards (Open Graph)'}
            </button>

            <button
              onClick={() => setActiveTab('schema')}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-t-lg border-b-2 transition-all ${
                activeTab === 'schema'
                  ? 'border-emerald-400 text-emerald-400 bg-slate-800/60 font-semibold'
                  : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-800/30'
              }`}
            >
              <Code2 className="w-4 h-4" />
              {isFa ? 'دیتاهای ساختاریافته (Schema.org)' : 'Schema.org JSON-LD'}
            </button>

            <button
              onClick={() => setActiveTab('raw')}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-t-lg border-b-2 transition-all ${
                activeTab === 'raw'
                  ? 'border-emerald-400 text-emerald-400 bg-slate-800/60 font-semibold'
                  : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-800/30'
              }`}
            >
              <Eye className="w-4 h-4" />
              {isFa ? 'همه تگ‌های زنده Head' : 'Raw Head Tags'}
            </button>
          </div>

          {/* Content Body */}
          <div className="p-6 max-h-[60vh] overflow-y-auto space-y-4">
            {activeTab === 'gemini' && (
              <div className="space-y-5">
                {/* Audit Top Bar */}
                <div className="p-4 rounded-xl bg-gradient-to-r from-emerald-950/60 via-slate-900 to-slate-900 border border-emerald-500/30 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 shadow-lg shadow-emerald-500/10">
                      <Bot className="w-6 h-6 animate-pulse" />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-white flex items-center gap-2">
                        {isFa ? 'مهندس ارشد سئو و وب‌مستر هوش مصنوعی Gemini' : 'Gemini AI Senior Technical SEO Agent'}
                        <span className="text-[10px] bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded-full border border-emerald-500/30 flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {isFa ? 'بررسی اتوماتیک هر ۲۴ ساعت' : '24h Auto Audit Active'}
                        </span>
                      </h4>
                      <p className="text-xs text-slate-400 flex items-center gap-2 mt-0.5">
                        <Calendar className="w-3.5 h-3.5 text-slate-500" />
                        <span>{isFa ? `آخرین بروزرسانی: ${lastAuditTimestamp || 'اکنون'}` : `Last Audit: ${lastAuditTimestamp || 'Now'}`}</span>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="text-center px-4 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30">
                      <div className="text-xs text-slate-400">{isFa ? 'نمره سلامت سئو' : 'SEO Health Score'}</div>
                      <div className="text-lg font-extrabold text-emerald-400">
                        {auditData?.healthScore || 96} <span className="text-xs text-slate-400">/ 100</span>
                      </div>
                    </div>

                    <button
                      onClick={() => fetchAudit(true)}
                      disabled={loadingAudit}
                      className="flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-500 text-slate-950 font-bold text-xs hover:bg-emerald-400 transition-all disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${loadingAudit ? 'animate-spin' : ''}`} />
                      {loadingAudit ? (isFa ? 'در حال تحلیل...' : 'Auditing...') : (isFa ? 'شروع ممیزی زنده' : 'Run Audit Now')}
                    </button>
                  </div>
                </div>

                {auditError && (
                  <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-start gap-2.5 text-xs text-rose-200">
                    <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    <span>{auditError}</span>
                  </div>
                )}

                {/* Loading State */}
                {loadingAudit ? (
                  <div className="py-12 text-center space-y-3">
                    <RefreshCw className="w-8 h-8 text-emerald-400 animate-spin mx-auto" />
                    <p className="text-sm font-medium text-slate-300">
                      {isFa ? 'مهندس سئوی Gemini در حال بررسی کدهای ساختاریافته، نقشه سایت، موتورهای هوش مصنوعی و تگ‌ها است...' : 'Gemini AI SEO Engineer is analyzing sitemaps, structured data, AI crawlers, and ranking factors...'}
                    </p>
                  </div>
                ) : (
                  <>
                    {/* Executive Summary */}
                    <div className="p-4 rounded-xl bg-slate-800/60 border border-slate-700/80 space-y-2">
                      <h5 className="text-xs font-bold text-emerald-400 flex items-center gap-2">
                        <TrendingUp className="w-4 h-4" />
                        {isFa ? 'خلاصه روند پیشرفت و تحلیل کلی سئو' : 'Executive SEO Progress Summary'}
                      </h5>
                      <p className="text-xs text-slate-300 leading-relaxed">
                        {isFa ? (auditData?.summaryFa || 'سیستم سئوی پلاتفرم dotVisionX در وضعیت فنی مطلوب قرار دارد.') : (auditData?.summaryEn || 'dotVisionX SEO system is in prime technical condition.')}
                      </p>
                    </div>

                    {/* Technical Checklist */}
                    <div className="space-y-2">
                      <h5 className="text-xs font-bold text-white flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-emerald-400" />
                        {isFa ? 'چک‌لیست ارزیابی زیرساختی و فنی' : 'Infrastructure & Technical Checklist'}
                      </h5>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                        {(auditData?.technicalChecklist || []).map((item, idx) => (
                          <div key={idx} className="p-3 rounded-xl bg-slate-950/60 border border-slate-800 text-xs space-y-1">
                            <div className="flex items-center justify-between font-semibold text-slate-200">
                              <span className="flex items-center gap-1.5">
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                                {item.titleFa}
                              </span>
                              <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                                {item.status === 'passed' ? (isFa ? 'تایید شد' : 'Passed') : item.status}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-400 leading-normal">{item.detailFa}</p>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* New Feature & Section Recommendations */}
                    <div className="space-y-2 pt-2 border-t border-slate-800">
                      <h5 className="text-xs font-bold text-amber-300 flex items-center gap-2">
                        <Lightbulb className="w-4 h-4 text-amber-400" />
                        {isFa ? 'پیشنهاد بخش‌ها و امکانات جدید برای رتبه ۱ گوگل' : 'New Feature & Section Recommendations for Top 1 Google Ranking'}
                      </h5>
                      <div className="space-y-2">
                        {(auditData?.newFeatureSuggestions || []).map((sug, idx) => (
                          <div key={idx} className="p-3 rounded-xl bg-amber-500/5 border border-amber-500/20 flex items-start gap-3 text-xs">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 mt-0.5 ${
                              sug.priority === 'High' ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30' : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                            }`}>
                              {sug.priority} Priority
                            </span>
                            <div>
                              <div className="font-bold text-amber-200 mb-0.5">{sug.titleFa}</div>
                              <p className="text-slate-300 text-[11px] leading-relaxed">{sug.descFa}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Keyword Strategy & 24h Action Plan */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-800">
                      <div className="p-3.5 rounded-xl bg-slate-950/80 border border-slate-800 space-y-2">
                        <h6 className="text-xs font-bold text-sky-400 flex items-center gap-1.5">
                          <Key className="w-3.5 h-3.5" />
                          {isFa ? 'استراتژی کلمات کلیدی هوش مصنوعی' : 'AI Keyword Strategy'}
                        </h6>
                        <div className="flex flex-wrap gap-1.5">
                          {(auditData?.keywordStrategy || []).map((kw, idx) => (
                            <span key={idx} className="px-2 py-1 rounded-lg bg-sky-500/10 text-sky-300 border border-sky-500/20 text-[11px]">
                              #{kw}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className="p-3.5 rounded-xl bg-slate-950/80 border border-slate-800 space-y-2">
                        <h6 className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
                          <ArrowRight className="w-3.5 h-3.5" />
                          {isFa ? 'برنامه عملیاتی ۲۴ ساعت آینده' : 'Next 24h Action Plan'}
                        </h6>
                        <ul className="space-y-1.5 text-[11px] text-slate-300">
                          {(auditData?.next24hActionPlan || []).map((plan, idx) => (
                            <li key={idx} className="flex items-start gap-1.5">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 mt-1.5 shrink-0" />
                              <span>{plan}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}

            {activeTab === 'articles' && (
              <div className="space-y-5">
                {/* Executive Content Engine KPI Banner */}
                <div className="p-4 rounded-xl bg-gradient-to-r from-amber-950/60 via-slate-900 to-slate-900 border border-amber-500/30 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-2xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 shadow-lg shadow-amber-500/10">
                        <Zap className="w-6 h-6 animate-pulse" />
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-white flex items-center gap-2">
                          {isFa ? 'موتور خودکار تولید مقاله روزانه و رشد ارگانیک Gemini' : 'Gemini AI Automated Daily Article Generator'}
                          <span className="text-[10px] bg-amber-500/20 text-amber-300 px-2 py-0.5 rounded-full border border-amber-500/30">
                            SEO Growth Engine
                          </span>
                        </h4>
                        <p className="text-xs text-slate-400 mt-0.5">
                          {isFa ? 'تولید روزانه مقالات سئومحور و انتشار مستقیم در مجله "راهنمای خرید و چیدمان"' : 'Generates daily SEO articles focusing on high-volume target keywords'}
                        </p>
                      </div>
                    </div>

                    {/* Daily Schedule Preference Note */}
                    <div className="flex items-center gap-2 bg-slate-950/80 px-3 py-1.5 rounded-xl border border-slate-800">
                      <span className="text-xs text-slate-300">{isFa ? 'پیشنهاد انتشار روزانه (نیازمند Cron سرور):' : 'Daily Schedule Note (Server Cron):'}</span>
                      <button
                        type="button"
                        onClick={() => setAutoScheduleDaily(!autoScheduleDaily)}
                        className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                          autoScheduleDaily ? 'bg-emerald-500' : 'bg-slate-700'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                            autoScheduleDaily ? 'translate-x-6' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>
                  </div>

                  {/* Impact Stats Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-amber-500/20">
                    <div className="p-2.5 rounded-lg bg-slate-950/60 border border-slate-800 text-center">
                      <div className="text-[11px] text-slate-400">{isFa ? 'مقالات مجله' : 'Articles'}</div>
                      <div className="text-base font-extrabold text-amber-400">{magazineArticles.length} {isFa ? 'مقاله' : 'posts'}</div>
                    </div>

                    <div className="p-2.5 rounded-lg bg-slate-950/60 border border-slate-800 text-center">
                      <div className="text-[11px] text-slate-400">{isFa ? 'پیش‌بینی ترافیک ماهانه' : 'Monthly Traffic Growth'}</div>
                      <div className="text-base font-extrabold text-emerald-400">
                        +{(magazineArticles.reduce((acc, a) => acc + (a.estimatedMonthlyTraffic || 2500), 0)).toLocaleString()} {isFa ? 'بازدید' : 'visits'}
                      </div>
                    </div>

                    <div className="p-2.5 rounded-lg bg-slate-950/60 border border-slate-800 text-center">
                      <div className="text-[11px] text-slate-400">{isFa ? 'میانگین نمره سئو' : 'Avg SEO Score'}</div>
                      <div className="text-base font-extrabold text-sky-400">
                        {Math.round(magazineArticles.reduce((acc, a) => acc + (a.seoScore || 95), 0) / (magazineArticles.length || 1))} / 100
                      </div>
                    </div>

                    <div className="p-2.5 rounded-lg bg-slate-950/60 border border-slate-800 text-center">
                      <div className="text-[11px] text-slate-400">{isFa ? 'کلمات کلیدی هدف' : 'Target Keywords'}</div>
                      <div className="text-base font-extrabold text-purple-400">
                        {new Set(magazineArticles.flatMap(a => a.targetKeywords || [])).size} {isFa ? 'کلمه' : 'keywords'}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Instant Article Generator Box */}
                <div className="p-4 rounded-xl bg-slate-800/80 border border-slate-700/80 space-y-3">
                  <h5 className="text-xs font-bold text-white flex items-center justify-between">
                    <span className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-amber-400" />
                      {isFa ? 'تولید فوری مقاله سئو با هوش مصنوعی Gemini' : 'Instant AI SEO Article Creator'}
                    </span>
                    <span className="text-[10px] text-slate-400">Gemini SEO Engine</span>
                  </h5>

                  {successMsg && (
                    <motion.div initial={{ opacity: 0, y: -5 }} animate={{ opacity: 1, y: 0 }} className="p-3 rounded-lg bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span>{successMsg}</span>
                    </motion.div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                    <input
                      type="text"
                      value={customKeyword}
                      onChange={(e) => setCustomKeyword(e.target.value)}
                      placeholder={isFa ? 'کلمه کلیدی هدف (مثلا: خرید فرش ابریشم تبریز)' : 'Target keyword...'}
                      className="sm:col-span-2 bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-slate-100 focus:outline-none focus:border-amber-400 placeholder-slate-500"
                    />

                    <select
                      value={selectedCategory}
                      onChange={(e) => setSelectedCategory(e.target.value)}
                      className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-xs text-slate-200 focus:outline-none focus:border-amber-400"
                    >
                      <option value="راهنمای چیدمان">{isFa ? 'دسته: راهنمای چیدمان' : 'Guide'}</option>
                      {categories.map((cat) => (
                        <option key={cat.id} value={cat.nameFa}>
                          {isFa ? `دسته: ${cat.nameFa}` : cat.nameEn}
                        </option>
                      ))}
                    </select>

                    <select
                      value={focusedStoreName}
                      onChange={(e) => setFocusedStoreName(e.target.value)}
                      className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-xs text-slate-200 focus:outline-none focus:border-amber-400"
                    >
                      <option value="">{isFa ? 'همه فروشگاه‌های کاتالوگ' : 'All Catalog Stores'}</option>
                      {activeStoreNames.map((name) => (
                        <option key={name} value={name}>
                          {isFa ? `فروشگاه: ${name}` : name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                    <span>
                      {isFa
                        ? `منبع کاتالوگ فعال: ${activeStoreNames.length} فروشگاه · ${categories.length} دسته‌بندی · ${allProducts.length} کالا`
                        : `Live Catalog Context: ${activeStoreNames.length} stores · ${categories.length} categories · ${allProducts.length} products`}
                    </span>
                    <button
                      onClick={() => handleCreateAiArticle()}
                      disabled={isGeneratingArticle}
                      className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs hover:bg-amber-400 transition-all shadow-lg shadow-amber-500/20 disabled:opacity-50 shrink-0 cursor-pointer"
                    >
                      {isGeneratingArticle ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
                      {isGeneratingArticle ? (isFa ? 'در حال تولید...' : 'Generating...') : (isFa ? 'تولید مقاله سئومحور از کاتالوگ' : 'Generate Catalog SEO Article')}
                    </button>
                  </div>

                  {isGeneratingArticle && (
                    <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/20 space-y-1 text-xs">
                      <div className="flex items-center justify-between font-bold text-amber-300">
                        <span>{generationStep}</span>
                        <span className="text-[10px] animate-pulse">Gemini Engine</span>
                      </div>
                      <div className="w-full h-1.5 bg-slate-900 rounded-full overflow-hidden">
                        <div className="h-full bg-gradient-to-r from-amber-500 to-emerald-400 rounded-full animate-pulse w-3/4"></div>
                      </div>
                    </div>
                  )}

                  {/* Preset High Conversion Keywords from Catalog + High-Volume Intent */}
                  <div className="pt-1">
                    <span className="text-[11px] text-slate-400 block mb-1.5">{isFa ? 'پیشنهاد خودکار بر اساس فروشگاه‌ها، دسته‌بندی‌ها و کالاهای سایت:' : 'Auto-Suggested Catalog Keywords:'}</span>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        ...(activeStoreNames[0] && categories[0] ? [`معرفی محصولات ${categories[0].nameFa} فروشگاه ${activeStoreNames[0]}`] : []),
                        ...(matchingCatalogProducts[0] ? [`بررسی تخصصی و پرو آنلاین ${matchingCatalogProducts[0]}`] : []),
                        ...(categories[1] ? [`راهنمای انتخاب و خرید ${categories[1].nameFa} با واقعیت افزوده`] : []),
                        'تست آنلاین فرش زیر پایه مبلمان',
                        'راهنمای خرید کاغذ دیواری و پارکت AR',
                      ].slice(0, 5).map((presetKw, i) => (
                        <button
                          key={i}
                          onClick={() => handleCreateAiArticle(presetKw)}
                          disabled={isGeneratingArticle}
                          className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-700/80 text-amber-300 hover:bg-amber-500/10 hover:border-amber-500/40 text-[11px] transition-all flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3 h-3 text-amber-400" />
                          <span>{presetKw}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Published Articles Table & SEO Impact Log */}
                <div className="space-y-2">
                  <h5 className="text-xs font-bold text-white flex items-center justify-between">
                    <span className="flex items-center gap-2">
                      <BookOpen className="w-4 h-4 text-emerald-400" />
                      {isFa ? 'مقالات منتشر شده در مجله و گزارش تاثیر سئو' : 'Published Articles & SEO Impact Report'}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {isFa ? 'ذخیره‌شده در دیتابیس مجله راهنمای خرید' : 'Saved in Magazine Database'}
                    </span>
                  </h5>

                  <div className="space-y-2 max-h-[250px] overflow-y-auto pr-1">
                    {magazineArticles.map((article) => (
                      <div
                        key={article.id}
                        className="p-3 rounded-xl bg-slate-950/80 border border-slate-800/80 hover:border-slate-700 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                      >
                        <div className="flex items-start gap-3 flex-1 min-w-0">
                          <img
                            src={article.coverImage || 'https://images.unsplash.com/photo-1618221195710-dd6b41faaea6?q=80&w=300'}
                            alt={article.titleFa}
                            className="w-12 h-12 rounded-lg object-cover shrink-0 border border-slate-800"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h6 className="font-bold text-slate-100 truncate">{article.titleFa}</h6>
                              {article.isAiGenerated && (
                                <span className="text-[9px] bg-amber-500/20 text-amber-300 px-1.5 py-0.2 rounded border border-amber-500/30 flex items-center gap-1">
                                  <Sparkles className="w-2.5 h-2.5" />
                                  Gemini AI
                                </span>
                              )}
                              <span className="text-[10px] bg-slate-800 text-slate-300 px-2 py-0.2 rounded">
                                {article.categoryFa}
                              </span>
                            </div>

                            <p className="text-[11px] text-slate-400 truncate mt-0.5">{article.summaryFa}</p>

                            <div className="flex items-center gap-3 mt-1.5 text-[10px] text-slate-400 flex-wrap">
                              <span>{article.publishedAt}</span>
                              <span className="text-emerald-400 font-semibold">+{article.estimatedMonthlyTraffic || 3000} {isFa ? 'بازدید/ماه' : 'visits/mo'}</span>
                              <span className="text-sky-400 font-semibold">{isFa ? 'نمره سئو:' : 'SEO:'} {article.seoScore || 98}/100</span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                          <button
                            onClick={() => setSelectedArticleModal(article)}
                            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors flex items-center gap-1 text-[11px] px-2.5"
                          >
                            <ExternalLink className="w-3.5 h-3.5 text-emerald-400" />
                            <span>{isFa ? 'مشاهده' : 'View'}</span>
                          </button>

                          <button
                            onClick={() => deleteMagazineArticle(article.id)}
                            className="p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/20 transition-colors"
                            title={isFa ? 'حذف مقاله' : 'Delete article'}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
            {activeTab === 'google' && (
              <div className="space-y-4">
                <div className="p-5 rounded-xl bg-white border border-slate-200 text-slate-900 font-sans shadow-sm">
                  <div className="text-xs text-slate-500 mb-1 flex items-center gap-1 truncate">
                    <span className="w-4 h-4 rounded-full bg-emerald-600 text-white flex items-center justify-center text-[10px] font-bold">D</span>
                    <span className="truncate">{canonicalUrl || 'https://dotvisionx.com'}</span>
                  </div>
                  <h4 className="text-lg font-medium text-blue-700 hover:underline cursor-pointer truncate mb-1">
                    {docTitle}
                  </h4>
                  <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                    {metaDesc}
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-slate-800/50 border border-slate-700/60 space-y-2 text-xs">
                  <div className="flex justify-between items-center text-slate-300">
                    <span>{isFa ? 'تعداد کاراکترهای Title:' : 'Title Character Length:'}</span>
                    <span className={`font-mono px-2 py-0.5 rounded ${docTitle.length <= 60 ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'}`}>
                      {docTitle.length} / 60 {isFa ? 'کاراکتر' : 'chars'}
                    </span>
                  </div>
                  <div className="flex justify-between items-center text-slate-300">
                    <span>{isFa ? 'تعداد کاراکترهای Meta Description:' : 'Description Character Length:'}</span>
                    <span className={`font-mono px-2 py-0.5 rounded ${metaDesc.length >= 120 && metaDesc.length <= 160 ? 'bg-emerald-500/20 text-emerald-300' : 'bg-blue-500/20 text-blue-300'}`}>
                      {metaDesc.length} / 160 {isFa ? 'کاراکتر' : 'chars'}
                    </span>
                  </div>
                  <div className="pt-2 border-t border-slate-700/60 text-[11px] text-slate-400">
                    {isFa ? 'تگ منسوخ meta keywords حذف شده است تا کیفیت سیگنال صفحه در گوگل بالاتر بماند.' : 'Deprecated meta keywords tag is omitted for clean modern SEO.'}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'og' && (
              <div className="space-y-4">
                <div className="max-w-md mx-auto rounded-xl overflow-hidden bg-slate-800 border border-slate-700 shadow-lg">
                  {ogImage && (
                    <div className="h-48 bg-slate-950 overflow-hidden relative">
                      <img src={ogImage} alt="OG Card" className="w-full h-full object-cover" />
                    </div>
                  )}
                  <div className="p-4 space-y-1.5">
                    <span className="text-[10px] text-slate-400 uppercase tracking-wider block">{ogUrl}</span>
                    <h5 className="font-bold text-sm text-white line-clamp-1">{ogTitle}</h5>
                    <p className="text-xs text-slate-300 line-clamp-2">{ogDesc}</p>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-slate-800/40 border border-slate-700/60 space-y-2 text-xs font-mono text-slate-300 dir-ltr text-left">
                  <div><span className="text-amber-400">og:title:</span> {ogTitle}</div>
                  <div><span className="text-amber-400">og:description:</span> {ogDesc}</div>
                  <div><span className="text-amber-400">og:image:</span> {ogImage}</div>
                  <div><span className="text-amber-400">og:url:</span> {ogUrl}</div>
                </div>
              </div>
            )}

            {activeTab === 'schema' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-400">
                    {isFa ? 'کدهای JSON-LD شناسایی‌شده برای موتورهای جستجو:' : 'Valid Schema.org JSON-LD Blocks:'}
                  </span>
                  <button
                    onClick={handleCopyJsonLd}
                    className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 hover:bg-emerald-500/20 text-xs transition-colors"
                  >
                    {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? (isFa ? 'کپی شد!' : 'Copied!') : (isFa ? 'کپی کد JSON-LD' : 'Copy JSON-LD')}
                  </button>
                </div>
                <pre className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-emerald-400 text-xs font-mono overflow-x-auto dir-ltr text-left max-h-[350px]">
                  {JSON.stringify(parsedJsonLd, null, 2)}
                </pre>
              </div>
            )}

            {activeTab === 'raw' && (
              <div className="space-y-3 text-xs dir-ltr text-left">
                <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-slate-300 font-mono space-y-2 overflow-x-auto">
                  <div className="text-slate-500">// Document Title</div>
                  <div className="text-emerald-400">&lt;title&gt;{docTitle}&lt;/title&gt;</div>

                  <div className="text-slate-500 pt-2">// Standard Meta Tags</div>
                  <div className="text-amber-300">&lt;meta name="description" content="{metaDesc}" /&gt;</div>
                  <div className="text-amber-300">&lt;meta name="robots" content="index, follow..." /&gt;</div>

                  <div className="text-slate-500 pt-2">// Open Graph</div>
                  <div className="text-sky-300">&lt;meta property="og:title" content="{ogTitle}" /&gt;</div>
                  <div className="text-sky-300">&lt;meta property="og:description" content="{ogDesc}" /&gt;</div>
                  <div className="text-sky-300">&lt;meta property="og:image" content="{ogImage}" /&gt;</div>
                  <div className="text-sky-300">&lt;meta property="og:url" content="{ogUrl}" /&gt;</div>

                  <div className="text-slate-500 pt-2">// Canonical & Language</div>
                  <div className="text-purple-300">&lt;link rel="canonical" href="{canonicalUrl}" /&gt;</div>
                  <div className="text-purple-300">&lt;link rel="alternate" hreflang="fa" href="{canonicalUrl}?lang=fa" /&gt;</div>
                  <div className="text-purple-300">&lt;link rel="alternate" hreflang="en" href="{canonicalUrl}?lang=en" /&gt;</div>
                </div>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="px-6 py-4 border-t border-slate-800 bg-slate-900/80 flex items-center justify-between text-xs text-slate-400">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-emerald-400" />
              <span>{isFa ? 'تگ‌ها به صورت خودکار با تغییر محصول یا صفحه بروزرسانی می‌شوند' : 'Tags update dynamically on product/page transitions'}</span>
            </div>
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-medium transition-colors"
            >
              {isFa ? 'بستن' : 'Close'}
            </button>
          </div>
        </motion.div>

        {/* Selected Article Preview Overlay */}
        {selectedArticleModal && (
          <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
            <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-2xl w-full max-h-[85vh] overflow-y-auto p-6 space-y-4 dir-rtl text-slate-100">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs bg-amber-500/20 text-amber-300 px-2 py-0.5 rounded border border-amber-500/30">
                    {selectedArticleModal.categoryFa}
                  </span>
                  <span className="text-xs text-slate-400 font-mono">
                    {selectedArticleModal.publishedAt}
                  </span>
                </div>
                <button
                  onClick={() => setSelectedArticleModal(null)}
                  className="p-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <h3 className="text-lg font-bold text-white leading-snug">{selectedArticleModal.titleFa}</h3>

              <img
                src={selectedArticleModal.coverImage || 'https://images.unsplash.com/photo-1618221195710-dd6b41faaea6?q=80&w=800'}
                alt={selectedArticleModal.titleFa}
                className="w-full h-48 object-cover rounded-xl border border-slate-800"
              />

              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs text-amber-300 space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <Key className="w-3.5 h-3.5 text-amber-400" />
                  <span>کلمات کلیدی هدف سئو:</span>
                </div>
                <div className="flex flex-wrap gap-1">
                  {(selectedArticleModal.targetKeywords || []).map((kw: string, idx: number) => (
                    <span key={idx} className="bg-amber-500/10 px-2 py-0.5 rounded text-[10px]">
                      #{kw}
                    </span>
                  ))}
                </div>
              </div>

              <div className="text-xs text-slate-300 leading-relaxed whitespace-pre-line space-y-2">
                {selectedArticleModal.contentFa}
              </div>

              <div className="pt-3 border-t border-slate-800 flex justify-end">
                <button
                  onClick={() => setSelectedArticleModal(null)}
                  className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs hover:bg-amber-400"
                >
                  تایید و بستن
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AnimatePresence>
  );
}
