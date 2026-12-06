/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Code, Copy, Check, ExternalLink, ShieldCheck, Layers, X, Sparkles, Smartphone, Monitor, Target, Link2, Eye } from 'lucide-react';
import { Language } from '../types';
import { useAuth } from '../contexts/AuthContext';
import { createSlug } from '../utils/seo';

interface IframeEmbedModalProps {
  isOpen: boolean;
  onClose: () => void;
  language: Language;
}

export default function IframeEmbedModal({ isOpen, onClose, language }: IframeEmbedModalProps) {
  const { user, products } = useAuth();
  const [copied, setCopied] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [previewTab, setPreviewTab] = useState<'desktop' | 'mobile' | 'code'>('desktop');
  const [targetView, setTargetView] = useState<'product' | 'final-selection' | 'expo' | 'catalog'>('product');
  const [selectedProductId, setSelectedProductId] = useState<string>(products?.[0]?.id || '');

  if (!isOpen) return null;

  const isFa = language === 'fa';
  const domainUrl = typeof window !== 'undefined' ? window.location.origin : 'https://dotvisionx.com';
  const sellerId = user?.uid || 'guest';
  const uploadLimit = user?.uploadLimit ?? 10;
  const companyName = user?.displayName || 'فروشگاه شما';

  // Filter seller products (up to upload limit)
  const sellerProducts = (products || []).slice(0, uploadLimit);

  // Construct target URL with product slug, category, and repeat type for SEO and exact AR loading
  let iframeQuery = `embed=true&sellerId=${encodeURIComponent(sellerId)}&limit=${uploadLimit}`;
  if (targetView === 'product' && selectedProductId) {
    const activeProd = sellerProducts.find(p => p.id === selectedProductId);
    const prodName = activeProd ? (activeProd.title || activeProd.nameFa || activeProd.nameEn || 'product') : 'product';
    const prodSlug = createSlug(prodName);
    const cat = activeProd?.category || 'rug';
    const repeat = activeProd?.repeatType || 'repetitive';
    
    iframeQuery += `&category=${cat}&productId=${encodeURIComponent(selectedProductId)}&productName=${encodeURIComponent(prodSlug)}&repeatType=${repeat}`;
  } else if (targetView === 'final-selection') {
    iframeQuery += `&category=final-selection-test&title=${encodeURIComponent('آزمایشگاه-چیدمان-و-تست-نهایی-دکوراسیون')}`;
  } else if (targetView === 'expo') {
    iframeQuery += `&category=rug-expo&title=${encodeURIComponent('نمایشگاه-مجازی-و-گالری-هوشمند-3D')}`;
  } else if (targetView === 'catalog') {
    iframeQuery += `&category=all-products&seller=${encodeURIComponent(createSlug(companyName))}`;
  }

  const directLink = `${domainUrl}/?${iframeQuery}`;

  const embedCode = `<iframe 
  src="${directLink}" 
  width="100%" 
  height="700" 
  style="border: none; border-radius: 16px; box-shadow: 0 10px 30px rgba(0,0,0,0.15);" 
  allow="camera; microphone; accelerometer; gyroscope; magnetometer; VR" 
  title="شبیه‌ساز واقعیت افزوده ${companyName}"
></iframe>`;

  const handleCopyCode = () => {
    navigator.clipboard.writeText(embedCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleCopyLink = () => {
    navigator.clipboard.writeText(directLink);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-md">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 10 }}
          className="relative w-full max-w-3xl bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden text-slate-100"
          dir={isFa ? 'rtl' : 'ltr'}
        >
          {/* Modal Header */}
          <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-900/80">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-sky-500/10 text-sky-400 border border-sky-500/20">
                <Code className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  {isFa ? 'کد Embed و لینک مستقیم واقعیت افزوده (A-Frame)' : 'A-Frame AR Direct Link & iFrame Generator'}
                  <span className="text-[10px] bg-sky-500/20 text-sky-300 px-2 py-0.5 rounded-full border border-sky-500/30">
                    Deep Link & AR
                  </span>
                </h3>
                <p className="text-xs text-slate-400">
                  {isFa ? 'لینک مستقیم AR یا کد آی‌فریم قفل‌شده روی محصول/بخش خاص برای قرار دادن در وب‌سایت شما' : 'Generate product-locked AR links or embed codes for your website'}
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

          {/* Body Content */}
          <div className="p-6 space-y-5 max-h-[65vh] overflow-y-auto">
            {/* Target Selection Bar */}
            <div className="p-4 rounded-xl bg-slate-800/60 border border-slate-700/80 space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-sky-400 flex items-center gap-1.5">
                  <Target className="w-4 h-4" />
                  {isFa ? 'انتخاب مقصد خروجی A-Frame / AR:' : 'Select Target AR/3D View:'}
                </label>
                <div className="px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-[11px] font-mono">
                  {isFa ? `سقف ادمین: ${uploadLimit} عکس` : `Admin Limit: ${uploadLimit}`}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <button
                  onClick={() => setTargetView('product')}
                  className={`p-2.5 rounded-xl border text-center transition-all ${
                    targetView === 'product'
                      ? 'border-sky-500 bg-sky-500/20 text-sky-300 font-bold'
                      : 'border-slate-700/80 bg-slate-800/40 text-slate-400 hover:bg-slate-800'
                  }`}
                >
                  <Eye className="w-4 h-4 mx-auto mb-1 text-sky-400" />
                  {isFa ? 'نمایش محصول خاص (AR)' : 'Single Product AR'}
                </button>

                <button
                  onClick={() => setTargetView('final-selection')}
                  className={`p-2.5 rounded-xl border text-center transition-all ${
                    targetView === 'final-selection'
                      ? 'border-sky-500 bg-sky-500/20 text-sky-300 font-bold'
                      : 'border-slate-700/80 bg-slate-800/40 text-slate-400 hover:bg-slate-800'
                  }`}
                >
                  <Layers className="w-4 h-4 mx-auto mb-1 text-purple-400" />
                  {isFa ? 'اتاق چیدمان نهایی' : 'Final Selection Test'}
                </button>

                <button
                  onClick={() => setTargetView('expo')}
                  className={`p-2.5 rounded-xl border text-center transition-all ${
                    targetView === 'expo'
                      ? 'border-sky-500 bg-sky-500/20 text-sky-300 font-bold'
                      : 'border-slate-700/80 bg-slate-800/40 text-slate-400 hover:bg-slate-800'
                  }`}
                >
                  <Sparkles className="w-4 h-4 mx-auto mb-1 text-amber-400" />
                  {isFa ? 'نمایشگاه هوشمند 3D' : 'Smart 3D Expo'}
                </button>

                <button
                  onClick={() => setTargetView('catalog')}
                  className={`p-2.5 rounded-xl border text-center transition-all ${
                    targetView === 'catalog'
                      ? 'border-sky-500 bg-sky-500/20 text-sky-300 font-bold'
                      : 'border-slate-700/80 bg-slate-800/40 text-slate-400 hover:bg-slate-800'
                  }`}
                >
                  <Monitor className="w-4 h-4 mx-auto mb-1 text-emerald-400" />
                  {isFa ? 'کاتالوگ کامل محصولات' : 'Full Catalog'}
                </button>
              </div>

              {/* Product Selector Dropdown if Single Product Mode */}
              {targetView === 'product' && (
                <div className="pt-2 border-t border-slate-700/60 flex items-center gap-3">
                  <span className="text-xs text-slate-300 whitespace-nowrap">
                    {isFa ? 'انتخاب محصول قفل‌شده:' : 'Select Locked Product:'}
                  </span>
                  {sellerProducts.length > 0 ? (
                    <select
                      value={selectedProductId}
                      onChange={(e) => setSelectedProductId(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-500"
                    >
                      {sellerProducts.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.title} ({p.id.slice(0, 8)})
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span className="text-xs text-amber-400">
                      {isFa ? 'محصولی یافت نشد. محصولی به کاتالوگ اضافه کنید.' : 'No products found. Add a product first.'}
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Navigation & Action Bar */}
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2 text-xs">
                <button
                  onClick={() => setPreviewTab('code')}
                  className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${previewTab === 'code' ? 'bg-sky-500/20 text-sky-300 border border-sky-500/30' : 'text-slate-400 hover:bg-slate-800'}`}
                >
                  <Code className="w-3.5 h-3.5 inline ml-1" />
                  {isFa ? 'کد HTML آی‌فریم' : 'HTML Code'}
                </button>
                <button
                  onClick={() => setPreviewTab('desktop')}
                  className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${previewTab === 'desktop' ? 'bg-sky-500/20 text-sky-300 border border-sky-500/30' : 'text-slate-400 hover:bg-slate-800'}`}
                >
                  <Monitor className="w-3.5 h-3.5 inline ml-1" />
                  {isFa ? 'پیش‌نمایش دسکتاپ' : 'Desktop Preview'}
                </button>
                <button
                  onClick={() => setPreviewTab('mobile')}
                  className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${previewTab === 'mobile' ? 'bg-sky-500/20 text-sky-300 border border-sky-500/30' : 'text-slate-400 hover:bg-slate-800'}`}
                >
                  <Smartphone className="w-3.5 h-3.5 inline ml-1" />
                  {isFa ? 'پیش‌نمایش موبایل' : 'Mobile Preview'}
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={handleCopyLink}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-sky-300 border border-sky-500/30 font-medium text-xs transition-all"
                >
                  {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Link2 className="w-3.5 h-3.5" />}
                  {copiedLink ? (isFa ? 'لینک کپی شد!' : 'Link Copied!') : (isFa ? 'کپی لینک مستقیم AR' : 'Copy Direct Link')}
                </button>
                <button
                  onClick={handleCopyCode}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-medium text-xs transition-all shadow-md active:scale-95"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? (isFa ? 'کد کپی شد!' : 'Code Copied!') : (isFa ? 'کپی کد آی‌فریم' : 'Copy iFrame Code')}
                </button>
              </div>
            </div>

            {/* Code Box */}
            {previewTab === 'code' && (
              <div className="space-y-3">
                <div>
                  <span className="text-xs text-slate-400 block mb-1">
                    {isFa ? 'کد آی‌فریم برای قرار دادن روی وب‌سایت فروشگاه شما:' : 'iFrame Code for your e-commerce store:'}
                  </span>
                  <pre className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-sky-300 text-xs font-mono overflow-x-auto whitespace-pre-wrap leading-relaxed dir-ltr text-left">
                    {embedCode}
                  </pre>
                </div>

                <div>
                  <span className="text-xs text-slate-400 block mb-1">
                    {isFa ? 'لینک مستقیم A-Frame / AR (جهت قرار دادن روی دکمه‌های سایت):' : 'Direct A-Frame AR Deep Link:'}
                  </span>
                  <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-emerald-400 text-xs font-mono truncate dir-ltr text-left flex justify-between items-center">
                    <span className="truncate">{directLink}</span>
                    <a href={directLink} target="_blank" rel="noopener noreferrer" className="p-1 text-slate-400 hover:text-white">
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  </div>
                </div>
              </div>
            )}

            {/* Live Interactive Frame Preview */}
            {(previewTab === 'desktop' || previewTab === 'mobile') && (
              <div className="flex justify-center bg-slate-950 p-4 rounded-xl border border-slate-800">
                <div className={`transition-all duration-300 ${previewTab === 'mobile' ? 'w-[360px] h-[520px] rounded-3xl border-4 border-slate-700 overflow-hidden' : 'w-full h-[400px] rounded-xl border border-slate-700 overflow-hidden'}`}>
                  <iframe
                    src={directLink}
                    className="w-full h-full border-none"
                    title="Live iFrame Preview"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="px-6 py-4 border-t border-slate-800 bg-slate-900/80 flex items-center justify-between text-xs text-slate-400">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>
                {isFa 
                  ? `محدودیت سقف ${uploadLimit} عکس اعمال شده و در آی‌فریم کنترل می‌شود` 
                  : `Admin cap of ${uploadLimit} products is strictly enforced`}
              </span>
            </div>
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-medium transition-colors"
            >
              {isFa ? 'بستن' : 'Close'}
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
