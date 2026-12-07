import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ShoppingBag,
  ArrowUpLeft,
  Check,
  Upload,
  Trash2,
  AlertCircle,
  CheckCircle2,
  ImagePlus,
  ChevronRight,
  ChevronLeft,
} from 'lucide-react';
import {
  ApparelSize,
  PrintConfig,
  PrintDesign,
  PrintPlacement,
  Product,
} from '../types';
import {
  FIELD_LIMITS,
  formatCurrency,
  inspectAndPreparePrintImage,
} from '../utils/validation';

interface PrintStudioProps {
  studioTitle: string;
  studioDescription: string;
  currencyLabel: string;
  products: Product[];
  galleryDesigns?: PrintDesign[];
  selectedProduct: Product;
  onSelectProduct: (product: Product) => void;
  selectedSize: ApparelSize;
  onSelectSize: (size: ApparelSize) => void;
  selectedColorIndex: number;
  onSelectColorIndex: (index: number) => void;
  hasCustomPrint: boolean;
  onToggleCustomPrint: (enabled: boolean) => void;
  printConfig: PrintConfig;
  onChangePrintConfig: (next: PrintConfig) => void;
  onAddToCart: (buyNow?: boolean) => void;
}

interface ImageQualityMeta {
  width: number;
  height: number;
}

const QUICK_PLACEMENT_NOTES: {
  label: string;
  noteText: string;
  placement: PrintPlacement;
  side: 'front' | 'back';
}[] = [
  {
    label: 'على الصدر',
    noteText: 'الطباعة على الصدر في الوسط',
    placement: 'center_chest',
    side: 'front',
  },
  {
    label: 'على الظهر',
    noteText: 'الطباعة على الظهر بحجم واضح',
    placement: 'back_full',
    side: 'back',
  },
  {
    label: 'على الكتف الأيمن',
    noteText: 'الطباعة على الكتف الأيمن',
    placement: 'right_shoulder',
    side: 'front',
  },
  {
    label: 'على الكتف الأيسر',
    noteText: 'الطباعة على الكتف الأيسر',
    placement: 'left_shoulder',
    side: 'front',
  },
];

function inferPlacementFromNotes(notes: string): {
  placement: PrintPlacement;
  side: 'front' | 'back';
} | null {
  const clean = notes.trim();
  if (!clean) return null;
  if (clean.includes('ظهر')) {
    return { placement: 'back_full', side: 'back' };
  }
  if (clean.includes('أيسر') || clean.includes('يسار')) {
    return clean.includes('كتف')
      ? { placement: 'left_shoulder', side: 'front' }
      : { placement: 'left_chest', side: 'front' };
  }
  if (clean.includes('كتف')) {
    return { placement: 'right_shoulder', side: 'front' };
  }
  if (clean.includes('صدر')) {
    return { placement: 'center_chest', side: 'front' };
  }
  return null;
}

export const PrintStudio: React.FC<PrintStudioProps> = ({
  studioTitle,
  studioDescription,
  currencyLabel,
  products,
  selectedProduct,
  onSelectProduct,
  selectedSize,
  onSelectSize,
  selectedColorIndex,
  onSelectColorIndex,
  hasCustomPrint,
  onToggleCustomPrint,
  printConfig,
  onChangePrintConfig,
  onAddToCart,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [inspectingImages, setInspectingImages] = useState(false);
  const [qualityErrors, setQualityErrors] = useState<string[]>([]);
  const [qualityMetaMap, setQualityMetaMap] = useState<
    Record<string, ImageQualityMeta>
  >({});
  const [validationError, setValidationError] = useState<string | null>(null);
  const [productPhotoIdx, setProductPhotoIdx] = useState(0);

  const productPhotos = useMemo(() => {
    const extras = (selectedProduct.extraImages || []).filter(
      (img) => typeof img === 'string' && img.trim().length > 0
    );
    return [selectedProduct.imageUrl, ...extras];
  }, [selectedProduct]);

  useEffect(() => {
    setProductPhotoIdx(0);
  }, [selectedProduct.id]);

  const safeProductPhotoIdx =
    productPhotos.length > 0
      ? Math.min(productPhotoIdx, productPhotos.length - 1)
      : 0;

  const activeColor =
    selectedProduct.colors[selectedColorIndex] || selectedProduct.colors[0];

  const uploadedImages = printConfig.customImages || [];

  const totalUnitPrice =
    selectedProduct.basePrice +
    (hasCustomPrint && selectedProduct.printable
      ? selectedProduct.printExtraPrice
      : 0);

  const handleFlipProductPhoto = (delta: number) => {
    if (productPhotos.length <= 1) return;
    setProductPhotoIdx(
      (prev) => (prev + delta + productPhotos.length) % productPhotos.length
    );
  };

  const handleUploadPrintImages = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    setQualityErrors([]);
    setValidationError(null);

    const remainingSlots = 4 - uploadedImages.length;
    if (remainingSlots <= 0) {
      setQualityErrors(['الحد الأقصى هو 4 صور للطباعة على القطعة الواحدة.']);
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    const filesToCheck = Array.from(fileList).slice(0, remainingSlots);
    const skippedCount = fileList.length - filesToCheck.length;

    setInspectingImages(true);
    const acceptedUrls: string[] = [];
    const newMeta: Record<string, ImageQualityMeta> = {};
    const rejectedReasons: string[] = [];

    if (skippedCount > 0) {
      rejectedReasons.push(
        `تم تجاهل ${skippedCount} صور لأن الحد الأقصى المسموح به هو 4 صور.`
      );
    }

    for (const file of filesToCheck) {
      const result = await inspectAndPreparePrintImage(file);
      if (result.accepted && result.dataUrl) {
        acceptedUrls.push(result.dataUrl);
        newMeta[result.dataUrl] = {
          width: result.width,
          height: result.height,
        };
      } else {
        rejectedReasons.push(
          `${file.name ? `${file.name}: ` : ''}${
            result.reason || 'الصورة غير واضحة'
          }`
        );
      }
    }

    if (acceptedUrls.length > 0) {
      const nextImages = [...uploadedImages, ...acceptedUrls].slice(0, 4);
      setQualityMetaMap((prev) => ({ ...prev, ...newMeta }));
      onToggleCustomPrint(true);
      onChangePrintConfig({
        ...printConfig,
        customImages: nextImages,
        customImageDataUrl: undefined,
        galleryDesignId: undefined,
        galleryDesignTitle: undefined,
        galleryImageUrl: undefined,
        motifId: 'none',
      });
    }

    if (rejectedReasons.length > 0) {
      setQualityErrors(rejectedReasons);
    }

    setInspectingImages(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleRemoveImage = (indexToRemove: number) => {
    const nextImages = uploadedImages.filter((_, idx) => idx !== indexToRemove);
    setQualityErrors([]);
    setValidationError(null);
    onChangePrintConfig({
      ...printConfig,
      customImages: nextImages,
      customImageDataUrl: undefined,
    });
  };

  const handlePrintNotesChange = (value: string) => {
    setValidationError(null);
    const inferred = inferPlacementFromNotes(value);
    onChangePrintConfig({
      ...printConfig,
      printNotes: value,
      ...(inferred
        ? { placement: inferred.placement, side: inferred.side }
        : {}),
    });
  };

  const handleQuickPlacementChip = (
    chip: (typeof QUICK_PLACEMENT_NOTES)[number]
  ) => {
    setValidationError(null);
    const current = (printConfig.printNotes || '').trim();
    const nextNotes = current
      ? current.includes(chip.noteText)
        ? current
        : `${current} - ${chip.noteText}`
      : chip.noteText;

    onChangePrintConfig({
      ...printConfig,
      printNotes: nextNotes.slice(0, FIELD_LIMITS.printNotes.max),
      placement: chip.placement,
      side: chip.side,
      offsetX: 0,
      offsetY: 0,
    });
  };

  const handlePurchaseAction = (buyNow: boolean) => {
    setValidationError(null);
    if (hasCustomPrint && selectedProduct.printable) {
      if (uploadedImages.length === 0) {
        setValidationError(
          'يرجى رفع صورة واحدة عالية الجودة على الأقل للطباعة (4 صور كحد أقصى).'
        );
        return;
      }
      if (
        (printConfig.printNotes || '').trim().length <
        FIELD_LIMITS.printNotes.min
      ) {
        setValidationError(
          'يرجى كتابة ملاحظات ومكان الطباعة (مثلاً: على الصدر أو الظهر أو الكتف).'
        );
        return;
      }
    }
    onAddToCart(buyNow);
  };

  return (
    <section
      id="print-studio"
      className="py-12 md:py-16 bg-[#0D0D12] border-y border-zinc-800/80 text-zinc-100 scroll-mt-16"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {(studioTitle || studioDescription) && (
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
            {studioTitle && (
              <div>
                <p className="text-xs font-medium text-violet-400 mb-1.5">
                  اختيار القياس واللون والطباعة
                </p>
                <h2 className="text-2xl sm:text-3xl font-bold text-white text-balance">
                  {studioTitle}
                </h2>
              </div>
            )}
            {studioDescription && (
              <p className="text-sm text-zinc-400 max-w-lg leading-relaxed">
                {studioDescription}
              </p>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Product Image Only Stage */}
          <div className="lg:col-span-6 bg-[#14141B] rounded-2xl p-5 sm:p-6 border border-zinc-800 flex flex-col items-center gap-4">
            <div className="relative w-full aspect-square max-w-[440px] rounded-2xl overflow-hidden border border-zinc-800 bg-[#181820]">
              <img
                src={productPhotos[safeProductPhotoIdx]}
                alt={`${selectedProduct.name} - صورة ${safeProductPhotoIdx + 1}`}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />

              {productPhotos.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => handleFlipProductPhoto(-1)}
                    aria-label="الصورة السابقة"
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/75 hover:bg-violet-600 text-white border border-white/15 flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleFlipProductPhoto(1)}
                    aria-label="الصورة التالية"
                    className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/75 hover:bg-violet-600 text-white border border-white/15 flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <div className="absolute bottom-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-black/75 border border-white/10 text-xs font-mono-num text-white">
                    {safeProductPhotoIdx + 1} / {productPhotos.length}
                  </div>
                </>
              )}
            </div>

            {productPhotos.length > 1 && (
              <div className="flex items-center justify-center gap-2 overflow-x-auto max-w-full py-1">
                {productPhotos.map((photoUrl, idx) => {
                  const isThumbActive = safeProductPhotoIdx === idx;
                  return (
                    <button
                      key={`prod-thumb-${idx}`}
                      type="button"
                      onClick={() => setProductPhotoIdx(idx)}
                      aria-label={`عرض صورة ${idx + 1}`}
                      className={`w-14 h-14 rounded-xl overflow-hidden border shrink-0 transition-all cursor-pointer ${
                        isThumbActive
                          ? 'ring-2 ring-violet-500 border-violet-500'
                          : 'border-zinc-700 opacity-70 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={photoUrl}
                        alt={`${selectedProduct.name} ${idx + 1}`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Controls Panel */}
          <div className="lg:col-span-6 flex flex-col justify-between space-y-6">
            <div className="space-y-5">
              {/* 1. Product Quick Switcher */}
              <div>
                <label className="block text-xs font-semibold text-zinc-400 mb-2">
                  1. المنتج المختار
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-48 overflow-y-auto pr-0.5">
                  {products.map((prod) => {
                    const active = prod.id === selectedProduct.id;
                    return (
                      <button
                        key={prod.id}
                        type="button"
                        onClick={() => onSelectProduct(prod)}
                        className={`text-right p-2.5 rounded-xl border transition-colors cursor-pointer ${
                          active
                            ? 'border-violet-500 bg-violet-500/15 text-white'
                            : 'border-zinc-800 bg-[#14141A] text-zinc-300 hover:border-zinc-700'
                        }`}
                      >
                        <div className="text-xs font-bold truncate">
                          {prod.name}
                        </div>
                        <div className="text-[11px] text-zinc-400 font-mono-num mt-0.5">
                          {formatCurrency(prod.basePrice, currencyLabel)}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2. Color & Size */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-3 border-t border-zinc-800">
                <div>
                  <label className="block text-xs font-semibold text-zinc-400 mb-2">
                    2. اللون —{' '}
                    <span className="text-white">{activeColor?.name}</span>
                  </label>
                  <div className="flex flex-wrap items-center gap-2.5">
                    {selectedProduct.colors.map((c, idx) => {
                      const isSelected = idx === selectedColorIndex;
                      return (
                        <button
                          key={`${c.name}-${idx}`}
                          type="button"
                          onClick={() => onSelectColorIndex(idx)}
                          title={c.name}
                          aria-label={c.name}
                          className={`w-9 h-9 rounded-full border transition-transform cursor-pointer flex items-center justify-center ${
                            isSelected
                              ? 'ring-2 ring-violet-500 ring-offset-2 ring-offset-[#0D0D12] scale-105 border-white'
                              : 'border-zinc-600 hover:scale-105'
                          }`}
                          style={{ backgroundColor: c.hex }}
                        >
                          {isSelected && (
                            <Check
                              className={`w-4 h-4 ${
                                c.hex.toLowerCase() === '#f4f4f5' ||
                                c.hex.toLowerCase() === '#ffffff'
                                  ? 'text-zinc-900'
                                  : 'text-white'
                              }`}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-400 mb-2">
                    3. القياس المطلوب
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    {selectedProduct.sizes.map((size) => {
                      const active = size === selectedSize;
                      return (
                        <button
                          key={size}
                          type="button"
                          onClick={() => onSelectSize(size)}
                          className={`min-w-[44px] h-10 px-3 rounded-lg text-xs font-bold font-latin transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                            active
                              ? 'bg-white text-zinc-950 border border-white'
                              : 'bg-[#14141A] text-zinc-300 border border-zinc-800 hover:border-zinc-600'
                          }`}
                        >
                          {size}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* 3. Plain vs Print Selector */}
              {selectedProduct.printable && (
                <div className="pt-4 border-t border-zinc-800 space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-zinc-400 mb-2">
                      4. اختر نوع التشيرت (سادة أم طباعة؟)
                    </label>
                    <div className="grid grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setValidationError(null);
                          onToggleCustomPrint(false);
                        }}
                        className={`p-3.5 rounded-xl border text-right transition-all cursor-pointer ${
                          !hasCustomPrint
                            ? 'border-white bg-white text-zinc-950'
                            : 'border-zinc-800 bg-[#14141A] text-zinc-200 hover:border-zinc-700'
                        }`}
                      >
                        <div className="text-sm font-bold">تيشيرت سادة</div>
                        <div
                          className={`text-xs mt-0.5 ${
                            !hasCustomPrint ? 'text-zinc-600' : 'text-zinc-400'
                          }`}
                        >
                          بدون طباعة (السعر الأساسي فقط)
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setValidationError(null);
                          onToggleCustomPrint(true);
                        }}
                        className={`p-3.5 rounded-xl border text-right transition-all cursor-pointer ${
                          hasCustomPrint
                            ? 'border-violet-500 bg-violet-600 text-white'
                            : 'border-zinc-800 bg-[#14141A] text-zinc-200 hover:border-zinc-700'
                        }`}
                      >
                        <div className="text-sm font-bold">مع طباعة مخصصة</div>
                        <div
                          className={`text-xs mt-0.5 font-mono-num ${
                            hasCustomPrint ? 'text-violet-100' : 'text-zinc-400'
                          }`}
                        >
                          +
                          {formatCurrency(
                            selectedProduct.printExtraPrice,
                            currencyLabel
                          )}
                        </div>
                      </button>
                    </div>
                  </div>

                  {/* Print Upload (Max 4 + Quality Inspection) & Print Notes */}
                  {hasCustomPrint && (
                    <div className="space-y-4 bg-[#121218] border border-zinc-800 rounded-xl p-4 sm:p-5">
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <div className="text-sm font-bold text-white">
                              رفع صور الطباعة (4 صور كحد أقصى)
                            </div>
                            <p className="text-xs text-zinc-400 mt-0.5">
                              يتم فحص دقة ووضوح كل صورة تلقائياً قبل قبولها
                              للطباعة.
                            </p>
                          </div>
                          <span className="text-xs font-mono-num font-bold text-violet-400 shrink-0">
                            {uploadedImages.length} / 4
                          </span>
                        </div>

                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/*"
                          multiple
                          onChange={handleUploadPrintImages}
                          className="hidden"
                        />

                        {uploadedImages.length < 4 && (
                          <button
                            type="button"
                            disabled={inspectingImages}
                            onClick={() => fileInputRef.current?.click()}
                            className="w-full py-4 px-4 rounded-xl border-2 border-dashed border-violet-500/40 bg-[#181820] hover:bg-violet-500/10 hover:border-violet-400 transition-colors flex flex-col items-center justify-center gap-1.5 text-center cursor-pointer disabled:opacity-60"
                          >
                            {inspectingImages ? (
                              <>
                                <Upload className="w-5 h-5 text-violet-400 animate-pulse" />
                                <span className="text-xs font-bold text-violet-300">
                                  جاري فحص جودة ووضوح الصورة...
                                </span>
                              </>
                            ) : (
                              <>
                                <ImagePlus className="w-5 h-5 text-violet-400" />
                                <span className="text-xs font-bold text-white">
                                  اضغط لرفع صورة من جهازك أو المعرض (متبقي{' '}
                                  {4 - uploadedImages.length})
                                </span>
                                <span className="text-[11px] text-zinc-400">
                                  تُقبل الصور عالية الجودة والواضحة فقط
                                </span>
                              </>
                            )}
                          </button>
                        )}

                        {qualityErrors.length > 0 && (
                          <div
                            role="alert"
                            className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 space-y-1"
                          >
                            {qualityErrors.map((errMsg, idx) => (
                              <div
                                key={idx}
                                className="flex items-start gap-2 text-xs font-semibold text-rose-300"
                              >
                                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                                <span>{errMsg}</span>
                              </div>
                            ))}
                          </div>
                        )}

                        {uploadedImages.length > 0 && (
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                            {uploadedImages.map((imgUrl, idx) => {
                              const meta = qualityMetaMap[imgUrl];
                              return (
                                <div
                                  key={`uploaded-img-${idx}`}
                                  className="relative rounded-xl border border-zinc-800 bg-[#181820] p-2 flex flex-col gap-1.5"
                                >
                                  <div className="aspect-square rounded-lg bg-[#0E0E13] overflow-hidden flex items-center justify-center">
                                    <img
                                      src={imgUrl}
                                      alt={`صورة طباعة ${idx + 1}`}
                                      className="w-full h-full object-contain p-1"
                                    />
                                  </div>

                                  <div className="flex items-center justify-between gap-1 text-[10px]">
                                    <span className="inline-flex items-center gap-0.5 text-emerald-400 font-semibold truncate">
                                      <CheckCircle2 className="w-3 h-3 shrink-0" />
                                      <span>
                                        {meta
                                          ? `${meta.width}×${meta.height}`
                                          : 'جودة عالية'}
                                      </span>
                                    </span>

                                    <button
                                      type="button"
                                      onClick={() => handleRemoveImage(idx)}
                                      aria-label={`حذف الصورة ${idx + 1}`}
                                      className="p-1 rounded text-zinc-400 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {/* Print Notes & Placement Field */}
                      <div className="pt-3 border-t border-zinc-800 space-y-2.5">
                        <label
                          htmlFor="print-notes-input"
                          className="block text-sm font-bold text-white"
                        >
                          ملاحظات ومكان الطباعة *
                        </label>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {QUICK_PLACEMENT_NOTES.map((chip) => (
                            <button
                              key={chip.label}
                              type="button"
                              onClick={() => handleQuickPlacementChip(chip)}
                              className="px-2.5 py-1 rounded-lg bg-[#181820] border border-zinc-700 text-xs font-medium text-zinc-300 hover:border-violet-500 hover:text-white transition-colors cursor-pointer"
                            >
                              + {chip.label}
                            </button>
                          ))}
                        </div>

                        <textarea
                          id="print-notes-input"
                          rows={3}
                          maxLength={FIELD_LIMITS.printNotes.max}
                          value={printConfig.printNotes || ''}
                          onChange={(e) =>
                            handlePrintNotesChange(e.target.value)
                          }
                          placeholder="اكتب مكان الطباعة المطلوب (مثلاً: على الصدر في الوسط، أو على الظهر، أو على الكتف الأيمن) وأي ملاحظات إضافية..."
                          className="w-full px-3.5 py-2.5 text-sm bg-[#181820] border border-zinc-700 text-white placeholder:text-zinc-500 rounded-xl focus:outline-none focus:ring-2 focus:ring-violet-500"
                        />
                        <div className="flex justify-between text-[11px] text-zinc-400">
                          <span>تصل هذه الملاحظة مباشرة مع الصور إلى الإدارة</span>
                          <span className="font-mono-num">
                            {(printConfig.printNotes || '').length} /{' '}
                            {FIELD_LIMITS.printNotes.max}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {validationError && (
              <div
                role="alert"
                className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs font-semibold text-rose-300 flex items-center gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{validationError}</span>
              </div>
            )}

            {/* Prominent Purchase Bar with Large Clear Add to Cart CTA */}
            <div className="pt-5 border-t border-zinc-800 space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <div className="text-xs text-zinc-400">
                    السعر الإجمالي للقطعة
                  </div>
                  <div className="text-2xl sm:text-3xl font-extrabold text-white font-mono-num">
                    {formatCurrency(totalUnitPrice, currencyLabel)}
                  </div>
                </div>
                <div className="text-xs font-medium text-zinc-400">
                  {activeColor?.name} · قياس{' '}
                  <span className="text-white font-bold font-latin">
                    {selectedSize}
                  </span>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch gap-3">
                <button
                  type="button"
                  onClick={() => handlePurchaseAction(false)}
                  className="flex-1 inline-flex items-center justify-center gap-3 px-7 py-4 text-base sm:text-lg font-extrabold rounded-xl bg-violet-600 text-white hover:bg-violet-500 shadow-lg shadow-violet-600/30 transition-all whitespace-nowrap cursor-pointer"
                >
                  <ShoppingBag className="w-5 h-5 shrink-0" />
                  <span>إضافة إلى السلة</span>
                </button>
                <button
                  type="button"
                  onClick={() => handlePurchaseAction(true)}
                  className="inline-flex items-center justify-center gap-2 px-5 py-4 text-sm font-bold rounded-xl border border-zinc-700 bg-[#181820] text-zinc-100 hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>اطلب الآن</span>
                  <ArrowUpLeft className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
