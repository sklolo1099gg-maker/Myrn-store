import { PrintConfig } from '../types';
import { MYRN_LOGO_URL } from '../data/defaultCatalog';

export const ID_PATTERN = /^[a-zA-Z0-9_\-]+$/;

export const FIELD_LIMITS = {
  customerName: { min: 2, max: 100 },
  customerPhone: { min: 6, max: 30 },
  customerBackupPhone: { min: 6, max: 30 },
  customerInstagram: { min: 2, max: 60 },
  customerCity: { min: 2, max: 80 },
  customerAddress: { min: 4, max: 300 },
  locationCoords: { max: 80 },
  notes: { max: 300 },
  printNotes: { min: 3, max: 300 },
  printText: { max: 80 },
  customImageDataUrl: { max: 42000 },
  productName: { min: 2, max: 120 },
  productDescription: { min: 2, max: 500 },
  galleryTitle: { min: 2, max: 100 },
};

export function formatCurrency(amount: number, currencyLabel = 'د.ع'): string {
  return `${new Intl.NumberFormat('en-US').format(amount)} ${currencyLabel}`;
}

export function generateOrderCode(): string {
  const randomPart = Math.floor(1000 + Math.random() * 9000);
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 3; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `MYRN-${randomPart}-${suffix}`;
}

export function generateValidDocId(prefix = 'ord'): string {
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_\-]/g, '');
}

export function slugifyId(name: string, prefix = 'item'): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 28);
  const rand = Math.random().toString(36).slice(2, 7);
  return base ? `${base}-${rand}` : `${prefix}-${rand}`;
}

export const slugifyProductId = (name: string) => slugifyId(name, 'myrn-prod');

export async function compressImageToDataUrl(
  file: File,
  maxSize = 360,
  maxChars = 75000
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('تعذر قراءة ملف الصورة'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('ملف الصورة غير صالح'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxSize || height > maxSize) {
          if (width > height) {
            height = Math.round((height * maxSize) / width);
            width = maxSize;
          } else {
            width = Math.round((width * maxSize) / height);
            height = maxSize;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('تعذر معالجة الصورة'));
          return;
        }
        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        let quality = 0.84;
        let dataUrl = canvas.toDataURL('image/webp', quality);
        if (!dataUrl.startsWith('data:image/webp')) {
          dataUrl = canvas.toDataURL('image/png');
        }
        while (dataUrl.length > maxChars && quality > 0.35) {
          quality -= 0.1;
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }
        if (dataUrl.length > maxChars) {
          reject(new Error('حجم الصورة كبير جداً، يرجى اختيار صورة أخرى'));
          return;
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export interface PrintImageInspectionResult {
  accepted: boolean;
  reason?: string;
  dataUrl?: string;
  width: number;
  height: number;
}

/**
 * Inspects image resolution & edge sharpness (Laplacian variance) before accepting for print.
 * Rejects blurry or low-resolution images with "الصورة غير واضحة".
 */
export async function inspectAndPreparePrintImage(
  file: File
): Promise<PrintImageInspectionResult> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onerror = () =>
      resolve({
        accepted: false,
        reason: 'الصورة غير واضحة (تعذر قراءة الملف)',
        width: 0,
        height: 0,
      });

    reader.onload = () => {
      const img = new Image();
      img.onerror = () =>
        resolve({
          accepted: false,
          reason: 'الصورة غير واضحة (ملف صورة غير صالح)',
          width: 0,
          height: 0,
        });

      img.onload = () => {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;

        // 1. Resolution Check for crisp print quality
        if (Math.min(w, h) < 420 || Math.max(w, h) < 500) {
          resolve({
            accepted: false,
            reason: `الصورة غير واضحة (الدقة ${w}×${h} منخفضة جداً للطباعة، يجب أن تكون عالية الجودة)`,
            width: w,
            height: h,
          });
          return;
        }

        // 2. Sharpness / Blur Check (Laplacian variance on 240px analysis frame)
        const sampleSize = 240;
        const sampleCanvas = document.createElement('canvas');
        sampleCanvas.width = sampleSize;
        sampleCanvas.height = sampleSize;
        const sctx = sampleCanvas.getContext('2d');
        if (!sctx) {
          resolve({
            accepted: false,
            reason: 'الصورة غير واضحة',
            width: w,
            height: h,
          });
          return;
        }
        sctx.fillStyle = '#FFFFFF';
        sctx.fillRect(0, 0, sampleSize, sampleSize);
        sctx.drawImage(img, 0, 0, sampleSize, sampleSize);
        const { data } = sctx.getImageData(0, 0, sampleSize, sampleSize);

        const gray = new Float32Array(sampleSize * sampleSize);
        let minLum = 255;
        let maxLum = 0;
        for (let i = 0; i < sampleSize * sampleSize; i++) {
          const p = i * 4;
          const lum = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
          gray[i] = lum;
          if (lum < minLum) minLum = lum;
          if (lum > maxLum) maxLum = lum;
        }

        if (maxLum - minLum < 22) {
          resolve({
            accepted: false,
            reason: 'الصورة غير واضحة (الصورة باهتة أو فارغة لا تصلح للطباعة)',
            width: w,
            height: h,
          });
          return;
        }

        let sum = 0;
        let sumSq = 0;
        let count = 0;
        for (let y = 1; y < sampleSize - 1; y++) {
          for (let x = 1; x < sampleSize - 1; x++) {
            const idx = y * sampleSize + x;
            const lap =
              4 * gray[idx] -
              gray[idx - 1] -
              gray[idx + 1] -
              gray[idx - sampleSize] -
              gray[idx + sampleSize];
            sum += lap;
            sumSq += lap * lap;
            count++;
          }
        }
        const mean = sum / count;
        const variance = sumSq / count - mean * mean;

        if (variance < 28) {
          resolve({
            accepted: false,
            reason:
              'الصورة غير واضحة (الصورة ضبابية أو مهزوزة، يرجى اختيار صورة أوضح)',
            width: w,
            height: h,
          });
          return;
        }

        // 3. Passed quality checks — prepare compact preview/storage copy
        let outW = w;
        let outH = h;
        const maxOut = 320;
        if (outW > maxOut || outH > maxOut) {
          if (outW > outH) {
            outH = Math.round((outH * maxOut) / outW);
            outW = maxOut;
          } else {
            outW = Math.round((outW * maxOut) / outH);
            outH = maxOut;
          }
        }
        const outCanvas = document.createElement('canvas');
        outCanvas.width = outW;
        outCanvas.height = outH;
        const octx = outCanvas.getContext('2d');
        if (!octx) {
          resolve({
            accepted: false,
            reason: 'الصورة غير واضحة',
            width: w,
            height: h,
          });
          return;
        }
        octx.clearRect(0, 0, outW, outH);
        octx.drawImage(img, 0, 0, outW, outH);

        let quality = 0.82;
        let dataUrl = outCanvas.toDataURL('image/webp', quality);
        if (!dataUrl.startsWith('data:image/webp')) {
          dataUrl = outCanvas.toDataURL('image/png');
        }
        while (
          dataUrl.length > FIELD_LIMITS.customImageDataUrl.max &&
          quality > 0.35
        ) {
          quality -= 0.1;
          dataUrl = outCanvas.toDataURL('image/jpeg', quality);
        }

        if (dataUrl.length > FIELD_LIMITS.customImageDataUrl.max) {
          resolve({
            accepted: false,
            reason: 'الصورة غير واضحة أو حجمها غير مدعوم، جرب صورة أخرى',
            width: w,
            height: h,
          });
          return;
        }

        resolve({
          accepted: true,
          dataUrl,
          width: w,
          height: h,
        });
      };

      img.src = String(reader.result);
    };

    reader.readAsDataURL(file);
  });
}

export function downloadDataUrl(dataUrl: string, filename: string): void {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export async function exportPrintArtworkPng(
  printConfig: PrintConfig,
  orderCode: string,
  itemIndex: number
): Promise<void> {
  const canvas = document.createElement('canvas');
  canvas.width = 900;
  canvas.height = 1000;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  let centerY = 380;
  const centerX = 450;

  const loadImg = (src: string): Promise<HTMLImageElement> =>
    new Promise((res, rej) => {
      const i = new Image();
      i.crossOrigin = 'anonymous';
      i.onload = () => res(i);
      i.onerror = rej;
      i.src = src;
    });

  const artworkSrc =
    printConfig.customImages?.[0] ||
    printConfig.customImageDataUrl ||
    printConfig.galleryImageUrl ||
    (printConfig.motifId === 'myrn_logo' ? MYRN_LOGO_URL : undefined);

  if (artworkSrc) {
    try {
      const img = await loadImg(artworkSrc);
      const maxDim = 400 * (printConfig.imageScale || 1);
      const scale = Math.min(maxDim / img.width, maxDim / img.height);
      const w = img.width * scale;
      const h = img.height * scale;
      ctx.drawImage(img, centerX - w / 2, centerY - h / 2, w, h);
      centerY += h / 2 + 75;
    } catch {
      // Ignore image load error in export
    }
  }

  if (printConfig.text?.trim()) {
    const fontFamily =
      printConfig.fontStyle === 'classic'
        ? 'serif'
        : printConfig.fontStyle === 'modern'
        ? 'Tajawal, sans-serif'
        : 'Cairo, Outfit, sans-serif';
    const px = Math.round((printConfig.fontSize || 24) * 2.6);
    ctx.font = `800 ${px}px ${fontFamily}`;
    ctx.fillStyle = printConfig.textColor || '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(printConfig.text.trim(), centerX, centerY);
  }

  const blob = await new Promise<Blob | null>((res) =>
    canvas.toBlob(res, 'image/png')
  );
  if (!blob) return;
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${orderCode}-print-${itemIndex + 1}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
