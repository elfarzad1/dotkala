import { QRCodeSVG } from 'qrcode.react';
import { Camera, Check, Copy, QrCode, Send, Share2, Smartphone, X } from 'lucide-react';
import AndroidAREngine from '../arcamera/AndroidAREngine';

interface ProductShareAndQrModalsProps {
  isFa: boolean;
  title: string;
  brandName: string;
  image?: string;
  shareUrl: string;
  choice: 'decor' | 'compare' | null;
  onLaunchChoice: (chooseMore: boolean) => void;
  onCloseChoice: () => void;
  showShareModal: boolean;
  onCloseShareModal: () => void;
  onCopyLink: () => void;
  showDesktopQRModal: boolean;
  onCloseDesktopQRModal: () => void;
  copiedQrLink: boolean;
  onCopyQrLink: () => void;
  showSingleProductARModal: boolean;
  arGlbUrl: string | null;
  arUsdzUrl: string | null;
  arDimensions: { widthMeters: number; heightMeters: number };
  placementMode: 'floor' | 'wall';
  isRepeatable: boolean;
  onCloseARModal: () => void;
}

export default function ProductShareAndQrModals({
  isFa,
  title,
  brandName,
  image,
  shareUrl,
  choice,
  onLaunchChoice,
  onCloseChoice,
  showShareModal,
  onCloseShareModal,
  onCopyLink,
  showDesktopQRModal,
  onCloseDesktopQRModal,
  copiedQrLink,
  onCopyQrLink,
  showSingleProductARModal,
  arGlbUrl,
  arUsdzUrl,
  arDimensions,
  placementMode,
  isRepeatable,
  onCloseARModal,
}: ProductShareAndQrModalsProps) {
  return (
    <>
      {/* Choice Modal (Choose more or just this) */}
      {choice && (
        <div
          className="fixed inset-0 z-[80] flex items-end justify-center bg-black/50 p-4 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="choice-title"
          onClick={onCloseChoice}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-[24px] bg-white p-6 shadow-xl"
          >
            <h2 id="choice-title" className="text-lg font-black text-[#1e2a24]">
              {isFa ? 'محصولات دیگری هم اضافه می‌کنید؟' : 'Add more products?'}
            </h2>
            <p className="mt-3 text-sm leading-7 text-[#73877a]">
              {isFa
                ? 'این محصول در انتخاب شما می‌ماند؛ می‌توانید تا چهار محصول دیگر از همین دسته اضافه کنید.'
                : 'This product stays selected. You can add up to four more from the same category.'}
            </p>
            <div className="mt-6 grid gap-2">
              <button
                type="button"
                onClick={() => onLaunchChoice(true)}
                className="min-h-12 rounded-xl bg-[#304b3d] px-4 text-sm font-bold text-white hover:bg-[#253b30] transition cursor-pointer"
              >
                {isFa ? 'بله، انتخاب محصولات دیگر' : 'Yes, choose more'}
              </button>
              <button
                type="button"
                onClick={() => onLaunchChoice(false)}
                className="min-h-12 rounded-xl border border-[#dce4db] px-4 text-sm font-bold hover:bg-[#edf2ea] transition cursor-pointer"
              >
                {isFa ? 'نه، فقط همین محصول' : 'No, just this product'}
              </button>
              <button
                type="button"
                onClick={onCloseChoice}
                className="min-h-11 text-xs text-[#78877e] hover:underline cursor-pointer"
              >
                {isFa ? 'انصراف' : 'Cancel'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Share Modal Dialog */}
      {showShareModal && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          onClick={onCloseShareModal}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-[24px] bg-white p-5 shadow-2xl text-start"
          >
            <div className="flex items-center justify-between border-b border-[#edf2ea] pb-3">
              <h3 className="text-sm font-black text-[#1e2a24] flex items-center gap-2">
                <Share2 size={16} className="text-[#304b3d]" />
                <span>{isFa ? 'اشتراک‌گذاری محصول' : 'Share Product'}</span>
              </h3>
              <button
                type="button"
                onClick={onCloseShareModal}
                aria-label={isFa ? 'بستن' : 'Close'}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 transition cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <p className="mt-3 text-xs leading-5 text-[#6c7d72]">
              {isFa
                ? 'لینک پرو و مشخصات این کالا را با دوستان، طراح دکوراسیون یا شبکه‌های اجتماعی به اشتراک بگذارید:'
                : 'Share this product AR simulation and specs with friends or clients:'}
            </p>

            <div className="mt-4 space-y-2">
              <button
                type="button"
                onClick={onCopyLink}
                className="flex w-full min-h-11 items-center justify-between rounded-xl border border-[#dfe7dc] bg-[#f8faf7] p-3 text-xs font-bold text-[#2d4235] hover:bg-[#ebf2e9] transition cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <Copy size={16} className="text-[#304b3d]" />
                  <span>{isFa ? 'کپی لینک مستقیم محصول' : 'Copy Direct Link'}</span>
                </span>
                <span className="text-[11px] text-[#708477]">{isFa ? 'کلیک کنید' : 'Click'}</span>
              </button>

              <a
                href={`https://api.whatsapp.com/send?text=${encodeURIComponent(
                  `${title}\n${isFa ? `پرو و مشخصات کامل در ${brandName}:` : `View on ${brandName}:`}\n${shareUrl}`
                )}`}
                target="_blank"
                rel="noreferrer"
                className="flex w-full min-h-11 items-center justify-between rounded-xl border border-[#cbe4d1] bg-[#f0faf2] p-3 text-xs font-bold text-[#1f663b] hover:bg-[#e2f5e7] transition"
              >
                <span className="flex items-center gap-2">
                  <Send size={16} className={`text-emerald-600 ${isFa ? '-scale-x-100' : ''}`} />
                  <span>{isFa ? 'ارسال در واتس‌اپ' : 'Share via WhatsApp'}</span>
                </span>
                <span className="text-[11px] text-emerald-600">WhatsApp</span>
              </a>

              <a
                href={`https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(
                  `${title} - ${isFa ? `پرو آنلاین با AR در ${brandName}` : `${brandName} AR Visualizer`}`
                )}`}
                target="_blank"
                rel="noreferrer"
                className="flex w-full min-h-11 items-center justify-between rounded-xl border border-[#cbe1f0] bg-[#f0f7fc] p-3 text-xs font-bold text-[#1f4e73] hover:bg-[#e1f0fa] transition"
              >
                <span className="flex items-center gap-2">
                  <Send size={16} className={`text-sky-600 ${isFa ? '-scale-x-100' : ''}`} />
                  <span>{isFa ? 'ارسال در تلگرام' : 'Share via Telegram'}</span>
                </span>
                <span className="text-[11px] text-sky-600">Telegram</span>
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Desktop QR Code Modal for Scanning on Smartphone AR */}
      {showDesktopQRModal && (
        <div
          className="fixed inset-0 z-[999] flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          onClick={onCloseDesktopQRModal}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-sm rounded-[28px] border border-[#dce4db] bg-white p-6 text-[#25332d] shadow-2xl space-y-4"
          >
            <button
              type="button"
              onClick={onCloseDesktopQRModal}
              aria-label={isFa ? 'بستن' : 'Close'}
              className="absolute top-4 left-4 flex h-10 w-10 items-center justify-center rounded-full bg-[#f4f7f4] text-[#4c5e56] hover:bg-[#e5ede5] transition cursor-pointer"
            >
              <X size={18} />
            </button>

            <div className="text-center space-y-1.5 pt-1">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#edf3ed] border border-[#dce4db] text-[#304b3d]">
                <QrCode size={24} />
              </div>
              <h3 className="text-base font-black text-[#1e2a24]">
                {isFa ? 'اسکن کد برای نمایش زنده در محیط' : 'Scan QR to View in Your Room'}
              </h3>
              <p className="text-xs leading-6 text-[#64756d]">
                {isFa
                  ? 'برای دیدن محصول در فضای واقعی، دوربین گوشی خود را روی کد زیر بگیرید تا صفحه با قابلیت نمایش زنده روی موبایل باز شود:'
                  : 'Scan this QR code with your smartphone camera to preview this product live in your real room:'}
              </p>
            </div>

            <div className="flex items-center gap-3 rounded-2xl border border-[#e3e9e1] bg-[#f7faf6] p-2.5">
              {image && (
                <img
                  src={image}
                  alt={title}
                  className="h-11 w-11 shrink-0 rounded-xl object-cover border border-[#dce4db]"
                />
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-black text-[#1e2a24]">{title}</p>
                <p className="truncate text-[10px] font-medium text-[#64756d]" dir="ltr">
                  {shareUrl}
                </p>
              </div>
            </div>

            <div className="flex flex-col items-center justify-center rounded-2xl border border-[#dce4db] bg-white p-4 shadow-inner">
              <QRCodeSVG
                value={shareUrl || (typeof window !== 'undefined' ? window.location.href : '')}
                size={200}
                level="M"
                includeMargin
              />
              <span className="mt-1.5 flex items-center gap-1.5 text-[10px] font-bold text-[#52635a]">
                <Smartphone size={13} className="text-[#304b3d]" />
                <span>{isFa ? 'اسکن با دوربین گوشی هوشمند' : 'Scan with Smartphone Camera'}</span>
              </span>
            </div>

            <button
              type="button"
              onClick={onCopyQrLink}
              className="flex w-full min-h-11 items-center justify-center gap-2 rounded-xl bg-[#304b3d] px-4 text-xs font-bold text-white shadow-sm hover:bg-[#243b2f] transition active:scale-[0.98] cursor-pointer"
            >
              {copiedQrLink ? <Check size={15} /> : <Copy size={15} />}
              <span>
                {copiedQrLink
                  ? isFa
                    ? 'لینک صفحه کپی شد!'
                    : 'Link Copied!'
                  : isFa
                    ? 'کپی لینک صفحه برای ارسال به گوشی'
                    : 'Copy Page Link for Mobile'}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Full-Screen Android / WebXR High-Resolution AR Engine Modal */}
      {showSingleProductARModal && arGlbUrl && (
        <div className="fixed inset-0 z-[999] bg-slate-950/95 backdrop-blur-xl flex flex-col p-3 md:p-6">
          <div className="flex items-center justify-between gap-3 pb-3 mb-2 border-b border-slate-800 text-white shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <Camera className="w-5 h-5 text-amber-300 shrink-0" />
              <h3 className="text-sm font-black text-white truncate">
                {title || (isFa ? 'پرو زنده سه‌بعدی و واقعیت افزوده' : 'Live 3D & AR Preview')}
              </h3>
            </div>
            <button
              type="button"
              onClick={onCloseARModal}
              className="min-h-10 px-4 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-bold border border-slate-700 transition cursor-pointer shrink-0"
            >
              {isFa ? 'بستن' : 'Close'}
            </button>
          </div>
          <div className="flex-1 min-h-0 w-full rounded-2xl overflow-hidden border border-slate-800 relative bg-slate-900 shadow-2xl">
            <AndroidAREngine
              gltfUrl={arGlbUrl}
              usdzUrl={arUsdzUrl}
              title={title}
              dimensions={arDimensions}
              placementMode={placementMode}
              category={`${placementMode === 'wall' ? 'wall' : 'floor'}-${isRepeatable ? 'repeatable' : 'non-repeatable'}`}
              arExposure={1.08}
              arToneMapping="neutral"
              arShadowIntensity={1.15}
              arEnvironmentImage="neutral"
              isLight={false}
              isFa={isFa}
              className="w-full h-full"
            />
          </div>
        </div>
      )}
    </>
  );
}
