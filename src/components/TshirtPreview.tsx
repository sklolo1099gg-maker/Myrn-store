import React, { useEffect, useRef, useState } from 'react';
import { PrintConfig, ProductCategory } from '../types';
import {
  BLACK_COMPRESSION_BACK_URL,
  BLACK_COMPRESSION_SHIRT_URL,
  MYRN_LOGO_URL,
} from '../data/defaultCatalog';

interface TshirtPreviewProps {
  category: ProductCategory;
  colorHex: string;
  hasCustomPrint: boolean;
  printConfig: PrintConfig;
  previewImageUrl?: string;
  frontShirtUrl?: string;
  backShirtUrl?: string;
  interactive?: boolean;
  onOffsetChange?: (offsetX: number, offsetY: number) => void;
  compact?: boolean;
}

const shirtRenderCache = new Map<string, string>();

function hashSourceKey(src: string): string {
  let hash = 0;
  const step = Math.max(1, Math.floor(src.length / 64));
  for (let i = 0; i < src.length; i += step) {
    hash = (hash * 31 + src.charCodeAt(i)) | 0;
  }
  return `${src.length}_${hash >>> 0}`;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [17, 17, 21];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function isNearBlack(hex: string): boolean {
  const [r, g, b] = hexToRgb(hex);
  return r < 45 && g < 45 && b < 45;
}

function isNearWhite(hex: string): boolean {
  const [r, g, b] = hexToRgb(hex);
  return r > 210 && g > 210 && b > 210;
}

function detectCornerBackgroundType(
  data: Uint8ClampedArray,
  width: number,
  height: number
): 'transparent' | 'black' | 'white' | 'none' {
  const coords = [
    [1, 1],
    [Math.max(0, width - 2), 1],
    [1, Math.max(0, height - 2)],
    [Math.max(0, width - 2), Math.max(0, height - 2)],
  ];
  let transparentCount = 0;
  let blackCount = 0;
  let whiteCount = 0;

  for (const [cx, cy] of coords) {
    const p = (cy * width + cx) * 4;
    const r = data[p];
    const g = data[p + 1];
    const b = data[p + 2];
    const a = data[p + 3];
    if (a < 25) {
      transparentCount++;
    } else if (r <= 10 && g <= 10 && b <= 10) {
      blackCount++;
    } else if (
      Math.min(r, g, b) >= 238 &&
      Math.max(r, g, b) - Math.min(r, g, b) <= 16
    ) {
      whiteCount++;
    }
  }

  if (transparentCount >= 3) return 'transparent';
  if (blackCount >= 3) return 'black';
  if (whiteCount >= 3) return 'white';
  return 'none';
}

function removeOuterBackground(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  mode: 'black' | 'white'
) {
  const visited = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let head = 0;
  let tail = 0;

  const isBgPixel = (idx: number) => {
    const p = idx * 4;
    const a = data[p + 3];
    if (a < 20) return true;
    const r = data[p];
    const g = data[p + 1];
    const b = data[p + 2];
    if (mode === 'black') {
      return r <= 5 && g <= 5 && b <= 5;
    }
    return (
      Math.min(r, g, b) >= 236 && Math.max(r, g, b) - Math.min(r, g, b) <= 18
    );
  };

  const pushIfBg = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const idx = y * width + x;
    if (visited[idx]) return;
    if (isBgPixel(idx)) {
      visited[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < width; x++) {
    pushIfBg(x, 0);
    pushIfBg(x, height - 1);
  }
  for (let y = 0; y < height; y++) {
    pushIfBg(0, y);
    pushIfBg(width - 1, y);
  }

  while (head < tail) {
    const idx = queue[head++];
    data[idx * 4 + 3] = 0;
    const x = idx % width;
    const y = (idx - x) / width;
    pushIfBg(x + 1, y);
    pushIfBg(x - 1, y);
    pushIfBg(x, y + 1);
    pushIfBg(x, y - 1);
  }
}

async function renderCompressionShirt(
  side: 'front' | 'back',
  colorHex: string,
  baseSrc: string
): Promise<string> {
  const normalizedHex = colorHex.toLowerCase();
  const isWhite = isNearWhite(normalizedHex);
  const isBlack = isNearBlack(normalizedHex);
  const colorKey = isBlack ? 'black' : isWhite ? 'white' : normalizedHex;
  const cacheKey = `shirt_${side}_${colorKey}_${hashSourceKey(baseSrc)}`;

  const cached = shirtRenderCache.get(cacheKey);
  if (cached) return cached;

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = baseSrc;
  });

  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth || (side === 'back' ? 378 : 736);
  canvas.height = img.naturalHeight || (side === 'back' ? 538 : 736);
  const ctx = canvas.getContext('2d');
  if (!ctx) return baseSrc;

  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const { data, width, height } = imgData;

  const bgType = detectCornerBackgroundType(data, width, height);
  if (bgType === 'black' || bgType === 'white') {
    removeOuterBackground(data, width, height, bgType);
  }

  // Inspect opaque pixels to know whether base shirt is dark or light
  const lumHist = new Uint32Array(256);
  let opaqueCount = 0;
  let lumSum = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 40) continue;
    const lum = Math.min(
      255,
      Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2])
    );
    lumHist[lum]++;
    lumSum += lum;
    opaqueCount++;
  }

  const avgLum = opaqueCount > 0 ? lumSum / opaqueCount : 30;
  const sourceIsDark = avgLum < 105;

  if (sourceIsDark && !isBlack) {
    // Recolor dark base shirt into white (or target color) while preserving 3D muscle shading
    let p10 = 8;
    let p95 = 46;
    if (opaqueCount > 0) {
      let acc = 0;
      for (let v = 0; v < 256; v++) {
        acc += lumHist[v];
        if (acc >= opaqueCount * 0.08) {
          p10 = v;
          break;
        }
      }
      acc = 0;
      for (let v = 0; v < 256; v++) {
        acc += lumHist[v];
        if (acc >= opaqueCount * 0.96) {
          p95 = v;
          break;
        }
      }
    }

    const span = Math.max(14, p95 - p10);
    const [tr, tg, tb] = isWhite ? [246, 246, 249] : hexToRgb(normalizedHex);

    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3];
      if (a === 0) continue;
      const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      const norm = Math.max(0, Math.min(1.12, (lum - p10) / span));
      const shade = Math.min(1, 0.74 + Math.pow(norm, 0.85) * 0.26);
      data[i] = Math.round(tr * shade);
      data[i + 1] = Math.round(tg * shade);
      data[i + 2] = Math.round(tb * shade);
    }
  } else if (!sourceIsDark && isBlack) {
    // Recolor light/white admin-uploaded base shirt into black while preserving fabric shading
    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3];
      if (a === 0) continue;
      const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      const norm = Math.max(0, Math.min(1, lum / 255));
      const val = Math.round(8 + Math.pow(norm, 1.35) * 42);
      data[i] = val;
      data[i + 1] = val;
      data[i + 2] = Math.min(255, val + 3);
    }
  }

  ctx.putImageData(imgData, 0, 0);
  const resultUrl = canvas.toDataURL('image/png');
  shirtRenderCache.set(cacheKey, resultUrl);
  return resultUrl;
}

function getPlacementCoords(placement: PrintConfig['placement']) {
  switch (placement) {
    case 'left_chest':
      return { x: 60, y: 34, scale: 0.68, rotate: 0 };
    case 'right_shoulder':
      return { x: 25, y: 34, scale: 0.56, rotate: -10 };
    case 'left_shoulder':
      return { x: 75, y: 34, scale: 0.56, rotate: 10 };
    case 'back_upper':
      return { x: 50, y: 31, scale: 0.92, rotate: 0 };
    case 'back_full':
      return { x: 50, y: 45, scale: 1.12, rotate: 0 };
    case 'center_chest':
    default:
      return { x: 50, y: 38, scale: 1, rotate: 0 };
  }
}

export const TshirtPreview: React.FC<TshirtPreviewProps> = ({
  colorHex,
  hasCustomPrint,
  printConfig,
  previewImageUrl,
  frontShirtUrl,
  backShirtUrl,
  interactive = false,
  onOffsetChange,
  compact = false,
}) => {
  const stageRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);
  const side = printConfig.side === 'back' ? 'back' : 'front';
  const baseSrc =
    side === 'back'
      ? backShirtUrl || BLACK_COMPRESSION_BACK_URL
      : frontShirtUrl || BLACK_COMPRESSION_SHIRT_URL;

  const [shirtUrl, setShirtUrl] = useState<string>(baseSrc);

  const dragStart = useRef<{
    clientX: number;
    clientY: number;
    origX: number;
    origY: number;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    void renderCompressionShirt(side, colorHex, baseSrc)
      .then((url) => {
        if (!cancelled) setShirtUrl(url);
      })
      .catch(() => {
        if (!cancelled) {
          setShirtUrl(baseSrc);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [side, colorHex, baseSrc]);

  const isLightGarment = isNearWhite(colorHex);
  const baseCoords = getPlacementCoords(printConfig.placement);
  const posX = Math.max(
    14,
    Math.min(86, baseCoords.x + (printConfig.offsetX || 0) * 0.35)
  );
  const posY = Math.max(
    16,
    Math.min(82, baseCoords.y + (printConfig.offsetY || 0) * 0.35)
  );

  const handlePointerDown = (e: React.PointerEvent) => {
    if (!interactive || !hasCustomPrint || !onOffsetChange) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    dragStart.current = {
      clientX: e.clientX,
      clientY: e.clientY,
      origX: printConfig.offsetX || 0,
      origY: printConfig.offsetY || 0,
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragging || !dragStart.current || !stageRef.current || !onOffsetChange)
      return;
    const rect = stageRef.current.getBoundingClientRect();
    const dxPct = ((e.clientX - dragStart.current.clientX) / rect.width) * 260;
    const dyPct = ((e.clientY - dragStart.current.clientY) / rect.height) * 260;
    const nextX = Math.max(
      -130,
      Math.min(130, Math.round(dragStart.current.origX + dxPct))
    );
    const nextY = Math.max(
      -130,
      Math.min(130, Math.round(dragStart.current.origY + dyPct))
    );
    onOffsetChange(nextX, nextY);
  };

  const handlePointerUp = () => {
    setDragging(false);
    dragStart.current = null;
  };

  const fontClass =
    printConfig.fontStyle === 'classic'
      ? 'font-serif'
      : printConfig.fontStyle === 'modern'
      ? 'font-sans'
      : 'font-display tracking-wide';

  const imgScale = printConfig.imageScale || 1;

  const renderArtwork = () => {
    const artworkSrc =
      previewImageUrl ||
      printConfig.customImages?.[0] ||
      printConfig.customImageDataUrl ||
      printConfig.galleryImageUrl ||
      (printConfig.motifId === 'myrn_logo' ? MYRN_LOGO_URL : undefined);

    if (!artworkSrc) return null;

    const dim = compact
      ? Math.round(34 * baseCoords.scale * imgScale)
      : Math.round(84 * baseCoords.scale * imgScale);

    return (
      <img
        src={artworkSrc}
        alt={printConfig.galleryDesignTitle || 'تصميم الطباعة'}
        referrerPolicy="no-referrer"
        className="object-contain pointer-events-none select-none mx-auto rounded-md"
        style={{
          width: Math.max(20, dim),
          height: Math.max(20, dim),
        }}
      />
    );
  };

  return (
    <div
      ref={stageRef}
      className={`relative w-full select-none flex items-center justify-center ${
        compact ? 'aspect-square' : 'aspect-[4/4.4]'
      }`}
    >
      {/* Photorealistic Shirt Mockup (Front or Back, dynamically colored) */}
      <img
        src={shirtUrl}
        alt={side === 'back' ? 'معاينة ظهر تيشيرت مايرن' : 'معاينة تيشيرت مايرن'}
        referrerPolicy="no-referrer"
        className={`w-full h-full object-contain pointer-events-none select-none drop-shadow-[0_14px_26px_rgba(0,0,0,0.45)] ${
          side === 'back' ? 'scale-[1.03]' : 'scale-[0.96]'
        }`}
      />

      {/* Print Artwork Layer */}
      {hasCustomPrint && (
        <div
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          style={{
            left: `${posX}%`,
            top: `${posY}%`,
            transform: `translate(-50%, -50%) rotate(${baseCoords.rotate}deg)`,
          }}
          className={`absolute flex flex-col items-center justify-center text-center gap-1 ${
            interactive
              ? `cursor-grab active:cursor-grabbing p-2 rounded-lg transition-shadow ${
                  dragging
                    ? 'ring-2 ring-violet-500 bg-violet-500/10'
                    : 'hover:ring-1 hover:ring-violet-500/70'
                }`
              : 'pointer-events-none'
          }`}
        >
          {renderArtwork()}
          {printConfig.text?.trim() && (
            <div
              dir="auto"
              className={`leading-tight whitespace-pre-wrap max-w-[140px] ${fontClass}`}
              style={{
                color: printConfig.textColor,
                fontSize: compact
                  ? `${Math.max(8, Math.round(printConfig.fontSize * baseCoords.scale * 0.42))}px`
                  : `${Math.max(10, Math.round(printConfig.fontSize * baseCoords.scale * 0.82))}px`,
                fontWeight: 800,
                textShadow: isLightGarment
                  ? 'none'
                  : '0 1px 4px rgba(0,0,0,0.45)',
              }}
            >
              {printConfig.text}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
