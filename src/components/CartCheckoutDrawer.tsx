import React, { useState } from 'react';
import {
  X,
  Plus,
  Minus,
  Trash2,
  MapPin,
  CheckCircle2,
  Copy,
  Check,
  ShoppingBag,
} from 'lucide-react';
import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { CartItem, OrderItemPayload, PrintConfig } from '../types';
import {
  FIELD_LIMITS,
  formatCurrency,
  generateOrderCode,
  generateValidDocId,
} from '../utils/validation';
import { PLACEMENT_LABELS } from '../data/defaultCatalog';

interface CartCheckoutDrawerProps {
  open: boolean;
  onClose: () => void;
  items: CartItem[];
  onUpdateQty: (cartId: string, delta: number) => void;
  onRemoveItem: (cartId: string) => void;
  onClearCart: () => void;
  onOrderCreated: (orderCode: string) => void;
}

function sanitizePrintConfig(cfg: PrintConfig): PrintConfig {
  const clean: PrintConfig = {
    side: cfg.side,
    text: (cfg.text || '').slice(0, FIELD_LIMITS.printText.max),
    textColor: cfg.textColor || '#FFFFFF',
    fontStyle: cfg.fontStyle || 'athletic',
    fontSize: Number(cfg.fontSize) || 24,
    imageScale: Math.max(0.4, Math.min(2.0, Number(cfg.imageScale) || 1)),
    placement: cfg.placement || 'center_chest',
    motifId: cfg.motifId || 'none',
    offsetX: Math.max(-100, Math.min(100, Number(cfg.offsetX) || 0)),
    offsetY: Math.max(-100, Math.min(100, Number(cfg.offsetY) || 0)),
  };
  if (cfg.galleryDesignId) {
    clean.galleryDesignId = cfg.galleryDesignId.slice(0, 64);
  }
  if (cfg.galleryDesignTitle) {
    clean.galleryDesignTitle = cfg.galleryDesignTitle.slice(0, 100);
  }
  if (cfg.galleryImageUrl) {
    clean.galleryImageUrl = cfg.galleryImageUrl;
  }
  if (cfg.customImageDataUrl) {
    clean.customImageDataUrl = cfg.customImageDataUrl;
  }
  if (Array.isArray(cfg.customImages)) {
    const validImages = cfg.customImages
      .filter(
        (img) =>
          typeof img === 'string' && img.length > 0 && img.length <= 45000
      )
      .slice(0, 4);
    if (validImages.length > 0) {
      clean.customImages = validImages;
    }
  }
  if (cfg.printNotes?.trim()) {
    clean.printNotes = cfg.printNotes
      .trim()
      .slice(0, FIELD_LIMITS.printNotes.max);
  }
  return clean;
}

export const CartCheckoutDrawer: React.FC<CartCheckoutDrawerProps> = ({
  open,
  onClose,
  items,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  onOrderCreated,
}) => {
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerBackupPhone, setCustomerBackupPhone] = useState('');
  const [customerInstagram, setCustomerInstagram] = useState('');
  const [customerCity, setCustomerCity] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [locationCoords, setLocationCoords] = useState('');
  const [notes, setNotes] = useState('');

  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<{
    orderCode: string;
    totalPrice: number;
    customerName: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const subtotal = items.reduce(
    (sum, item) => sum + item.unitPrice * item.quantity,
    0
  );
  const printFeeTotal = items.reduce(
    (sum, item) => sum + (item.hasCustomPrint ? item.printFee : 0) * item.quantity,
    0
  );
  const totalPrice = subtotal + printFeeTotal;

  const handleGetGps = () => {
    if (!navigator.geolocation) {
      setLocationError('المتصفح لا يدعم تحديد الموقع التلقائي');
      return;
    }
    setLocating(true);
    setLocationError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = `${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}`;
        setLocationCoords(coords);
        setLocating(false);
      },
      () => {
        setLocationError('تعذر الوصول للموقع، يرجى كتابة العنوان يدوياً');
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (items.length === 0) {
      setFormError('السلة فارغة، أضف منتجاً واحداً على الأقل.');
      return;
    }
    if (items.length > 5) {
      setFormError('الحد الأقصى للطلب الواحد هو 5 منتجات مختلفة.');
      return;
    }

    const name = customerName.trim();
    const phone = customerPhone.trim();
    const backupPhone = customerBackupPhone.trim();
    const instagram = customerInstagram.trim();
    const city = customerCity.trim();
    const address = customerAddress.trim();

    if (name.length < FIELD_LIMITS.customerName.min) {
      setFormError('يرجى إدخال الاسم الكامل بشكل صحيح.');
      return;
    }
    if (phone.length < FIELD_LIMITS.customerPhone.min) {
      setFormError('يرجى إدخال رقم الهاتف الأساسي بشكل صحيح.');
      return;
    }
    if (backupPhone.length < FIELD_LIMITS.customerBackupPhone.min) {
      setFormError('يرجى إدخال رقم الهاتف الاحتياطي بشكل صحيح.');
      return;
    }
    if (instagram.length < FIELD_LIMITS.customerInstagram.min) {
      setFormError('يرجى كتابة يوزر حسابك على إنستغرام.');
      return;
    }
    if (city.length < FIELD_LIMITS.customerCity.min) {
      setFormError('يرجى تحديد المدينة أو المحافظة.');
      return;
    }
    if (address.length < FIELD_LIMITS.customerAddress.min) {
      setFormError('يرجى كتابة العنوان أو أقرب نقطة دالة.');
      return;
    }

    setSubmitting(true);
    const orderId = generateValidDocId('ord');
    const orderCode = generateOrderCode();

    const orderItems: OrderItemPayload[] = items.slice(0, 5).map((item) => {
      const payload: OrderItemPayload = {
        productId: item.productId.slice(0, 64),
        productName: item.productName.slice(0, 120),
        size: item.size,
        colorName: item.colorName.slice(0, 40),
        colorHex: item.colorHex.slice(0, 16),
        quantity: Math.max(1, Math.min(20, item.quantity)),
        unitPrice: item.unitPrice,
        printFee: item.hasCustomPrint ? item.printFee : 0,
        hasCustomPrint: Boolean(item.hasCustomPrint),
      };
      if (item.hasCustomPrint && item.printConfig) {
        payload.printConfig = sanitizePrintConfig(item.printConfig);
      }
      return payload;
    });

    const totalItemCount = orderItems.reduce((acc, it) => acc + it.quantity, 0);

    const orderDoc: Record<string, unknown> = {
      orderCode,
      customerName: name.slice(0, FIELD_LIMITS.customerName.max),
      customerPhone: phone.slice(0, FIELD_LIMITS.customerPhone.max),
      customerBackupPhone: backupPhone.slice(
        0,
        FIELD_LIMITS.customerBackupPhone.max
      ),
      customerInstagram: instagram.slice(
        0,
        FIELD_LIMITS.customerInstagram.max
      ),
      customerCity: city.slice(0, FIELD_LIMITS.customerCity.max),
      customerAddress: address.slice(0, FIELD_LIMITS.customerAddress.max),
      items: orderItems,
      subtotal,
      printFeeTotal,
      totalPrice,
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    if (locationCoords.trim()) {
      orderDoc.locationCoords = locationCoords
        .trim()
        .slice(0, FIELD_LIMITS.locationCoords.max);
    }
    if (notes.trim()) {
      orderDoc.notes = notes.trim().slice(0, FIELD_LIMITS.notes.max);
    }

    const trackingDoc = {
      orderId,
      orderCode,
      status: 'pending',
      itemCount: totalItemCount,
      totalPrice,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'orders', orderId), orderDoc);
      batch.set(doc(db, 'order_tracking', orderCode), trackingDoc);
      await batch.commit();

      try {
        const existingLocal = JSON.parse(
          localStorage.getItem('myrn_recent_orders') || '[]'
        );
        const updated = [
          {
            orderCode,
            totalPrice,
            date: new Date().toISOString(),
          },
          ...existingLocal,
        ].slice(0, 6);
        localStorage.setItem('myrn_recent_orders', JSON.stringify(updated));
      } catch {
        // Ignore storage error
      }

      setConfirmedOrder({
        orderCode,
        totalPrice,
        customerName: name,
      });
      onClearCart();
      onOrderCreated(orderCode);
      setCustomerName('');
      setCustomerPhone('');
      setCustomerBackupPhone('');
      setCustomerInstagram('');
      setCustomerCity('');
      setCustomerAddress('');
      setLocationCoords('');
      setNotes('');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `orders/${orderId}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyCode = async () => {
    if (!confirmedOrder) return;
    try {
      await navigator.clipboard.writeText(confirmedOrder.orderCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard restriction
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-xs">
      <div
        className="w-full max-w-lg bg-[#111116] text-zinc-100 h-full flex flex-col border-r border-zinc-800 shadow-2xl overflow-hidden"
        role="dialog"
        aria-modal="true"
        aria-label="سلة المشتريات وإتمام الطلب"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-zinc-800 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-violet-400" />
            <h3 className="text-lg font-bold text-white">
              {confirmedOrder ? 'تم استلام طلبك بنجاح' : 'سلة المشتريات والطلب'}
            </h3>
          </div>
          <button
            type="button"
            onClick={() => {
              setConfirmedOrder(null);
              onClose();
            }}
            aria-label="إغلاق"
            className="w-9 h-9 rounded-lg border border-zinc-700 flex items-center justify-center text-zinc-300 hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {confirmedOrder ? (
            <div className="py-8 text-center space-y-5">
              <div className="w-14 h-14 rounded-full bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-7 h-7 text-emerald-400" />
              </div>
              <div className="space-y-2">
                <h4 className="text-xl font-bold text-white">
                  شكراً لك، {confirmedOrder.customerName}
                </h4>
                <p className="text-sm text-zinc-400 leading-relaxed max-w-sm mx-auto">
                  وصل طلبك وتفاصيل الطباعة والمقاسات إلى إدارة متجر مايرن بنجاح،
                  وسنتواصل معك لتأكيد التوصيل.
                </p>
              </div>

              <div className="bg-[#181820] border border-zinc-800 rounded-xl p-5 max-w-sm mx-auto space-y-3">
                <div className="text-xs text-zinc-400">رقم تتبع الطلب</div>
                <div className="flex items-center justify-center gap-2">
                  <span className="text-lg font-bold font-mono-num text-white tracking-wider">
                    {confirmedOrder.orderCode}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="p-1.5 rounded-md border border-zinc-700 bg-[#121217] text-zinc-300 hover:bg-zinc-800 cursor-pointer"
                    title="نسخ الكود"
                  >
                    {copied ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
                <div className="pt-2 border-t border-zinc-800 flex items-center justify-between text-sm">
                  <span className="text-zinc-400">الإجمالي عند الاستلام:</span>
                  <span className="font-bold font-mono-num text-white">
                    {formatCurrency(confirmedOrder.totalPrice)}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setConfirmedOrder(null);
                  onClose();
                }}
                className="px-6 py-3 rounded-xl bg-violet-600 text-white text-sm font-semibold hover:bg-violet-500 transition-colors cursor-pointer"
              >
                متابعة التسوق
              </button>
            </div>
          ) : items.length === 0 ? (
            <div className="py-16 text-center space-y-4">
              <div className="w-14 h-14 rounded-full bg-zinc-800/80 flex items-center justify-center mx-auto text-zinc-400">
                <ShoppingBag className="w-6 h-6" />
              </div>
              <p className="text-sm text-zinc-400">
                سلتك فارغة حالياً. اختر منتجاً وحدد قياسك للبدء.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 rounded-lg bg-violet-600 text-white text-xs font-semibold cursor-pointer hover:bg-violet-500"
              >
                تصفح المنتجات
              </button>
            </div>
          ) : (
            <>
              {/* Items List */}
              <div className="space-y-3">
                {items.map((item) => (
                  <div
                    key={item.cartId}
                    className="flex gap-3.5 p-3.5 rounded-xl border border-zinc-800 bg-[#181820]"
                  >
                    <div className="w-20 h-20 rounded-lg bg-[#121217] border border-zinc-800 p-1 shrink-0 flex items-center justify-center overflow-hidden">
                      <img
                        src={item.imageUrl}
                        alt={item.productName}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover rounded-md"
                      />
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="text-sm font-bold text-white truncate">
                          {item.productName}
                        </h4>
                        <button
                          type="button"
                          onClick={() => onRemoveItem(item.cartId)}
                          aria-label="حذف المنتج"
                          className="text-zinc-500 hover:text-rose-400 transition-colors cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="text-xs text-zinc-400 mt-1 flex flex-wrap items-center gap-1.5">
                        <span>القياس: {item.size}</span>
                        <span aria-hidden="true">·</span>
                        <span>{item.colorName}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {item.hasCustomPrint && item.printConfig
                            ? item.printConfig.customImages?.length
                              ? `طباعة (${item.printConfig.customImages.length} صور)`
                              : `طباعة (${
                                  PLACEMENT_LABELS[item.printConfig.placement] ||
                                  item.printConfig.placement
                                })`
                            : 'سادة بدون طباعة'}
                        </span>
                      </div>

                      {item.hasCustomPrint && item.printConfig?.printNotes && (
                        <p className="text-[11px] text-violet-300 mt-1 line-clamp-2">
                          ملاحظة الطباعة: {item.printConfig.printNotes}
                        </p>
                      )}

                      <div className="mt-2.5 flex items-center justify-between gap-2">
                        <div className="inline-flex items-center border border-zinc-700 rounded-lg bg-[#121217]">
                          <button
                            type="button"
                            onClick={() => onUpdateQty(item.cartId, 1)}
                            aria-label="زيادة الكمية"
                            className="w-7 h-7 flex items-center justify-center text-zinc-300 hover:bg-zinc-800 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-8 text-center text-xs font-mono-num font-semibold text-white">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => onUpdateQty(item.cartId, -1)}
                            aria-label="إنقاص الكمية"
                            className="w-7 h-7 flex items-center justify-center text-zinc-300 hover:bg-zinc-800 cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="text-sm font-bold font-mono-num text-white">
                          {formatCurrency(
                            (item.unitPrice +
                              (item.hasCustomPrint ? item.printFee : 0)) *
                              item.quantity
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Price Breakdown */}
              <div className="p-4 rounded-xl border border-zinc-800 bg-[#181820] space-y-2 text-sm">
                <div className="flex justify-between text-zinc-400">
                  <span>سعر المنتجات</span>
                  <span className="font-mono-num">{formatCurrency(subtotal)}</span>
                </div>
                <div className="flex justify-between text-zinc-400">
                  <span>رسوم الطباعة المخصصة</span>
                  <span className="font-mono-num">
                    {formatCurrency(printFeeTotal)}
                  </span>
                </div>
                <div className="pt-2 border-t border-zinc-800 flex justify-between font-bold text-white text-base">
                  <span>الإجمالي (الدفع عند الاستلام)</span>
                  <span className="font-mono-num text-violet-400">
                    {formatCurrency(totalPrice)}
                  </span>
                </div>
              </div>

              {/* Delivery Form */}
              <form
                id="myrn-checkout-form"
                onSubmit={handleSubmitOrder}
                className="space-y-4 pt-2 border-t border-zinc-800"
              >
                <h4 className="text-sm font-bold text-white">
                  بيانات المستلم والموقع لإرسال الطلب
                </h4>

                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">
                    الاسم الكامل *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.customerName.max}
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="مثال: علي حسين"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#181820] border border-zinc-700 text-white placeholder:text-zinc-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-500"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1">
                      رقم الهاتف الأساسي (واتساب) *
                    </label>
                    <input
                      type="tel"
                      required
                      dir="ltr"
                      maxLength={FIELD_LIMITS.customerPhone.max}
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="0770 000 0000"
                      className="w-full px-3.5 py-2.5 text-sm text-right font-mono-num bg-[#181820] border border-zinc-700 text-white placeholder:text-zinc-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1">
                      رقم الهاتف الاحتياطي *
                    </label>
                    <input
                      type="tel"
                      required
                      dir="ltr"
                      maxLength={FIELD_LIMITS.customerBackupPhone.max}
                      value={customerBackupPhone}
                      onChange={(e) => setCustomerBackupPhone(e.target.value)}
                      placeholder="0780 000 0000"
                      className="w-full px-3.5 py-2.5 text-sm text-right font-mono-num bg-[#181820] border border-zinc-700 text-white placeholder:text-zinc-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1">
                      يوزر الإنستغرام الخاص بك *
                    </label>
                    <input
                      type="text"
                      required
                      dir="ltr"
                      maxLength={FIELD_LIMITS.customerInstagram.max}
                      value={customerInstagram}
                      onChange={(e) => setCustomerInstagram(e.target.value)}
                      placeholder="@username"
                      className="w-full px-3.5 py-2.5 text-sm text-right font-latin bg-[#181820] border border-zinc-700 text-white placeholder:text-zinc-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1">
                      المدينة / المحافظة *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={FIELD_LIMITS.customerCity.max}
                      value={customerCity}
                      onChange={(e) => setCustomerCity(e.target.value)}
                      placeholder="مثال: بغداد - الكرادة"
                      className="w-full px-3.5 py-2.5 text-sm bg-[#181820] border border-zinc-700 text-white placeholder:text-zinc-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-500"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="text-xs font-medium text-zinc-300">
                      العنوان بالتفصيل / أقرب نقطة دالة *
                    </label>
                    <button
                      type="button"
                      onClick={handleGetGps}
                      disabled={locating}
                      className="inline-flex items-center gap-1 text-xs font-medium text-violet-400 hover:text-violet-300 cursor-pointer"
                    >
                      <MapPin className="w-3.5 h-3.5" />
                      <span>
                        {locating
                          ? 'جاري تحديد موقعك...'
                          : locationCoords
                          ? 'تم إرفاق GPS'
                          : 'إرفاق موقعي (GPS)'}
                      </span>
                    </button>
                  </div>
                  <textarea
                    required
                    rows={2}
                    maxLength={FIELD_LIMITS.customerAddress.max}
                    value={customerAddress}
                    onChange={(e) => setCustomerAddress(e.target.value)}
                    placeholder="اكتب اسم المنطقة، الشارع، ورقم الدار أو أقرب معلم معروف"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#181820] border border-zinc-700 text-white placeholder:text-zinc-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-500"
                  />
                  {locationCoords && (
                    <p className="text-xs text-emerald-400 mt-1 font-mono-num">
                      إحداثيات التوصيل المرفقة: {locationCoords}
                    </p>
                  )}
                  {locationError && (
                    <p className="text-xs text-amber-400 mt-1">{locationError}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">
                    ملاحظات إضافية للتوصيل (اختياري)
                  </label>
                  <input
                    type="text"
                    maxLength={FIELD_LIMITS.notes.max}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="مثال: وقت التوصيل المناسب مساءً"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#181820] border border-zinc-700 text-white placeholder:text-zinc-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-500"
                  />
                </div>

                {formError && (
                  <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
                    {formError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3.5 rounded-xl bg-violet-600 text-white text-sm font-bold hover:bg-violet-500 disabled:opacity-60 transition-colors cursor-pointer"
                >
                  {submitting
                    ? 'جاري إرسال الطلب...'
                    : `تأكيد وإرسال الطلب (${formatCurrency(totalPrice)})`}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
