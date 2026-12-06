/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { showAppToast, requestAppConfirm } from '../common/Toast';
import { 
  ArrowRight, 
  ArrowLeft, 
  Palette, 
  Layers, 
  Sliders, 
  RotateCcw, 
  Download, 
  Check, 
  Sparkles, 
  Eye, 
  Move,
  Maximize2,
  Lock,
  Unlock,
  CheckCircle2,
  Info,
  ShieldCheck,
  Scissors,
  Plus,
  Trash2,
  Copy,
  Save,
  RefreshCw,
  X,
  Settings2,
  Grid,
  Edit3,
  EyeOff,
  Wand2,
  Loader2,
  Menu,
  LogOut
} from 'lucide-react';
import { Language } from '../../types';
import { PremadeDecorScene, SofaFabricOption } from '../../data/premadeDecorScenes';
import { drawPerspectiveImage, Point2D } from '../../utils/perspectiveWarp';
import { getDecorRugPlacement } from '../../utils/decorRugGeometry';
import { useAuth } from '../../contexts/AuthContext';
import { getAuthHeaders } from '../../utils/authHeaders';

// Helper to calculate control points for closed smooth Catmull-Rom / Bezier spline
function getSmoothControlPoints(points: Point2D[], tension = 0.55) {
  const numPoints = points.length;
  if (numPoints < 3) return [];

  const controlPoints: { cp1: Point2D; cp2: Point2D }[] = [];

  for (let i = 0; i < numPoints; i++) {
    const prev = points[(i - 1 + numPoints) % numPoints];
    const curr = points[i];
    const next = points[(i + 1) % numPoints];
    const after = points[(i + 2) % numPoints];

    const cp1x = curr.x + (next.x - prev.x) * tension * 0.25;
    const cp1y = curr.y + (next.y - prev.y) * tension * 0.25;

    const cp2x = next.x - (after.x - curr.x) * tension * 0.25;
    const cp2y = next.y - (after.y - curr.y) * tension * 0.25;

    controlPoints.push({
      cp1: { x: cp1x, y: cp1y },
      cp2: { x: cp2x, y: cp2y }
    });
  }

  return controlPoints;
}

// Function to draw smooth closed curved polygon mask on 2D Canvas
function drawSmoothMaskPolygon(
  ctx: CanvasRenderingContext2D,
  pixelPoints: Point2D[],
  useSmooth: boolean = true
) {
  if (!pixelPoints || pixelPoints.length === 0) return;
  if (pixelPoints.length < 3 || !useSmooth) {
    ctx.beginPath();
    ctx.moveTo(pixelPoints[0].x, pixelPoints[0].y);
    for (let i = 1; i < pixelPoints.length; i++) {
      ctx.lineTo(pixelPoints[i].x, pixelPoints[i].y);
    }
    ctx.closePath();
    ctx.fillStyle = '#000000';
    ctx.fill();
    return;
  }

  const ctrl = getSmoothControlPoints(pixelPoints, 0.6);
  ctx.beginPath();
  ctx.moveTo(pixelPoints[0].x, pixelPoints[0].y);

  for (let i = 0; i < pixelPoints.length; i++) {
    const nextIdx = (i + 1) % pixelPoints.length;
    const nextPt = pixelPoints[nextIdx];
    const cp = ctrl[i];
    ctx.bezierCurveTo(cp.cp1.x, cp.cp1.y, cp.cp2.x, cp.cp2.y, nextPt.x, nextPt.y);
  }
  ctx.closePath();
  ctx.fillStyle = '#000000';
  ctx.fill();
}

// Function to generate SVG path string for smooth closed curve in percentage space
function getSmoothSvgMaskPath(points: Point2D[], useSmooth: boolean = true): string {
  if (!points || points.length === 0) return '';
  if (points.length < 3 || !useSmooth) {
    return points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ') + ' Z';
  }

  const ctrl = getSmoothControlPoints(points, 0.6);
  let d = `M ${points[0].x} ${points[0].y}`;

  for (let i = 0; i < points.length; i++) {
    const nextIdx = (i + 1) % points.length;
    const nextPt = points[nextIdx];
    const cp = ctrl[i];
    d += ` C ${cp.cp1.x.toFixed(2)} ${cp.cp1.y.toFixed(2)}, ${cp.cp2.x.toFixed(2)} ${cp.cp2.y.toFixed(2)}, ${nextPt.x.toFixed(2)} ${nextPt.y.toFixed(2)}`;
  }
  d += ' Z';
  return d;
}

interface PremadeDecorViewerProps {
  scene: PremadeDecorScene;
  selectedRugs: any[];
  onBack: () => void;
  language: Language;
  theme: 'light' | 'dark';
}

export default function PremadeDecorViewer({
  scene,
  selectedRugs,
  onBack,
  language,
  theme
}: PremadeDecorViewerProps) {
  const isFa = language === 'fa';
  const isLight = theme === 'light';

  // Get current logged in user & check admin role
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin' || user?.email === 'farzad@npv.ir' || user?.email === 'elfarzad1@gmail.com';

  // Active sofa fabric selection
  const [activeFabric, setActiveFabric] = useState<SofaFabricOption>(scene.sofaFabrics[0]);
  
  // Active rug selection from the 5 selected rugs
  const [activeRugIndex, setActiveRugIndex] = useState<number>(0);
  const activeRug = selectedRugs[activeRugIndex] || selectedRugs[0];

  // Local Storage Key for Scene Custom Configuration
  const storageKey = `npv_decor_scene_config_${scene.id}`;

  // Helper to extract rug texture image URL across different data structures
  const getRugImageUrl = useCallback((rugItem: any): string => {
    if (!rugItem) return '';
    return rugItem.imageUrl || rugItem.customTextureUrl || rugItem.image_url || rugItem.image || rugItem.primaryImage || rugItem.url || '';
  }, []);

  const activeRugUrl = getRugImageUrl(activeRug) || 'https://images.unsplash.com/photo-1600121848594-d8644e57abab?auto=format&fit=crop&w=800&q=80';

  // Initial setup from local storage or scene defaults
  const loadSavedConfig = useCallback(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          points: parsed.points || scene.defaultPerspectivePoints,
          maskPolygons: parsed.maskPolygons || scene.defaultMaskPolygons || [],
          useSmoothCurves: parsed.useSmoothCurves !== undefined ? parsed.useSmoothCurves : true
        };
      }
    } catch {
      // Fallback on error
    }
    return {
      points: scene.defaultPerspectivePoints,
      maskPolygons: scene.defaultMaskPolygons || [],
      useSmoothCurves: true
    };
  }, [scene, storageKey]);

  // Perspective quad corner points (in percentage 0..100)
  const [points, setPoints] = useState<{
    p0: Point2D;
    p1: Point2D;
    p2: Point2D;
    p3: Point2D;
  }>(() => loadSavedConfig().points);

  // Masking polygons (array of polygon vertex arrays in percentage 0..100)
  const [maskPolygons, setMaskPolygons] = useState<Point2D[][]>(() => loadSavedConfig().maskPolygons);

  // AI Smooth Spline Curves Toggle Mode
  const [useSmoothCurves, setUseSmoothCurves] = useState<boolean>(() => loadSavedConfig().useSmoothCurves);

  // Admin Tool Modes: 'none' | 'perspective' | 'masking'
  const [adminToolMode, setAdminToolMode] = useState<'none' | 'perspective' | 'masking'>('none');
  
  // Masking active sub-state
  const [activeMaskIndex, setActiveMaskIndex] = useState<number>(0);
  const [activeDraggingMaskNode, setActiveDraggingMaskNode] = useState<{ polyIdx: number; nodeIdx: number } | null>(null);

  // UI States
  const [activeDraggingPoint, setActiveDraggingPoint] = useState<keyof typeof points | null>(null);
  const [opacity, setOpacity] = useState<number>(0.92);
  const [shadowStrength, setShadowStrength] = useState<number>(0.25);
  const [downloading, setDownloading] = useState(false);
  const [showConfigModal, setShowConfigModal] = useState(false);
  const [copiedNotice, setCopiedNotice] = useState(false);
  const [isDetectingMasks, setIsDetectingMasks] = useState(false);
  const [aiNoticeFa, setAiNoticeFa] = useState<string | null>(null);
  const [showAdminTools, setShowAdminTools] = useState(false);

  // Fullscreen View Mode States
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [isFsMenuOpen, setIsFsMenuOpen] = useState<boolean>(false);
  const [isFsRotated, setIsFsRotated] = useState<boolean>(false);

  // References
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const roomImageRef = useRef<HTMLImageElement>(null);
  const rugImageRef = useRef<HTMLImageElement | null>(null);
  const rotatedRugCacheRef = useRef<{ image: HTMLImageElement; variants: Map<number, HTMLCanvasElement> } | null>(null);
  const offscreenCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const fsContainerRef = useRef<HTMLDivElement>(null);
  const fsCanvasRef = useRef<HTMLCanvasElement>(null);
  const fsOffscreenCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const imageCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const animFrameRef = useRef<number | null>(null);

  // Preload status indicator
  const [isRugLoaded, setIsRugLoaded] = useState(false);

  // Handlers for Fullscreen mode
  const handleEnterFullscreen = () => {
    setIsFsRotated(window.matchMedia('(orientation: portrait)').matches);
    setIsFullscreen(true);
    setIsFsMenuOpen(false);
    try {
      if (document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen().catch(() => {});
      }
    } catch (err) {
      console.warn('Fullscreen request bypassed:', err);
    }
  };

  useEffect(() => {
    if (!isFullscreen) return;
    const orientation = window.matchMedia('(orientation: portrait)');
    const updateOrientation = () => setIsFsRotated(orientation.matches);
    orientation.addEventListener('change', updateOrientation);
    return () => orientation.removeEventListener('change', updateOrientation);
  }, [isFullscreen]);

  const handleExitFullscreen = () => {
    setIsFullscreen(false);
    setIsFsMenuOpen(false);
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
    } catch (err) {
      console.warn('Exit fullscreen error bypassed:', err);
    }
  };

  // Helper to load and cache an image texture
  const loadAndCacheImage = useCallback((url: string): Promise<HTMLImageElement> => {
    if (imageCacheRef.current.has(url)) {
      return Promise.resolve(imageCacheRef.current.get(url)!);
    }
    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.src = url;
      img.onload = () => {
        imageCacheRef.current.set(url, img);
        if (img.decode) {
          img.decode().then(() => resolve(img)).catch(() => resolve(img));
        } else {
          resolve(img);
        }
      };
      img.onerror = () => resolve(img);
    });
  }, []);

  const getRotatedRug = useCallback((image: HTMLImageElement, rotation: number): HTMLImageElement | HTMLCanvasElement => {
    if (rotation === 0) return image;
    if (rotatedRugCacheRef.current?.image !== image) rotatedRugCacheRef.current = { image, variants: new Map() };
    const cached = rotatedRugCacheRef.current.variants.get(rotation);
    if (cached) return cached;
    const canvas = document.createElement('canvas');
    const width = image.naturalWidth || image.width;
    const height = image.naturalHeight || image.height;
    if (!width || !height) return image;
    const quarterTurn = rotation === 90 || rotation === 270;
    canvas.width = quarterTurn ? height : width;
    canvas.height = quarterTurn ? width : height;
    const context = canvas.getContext('2d');
    if (!context) return image;
    context.translate(canvas.width / 2, canvas.height / 2);
    context.rotate(rotation * Math.PI / 180);
    context.drawImage(image, -width / 2, -height / 2);
    rotatedRugCacheRef.current.variants.set(rotation, canvas);
    return canvas;
  }, []);

  // Generic draw helper onto any container & canvas pair
  const drawToCanvas = useCallback((
    container: HTMLDivElement | null,
    canvas: HTMLCanvasElement | null,
    offCanvasRef: React.MutableRefObject<HTMLCanvasElement | null>
  ) => {
    if (!container || !canvas || !rugImageRef.current) return;

    const rect = container.getBoundingClientRect();
    const width = container.clientWidth || rect.width;
    const height = container.clientHeight || rect.height;

    if (width === 0 || height === 0) return;

    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, width, height);

    // Convert percentage points to pixel coordinates
    const toPixel = (point: Point2D) => ({ x: point.x * width / 100, y: point.y * height / 100 });
    const image = rugImageRef.current;
    const placement = getDecorRugPlacement({ p0: toPixel(points.p0), p1: toPixel(points.p1), p2: toPixel(points.p2), p3: toPixel(points.p3) }, image.naturalWidth || image.width, image.naturalHeight || image.height);
    const { p0: p0Pixel, p1: p1Pixel, p2: p2Pixel, p3: p3Pixel } = placement.quad;

    // Reuse persistent Offscreen Canvas
    if (!offCanvasRef.current) {
      offCanvasRef.current = document.createElement('canvas');
    }
    const offCanvas = offCanvasRef.current;
    if (offCanvas.width !== width || offCanvas.height !== height) {
      offCanvas.width = width;
      offCanvas.height = height;
    }
    const offCtx = offCanvas.getContext('2d');
    if (!offCtx) return;

    offCtx.clearRect(0, 0, width, height);

    const isDragging = activeDraggingPoint !== null || activeDraggingMaskNode !== null;
    const meshSubdivisions = isDragging ? 10 : width < 600 ? 16 : 24;

    // 1. Draw perspective warped carpet image with optional 90-deg rotation
    const rugDrawable = getRotatedRug(image, placement.imageRotation);

    drawPerspectiveImage(
      offCtx,
      rugDrawable,
      p0Pixel,
      p1Pixel,
      p2Pixel,
      p3Pixel,
      meshSubdivisions
    );

    // 2. Apply shadow layer on rug quad before applying masks
    if (shadowStrength > 0) {
      offCtx.save();
      offCtx.globalCompositeOperation = 'source-atop';
      offCtx.globalAlpha = shadowStrength;
      offCtx.fillStyle = '#1e1b18';

      offCtx.beginPath();
      offCtx.moveTo(p0Pixel.x, p0Pixel.y);
      offCtx.lineTo(p1Pixel.x, p1Pixel.y);
      offCtx.lineTo(p2Pixel.x, p2Pixel.y);
      offCtx.lineTo(p3Pixel.x, p3Pixel.y);
      offCtx.closePath();
      offCtx.fill();

      offCtx.restore();
    }

    // 3. Cut out mask polygons (furniture occlusion)
    maskPolygons.forEach(polygon => {
      if (!polygon || polygon.length < 3) return;
      offCtx.save();
      offCtx.globalCompositeOperation = 'destination-out';
      const pixelPoints = polygon.map(p => ({
        x: (p.x / 100) * width,
        y: (p.y / 100) * height
      }));
      drawSmoothMaskPolygon(offCtx, pixelPoints, useSmoothCurves);
      offCtx.restore();
    });

    // 4. Render carpet layer with global opacity onto main canvas
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.drawImage(offCanvas, 0, 0);
    ctx.restore();
  }, [points, maskPolygons, opacity, shadowStrength, activeDraggingPoint, activeDraggingMaskNode, useSmoothCurves, getRotatedRug]);

  // Main Canvas Render Loop
  const renderCanvas = useCallback(() => {
    drawToCanvas(containerRef.current, canvasRef.current, offscreenCanvasRef);
    if (isFullscreen) {
      drawToCanvas(fsContainerRef.current, fsCanvasRef.current, fsOffscreenCanvasRef);
    }
  }, [drawToCanvas, isFullscreen]);

  // Schedule canvas render via requestAnimationFrame for smooth 60fps rendering
  const scheduleRender = useCallback(() => {
    if (animFrameRef.current !== null) {
      cancelAnimationFrame(animFrameRef.current);
    }
    animFrameRef.current = requestAnimationFrame(() => {
      renderCanvas();
      animFrameRef.current = null;
    });
  }, [renderCanvas]);

  // Load active rug texture instantly from cache if available and force render
  useEffect(() => {
    if (!activeRugUrl) return;
    let cancelled = false;
    if (imageCacheRef.current.has(activeRugUrl)) {
      rugImageRef.current = imageCacheRef.current.get(activeRugUrl)!;
      setIsRugLoaded(true);
      scheduleRender();
    } else {
      setIsRugLoaded(false);
      loadAndCacheImage(activeRugUrl).then((img) => {
        if (cancelled) return;
        rugImageRef.current = img;
        setIsRugLoaded(true);
        scheduleRender();
      });
    }
    return () => { cancelled = true; };
  }, [activeRugUrl, loadAndCacheImage, scheduleRender]);

  // Re-render canvas on state or size change
  useEffect(() => {
    if (isRugLoaded) {
      scheduleRender();
    }
  }, [isRugLoaded, scheduleRender, activeFabric, activeRugUrl, activeRugIndex, isFullscreen, isFsRotated]);

  // Handle ResizeObserver for main container
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const observer = new ResizeObserver(() => {
      renderCanvas();
    });
    observer.observe(container);

    return () => observer.disconnect();
  }, [renderCanvas]);

  // Handle ResizeObserver for fullscreen container
  useEffect(() => {
    const fsContainer = fsContainerRef.current;
    if (!fsContainer || !isFullscreen) return;

    const observer = new ResizeObserver(() => {
      renderCanvas();
    });
    observer.observe(fsContainer);

    return () => observer.disconnect();
  }, [isFullscreen, renderCanvas]);

  // Save changes to localStorage
  const handleSaveToLocalStorage = () => {
    try {
      localStorage.setItem(storageKey, JSON.stringify({
        points,
        maskPolygons,
        useSmoothCurves
      }));
      setAdminToolMode('none'); // Auto-exit editing mode so mask nodes and boundaries vanish cleanly
      showAppToast({
        type: 'success',
        title: isFa ? 'تنظیمات ذخیره شد' : 'Settings saved',
        message: isFa ? 'تنظیمات با موفقیت ذخیره شد و حالت ویرایش بسته شد.' : 'Editing mode closed.',
      });
    } catch {
      showAppToast({
        type: 'error',
        title: isFa ? 'خطا در ذخیره‌سازی' : 'Save error',
        message: isFa ? 'خطا در ذخیره‌سازی تنظیمات.' : 'Error saving settings.',
      });
    }
  };

  // Reset to original default settings
  const handleResetToDefaults = async () => {
    const confirmed = await requestAppConfirm({
      title: isFa ? 'بازنشانی تنظیمات دکور' : 'Reset Scene Settings',
      message: isFa ? 'آیا از بازنشانی کلیه تنظیمات به حالت اولیه کد مطمئن هستید؟' : 'Reset all settings to default code values?',
      isDanger: true,
      isFa,
    });
    if (confirmed) {
      setPoints({ ...scene.defaultPerspectivePoints });
      setMaskPolygons(scene.defaultMaskPolygons ? [...scene.defaultMaskPolygons] : []);
      localStorage.removeItem(storageKey);
      showAppToast({
        type: 'info',
        title: isFa ? 'تنظیمات بازنشانی شد' : 'Settings reset to defaults',
      });
    }
  };

  // Dragging Perspective Point Handles
  const handlePointerDownPerspective = (key: keyof typeof points) => (e: React.PointerEvent) => {
    if (adminToolMode !== 'perspective') return;
    e.stopPropagation();
    setActiveDraggingPoint(key);
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };

  // Dragging Mask Node Handles
  const handlePointerDownMaskNode = (polyIdx: number, nodeIdx: number) => (e: React.PointerEvent) => {
    if (adminToolMode !== 'masking') return;
    e.stopPropagation();
    setActiveDraggingMaskNode({ polyIdx, nodeIdx });
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };

  // Container Click & Drag PointerMove
  const handleContainerPointerMove = (e: React.PointerEvent) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const xPct = Math.max(0, Math.min(100, Number(((e.clientX - rect.left) / rect.width * 100).toFixed(2))));
    const yPct = Math.max(0, Math.min(100, Number(((e.clientY - rect.top) / rect.height * 100).toFixed(2))));

    if (activeDraggingPoint && adminToolMode === 'perspective') {
      setPoints(prev => ({
        ...prev,
        [activeDraggingPoint]: { x: xPct, y: yPct }
      }));
    } else if (activeDraggingMaskNode && adminToolMode === 'masking') {
      setMaskPolygons(prev => {
        const next = [...prev];
        const targetPoly = [...next[activeDraggingMaskNode.polyIdx]];
        targetPoly[activeDraggingMaskNode.nodeIdx] = { x: xPct, y: yPct };
        next[activeDraggingMaskNode.polyIdx] = targetPoly;
        return next;
      });
    }
  };

  const handleContainerPointerUp = () => {
    setActiveDraggingPoint(null);
    setActiveDraggingMaskNode(null);
  };

  // Click on image container in Masking mode to add new points to active polygon mask
  const handleContainerClick = (e: React.MouseEvent) => {
    if (adminToolMode !== 'masking') return;
    if (activeDraggingMaskNode) return; // ignore if ending a drag
    if (!containerRef.current) return;

    const rect = containerRef.current.getBoundingClientRect();
    const xPct = Number(((e.clientX - rect.left) / rect.width * 100).toFixed(1));
    const yPct = Number(((e.clientY - rect.top) / rect.height * 100).toFixed(1));

    setMaskPolygons(prev => {
      const next = [...prev];
      if (next.length === 0) {
        return [[{ x: xPct, y: yPct }]];
      }
      const targetIdx = activeMaskIndex < next.length ? activeMaskIndex : next.length - 1;
      const currentPoly = [...(next[targetIdx] || [])];
      currentPoly.push({ x: xPct, y: yPct });
      next[targetIdx] = currentPoly;
      return next;
    });
  };

  // Mask Management Actions
  const handleAddNewMask = () => {
    setMaskPolygons(prev => [...prev, []]);
    setActiveMaskIndex(maskPolygons.length);
  };

  const handleRemoveLastMaskPoint = (polyIdx: number) => {
    setMaskPolygons(prev => {
      const next = [...prev];
      if (!next[polyIdx]) return prev;
      const target = [...next[polyIdx]];
      target.pop();
      next[polyIdx] = target;
      return next;
    });
  };

  const handleDeleteMask = (polyIdx: number) => {
    setMaskPolygons(prev => prev.filter((_, idx) => idx !== polyIdx));
    setActiveMaskIndex(Math.max(0, polyIdx - 1));
  };

  // Download Configured Room Image Snapshot
  const handleDownloadSnapshot = async () => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    const roomImg = roomImageRef.current;
    if (!container || !canvas || !roomImg) return;

    setDownloading(true);

    try {
      const exportCanvas = document.createElement('canvas');
      exportCanvas.width = roomImg.naturalWidth || 1920;
      exportCanvas.height = roomImg.naturalHeight || 1080;

      const ctx = exportCanvas.getContext('2d');
      if (ctx) {
        // 1. Draw base room image
        ctx.drawImage(roomImg, 0, 0, exportCanvas.width, exportCanvas.height);

        // 2. Offscreen canvas for rug & masks at full resolution
        const exportOffCanvas = document.createElement('canvas');
        exportOffCanvas.width = exportCanvas.width;
        exportOffCanvas.height = exportCanvas.height;
        const exportOffCtx = exportOffCanvas.getContext('2d');

        if (exportOffCtx && rugImageRef.current) {
          const toPixel = (point: Point2D) => ({ x: point.x * exportCanvas.width / 100, y: point.y * exportCanvas.height / 100 });
          const image = rugImageRef.current;
          const placement = getDecorRugPlacement({ p0: toPixel(points.p0), p1: toPixel(points.p1), p2: toPixel(points.p2), p3: toPixel(points.p3) }, image.naturalWidth || image.width, image.naturalHeight || image.height);
          const { p0: p0Px, p1: p1Px, p2: p2Px, p3: p3Px } = placement.quad;
          const rugExportDrawable = getRotatedRug(image, placement.imageRotation);

          drawPerspectiveImage(exportOffCtx, rugExportDrawable, p0Px, p1Px, p2Px, p3Px, 35);

          // Apply shadow before mask cutouts
          if (shadowStrength > 0) {
            exportOffCtx.save();
            exportOffCtx.globalCompositeOperation = 'source-atop';
            exportOffCtx.globalAlpha = shadowStrength;
            exportOffCtx.fillStyle = '#1e1b18';
            exportOffCtx.beginPath();
            exportOffCtx.moveTo(p0Px.x, p0Px.y);
            exportOffCtx.lineTo(p1Px.x, p1Px.y);
            exportOffCtx.lineTo(p2Px.x, p2Px.y);
            exportOffCtx.lineTo(p3Px.x, p3Px.y);
            exportOffCtx.closePath();
            exportOffCtx.fill();
            exportOffCtx.restore();
          }

          // Apply masks cutout
          maskPolygons.forEach(polygon => {
            if (!polygon || polygon.length < 3) return;
            exportOffCtx.save();
            exportOffCtx.globalCompositeOperation = 'destination-out';
            const pixelPoints = polygon.map(p => ({
              x: (p.x / 100) * exportCanvas.width,
              y: (p.y / 100) * exportCanvas.height
            }));
            drawSmoothMaskPolygon(exportOffCtx, pixelPoints, useSmoothCurves);
            exportOffCtx.restore();
          });

          // Draw onto main canvas
          ctx.globalAlpha = opacity;
          ctx.drawImage(exportOffCanvas, 0, 0);
        }

        // Trigger Download
        const link = document.createElement('a');
        link.download = `decor-visualizer-${activeFabric.id}-${activeRug?.id || 'rug'}.png`;
        link.href = exportCanvas.toDataURL('image/png');
        link.click();
      }
    } catch (err) {
      console.error('Download snapshot failed', err);
    } finally {
      setDownloading(false);
    }
  };

  // AI Furniture Occlusion Mask Detection Handler
  const handleAiDetectMasks = async () => {
    try {
      setIsDetectingMasks(true);
      setAiNoticeFa(isFa ? 'در حال تحلیل هوشمند سالن پذیرایی جهت تشخیص دقیق لایه‌ها و پایه‌های مبل...' : 'Analyzing room scene with AI to detect furniture masks...');

      const imgEl = roomImageRef.current;
      if (!imgEl) {
        setAiNoticeFa(isFa ? 'تصویر سالن بارگذاری نشده است.' : 'Room image not loaded.');
        return;
      }

      const tempCanvas = document.createElement('canvas');
      tempCanvas.width = imgEl.naturalWidth || 1280;
      tempCanvas.height = imgEl.naturalHeight || 720;
      const tempCtx = tempCanvas.getContext('2d');
      if (!tempCtx) return;

      tempCtx.drawImage(imgEl, 0, 0, tempCanvas.width, tempCanvas.height);
      const base64Data = tempCanvas.toDataURL('image/jpeg', 0.85);

      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/detect-furniture-masks', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          imageBase64: base64Data,
          points: points
        })
      });

      const data = await res.json();
      if (data.status === 'success' && Array.isArray(data.maskPolygons) && data.maskPolygons.length > 0) {
        setMaskPolygons(data.maskPolygons);
        setAdminToolMode('masking');
        setActiveMaskIndex(0);
        setAiNoticeFa(isFa 
          ? `ماسک هوشمند با موفقیت شناسایی و اعمال شد (${data.maskPolygons.length} ناحیه مبل)! می‌توانید نقاط را به دلخواه جابجا یا ویرایش کنید.` 
          : `AI detected ${data.maskPolygons.length} furniture mask polygon(s)! You can now refine or edit any points.`);
      } else {
        setAiNoticeFa(data.messageFa || (isFa ? 'هیچ پوششی از مبل روی محدوده 4 ضلعی فرش شناسایی نشد.' : 'No furniture overlaps detected inside rug quad.'));
      }
    } catch (err) {
      console.error('[AI Mask Detection Error]', err);
      setAiNoticeFa(isFa ? 'خطا در برقراری ارتباط با سرویس هوش مصنوعی.' : 'AI request failed.');
    } finally {
      setIsDetectingMasks(false);
    }
  };

  const activeRugTitle = activeRug?.titleFa || activeRug?.title || activeRug?.nameFa || (isFa ? `فرش مدل ${activeRugIndex + 1}` : `Rug #${activeRugIndex + 1}`);

  // Formatted Code String for Exporting JSON
  const exportJsonCode = JSON.stringify({
    defaultPerspectivePoints: points,
    defaultMaskPolygons: maskPolygons,
    useSmoothCurves: useSmoothCurves
  }, null, 2);

  const handleCopyJson = () => {
    navigator.clipboard.writeText(exportJsonCode);
    setCopiedNotice(true);
    setTimeout(() => setCopiedNotice(false), 2500);
  };

  return (
    <div dir={isFa ? 'rtl' : 'ltr'} className={`min-h-[100dvh] w-full ${isLight ? 'bg-[#f7f6f2] text-[#25332d]' : 'bg-[#101813] text-white'} flex flex-col transition-colors select-none overflow-y-auto pb-[env(safe-area-inset-bottom)]`}>
      {/* Header Bar */}
      <header className={`px-3 sm:px-4 py-3 border-b flex flex-wrap items-center justify-between gap-2 z-30 backdrop-blur-md ${
        isLight ? 'bg-[#f7f6f2] border-[#e3e9e1]' : 'bg-[#17231b] border-white/10'
      }`}>
        <div className="flex min-w-0 items-center gap-2">
          <button
            onClick={onBack}
            aria-label={isFa ? 'بازگشت به انتخاب دکور' : 'Back to rooms'}
            className={`h-11 w-11 shrink-0 flex items-center justify-center rounded-xl transition-all ${
              isLight ? 'bg-slate-100 hover:bg-slate-200 text-slate-700' : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
            }`}
          >
            {isFa ? <ArrowRight className="w-5 h-5" /> : <ArrowLeft className="w-5 h-5" />}
          </button>

          <div className="min-w-0">
            <h2 className="text-sm md:text-base font-bold line-clamp-1 flex items-center gap-2">
              <span>{isFa ? scene.titleFa : scene.titleEn}</span>
              {isAdmin && (
                <span className="text-[10px] bg-amber-500/20 text-amber-500 border border-amber-500/40 px-2 py-0.5 rounded-md font-extrabold flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3" />
                  {isFa ? 'مدیر سیستم' : 'Admin'}
                </span>
              )}
            </h2>
            <p className="text-[11px] text-slate-400">
              {isFa ? `پارچه مبل: ${activeFabric.nameFa}` : `Sofa Fabric: ${activeFabric.nameEn}`}
            </p>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2">
          {isAdmin && <button type="button" onClick={() => setShowAdminTools(value => !value)} aria-expanded={showAdminTools} className="min-h-11 rounded-xl border border-[#94a99a] px-3 text-xs font-bold"><Settings2 className="h-4 w-4 sm:hidden" /><span className="hidden sm:inline">{isFa ? 'ابزار مدیر' : 'Admin tools'}</span></button>}
          {/* Fullscreen Mode Button ("دیدن تمام صفحه") */}
          <button
            onClick={handleEnterFullscreen}
            className="min-h-11 px-3 rounded-xl bg-[#304b3d] hover:bg-[#405f4d] text-white text-xs font-bold flex items-center gap-1.5 transition-all active:scale-95"
            title={isFa ? 'نمایش تمام صفحه' : 'View Fullscreen'}
          >
            <Maximize2 className="w-4 h-4 text-cyan-200" />
            <span className="hidden sm:inline">{isFa ? 'دیدن تمام صفحه' : 'Fullscreen'}</span>
          </button>

          {/* Download Button */}
          <button
            onClick={handleDownloadSnapshot}
            disabled={downloading}
            aria-label={isFa ? 'ذخیره عکس دکور' : 'Save room image'}
            className="min-h-11 px-3 rounded-xl border border-[#94a99a] text-xs font-bold flex items-center gap-2"
          >
            <Download className="w-4 h-4" />
            <span className="hidden sm:inline">{isFa ? 'ذخیره عکس' : 'Save Image'}</span>
          </button>
        </div>
      </header>

      {/* ADMIN EXCLUSIVE TOOLBAR BAR */}
      {isAdmin && showAdminTools && (
        <div className={`px-4 py-2.5 border-b z-20 flex flex-wrap items-center justify-between gap-3 text-xs ${
          isLight ? 'bg-amber-500/10 border-amber-200/60 text-slate-800' : 'bg-amber-950/30 border-amber-500/20 text-amber-100'
        }`}>
          <div className="flex items-center gap-2 font-bold text-amber-600 dark:text-amber-400">
            <Settings2 className="w-4 h-4 text-amber-500 animate-spin-slow" />
            <span>{isFa ? 'ابزارهای تخصصی ادمین:' : 'Admin Positioning & Masking Tools:'}</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Mode 1: Perspective Quad Calibration */}
            <button
              onClick={() => setAdminToolMode(adminToolMode === 'perspective' ? 'none' : 'perspective')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
                adminToolMode === 'perspective'
                  ? 'bg-amber-500 text-slate-950 shadow-lg shadow-amber-500/30 ring-2 ring-amber-400'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
              }`}
            >
              <Grid className="w-3.5 h-3.5" />
              <span>{isFa ? '۱. تنظیم ۴ نقطه پرسپکتیو' : '1. Perspective Quad'}</span>
            </button>

            {/* Mode 2: Furniture Occlusion Masking */}
            <button
              onClick={() => setAdminToolMode(adminToolMode === 'masking' ? 'none' : 'masking')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
                adminToolMode === 'masking'
                  ? 'bg-rose-500 text-white shadow-lg shadow-rose-500/30 ring-2 ring-rose-400'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
              }`}
            >
              <Scissors className="w-3.5 h-3.5" />
              <span>{isFa ? '۲. ماسک‌گذاری دستی' : '2. Manual Masking'}</span>
              {maskPolygons.length > 0 && (
                <span className="bg-rose-950 text-rose-200 text-[10px] px-1.5 py-0.2 rounded-full font-black">
                  {maskPolygons.length}
                </span>
              )}
            </button>

            {/* Mode 3: AI Auto-Mask Furniture Detection */}
            <button
              onClick={handleAiDetectMasks}
              disabled={isDetectingMasks}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all bg-gradient-to-r from-purple-600 via-indigo-600 to-amber-500 hover:from-purple-500 hover:to-amber-400 text-white shadow-lg shadow-indigo-500/30 disabled:opacity-60 cursor-pointer ${
                isDetectingMasks ? 'animate-pulse' : ''
              }`}
              title={isFa ? 'تشخیص خودکار پوشش‌های مبل روی ۴ ضلعی فرش توسط هوش مصنوعی' : 'Auto-detect furniture covering rug quad using Gemini AI'}
            >
              {isDetectingMasks ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Wand2 className="w-3.5 h-3.5" />
              )}
              <span>
                {isDetectingMasks 
                  ? (isFa ? 'در حال تشخیص AI...' : 'AI Analyzing...') 
                  : (isFa ? '۳. تشخیص هوشمند ماسک (AI)' : '3. AI Auto-Mask')}
              </span>
            </button>

            {/* Save Config */}
            <button
              onClick={handleSaveToLocalStorage}
              className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-1 transition-all"
              title={isFa ? 'ذخیره در مرورگر' : 'Save Config'}
            >
              <Save className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{isFa ? 'ذخیره' : 'Save'}</span>
            </button>

            {/* View JSON Code Modal */}
            <button
              onClick={() => setShowConfigModal(true)}
              className="px-2.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold flex items-center gap-1 transition-all"
              title={isFa ? 'مشاهده و کپی کد کانفیگ' : 'View Code'}
            >
              <Copy className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{isFa ? 'کد JSON' : 'JSON'}</span>
            </button>

            {/* Reset Defaults */}
            <button
              onClick={handleResetToDefaults}
              className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition-all"
              title={isFa ? 'بازنشانی به تنظیمات پیش‌فرض' : 'Reset Defaults'}
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* ADMIN MASKING SUB-TOOLBAR */}
      {isAdmin && adminToolMode === 'masking' && (
        <div className="bg-rose-950/90 text-rose-100 px-4 py-2 text-xs border-b border-rose-800 flex flex-wrap items-center justify-between gap-3 z-20">
          <div className="flex items-center gap-2">
            <Info className="w-4 h-4 text-rose-300" />
            <span>
              {isFa 
                ? 'راهنما: برای ایجاد یا تغییر انحناهای ماسک مبل، نقاط چندضلعی را جابجا کنید. منحنی‌سازی هوشمند انحناهای نرم مبل را هموار می‌سازد.' 
                : 'Guide: Adjust points around furniture. AI Smooth Curves automatically fits organic curves around sofa arms and cushions.'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* AI Smooth Curves Toggle */}
            <button
              onClick={() => setUseSmoothCurves(prev => !prev)}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                useSmoothCurves 
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/50 shadow-sm' 
                  : 'bg-slate-800 text-slate-400 border border-slate-700'
              }`}
              title={isFa ? 'فعال/غیرفعال‌سازی منحنی‌سازی انحنای مبل با الگوریتم هوشمند' : 'Toggle AI Smooth Curves'}
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              <span>{isFa ? (useSmoothCurves ? 'انحنای هوشمند: فعال' : 'انحنای مستقیم') : (useSmoothCurves ? 'Curves: AI Smooth' : 'Curves: Straight')}</span>
            </button>

            {/* AI Re-detect button */}
            <button
              onClick={handleAiDetectMasks}
              disabled={isDetectingMasks}
              className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold flex items-center gap-1.5 transition-all disabled:opacity-50 cursor-pointer"
              title={isFa ? 'بازتشخیص هوشمند انحناها با AI' : 'Re-detect masks with AI'}
            >
              {isDetectingMasks ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wand2 className="w-3.5 h-3.5 text-amber-300" />}
              <span>{isFa ? 'تشخیص مجدد AI' : 'Re-detect AI'}</span>
            </button>

            <button
              onClick={handleAddNewMask}
              className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isFa ? 'ماسک جدید' : 'New Mask'}</span>
            </button>

            {maskPolygons[activeMaskIndex]?.length > 0 && (
              <button
                onClick={() => handleRemoveLastMaskPoint(activeMaskIndex)}
                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold"
              >
                {isFa ? 'حذف آخرین نقطه' : 'Undo Point'}
              </button>
            )}

            {maskPolygons.length > 0 && (
              <button
                onClick={() => handleDeleteMask(activeMaskIndex)}
                className="px-2.5 py-1 rounded-lg bg-red-800 hover:bg-red-700 text-white font-bold flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{isFa ? 'حذف این ماسک' : 'Delete Mask'}</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* AI NOTICE BANNER */}
      {isAdmin && aiNoticeFa && (
        <div className="bg-indigo-950/95 text-indigo-100 px-4 py-2.5 text-xs border-b border-indigo-800/80 flex items-center justify-between gap-3 z-20 shadow-inner">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-400 animate-pulse flex-shrink-0" />
            <span className="font-semibold">{aiNoticeFa}</span>
          </div>
          <button
            onClick={() => setAiNoticeFa(null)}
            className="p-1 rounded-lg hover:bg-indigo-900 text-indigo-300 hover:text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main Room Viewport */}
      <div className="relative overflow-hidden flex items-center justify-center px-2 py-3 md:p-6">
        <div 
          ref={containerRef}
          onClick={handleContainerClick}
          onPointerMove={handleContainerPointerMove}
          onPointerUp={handleContainerPointerUp}
          className={`relative max-w-6xl w-full aspect-[16/9] rounded-2xl md:rounded-3xl overflow-hidden shadow-lg bg-black border border-slate-800 ${
            adminToolMode === 'masking' ? 'cursor-crosshair' : ''
          }`}
        >
          {/* Base Room Background Photo (Switches with activeFabric.imageUrl) */}
          <img
            ref={roomImageRef}
            src={activeFabric.imageUrl}
            alt="Room Scene"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover transition-all duration-500 pointer-events-none"
            onLoad={() => renderCanvas()}
          />

          {/* Warp Canvas Overlay for Carpet */}
          <canvas
            ref={canvasRef}
            className="absolute inset-0 w-full h-full pointer-events-none z-10"
          />

          {/* DRAGGABLE HANDLES IN PERSPECTIVE QUAD CALIBRATION MODE */}
          {adminToolMode === 'perspective' && (
            <div className="absolute inset-0 z-30 pointer-events-auto">
              {(Object.keys(points) as Array<keyof typeof points>).map((key, idx) => {
                const p = points[key];
                const labelsFa = ['۱ (بالا-چپ)', '۲ (بالا-راست)', '۳ (پایین-راست)', '۴ (پایین-چپ)'];
                return (
                  <div
                    key={key}
                    onPointerDown={handlePointerDownPerspective(key)}
                    style={{ left: `${p.x}%`, top: `${p.y}%` }}
                    className="absolute -translate-x-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-amber-500 border-2 border-white shadow-2xl cursor-grab active:cursor-grabbing flex items-center justify-center text-[11px] font-black text-slate-950 hover:scale-125 transition-transform"
                    title={labelsFa[idx]}
                  >
                    {idx + 1}
                  </div>
                );
              })}

              {/* Connecting Perspective Lines SVG */}
              <svg className="w-full h-full pointer-events-none">
                <polygon
                  points={`${points.p0.x}%,${points.p0.y}% ${points.p1.x}%,${points.p1.y}% ${points.p2.x}%,${points.p2.y}% ${points.p3.x}%,${points.p3.y}%`}
                  fill="rgba(245, 158, 11, 0.15)"
                  stroke="#f59e0b"
                  strokeWidth="2"
                  strokeDasharray="4 4"
                />
              </svg>
            </div>
          )}

          {/* VISUAL OVERLAY FOR MASKING POLYGONS IN MASKING MODE */}
          {adminToolMode === 'masking' && (
            <div className="absolute inset-0 z-30 pointer-events-auto">
              <svg className="w-full h-full pointer-events-none" viewBox="0 0 100 100" preserveAspectRatio="none">
                {maskPolygons.map((poly, polyIdx) => {
                  if (poly.length === 0) return null;
                  const isActive = polyIdx === activeMaskIndex;
                  const pathD = getSmoothSvgMaskPath(poly, useSmoothCurves);
                  return (
                    <g key={polyIdx}>
                      <path
                        d={pathD}
                        fill={isActive ? 'rgba(244, 63, 94, 0.35)' : 'rgba(244, 63, 94, 0.15)'}
                        stroke={isActive ? '#f43f5e' : '#fb7185'}
                        strokeWidth={isActive ? '0.6' : '0.4'}
                        strokeDasharray={isActive ? 'none' : '1 1'}
                      />
                    </g>
                  );
                })}
              </svg>

              {/* Draggable Vertex Nodes for Mask Polygons */}
              {maskPolygons.map((poly, polyIdx) => (
                <React.Fragment key={polyIdx}>
                  {poly.map((node, nodeIdx) => {
                    const isActivePoly = polyIdx === activeMaskIndex;
                    return (
                      <div
                        key={nodeIdx}
                        onPointerDown={handlePointerDownMaskNode(polyIdx, nodeIdx)}
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveMaskIndex(polyIdx);
                        }}
                        style={{ left: `${node.x}%`, top: `${node.y}%` }}
                        className={`absolute -translate-x-1/2 -translate-y-1/2 w-5 h-5 rounded-full border-2 shadow-xl cursor-grab active:cursor-grabbing flex items-center justify-center text-[9px] font-bold ${
                          isActivePoly 
                            ? 'bg-rose-500 border-white text-white scale-110' 
                            : 'bg-rose-900 border-rose-300 text-rose-200 opacity-80'
                        }`}
                        title={isFa ? `نقطه ${nodeIdx + 1} از ماسک ${polyIdx + 1}` : `Node ${nodeIdx + 1}`}
                      >
                        {nodeIdx + 1}
                      </div>
                    );
                  })}
                </React.Fragment>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Minimalist Bottom Selector Ribbon */}
      <div className={`p-3 md:p-4 border-t z-30 backdrop-blur-xl ${
        isLight ? 'bg-[#f7f6f2] border-[#e3e9e1]' : 'bg-[#17231b] border-white/10'
      }`}>
        <div className="max-w-6xl mx-auto flex flex-col gap-3">
          {/* 1. Sofa Fabric Selector ("تغییر رنگ مبل") */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <Palette className="w-3.5 h-3.5 text-amber-500" />
                <span>{isFa ? 'تغییر رنگ مبل:' : 'Sofa Color:'}</span>
              </span>
              <span className="text-[11px] font-extrabold text-amber-500">
                {isFa ? activeFabric.nameFa : activeFabric.nameEn}
              </span>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-thin">
              {scene.sofaFabrics.map((fabric) => {
                const isActive = activeFabric.id === fabric.id;
                return (
                  <button
                    key={fabric.id}
                    onClick={() => setActiveFabric(fabric)}
                    aria-pressed={isActive}
                    className={`min-h-11 flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-[11px] font-bold transition-all whitespace-nowrap flex-shrink-0 cursor-pointer ${
                      isActive 
                        ? 'border-amber-500 bg-amber-500/10 text-amber-600 dark:text-amber-400 ring-2 ring-amber-500/20 shadow-sm scale-102' 
                        : isLight 
                          ? 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700' 
                          : 'border-slate-800 bg-slate-800/60 hover:bg-slate-800 text-slate-300'
                    }`}
                  >
                    <span 
                      className="w-3.5 h-3.5 rounded-full border border-white/50 shadow-inner flex-shrink-0"
                      style={{ backgroundColor: fabric.colorHex }}
                    />
                    <span>{isFa ? fabric.nameFa : fabric.nameEn}</span>
                    {isActive && <Check className="w-3 h-3 text-amber-500 stroke-[3]" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Divider */}
          <div className="h-px bg-slate-200 dark:bg-slate-800/80 w-full" />

          {/* 2. Carpet Selector ("تغییر فرش") */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-amber-500" />
                <span>{isFa ? 'تغییر فرش روی زمین (۵ مدل انتخابی):' : 'Select Carpet Floor Model:'}</span>
              </span>

            </div>

            <div className="flex items-center gap-2 md:gap-3 overflow-x-auto pb-1">
              {selectedRugs.slice(0, 5).map((rug, idx) => {
                const isActive = activeRugIndex === idx;
                const rugTitle = rug.titleFa || rug.title || rug.nameFa || rug.name || (isFa ? `طرح ${idx + 1}` : `Model #${idx + 1}`);
                const imgUrl = getRugImageUrl(rug);

                return (
                  <button
                    key={rug.id || idx}
                    onClick={() => {
                      setActiveRugIndex(idx);
                    }}
                    aria-pressed={isActive}
                    className={`group relative rounded-2xl border-2 overflow-hidden transition-all text-right flex flex-col justify-between w-24 md:w-36 flex-shrink-0 cursor-pointer ${
                      isActive 
                        ? 'border-amber-500 ring-4 ring-amber-500/20 scale-105 shadow-lg' 
                        : isLight 
                          ? 'border-slate-200 bg-slate-50 hover:border-amber-300' 
                          : 'border-slate-800 bg-slate-800/40 hover:border-amber-500/50'
                    }`}
                  >
                    <div className="aspect-[4/3] w-full relative overflow-hidden bg-slate-200 dark:bg-slate-800">
                      <img
                        src={imgUrl}
                        alt={rugTitle}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover transition-transform group-hover:scale-105"
                      />
                      <div className={`absolute top-1.5 right-1.5 font-black text-[10px] px-2 py-0.5 rounded-full shadow-md ${
                        isActive ? 'bg-amber-500 text-slate-950 ring-1 ring-amber-300' : 'bg-slate-950/80 text-white'
                      }`}>
                        #{idx + 1}
                      </div>
                    </div>

                    <div className="p-1.5">
                      <div className="text-[11px] font-bold truncate">
                        {rugTitle}
                      </div>
                      {rug.price != null && <div className="mt-1 text-[10px] font-bold">{Number(rug.price).toLocaleString(isFa ? 'fa-IR' : 'en-US')} {isFa ? 'تومان' : 'tomans'}</div>}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* EXPORT CONFIGURATION JSON MODAL (ADMIN ONLY) */}
      <AnimatePresence>
        {showConfigModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className={`w-full max-w-2xl rounded-3xl p-6 shadow-2xl border flex flex-col gap-4 max-h-[85vh] ${
                isLight ? 'bg-white border-slate-200 text-slate-900' : 'bg-slate-900 border-slate-800 text-slate-100'
              }`}
            >
              <div className="flex items-center justify-between border-b pb-3 border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-2 font-bold text-base text-amber-500">
                  <Copy className="w-5 h-5" />
                  <span>{isFa ? 'کد تنظیمات پرسپکتیو و ماسک‌گذاری (JSON)' : 'Perspective & Mask JSON Config'}</span>
                </div>
                <button
                  onClick={() => setShowConfigModal(false)}
                  className="p-1 rounded-full hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-400"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <p className="text-xs text-slate-400">
                {isFa
                  ? 'می‌توانید این کد JSON را کپی کرده و مستقیم در فایل premadeDecorScenes.ts قرار دهید تا به صورت ماندگار ذخیره شود.'
                  : 'Copy this JSON snippet and paste it directly into premadeDecorScenes.ts for permanent setup.'}
              </p>

              <div className="relative flex-1 min-h-0 bg-slate-950 text-amber-300 font-mono text-xs p-4 rounded-2xl overflow-auto border border-slate-800 dir-ltr text-left">
                <pre>{exportJsonCode}</pre>
              </div>

              <div className="flex items-center justify-between gap-3 pt-2">
                <span className="text-xs text-emerald-500 font-bold">
                  {copiedNotice && (isFa ? 'کپی شد!' : 'Copied!')}
                </span>

                <div className="flex items-center gap-2">
                  <button
                    onClick={handleCopyJson}
                    className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center gap-2 shadow-lg shadow-amber-500/20"
                  >
                    <Copy className="w-4 h-4" />
                    <span>{isFa ? 'کپی کد کانفیگ' : 'Copy JSON Code'}</span>
                  </button>

                  <button
                    onClick={() => setShowConfigModal(false)}
                    className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs"
                  >
                    {isFa ? 'بستن' : 'Close'}
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* FULLSCREEN VIEW OVERLAY WITH HAMBURGER MENU */}
      <AnimatePresence>
        {isFullscreen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black flex flex-col justify-between overflow-hidden select-none"
          >
            {/* TOP FLOATING OVERLAY BAR */}
            <div className="absolute top-0 left-0 right-0 z-[60] px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] bg-gradient-to-b from-black/95 via-black/60 to-transparent flex items-center justify-between pointer-events-auto">
              {/* Exit Button */}
              <button
                onClick={handleExitFullscreen}
                className="min-h-11 px-3.5 py-2 rounded-xl bg-red-600/90 hover:bg-red-500 text-white font-black text-xs flex items-center gap-2 shadow-xl backdrop-blur-md transition-all active:scale-95 cursor-pointer"
              >
                <X className="w-4 h-4" />
                <span>{isFa ? 'خروج' : 'Exit'}</span>
              </button>

              {/* Top Right Controls */}
              <div className="flex items-center gap-2">
                {/* Hamburger Menu Button */}
                <button
                  onClick={() => setIsFsMenuOpen(prev => !prev)}
                  aria-expanded={isFsMenuOpen}
                  className={`min-h-11 px-3.5 py-2 rounded-xl font-black text-xs flex items-center gap-2 shadow-xl border backdrop-blur-md transition-all cursor-pointer ${
                    isFsMenuOpen
                      ? 'bg-amber-500 text-slate-950 border-amber-400'
                      : 'bg-slate-900/90 hover:bg-slate-800 text-amber-400 border-amber-500/40'
                  }`}
                >
                  <Menu className="w-5 h-5 text-amber-400" />
                  <span>{isFa ? 'تغییر مبل و فرش' : 'Options'}</span>
                </button>
              </div>
            </div>

            {/* MAIN FULLSCREEN VIEWPORT STAGE */}
            <div className="w-full h-full flex items-center justify-center relative overflow-hidden bg-black p-0">
              <div
                ref={fsContainerRef}
                className={`relative transition-all duration-300 overflow-hidden shadow-2xl flex items-center justify-center ${
                  isFsRotated
                    ? 'w-[min(100dvh,177.78vw)] aspect-[16/9] max-w-none rotate-90 origin-center'
                    : 'w-[min(100vw,177.78dvh)] aspect-[16/9] max-w-none'
                }`}
              >
                {/* Base Room Background Image */}
                <img
                  src={activeFabric.imageUrl}
                  alt="Room Scene Fullscreen"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover pointer-events-none"
                  onLoad={() => scheduleRender()}
                />

                {/* Perspective Carpet Canvas Overlay */}
                <canvas
                  ref={fsCanvasRef}
                  className="absolute inset-0 w-full h-full pointer-events-none z-10"
                />
              </div>
            </div>

            <div dir={isFa ? 'rtl' : 'ltr'} className="absolute inset-x-0 bottom-0 z-[55] space-y-2 bg-black/85 px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] text-white sm:hidden">
              <div className="flex items-center gap-2">
                <span className="w-10 shrink-0 text-xs font-bold">{isFa ? 'مبل' : 'Sofa'}</span>
                <div className="flex min-w-0 flex-1 gap-2 overflow-x-auto">
                  {scene.sofaFabrics.map((fabric) => (
                    <button
                      key={fabric.id}
                      type="button"
                      onClick={() => setActiveFabric(fabric)}
                      aria-pressed={activeFabric.id === fabric.id}
                      className={`flex min-h-11 shrink-0 items-center gap-2 rounded-xl border px-3 text-xs font-bold ${activeFabric.id === fabric.id ? 'border-amber-400 bg-amber-400/20' : 'border-white/20 bg-white/10'}`}
                    >
                      <span className="h-4 w-4 rounded-full border border-white/50" style={{ backgroundColor: fabric.colorHex }} />
                      <span>{isFa ? fabric.nameFa : fabric.nameEn}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-10 shrink-0 text-xs font-bold">{isFa ? 'فرش' : 'Rug'}</span>
                <div className="flex min-w-0 flex-1 gap-2 overflow-x-auto">
                  {selectedRugs.slice(0, 5).map((rug, idx) => {
                    const title = rug.title || rug.nameFa || rug.name || (isFa ? `طرح ${idx + 1}` : `Model #${idx + 1}`);
                    return (
                      <button
                        key={rug.id || idx}
                        type="button"
                        onClick={() => setActiveRugIndex(idx)}
                        aria-label={title}
                        aria-pressed={activeRugIndex === idx}
                        className={`flex min-h-11 shrink-0 items-center gap-2 rounded-xl border px-2 text-xs font-bold ${activeRugIndex === idx ? 'border-amber-400 bg-amber-400/20' : 'border-white/20 bg-white/10'}`}
                      >
                        <img src={getRugImageUrl(rug)} alt="" referrerPolicy="no-referrer" className="h-9 w-10 rounded-lg object-cover" />
                        <span className="max-w-24 truncate">{title}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* HAMBURGER MENU DRAWER OVERLAY */}
            <AnimatePresence>
              {isFsMenuOpen && (
                <div className="fixed inset-0 z-[70] flex justify-end bg-black/60 backdrop-blur-sm">
                  <motion.div
                    initial={{ x: '100%' }}
                    animate={{ x: 0 }}
                    exit={{ x: '100%' }}
                    transition={{ type: 'spring', damping: 25, stiffness: 200 }}
                    className="w-80 max-w-[85vw] h-full bg-slate-900/95 text-slate-100 border-l border-slate-800 p-5 overflow-y-auto flex flex-col gap-5 shadow-2xl dir-rtl text-right"
                  >
                    <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                      <div className="flex items-center gap-2 font-black text-amber-400 text-sm">
                        <Palette className="w-4 h-4" />
                        <span>{isFa ? 'منوی تغییر رنگ مبل و فرش' : 'Change Sofa & Carpet'}</span>
                      </div>
                      <button
                        onClick={() => setIsFsMenuOpen(false)}
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white cursor-pointer"
                      >
                        <X className="w-5 h-5" />
                      </button>
                    </div>

                    {/* SECTION 1: SOFA FABRIC SELECTOR */}
                    <div className="space-y-2">
                      <label className="text-xs font-bold text-amber-400 flex items-center gap-1.5">
                        <Palette className="w-3.5 h-3.5" />
                        <span>{isFa ? 'انتخاب رنگ پارچه مبل:' : 'Sofa Fabric:'}</span>
                      </label>
                      <div className="grid grid-cols-1 gap-1.5">
                        {scene.sofaFabrics.map((fabric) => {
                          const isActive = activeFabric.id === fabric.id;
                          return (
                            <button
                              key={fabric.id}
                              onClick={() => {
                                setActiveFabric(fabric);
                              }}
                              className={`w-full flex items-center justify-between p-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                                isActive
                                  ? 'border-amber-500 bg-amber-500/20 text-amber-300 ring-1 ring-amber-400'
                                  : 'border-slate-800 bg-slate-800/60 hover:bg-slate-800 text-slate-300'
                              }`}
                            >
                              <div className="flex items-center gap-2.5">
                                <span
                                  className="w-4 h-4 rounded-full border border-white/50 shadow-md"
                                  style={{ backgroundColor: fabric.colorHex }}
                                />
                                <span>{fabric.nameFa}</span>
                              </div>
                              {isActive && <Check className="w-4 h-4 text-amber-400" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="h-px bg-slate-800 w-full" />

                    {/* SECTION 2: CARPET SELECTOR */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-bold text-amber-400 flex items-center gap-1.5">
                          <Layers className="w-3.5 h-3.5" />
                          <span>{isFa ? 'فرش‌های انتخاب‌شده:' : 'Selected Carpets:'}</span>
                        </label>

                      </div>

                      <div className="grid grid-cols-1 gap-2">
                        {selectedRugs.slice(0, 5).map((rug, idx) => {
                          const isActive = activeRugIndex === idx;
                          const rugTitle = rug.title || rug.nameFa || rug.name || (isFa ? `طرح ${idx + 1}` : `Model #${idx + 1}`);
                          const imgUrl = getRugImageUrl(rug);

                          return (
                            <button
                              key={rug.id || idx}
                              onClick={() => {
                                setActiveRugIndex(idx);
                              }}
                              className={`flex items-center gap-3 p-2 rounded-xl border-2 transition-all cursor-pointer text-right ${
                                isActive
                                  ? 'border-amber-500 bg-amber-500/15 ring-2 ring-amber-500/20'
                                  : 'border-slate-800 bg-slate-800/40 hover:border-slate-700'
                              }`}
                            >
                              <div className="w-14 h-10 rounded-lg bg-slate-800 overflow-hidden relative flex-shrink-0">
                                <img
                                  src={imgUrl}
                                  alt={rugTitle}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                                <div className={`absolute top-0.5 right-0.5 text-[8px] font-black px-1 rounded ${
                                  isActive ? 'bg-amber-500 text-slate-950' : 'bg-slate-950/80 text-white'
                                }`}>
                                  #{idx + 1}
                                </div>
                              </div>

                              <div className="flex-1 min-w-0">
                                <div className="text-xs font-bold truncate text-slate-200">
                                  {rugTitle}
                                </div>
                              </div>

                              {isActive && <Check className="w-4 h-4 text-amber-400 flex-shrink-0" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </motion.div>
                </div>
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
