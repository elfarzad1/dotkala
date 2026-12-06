import React from 'react';
import { Trash2 } from 'lucide-react';

export interface ConfirmDeleteModalProps {
  isOpen: boolean;
  isFa: boolean;
  title?: string;
  productTitle?: string;
  message?: string;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
  isDeleting?: boolean;
}

export function ConfirmDeleteModal({
  isOpen,
  isFa,
  title,
  productTitle,
  message,
  onConfirm,
  onCancel,
  isDeleting = false,
}: ConfirmDeleteModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] bg-black/85 backdrop-blur-md flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-rose-500/40 rounded-2xl w-full max-w-md p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-center gap-3 text-rose-400">
          <div className="p-2.5 rounded-xl bg-rose-500/20 border border-rose-500/30">
            <Trash2 className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-100">
              {title || (isFa ? 'تأیید حذف محصول' : 'Confirm Product Deletion')}
            </h3>
            <p className="text-[11px] text-slate-400">
              {isFa ? 'این عملیات غیرقابل بازگشت است' : 'This action cannot be undone'}
            </p>
          </div>
        </div>

        {productTitle && (
          <div className="p-3 rounded-xl bg-slate-950 border border-white/10 text-xs text-amber-300 font-bold flex items-center justify-between">
            <span className="text-slate-400 text-[11px]">{isFa ? 'محصول:' : 'Product:'}</span>
            <span className="truncate max-w-[220px]">{productTitle}</span>
          </div>
        )}

        <p className="text-xs text-slate-300 leading-relaxed">
          {message || (isFa ? 'آیا مطمئن هستید که می‌خواهید این محصول و تصویر آن را حذف کنید؟' : 'Are you sure you want to delete this product and its image?')}
        </p>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/10">
          <button
            type="button"
            onClick={onCancel}
            disabled={isDeleting}
            className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-xs font-bold transition-all disabled:opacity-50 cursor-pointer"
          >
            {isFa ? 'انصراف' : 'Cancel'}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isDeleting}
            className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex items-center gap-1.5 transition-all shadow-lg shadow-rose-950/50 disabled:opacity-50 cursor-pointer"
          >
            {isDeleting ? (
              <>
                <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                <span>{isFa ? 'در حال حذف...' : 'Deleting...'}</span>
              </>
            ) : (
              <>
                <Trash2 className="w-3.5 h-3.5" />
                <span>{isFa ? 'بله، حذف شود' : 'Yes, Delete'}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

export default ConfirmDeleteModal;
