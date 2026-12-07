import React, { useEffect, useState } from 'react';
import {
  Search,
  PackageCheck,
  Clock,
  Printer,
  Truck,
  XCircle,
} from 'lucide-react';
import { doc, getDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { ORDER_STATUS_META } from '../data/defaultCatalog';
import { OrderTrackingRecord } from '../types';
import { formatCurrency, ID_PATTERN } from '../utils/validation';

interface RecentOrderLocal {
  orderCode: string;
  totalPrice: number;
  date: string;
}

interface OrderTrackingSectionProps {
  latestOrderCode: string | null;
  title?: string;
  subtitle?: string;
  buttonLabel?: string;
  currencyLabel?: string;
}

export const OrderTrackingSection: React.FC<OrderTrackingSectionProps> = ({
  latestOrderCode,
  title = 'تتبع حالة طلبك',
  subtitle = 'أدخل كود الطلب الذي حصلت عليه لمعرفة مرحلة الطباعة والتوصيل مباشرة.',
  buttonLabel = 'تحقق من الحالة',
  currencyLabel = 'د.ع',
}) => {
  const [codeInput, setCodeInput] = useState(latestOrderCode || '');
  const [recentOrders, setRecentOrders] = useState<RecentOrderLocal[]>([]);
  const [loading, setLoading] = useState(false);
  const [trackingResult, setTrackingResult] =
    useState<OrderTrackingRecord | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [inputError, setInputError] = useState<string | null>(null);

  useEffect(() => {
    try {
      const saved = JSON.parse(
        localStorage.getItem('myrn_recent_orders') || '[]'
      );
      if (Array.isArray(saved)) {
        setRecentOrders(saved);
      }
    } catch {
      // Ignore storage error
    }
  }, [latestOrderCode]);

  useEffect(() => {
    if (latestOrderCode) {
      setCodeInput(latestOrderCode);
      void lookupOrder(latestOrderCode);
    }
  }, [latestOrderCode]);

  const lookupOrder = async (rawCode: string) => {
    const clean = rawCode.trim().toUpperCase();
    setInputError(null);
    setNotFound(false);

    if (!clean || !ID_PATTERN.test(clean) || clean.length < 4) {
      setInputError('يرجى إدخال كود طلب صحيح مثل MYRN-1234-ABC');
      return;
    }

    setLoading(true);
    try {
      const snap = await getDoc(doc(db, 'order_tracking', clean));
      if (!snap.exists()) {
        setTrackingResult(null);
        setNotFound(true);
      } else {
        setTrackingResult(snap.data() as OrderTrackingRecord);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `order_tracking/${clean}`);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void lookupOrder(codeInput);
  };

  const renderStatusIcon = (status: string) => {
    switch (status) {
      case 'printing':
        return <Printer className="w-4 h-4 text-violet-400" />;
      case 'shipped':
        return <Truck className="w-4 h-4 text-blue-400" />;
      case 'completed':
        return <PackageCheck className="w-4 h-4 text-emerald-400" />;
      case 'cancelled':
        return <XCircle className="w-4 h-4 text-rose-400" />;
      case 'pending':
      default:
        return <Clock className="w-4 h-4 text-amber-400" />;
    }
  };

  return (
    <section id="track-order" className="py-12 sm:py-16 bg-[#09090B]">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-[#121217] border border-zinc-800 rounded-2xl p-6 sm:p-8">
          {(title || subtitle) && (
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
              <div>
                {title && (
                  <h2 className="text-xl sm:text-2xl font-bold text-white">
                    {title}
                  </h2>
                )}
                {subtitle && (
                  <p className="text-sm text-zinc-400 mt-1">{subtitle}</p>
                )}
              </div>
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            className="flex flex-col sm:flex-row gap-3"
          >
            <div className="relative flex-1">
              <input
                type="text"
                dir="ltr"
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value)}
                placeholder="MYRN-4829-X9A"
                className="w-full px-4 py-3 text-sm font-mono-num text-left bg-[#181820] border border-zinc-700 text-white placeholder:text-zinc-500 rounded-xl focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-violet-600 text-white text-sm font-semibold rounded-xl hover:bg-violet-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Search className="w-4 h-4" />
              <span>
                {loading ? 'جاري البحث...' : buttonLabel || 'تحقق من الحالة'}
              </span>
            </button>
          </form>

          {recentOrders.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-zinc-400">
              <span>طلباتك الأخيرة:</span>
              {recentOrders.map((ro) => (
                <button
                  key={ro.orderCode}
                  type="button"
                  onClick={() => {
                    setCodeInput(ro.orderCode);
                    void lookupOrder(ro.orderCode);
                  }}
                  className="px-2.5 py-1 rounded-md border border-zinc-700 bg-[#181820] hover:border-violet-500 font-mono-num text-zinc-200 transition-colors cursor-pointer"
                >
                  {ro.orderCode}
                </button>
              ))}
            </div>
          )}

          {inputError && (
            <p className="mt-4 text-xs text-rose-400">{inputError}</p>
          )}

          {notFound && (
            <div className="mt-6 p-4 rounded-xl border border-zinc-800 bg-[#181820] text-sm text-zinc-300">
              لم يتم العثور على طلب بهذا الكود. تأكد من كتابة الكود بشكل صحيح.
            </div>
          )}

          {trackingResult && (
            <div className="mt-6 p-5 rounded-xl border border-zinc-800 bg-[#181820] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="text-xs text-zinc-400">كود الطلب</div>
                <div className="text-base font-bold font-mono-num text-white">
                  {trackingResult.orderCode}
                </div>
                <div className="text-xs text-zinc-400">
                  عدد القطع: {trackingResult.itemCount}{' '}
                  <span aria-hidden="true">·</span> الإجمالي:{' '}
                  <span className="font-mono-num text-zinc-200">
                    {formatCurrency(trackingResult.totalPrice, currencyLabel)}
                  </span>
                </div>
              </div>

              <div
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg border text-xs font-bold ${
                  ORDER_STATUS_META[trackingResult.status]?.darkColorClass ||
                  'bg-zinc-800 text-zinc-200 border-zinc-700'
                }`}
              >
                {renderStatusIcon(trackingResult.status)}
                <span>
                  {ORDER_STATUS_META[trackingResult.status]?.label ||
                    trackingResult.status}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
