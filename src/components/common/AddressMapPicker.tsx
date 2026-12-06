import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { LocateFixed, MapPin, Search } from 'lucide-react';
import { showAppToast } from './Toast';

interface AddressMapPickerProps {
  latitude: number | null;
  longitude: number | null;
  onChange: (coords: { latitude: number; longitude: number }) => void;
  language?: 'fa' | 'en';
  cityHint?: string;
  heightClassName?: string;
}

const CITY_PRESETS: Array<{ nameFa: string; nameEn: string; lat: number; lng: number }> = [
  { nameFa: 'تهران', nameEn: 'Tehran', lat: 35.6892, lng: 51.389 },
  { nameFa: 'اصفهان', nameEn: 'Isfahan', lat: 32.6539, lng: 51.666 },
  { nameFa: 'مشهد', nameEn: 'Mashhad', lat: 36.2605, lng: 59.6168 },
  { nameFa: 'شیراز', nameEn: 'Shiraz', lat: 29.5926, lng: 52.5836 },
  { nameFa: 'تبریز', nameEn: 'Tabriz', lat: 38.0962, lng: 46.2738 },
  { nameFa: 'کرج', nameEn: 'Karaj', lat: 35.84, lng: 50.9391 },
];

function createPinIcon() {
  return L.divIcon({
    className: 'dvx-map-pin-wrapper',
    html: `<div style="width:32px;height:38px;display:flex;align-items:center;justify-content:center;filter:drop-shadow(0 4px 6px rgba(0,0,0,0.28));">
      <svg width="30" height="36" viewBox="0 0 24 29" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M12 0C5.373 0 0 5.373 0 12C0 20.25 12 29 12 29C12 29 24 20.25 24 12C24 5.373 18.627 0 12 0Z" fill="#304b3d"/>
        <circle cx="12" cy="11.5" r="4.5" fill="#fbf9f5"/>
      </svg>
    </div>`,
    iconSize: [32, 38],
    iconAnchor: [16, 36],
  });
}

export default function AddressMapPicker({
  latitude,
  longitude,
  onChange,
  language = 'fa',
  cityHint,
  heightClassName = 'h-60 sm:h-64',
}: AddressMapPickerProps) {
  const isFa = language === 'fa';
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);

  const hasCoords =
    typeof latitude === 'number' &&
    typeof longitude === 'number' &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude);

  const placeOrMoveMarker = (lat: number, lng: number, pan = true) => {
    const map = mapInstanceRef.current;
    if (!map) return;
    const roundedLat = Number(lat.toFixed(6));
    const roundedLng = Number(lng.toFixed(6));

    if (!markerRef.current) {
      const marker = L.marker([roundedLat, roundedLng], {
        draggable: true,
        icon: createPinIcon(),
      }).addTo(map);
      marker.on('dragend', () => {
        const pos = marker.getLatLng();
        onChangeRef.current({
          latitude: Number(pos.lat.toFixed(6)),
          longitude: Number(pos.lng.toFixed(6)),
        });
      });
      markerRef.current = marker;
    } else {
      markerRef.current.setLatLng([roundedLat, roundedLng]);
    }
    if (pan) {
      map.setView([roundedLat, roundedLng], Math.max(map.getZoom(), 15), { animate: true });
    }
  };

  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container || mapInstanceRef.current) return;

    const initialCenter: [number, number] = hasCoords
      ? [latitude as number, longitude as number]
      : [35.6892, 51.389];
    const map = L.map(container, {
      center: initialCenter,
      zoom: hasCoords ? 15 : 12,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 19,
    }).addTo(map);

    map.on('click', (e: L.LeafletMouseEvent) => {
      const nextLat = Number(e.latlng.lat.toFixed(6));
      const nextLng = Number(e.latlng.lng.toFixed(6));
      placeOrMoveMarker(nextLat, nextLng, false);
      onChangeRef.current({ latitude: nextLat, longitude: nextLng });
    });

    mapInstanceRef.current = map;

    if (hasCoords) {
      placeOrMoveMarker(latitude as number, longitude as number, false);
    }

    const t1 = window.setTimeout(() => map.invalidateSize(), 120);
    const t2 = window.setTimeout(() => map.invalidateSize(), 420);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      map.remove();
      mapInstanceRef.current = null;
      markerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;
    if (hasCoords) {
      placeOrMoveMarker(latitude as number, longitude as number, true);
    } else if (markerRef.current) {
      markerRef.current.remove();
      markerRef.current = null;
    }
  }, [hasCoords, latitude, longitude]);

  const handleCityJump = (lat: number, lng: number) => {
    const map = mapInstanceRef.current;
    if (!map) return;
    map.setView([lat, lng], 13, { animate: true });
  };

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      showAppToast({
        type: 'warning',
        title: isFa ? 'موقعیت‌یاب در دسترس نیست' : 'Geolocation unavailable',
      });
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const nextLat = Number(pos.coords.latitude.toFixed(6));
        const nextLng = Number(pos.coords.longitude.toFixed(6));
        placeOrMoveMarker(nextLat, nextLng, true);
        onChangeRef.current({ latitude: nextLat, longitude: nextLng });
      },
      () => {
        setLocating(false);
        showAppToast({
          type: 'warning',
          title: isFa ? 'دسترسی به موقعیت مکانی داده نشد' : 'Location permission denied',
          message: isFa
            ? 'لطفاً روی نقشه در محل دقیق آدرس کلیک کنید.'
            : 'Please click directly on the map to pin your address.',
        });
      },
      { enableHighAccuracy: true, timeout: 10_000 }
    );
  };

  const handleSearchLocation = async () => {
    const q = searchQuery.trim() || (cityHint ? `${cityHint}` : '');
    if (!q) return;
    setSearching(true);
    try {
      const resp = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=ir&q=${encodeURIComponent(q)}`,
        { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(7000) }
      );
      if (!resp.ok) throw new Error('Search failed');
      const results = await resp.json();
      if (Array.isArray(results) && results[0]?.lat && results[0]?.lon) {
        const nextLat = Number(Number(results[0].lat).toFixed(6));
        const nextLng = Number(Number(results[0].lon).toFixed(6));
        placeOrMoveMarker(nextLat, nextLng, true);
        onChangeRef.current({ latitude: nextLat, longitude: nextLng });
      } else {
        showAppToast({
          type: 'info',
          title: isFa ? 'محله یا خیابان روی نقشه یافت نشد' : 'Location not found',
          message: isFa ? 'می‌توانید مستقیماً روی نقشه کلیک کنید.' : 'Click directly on the map to pin your location.',
        });
      }
    } catch {
      showAppToast({
        type: 'warning',
        title: isFa ? 'جستجوی خودکار نقشه در دسترس نیست' : 'Map search unavailable',
        message: isFa ? 'لطفاً نقطه دقیق را مستقیم روی نقشه لمس یا کلیک کنید.' : 'Click directly on the map to set the pin.',
      });
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="rounded-2xl border border-[#dce4db] bg-[#f8faf7] p-3 space-y-2.5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-black text-[#25332d] flex items-center gap-1.5">
          <MapPin className="w-4 h-4 text-[#304b3d]" />
          <span>
            {isFa
              ? 'انتخاب موقعیت مکانی دقیق روی نقشه * (روی نقشه کلیک یا پین را جابه‌جا کنید)'
              : 'Pin Exact Delivery Location on Map *'}
          </span>
        </span>
        <button
          type="button"
          onClick={handleUseCurrentLocation}
          disabled={locating}
          className="inline-flex items-center gap-1 rounded-lg border border-[#cfe0d5] bg-white px-2.5 py-1 text-[11px] font-bold text-[#304b3d] hover:bg-[#edf2eb] disabled:opacity-50 cursor-pointer"
        >
          <LocateFixed className="w-3.5 h-3.5" />
          <span>{locating ? (isFa ? 'در حال مکان‌یابی...' : 'Locating...') : isFa ? 'موقعیت فعلی من' : 'My Location'}</span>
        </button>
      </div>

      {/* Quick Search & City Jump Bar */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-1 min-w-[200px] gap-1.5">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void handleSearchLocation();
              }
            }}
            placeholder={isFa ? 'جستجوی محله، میدان یا خیابان (مثلاً: سعادت‌آباد تهران)...' : 'Search neighborhood or street...'}
            className="flex-1 rounded-lg border border-[#dfe7dc] bg-white px-2.5 py-1.5 text-[11px] outline-none focus:border-[#304b3d]"
          />
          <button
            type="button"
            onClick={() => void handleSearchLocation()}
            disabled={searching}
            className="inline-flex items-center gap-1 rounded-lg bg-[#304b3d] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#24392e] disabled:opacity-50 cursor-pointer"
          >
            <Search className="w-3 h-3" />
            <span>{searching ? '...' : isFa ? 'یافتن' : 'Find'}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {CITY_PRESETS.map((c) => (
            <button
              key={c.nameEn}
              type="button"
              onClick={() => handleCityJump(c.lat, c.lng)}
              className="rounded-lg border border-[#dce4db] bg-white px-2 py-1 text-[10px] font-bold text-[#4c5e56] hover:border-[#304b3d] hover:text-[#304b3d] cursor-pointer"
            >
              {isFa ? c.nameFa : c.nameEn}
            </button>
          ))}
        </div>
      </div>

      {/* Leaflet Interactive Map Canvas */}
      <div
        ref={mapContainerRef}
        className={`w-full overflow-hidden rounded-xl border border-[#cfd9ce] bg-[#e9eee7] ${heightClassName}`}
        style={{ zIndex: 1 }}
      />

      {/* Coordinate Readout */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        {hasCoords ? (
          <span className="font-bold text-emerald-800">
            {isFa ? 'موقعیت مکانی با موفقیت روی نقشه انتخاب شد.' : 'Map pin selected.'}
          </span>
        ) : (
          <span className="font-bold text-amber-800">
            {isFa
              ? 'هنوز نقطه‌ای روی نقشه انتخاب نشده است؛ برای ثبت آدرس روی محل دقیق کلیک کنید.'
              : 'No location pinned yet. Click on the map to set coordinates.'}
          </span>
        )}
        {hasCoords && (
          <span dir="ltr" className="font-mono text-[10px] text-[#55675d] tabular-nums bg-white border border-[#dce4db] rounded-md px-2 py-0.5">
            {latitude?.toFixed(6)}, {longitude?.toFixed(6)}
          </span>
        )}
      </div>
    </div>
  );
}
