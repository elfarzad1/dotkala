/**
 * Material Selector Drawer / Grid
 * Provides selection of available materials, upload custom pattern, favoriting, and trash actions.
 */

import React from 'react';
import { FlooringMaterial, Category } from '../../types';
import { Layers, Plus, Check, Heart, Trash2 } from 'lucide-react';

export interface MaterialSelectorDrawerProps {
  isFa: boolean;
  isLight: boolean;
  isAdmin: boolean;
  category: Category;
  allMaterials: FlooringMaterial[];
  selectedMaterial: FlooringMaterial;
  favorites: string[];
  fileInputRef: React.RefObject<HTMLInputElement>;
  onSelectMaterial: (material: FlooringMaterial) => void;
  onToggleFavorite: (id: string, e: React.MouseEvent) => void;
  onDeleteCustomMaterial: (id: string, e: React.MouseEvent) => void;
}

export const MaterialSelectorDrawer: React.FC<MaterialSelectorDrawerProps> = ({
  isFa,
  isLight,
  isAdmin,
  category,
  allMaterials,
  selectedMaterial,
  favorites,
  fileInputRef,
  onSelectMaterial,
  onToggleFavorite,
  onDeleteCustomMaterial,
}) => {
  if (!isAdmin) return null;

  return (
    <div className="space-y-2.5">
      <div className={`flex items-center justify-between text-xs font-bold ${isLight ? 'text-slate-500' : 'text-gray-400'}`}>
        <span className="flex items-center gap-1.5">
          <Layers className="w-4 h-4 text-cyan-500" />
          {isFa ? (
            category === 'rug' ? 'انتخاب طرح فرش یا افزودن طرح سفارشی:' :
            category === 'table-rug' ? 'انتخاب تابلو فرش یا افزودن طرح سفارشی:' :
            category === 'wall-covering' ? 'انتخاب طرح دیوارپوش یا افزودن طرح سفارشی:' :
            'انتخاب طرح کف‌پوش یا افزودن طرح سفارشی:'
          ) : (
            category === 'rug' ? 'Select Rug or Upload Custom Pattern:' :
            category === 'table-rug' ? 'Select Table Rug or Upload Custom Pattern:' :
            category === 'wall-covering' ? 'Select Wall Covering or Upload Custom Pattern:' :
            'Select Floor Covering or Upload Custom Pattern:'
          )}
        </span>
        <span className={`text-[10px] px-2 py-0.5 rounded-full ${isLight ? 'bg-slate-100 text-slate-500' : 'bg-white/5 text-gray-500'}`}>
          {isFa ? `${allMaterials.length} طرح موجود` : `${allMaterials.length} options`}
        </span>
      </div>

      <div className="flex gap-3 overflow-x-auto pb-1 scrollbar-none snap-x">
        {/* "+" Add Custom Pattern Upload Card */}
        <button
          onClick={() => fileInputRef.current?.click()}
          className={`flex flex-col items-center justify-center p-3 w-20 h-22 rounded-2xl border-2 border-dashed transition-all duration-300 cursor-pointer shrink-0 snap-start space-y-2 group ${
            isLight 
              ? 'border-cyan-500/30 hover:border-cyan-500 bg-cyan-500/5 hover:bg-cyan-500/10 text-cyan-600' 
              : 'border-cyan-400/30 hover:border-cyan-400 bg-cyan-400/5 hover:bg-cyan-400/10 text-cyan-400'
          }`}
          title={isFa ? 'آپلود مستقیم عکس از گالری یا دوربین (حداکثر ۲.۵ مگابایت با حفظ رزولوشن و کیفیت کامل)' : 'Upload photo from gallery or camera (max 2.5 MB, full quality preserved)'}
        >
          <div className={`w-8 h-8 rounded-full flex items-center justify-center group-hover:scale-110 transition-transform ${
            isLight ? 'bg-cyan-100 text-cyan-600' : 'bg-cyan-400/10 text-cyan-400'
          }`}>
            <Plus className="w-4.5 h-4.5" />
          </div>
          <span className={`block text-[8.5px] font-black text-center leading-tight ${
            isLight ? 'text-cyan-600' : 'text-cyan-300'
          }`}>
            {isFa ? 'افزودن طرح' : 'Add Pattern'}
          </span>
        </button>

        {/* Custom & Default Material List */}
        {allMaterials.map((mat, mIdx) => {
          const isSelected = selectedMaterial.id === mat.id;
          return (
            <div
              key={`${mat.id}-${mIdx}`}
              onClick={() => onSelectMaterial(mat)}
              className={`flex flex-col items-center justify-between p-2 w-20 h-22 rounded-2xl border transition-all duration-300 relative cursor-pointer shrink-0 snap-start ${
                isSelected
                  ? isLight 
                    ? 'bg-cyan-500/10 border-cyan-500 shadow-[0_0_12px_rgba(6,182,212,0.25)] scale-[1.02]'
                    : 'bg-cyan-500/10 border-cyan-400 shadow-[0_0_15px_rgba(34,211,238,0.15)] scale-[1.02]'
                  : isLight 
                    ? 'bg-slate-50 border-slate-200 hover:border-slate-300' 
                    : 'bg-white/5 border-white/10 hover:border-white/20'
              }`}
            >
              <div 
                className="w-8.5 h-8.5 rounded-xl shadow-inner transition-transform duration-300 overflow-hidden flex items-center justify-center border border-black/5" 
                style={{ background: mat.thumbnailGradient || mat.baseColor }} 
              >
                {(mat.customTextureUrl || mat.imageUrl) ? (
                  <img 
                    src={mat.customTextureUrl || mat.imageUrl} 
                    alt={mat.nameEn} 
                    className="w-full h-full object-cover" 
                    referrerPolicy="no-referrer"
                  />
                ) : null}
              </div>
              <div className="text-center w-full">
                <span className={`block text-[8.5px] font-extrabold truncate ${
                  isSelected 
                    ? isLight ? 'text-cyan-600' : 'text-cyan-400' 
                    : isLight ? 'text-slate-800' : 'text-gray-200'
                }`}>
                  {isFa ? mat.nameFa : mat.nameEn}
                </span>
                <span className={`block text-[7px] truncate leading-none mt-0.5 ${
                  isLight ? 'text-slate-400' : 'text-gray-500'
                }`}>
                  {isFa ? mat.nameEn : mat.nameFa}
                </span>
              </div>
              
              {isSelected && (
                <div className="absolute top-1 right-1 w-3.5 h-3.5 bg-cyan-500 text-white rounded-full flex items-center justify-center shadow-md">
                  <Check className="w-2.5 h-2.5 stroke-[3]" />
                </div>
              )}

              {/* Favorite Button */}
              {!mat.id.startsWith('custom_') && (
                <button
                  onClick={(e) => onToggleFavorite(mat.id, e)}
                  className="absolute top-1 left-1 p-1 rounded-full bg-black/45 hover:bg-black/75 transition-all z-10"
                  title={isFa ? 'افزودن به علاقه‌مندی‌ها' : 'Add to Favorites'}
                >
                  <Heart className={`w-2.5 h-2.5 ${favorites.includes(mat.id) ? 'fill-red-500 text-red-500' : 'text-slate-300'}`} />
                </button>
              )}

              {/* Delete Custom Material Button */}
              {mat.id.startsWith('custom_') && (
                <button
                  onClick={(e) => onDeleteCustomMaterial(mat.id, e)}
                  className="absolute top-1 left-1 w-4.5 h-4.5 bg-red-500/80 hover:bg-red-500 text-white rounded-full flex items-center justify-center transition-all opacity-100 md:opacity-0 md:group-hover:opacity-100 active:scale-90"
                  title={isFa ? 'حذف طرح' : 'Delete design'}
                >
                  <Trash2 className="w-2.5 h-2.5" />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
