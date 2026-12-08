/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Database, 
  X, 
  CheckCircle2, 
  AlertCircle, 
  Clock, 
  Trash2, 
  RefreshCw, 
  Terminal, 
  Filter, 
  Copy, 
  Check, 
  Search 
} from 'lucide-react';
import { dbLogger, DbLogEntry } from '../../utils/dbLogger';

interface DbLogViewerModalProps {
  isOpen: boolean;
  onClose: () => void;
  isFa: boolean;
}

export function DbLogViewerModal({ isOpen, onClose, isFa }: DbLogViewerModalProps) {
  const [logs, setLogs] = useState<DbLogEntry[]>([]);
  const [filter, setFilter] = useState<'all' | 'success' | 'error'>('all');
  const [search, setSearch] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      const unsub = dbLogger.subscribe(setLogs);
      return () => unsub();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const filteredLogs = logs.filter(l => {
    if (filter === 'success' && l.status !== 'success') return false;
    if (filter === 'error' && l.status !== 'error') return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        l.title.toLowerCase().includes(q) ||
        l.action.toLowerCase().includes(q) ||
        l.actionLabelFa.toLowerCase().includes(q) ||
        (l.errorMessage && l.errorMessage.toLowerCase().includes(q))
      );
    }
    return true;
  });

  const handleCopy = (log: DbLogEntry) => {
    const text = JSON.stringify(log, null, 2);
    navigator.clipboard.writeText(text);
    setCopiedId(log.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="w-full max-w-2xl bg-slate-950 border border-amber-500/20 rounded-3xl overflow-hidden shadow-2xl flex flex-col max-h-[85vh]"
        dir={isFa ? 'rtl' : 'ltr'}
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-white/10 flex items-center justify-between bg-slate-900/60">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-100 flex items-center gap-2">
                <span>{isFa ? 'گزارش و لاگ تراکنش‌های پایگاه‌داده' : 'Database Transaction Audit Logs'}</span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/25">
                  {logs.length} {isFa ? 'رکورد' : 'events'}
                </span>
              </h3>
              <p className="text-[10px] text-slate-400">
                {isFa ? 'رهگیری وضعیت ثبت کالاها و بروزرسانی اطلاعات برند در دیتابیس' : 'Real-time tracking of product & brand database synchronization'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => dbLogger.clearLogs()}
              aria-label={isFa ? 'پاک کردن تاریخچه لاگ' : 'Clear Logs'}
              className="p-2 rounded-xl bg-white/5 border border-white/10 hover:bg-rose-500/10 hover:text-rose-400 hover:border-rose-500/20 text-slate-400 transition-all text-xs cursor-pointer"
              title={isFa ? 'پاک کردن تاریخچه لاگ' : 'Clear Logs'}
            >
              <Trash2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={isFa ? 'بستن پنجره لاگ' : 'Close logs modal'}
              className="p-2 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 text-slate-300 transition-all cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Toolbar */}
        <div className="p-3 bg-slate-900/40 border-b border-white/5 flex flex-wrap items-center justify-between gap-2.5 text-xs">
          {/* Search */}
          <div className="relative flex-1 min-w-[160px]">
            <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder={isFa ? 'جستجو در لاگ‌ها...' : 'Search logs...'}
              className="w-full bg-slate-950 border border-white/10 rounded-xl pr-8 pl-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
            />
          </div>

          {/* Filter Pills */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`px-3 py-1.5 rounded-xl text-[10px] font-bold border transition-all cursor-pointer ${
                filter === 'all'
                  ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-sm'
                  : 'bg-white/5 text-slate-400 border-white/5 hover:text-white'
              }`}
            >
              {isFa ? 'همه' : 'All'}
            </button>
            <button
              type="button"
              onClick={() => setFilter('success')}
              className={`px-3 py-1.5 rounded-xl text-[10px] font-bold border transition-all cursor-pointer ${
                filter === 'success'
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                  : 'bg-white/5 text-slate-400 border-white/5 hover:text-white'
              }`}
            >
              {isFa ? 'موفق' : 'Success'}
            </button>
            <button
              type="button"
              onClick={() => setFilter('error')}
              className={`px-3 py-1.5 rounded-xl text-[10px] font-bold border transition-all cursor-pointer ${
                filter === 'error'
                  ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                  : 'bg-white/5 text-slate-400 border-white/5 hover:text-white'
              }`}
            >
              {isFa ? 'خطاها' : 'Errors'}
            </button>
          </div>
        </div>

        {/* Logs List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3 scrollbar-thin">
          {filteredLogs.length > 0 ? (
            filteredLogs.map(log => {
              const isSuccess = log.status === 'success';
              const isError = log.status === 'error';
              return (
                <div
                  key={log.id}
                  className={`p-3.5 rounded-2xl border transition-all space-y-2 ${
                    isSuccess 
                      ? 'bg-emerald-950/15 border-emerald-500/20 hover:border-emerald-500/35' 
                      : isError 
                        ? 'bg-rose-950/15 border-rose-500/30 hover:border-rose-500/45' 
                        : 'bg-slate-900/60 border-white/10'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                        isSuccess ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'
                      }`}>
                        {isSuccess ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
                      </div>
                      <div className="space-y-0.5">
                        <div className="text-xs font-bold text-slate-100 flex items-center gap-2">
                          <span>{log.title}</span>
                          <span className={`text-[9px] px-2 py-0.2 rounded font-mono font-bold uppercase ${
                            isSuccess ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'
                          }`}>
                            {log.action}
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-400 flex items-center gap-2">
                          <span>{isFa ? log.actionLabelFa : log.actionLabelEn}</span>
                          <span>•</span>
                          <span className="font-mono">{log.timestamp}</span>
                          {log.durationMs !== undefined && (
                            <>
                              <span>•</span>
                              <span className="font-mono text-amber-400">{log.durationMs}ms</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleCopy(log)}
                      aria-label={isFa ? 'کپی مشخصات لاگ' : 'Copy log JSON'}
                      className="p-1.5 rounded-lg bg-white/5 border border-white/10 hover:bg-white/10 text-slate-400 hover:text-white transition-all cursor-pointer shrink-0"
                      title={isFa ? 'کپی مشخصات لاگ' : 'Copy log JSON'}
                    >
                      {copiedId === log.id ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>

                  {log.errorMessage && (
                    <div className="p-2 rounded-xl bg-rose-500/10 border border-rose-500/20 text-[11px] text-rose-300 font-mono">
                      ❌ {log.errorMessage}
                    </div>
                  )}

                  {log.details && (
                    <div className="p-2 rounded-xl bg-black/40 border border-white/5 text-[10px] font-mono text-slate-300 space-y-0.5" dir="ltr">
                      {Object.entries(log.details).map(([k, v]) => (
                        <div key={k} className="truncate">
                          <span className="text-slate-500">{k}:</span>{' '}
                          <span className="text-slate-200">{typeof v === 'object' ? JSON.stringify(v) : String(v)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          ) : (
            <div className="py-16 text-center space-y-2">
              <Terminal className="w-8 h-8 text-slate-600 mx-auto" />
              <p className="text-xs text-slate-500">
                {isFa ? 'هنوز تراکنشی در لاگ ثبت نشده است.' : 'No database transactions logged yet in this session.'}
              </p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-3 bg-slate-900/80 border-t border-white/10 flex items-center justify-between text-[11px] text-slate-400">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>{isFa ? 'سیستم ثبت لاگ زنده فعال است' : 'Live DB Sync Logger active'}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 bg-white/10 hover:bg-white/20 text-white rounded-xl font-bold transition-all cursor-pointer"
          >
            {isFa ? 'بستن' : 'Close'}
          </button>
        </div>
      </motion.div>
    </div>
  );
}
