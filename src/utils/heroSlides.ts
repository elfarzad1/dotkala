import beigeRoom from '../assets/images/decor_room_beige.webp';
import ivoryRoom from '../assets/images/decor_room_ivory.webp';
import tealRoom from '../assets/images/decor_room_teal.webp';
import { HeroSlide } from '../types/database';

export const HERO_PRESET_IMAGES: Record<string, string> = {
  'preset:beige': beigeRoom,
  'preset:ivory': ivoryRoom,
  'preset:teal': tealRoom,
};

export function resolveHeroSlideImage(imageUrl?: string | null): string {
  if (!imageUrl) return beigeRoom;
  if (HERO_PRESET_IMAGES[imageUrl]) {
    return HERO_PRESET_IMAGES[imageUrl];
  }
  return imageUrl;
}

export function buildHeroGradientOverlay(colorHex?: string): string {
  const clean = (colorHex || '#14271e').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(clean)) {
    const r = parseInt(clean.slice(1, 3), 16);
    const g = parseInt(clean.slice(3, 5), 16);
    const b = parseInt(clean.slice(5, 7), 16);
    return `linear-gradient(to left, rgba(${r}, ${g}, ${b}, 0.94) 0%, rgba(${r}, ${g}, ${b}, 0.72) 52%, rgba(${r}, ${g}, ${b}, 0.22) 100%)`;
  }
  return 'linear-gradient(to left, rgba(20, 39, 30, 0.94) 0%, rgba(20, 39, 30, 0.72) 52%, rgba(20, 39, 30, 0.22) 100%)';
}

export const DEFAULT_HERO_SLIDES: HeroSlide[] = [
  {
    id: 'slide-default-1',
    label: 'پاساژ دکوراسیون dotVisionX',
    title: 'دنیایی از طرح‌ها، برای فضای زندگی شما',
    description: 'محصولات و غرفه‌های همکار را کشف کنید و طرح دلخواهتان را پیش از انتخاب ببینید.',
    actionLabel: 'دیدن دسته‌بندی‌ها',
    targetType: 'category',
    targetValue: 'categories',
    imageUrl: 'preset:beige',
    overlayEnabled: true,
    overlayColor: '#14271e',
    sortOrder: 1,
    isActive: true,
    createdAt: 1700000000001,
  },
  {
    id: 'slide-default-2',
    label: 'فرش در دکور آماده',
    title: 'فرش دلخواهت را با دکور ست کن',
    description: 'فرش‌های منتخب را در دکور آماده با پارچه‌ها و رنگ‌های مختلف مبل ببین و مقایسه کن.',
    actionLabel: 'امتحان دکور آماده',
    targetType: 'premade-decor',
    targetValue: 'premade-decor',
    imageUrl: 'preset:ivory',
    overlayEnabled: true,
    overlayColor: '#14271e',
    sortOrder: 2,
    isActive: true,
    createdAt: 1700000000002,
  },
  {
    id: 'slide-default-3',
    label: 'انتخاب هوشمند',
    title: 'پیش از انتخاب، طرح‌ها را ببین',
    description: 'طرح‌های منتخب را مقایسه کن یا با واقعیت افزوده ترکیب محصول را در خانه خودت بررسی کن.',
    actionLabel: 'ورود به آتلیه نمایش',
    targetType: 'studio',
    targetValue: 'studio',
    imageUrl: 'preset:teal',
    overlayEnabled: true,
    overlayColor: '#14271e',
    sortOrder: 3,
    isActive: true,
    createdAt: 1700000000003,
  },
];
