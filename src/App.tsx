import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
} from 'firebase/firestore';
import {
  ShoppingBag,
  ArrowDownLeft,
  Check,
  ChevronRight,
  ChevronLeft,
  QrCode,
  ExternalLink,
} from 'lucide-react';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  ApparelSize,
  CartItem,
  PrintConfig,
  PrintDesign,
  Product,
  SiteNavLabels,
  SiteSettings,
  SiteVisibleSections,
  StoreSectionKey,
} from './types';
import {
  DEFAULT_PRINT_CONFIG,
  DEFAULT_PRINT_GALLERY,
  DEFAULT_PRODUCTS,
  DEFAULT_SITE_SETTINGS,
  STANDARD_WHITE_BLACK_COLORS,
  STORE_CATEGORY_CIRCLES,
} from './data/defaultCatalog';
import { formatCurrency } from './utils/validation';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PrintStudio } from './components/PrintStudio';
import { CartCheckoutDrawer } from './components/CartCheckoutDrawer';
import { OrderTrackingSection } from './components/OrderTrackingSection';
import { AdminDashboard } from './components/AdminDashboard';

type ActiveView = 'store' | 'admin';

const SECTION_ORDER: StoreSectionKey[] = [
  'home',
  'categories',
  'catalog',
  'studio',
  'tracking',
];

export default function App() {
  const [view, setView] = useState<ActiveView>('store');
  const [activeSection, setActiveSection] = useState<StoreSectionKey>('home');
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [firestoreProducts, setFirestoreProducts] = useState<Product[]>([]);
  const [firestoreGallery, setFirestoreGallery] = useState<PrintDesign[]>([]);
  const [siteSettings, setSiteSettings] = useState<SiteSettings>(
    DEFAULT_SITE_SETTINGS
  );
  const [activeCircle, setActiveCircle] = useState<string>('all');

  const visibleSections: SiteVisibleSections = useMemo(
    () => ({
      home: siteSettings.visibleSections?.home !== false,
      categories: siteSettings.visibleSections?.categories !== false,
      catalog: siteSettings.visibleSections?.catalog !== false,
      studio: siteSettings.visibleSections?.studio !== false,
      tracking: siteSettings.visibleSections?.tracking !== false,
    }),
    [siteSettings.visibleSections]
  );

  const navLabels: SiteNavLabels = useMemo(
    () => ({
      home: siteSettings.navLabels?.home ?? 'الرئيسية',
      categories: siteSettings.navLabels?.categories ?? 'الأقسام',
      catalog: siteSettings.navLabels?.catalog ?? 'المنتجات',
      studio: siteSettings.navLabels?.studio ?? 'الطباعة والقياس',
      tracking: siteSettings.navLabels?.tracking ?? 'تتبع الطلب',
    }),
    [siteSettings.navLabels]
  );

  const storeCategories = useMemo(
    () =>
      Array.isArray(siteSettings.categories)
        ? siteSettings.categories
        : STORE_CATEGORY_CIRCLES,
    [siteSettings.categories]
  );

  const enabledNavSections = useMemo(
    () =>
      SECTION_ORDER.filter(
        (key) => visibleSections[key] && (navLabels[key] || '').trim().length > 0
      ),
    [visibleSections, navLabels]
  );

  useEffect(() => {
    if (!visibleSections[activeSection]) {
      const firstEnabled = SECTION_ORDER.find((key) => visibleSections[key]);
      if (firstEnabled) {
        setActiveSection(firstEnabled);
      }
    }
  }, [visibleSections, activeSection]);

  const catalogProducts = useMemo(() => {
    const raw = siteSettings.catalogInitialized
      ? firestoreProducts
      : firestoreProducts.length > 0
      ? firestoreProducts
      : DEFAULT_PRODUCTS;
    return raw.map((p) => ({
      ...p,
      colors: STANDARD_WHITE_BLACK_COLORS,
    }));
  }, [firestoreProducts, siteSettings.catalogInitialized]);

  const galleryDesigns = useMemo(() => {
    if (siteSettings.galleryInitialized) {
      return firestoreGallery;
    }
    return firestoreGallery.length > 0
      ? firestoreGallery
      : DEFAULT_PRINT_GALLERY;
  }, [firestoreGallery, siteSettings.galleryInitialized]);

  // Studio Selection State
  const [selectedProductId, setSelectedProductId] = useState<string>(
    DEFAULT_PRODUCTS[0].id
  );
  const selectedProduct = useMemo(
    () =>
      catalogProducts.find((p) => p.id === selectedProductId) ||
      catalogProducts[0] ||
      null,
    [catalogProducts, selectedProductId]
  );

  const [selectedSize, setSelectedSize] = useState<ApparelSize>('L');
  const [selectedColorIndex, setSelectedColorIndex] = useState(0);
  const [hasCustomPrint, setHasCustomPrint] = useState(false);
  const [printConfig, setPrintConfig] = useState<PrintConfig>(
    DEFAULT_PRINT_CONFIG
  );

  // Cart & Drawer State
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [addedToast, setAddedToast] = useState(false);
  const [quickAddedId, setQuickAddedId] = useState<string | null>(null);
  const [latestOrderCode, setLatestOrderCode] = useState<string | null>(null);
  const [cardImageIndices, setCardImageIndices] = useState<
    Record<string, number>
  >({});

  const handleFlipCardImage = (
    productId: string,
    totalPhotos: number,
    delta: number,
    e: React.MouseEvent
  ) => {
    e.stopPropagation();
    if (totalPhotos <= 1) return;
    setCardImageIndices((prev) => {
      const cur = prev[productId] || 0;
      return {
        ...prev,
        [productId]: (cur + delta + totalPhotos) % totalPhotos,
      };
    });
  };

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  // Load products, print_gallery, and site_settings from Firestore
  const loadStoreData = useCallback(async () => {
    try {
      const [prodSnap, galSnap, siteSnap] = await Promise.all([
        getDocs(query(collection(db, 'products'), limit(40))),
        getDocs(query(collection(db, 'print_gallery'), limit(40))),
        getDoc(doc(db, 'site_settings', 'main')),
      ]);

      const prods: Product[] = prodSnap.docs.map((d) => ({
        ...(d.data() as Product),
        id: d.id,
      }));
      setFirestoreProducts(prods);

      const designs: PrintDesign[] = galSnap.docs.map((d) => ({
        ...(d.data() as PrintDesign),
        id: d.id,
      }));
      setFirestoreGallery(designs);

      if (siteSnap.exists()) {
        const remote = siteSnap.data() as SiteSettings;
        setSiteSettings({
          ...DEFAULT_SITE_SETTINGS,
          ...remote,
          visibleSections: {
            ...DEFAULT_SITE_SETTINGS.visibleSections!,
            ...(remote.visibleSections || {}),
          },
          navLabels: {
            ...DEFAULT_SITE_SETTINGS.navLabels!,
            ...(remote.navLabels || {}),
          },
          categories: Array.isArray(remote.categories)
            ? remote.categories
            : STORE_CATEGORY_CIRCLES,
        });
      }
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.LIST,
        'products/print_gallery/site_settings'
      );
    }
  }, []);

  useEffect(() => {
    void loadStoreData();
  }, [loadStoreData]);

  useEffect(() => {
    const canonicalHref = window.location.origin + window.location.pathname;
    let canonicalLink = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonicalLink) {
      canonicalLink = document.createElement('link');
      canonicalLink.rel = 'canonical';
      document.head.appendChild(canonicalLink);
    }
    canonicalLink.href = canonicalHref;

    let ogUrlMeta = document.querySelector<HTMLMetaElement>('meta[property="og:url"]');
    if (!ogUrlMeta) {
      ogUrlMeta = document.createElement('meta');
      ogUrlMeta.setAttribute('property', 'og:url');
      document.head.appendChild(ogUrlMeta);
    }
    ogUrlMeta.content = canonicalHref;

    if (siteSettings.storeName?.trim()) {
      document.title = `${siteSettings.storeName.trim()} | لملابس الجيم والطباعة المخصصة`;
    }
  }, [siteSettings.storeName]);

  const navigateToSection = (sectionKey: StoreSectionKey) => {
    setView('store');
    setActiveSection(sectionKey);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectProduct = (prod: Product) => {
    setSelectedProductId(prod.id);
    if (!prod.sizes.includes(selectedSize)) {
      setSelectedSize(prod.sizes[0] || 'L');
    }
    setSelectedColorIndex(0);
    if (!prod.printable) {
      setHasCustomPrint(false);
    } else if (prod.category === 'printed_tees') {
      setHasCustomPrint(true);
    }
  };

  const handleOpenProductInStudio = (prod: Product) => {
    handleSelectProduct(prod);
    if (visibleSections.studio) {
      navigateToSection('studio');
    }
  };

  const handleSelectCircleCategory = (circleId: string) => {
    setActiveCircle(circleId);
    if (visibleSections.catalog) {
      navigateToSection('catalog');
    }
  };

  const handleAddToCart = (buyNow = false) => {
    if (!selectedProduct) return;
    const color =
      selectedProduct.colors[selectedColorIndex] || selectedProduct.colors[0];
    const isPrinted = hasCustomPrint && selectedProduct.printable;

    if (cart.length >= 5) {
      setCartOpen(true);
      return;
    }

    const newItem: CartItem = {
      cartId: `${selectedProduct.id}-${selectedSize}-${color.name}-${Date.now()}`,
      productId: selectedProduct.id,
      productName: selectedProduct.name,
      imageUrl: selectedProduct.imageUrl,
      size: selectedSize,
      colorName: color.name,
      colorHex: color.hex,
      quantity: 1,
      unitPrice: selectedProduct.basePrice,
      printFee: isPrinted ? selectedProduct.printExtraPrice : 0,
      hasCustomPrint: isPrinted,
      printConfig: isPrinted
        ? {
            ...printConfig,
            customImages: [...(printConfig.customImages || [])],
          }
        : undefined,
      category: selectedProduct.category,
    };

    setCart((prev) => [...prev, newItem]);

    if (buyNow) {
      setCartOpen(true);
    } else {
      setAddedToast(true);
      setTimeout(() => setAddedToast(false), 2600);
    }
  };

  const handleQuickAddProductToCart = (
    product: Product,
    e: React.MouseEvent
  ) => {
    e.stopPropagation();
    if (cart.length >= 5) {
      setCartOpen(true);
      return;
    }

    const defaultSize: ApparelSize = product.sizes.includes('L')
      ? 'L'
      : product.sizes[0] || 'L';
    const defaultColor = product.colors[0] || STANDARD_WHITE_BLACK_COLORS[0];

    const newItem: CartItem = {
      cartId: `${product.id}-${defaultSize}-${defaultColor.name}-${Date.now()}`,
      productId: product.id,
      productName: product.name,
      imageUrl: product.imageUrl,
      size: defaultSize,
      colorName: defaultColor.name,
      colorHex: defaultColor.hex,
      quantity: 1,
      unitPrice: product.basePrice,
      printFee: 0,
      hasCustomPrint: false,
      category: product.category,
    };

    setCart((prev) => [...prev, newItem]);
    setQuickAddedId(product.id);
    setTimeout(() => {
      setQuickAddedId((cur) => (cur === product.id ? null : cur));
    }, 1600);
    setAddedToast(true);
    setTimeout(() => setAddedToast(false), 2600);
  };

  const handleUpdateCartQty = (cartId: string, delta: number) => {
    setCart((prev) =>
      prev.map((item) =>
        item.cartId === cartId
          ? {
              ...item,
              quantity: Math.max(1, Math.min(20, item.quantity + delta)),
            }
          : item
      )
    );
  };

  const handleRemoveCartItem = (cartId: string) => {
    setCart((prev) => prev.filter((item) => item.cartId !== cartId));
  };

  const totalCartItems = cart.reduce((sum, item) => sum + item.quantity, 0);

  const availableProducts = useMemo(
    () => catalogProducts.filter((p) => p.inStock !== false),
    [catalogProducts]
  );

  const circleCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const circle of storeCategories) {
      counts[circle.id] = availableProducts.filter((p) =>
        circle.matchCategories.includes(p.category)
      ).length;
    }
    return counts;
  }, [availableProducts, storeCategories]);

  const activeCircleMeta = useMemo(
    () => storeCategories.find((c) => c.id === activeCircle) || null,
    [activeCircle, storeCategories]
  );

  const visibleProducts = useMemo(() => {
    if (activeCircle === 'all') return availableProducts;
    const circle = storeCategories.find((c) => c.id === activeCircle);
    if (!circle) return availableProducts;
    return availableProducts.filter((p) =>
      circle.matchCategories.includes(p.category)
    );
  }, [availableProducts, activeCircle, storeCategories]);

  const anySectionEnabled = SECTION_ORDER.some((k) => visibleSections[k]);
  const showLogo =
    siteSettings.showLogo !== false && Boolean(siteSettings.logoUrl?.trim());
  const showHeroImg =
    siteSettings.showHeroImage !== false &&
    Boolean(siteSettings.heroImageUrl?.trim());

  return (
    <ErrorBoundary>
      <div className="min-h-screen flex flex-col bg-[#09090B] text-zinc-100">
        {/* Top Bar Contract (Dark Obsidian) — Separated Section Navigation */}
        <header className="sticky top-0 z-40 bg-[#09090B]/95 backdrop-blur-md border-b border-zinc-800/90">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
            {/* Zone 1: Brand */}
            <button
              type="button"
              onClick={() => {
                const target =
                  SECTION_ORDER.find((k) => visibleSections[k]) || 'home';
                navigateToSection(target);
              }}
              className="flex items-center gap-2.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {showLogo && (
                <img
                  src={siteSettings.logoUrl}
                  alt={siteSettings.storeName}
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 object-contain rounded-md bg-white p-0.5 shrink-0"
                />
              )}
              {siteSettings.storeName && (
                <span className="text-lg font-extrabold tracking-tight text-white">
                  {siteSettings.storeName}
                </span>
              )}
            </button>

            {/* Zone 2: Separated Storefront Sections Navigation */}
            <nav className="hidden md:flex items-center gap-2 text-sm font-medium text-zinc-400">
              {enabledNavSections.map((sectionKey) => {
                const isActive =
                  view === 'store' && activeSection === sectionKey;
                return (
                  <button
                    key={sectionKey}
                    type="button"
                    onClick={() => navigateToSection(sectionKey)}
                    className={`px-3.5 py-2 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isActive
                        ? 'bg-violet-600/20 text-white font-bold border border-violet-500/40'
                        : 'text-zinc-400 hover:text-white hover:bg-zinc-800/60'
                    }`}
                  >
                    {navLabels[sectionKey]}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => {
                  setView('admin');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className={`px-3.5 py-2 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  view === 'admin'
                    ? 'bg-violet-600/20 text-violet-300 font-bold border border-violet-500/40'
                    : 'text-zinc-400 hover:text-white hover:bg-zinc-800/60'
                }`}
              >
                لوحة التحكم
              </button>
            </nav>

            {/* Zone 3: Top Orders Cart CTA */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() =>
                  view === 'admin'
                    ? navigateToSection(
                        SECTION_ORDER.find((k) => visibleSections[k]) || 'home'
                      )
                    : setCartOpen(true)
                }
                aria-label="سلة الطلبات"
                className="inline-flex items-center gap-2.5 px-4 py-2 text-xs sm:text-sm font-bold text-white bg-violet-600 rounded-xl border border-violet-400/40 shadow-md shadow-violet-600/20 hover:bg-violet-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {view === 'admin' ? (
                  <span>العودة للمتجر</span>
                ) : (
                  <>
                    <ShoppingBag className="w-4 h-4 shrink-0" />
                    <span>
                      {!siteSettings.cartButtonLabel ||
                      siteSettings.cartButtonLabel === 'السلة'
                        ? 'سلة الطلبات'
                        : siteSettings.cartButtonLabel}
                    </span>
                    <span className="inline-flex items-center justify-center min-w-[22px] h-[22px] px-1.5 rounded-full bg-white text-violet-700 text-[11px] font-extrabold font-mono-num">
                      {totalCartItems}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Mobile Section Tabs */}
          <div className="md:hidden border-t border-zinc-800/80 px-4 py-2 flex items-center gap-2 overflow-x-auto text-xs font-medium text-zinc-400">
            {enabledNavSections.map((sectionKey) => {
              const isActive =
                view === 'store' && activeSection === sectionKey;
              return (
                <button
                  key={`mob-${sectionKey}`}
                  type="button"
                  onClick={() => navigateToSection(sectionKey)}
                  className={`px-3 py-1.5 rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    isActive
                      ? 'bg-violet-600/25 text-white font-bold border border-violet-500/40'
                      : 'hover:text-white'
                  }`}
                >
                  {navLabels[sectionKey]}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setView('admin')}
              className={`px-3 py-1.5 rounded-lg whitespace-nowrap shrink-0 cursor-pointer ${
                view === 'admin'
                  ? 'bg-violet-600/25 text-violet-300 font-bold border border-violet-500/40'
                  : 'hover:text-white'
              }`}
            >
              لوحة التحكم
            </button>
          </div>
        </header>

        <main className="flex-1">
          {view === 'admin' ? (
            <div className="bg-[#F8F8FA] text-[#111115] min-h-screen">
              <AdminDashboard
                user={user}
                authReady={authReady}
                firestoreProducts={firestoreProducts}
                firestoreGallery={firestoreGallery}
                siteSettings={siteSettings}
                onRefreshStoreData={loadStoreData}
                onBackToStore={() => {
                  setView('store');
                  void loadStoreData();
                }}
              />
            </div>
          ) : !anySectionEnabled ? (
            <section className="py-24 px-4 text-center">
              <div className="max-w-md mx-auto bg-[#13131A] border border-zinc-800 rounded-2xl p-8 space-y-4">
                <h2 className="text-xl font-bold text-white">
                  تم إخفاء أقسام المتجر مؤقتاً
                </h2>
                <p className="text-sm text-zinc-400">
                  يمكنك تفعيل أو تخصيص أقسام المتجر من لوحة التحكم الخاصة بك.
                </p>
                <button
                  type="button"
                  onClick={() => setView('admin')}
                  className="px-5 py-2.5 rounded-xl bg-violet-600 text-white text-xs font-semibold hover:bg-violet-500 cursor-pointer"
                >
                  فتح لوحة التحكم
                </button>
              </div>
            </section>
          ) : (
            <>
              {/* SECTION 1: HOME (Hero Showcase + Categories on Main Page) */}
              {activeSection === 'home' && visibleSections.home && (
                <>
                  <section className="bg-[#0B0B10] text-white py-12 lg:py-16 flex items-center">
                    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full">
                      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
                        <div
                          className={`${
                            showHeroImg
                              ? 'lg:col-span-6'
                              : 'lg:col-span-12 max-w-3xl mx-auto text-center items-center'
                          } flex flex-col justify-center space-y-6`}
                        >
                          {siteSettings.heroKicker && (
                            <p className="text-xs font-semibold text-violet-400">
                              {siteSettings.heroKicker}
                            </p>
                          )}
                          {siteSettings.heroTitle && (
                            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold leading-[1.2] text-balance">
                              {siteSettings.heroTitle}
                            </h1>
                          )}
                          {siteSettings.heroSubtitle && (
                            <p className="text-sm sm:text-base text-zinc-300 leading-relaxed max-w-xl">
                              {siteSettings.heroSubtitle}
                            </p>
                          )}

                          {(siteSettings.heroSecondaryCta ||
                            siteSettings.heroPrimaryCta) && (
                            <div className="flex flex-wrap items-center gap-3 pt-2">
                              {siteSettings.heroSecondaryCta &&
                                (visibleSections.categories ||
                                  visibleSections.catalog) && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (visibleSections.categories) {
                                        document
                                          .getElementById('home-categories')
                                          ?.scrollIntoView({
                                            behavior: 'smooth',
                                          });
                                      } else {
                                        navigateToSection('catalog');
                                      }
                                    }}
                                    className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-violet-600 text-white text-sm font-bold hover:bg-violet-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                                  >
                                    <span>{siteSettings.heroSecondaryCta}</span>
                                    <ArrowDownLeft className="w-4 h-4" />
                                  </button>
                                )}
                              {siteSettings.heroPrimaryCta &&
                                visibleSections.studio && (
                                  <button
                                    type="button"
                                    onClick={() => navigateToSection('studio')}
                                    className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl border border-zinc-700 bg-[#14141B] text-white text-sm font-semibold hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                                  >
                                    <span>{siteSettings.heroPrimaryCta}</span>
                                  </button>
                                )}
                            </div>
                          )}

                          {siteSettings.heroHighlights && (
                            <div className="pt-4 border-t border-zinc-800/80 text-xs text-zinc-400 w-full">
                              {siteSettings.heroHighlights}
                            </div>
                          )}
                        </div>

                        {showHeroImg && (
                          <div className="lg:col-span-6">
                            <div className="relative h-72 sm:h-96 lg:h-full min-h-[340px] rounded-2xl overflow-hidden border border-zinc-800 bg-[#13131A]">
                              <img
                                src={siteSettings.heroImageUrl}
                                alt={siteSettings.storeName}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                              <div className="absolute inset-0 bg-gradient-to-t from-[#09090B]/90 via-black/25 to-transparent" />
                              {(siteSettings.storeSubtitle || showLogo) && (
                                <div className="absolute bottom-5 right-5 left-5 flex items-center justify-between gap-4">
                                  <div className="text-xs text-zinc-200">
                                    {siteSettings.storeSubtitle}
                                  </div>
                                  {showLogo && (
                                    <img
                                      src={siteSettings.logoUrl}
                                      alt={siteSettings.storeName}
                                      referrerPolicy="no-referrer"
                                      className="w-10 h-10 object-contain rounded-lg bg-white p-1 shrink-0"
                                    />
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </section>

                  {visibleSections.categories && (
                    <section
                      id="home-categories"
                      className="py-12 sm:py-16 bg-[#09090B] border-t border-zinc-800/70"
                    >
                      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
                        {(siteSettings.categoriesKicker ||
                          siteSettings.categoriesTitle) && (
                          <div className="text-center space-y-2 mb-10">
                            {siteSettings.categoriesKicker && (
                              <p className="text-xs font-semibold text-violet-400">
                                {siteSettings.categoriesKicker}
                              </p>
                            )}
                            {siteSettings.categoriesTitle && (
                              <h2 className="text-2xl sm:text-3xl font-bold text-white text-balance">
                                {siteSettings.categoriesTitle}
                              </h2>
                            )}
                          </div>
                        )}

                        {storeCategories.length === 0 ? (
                          <div className="bg-[#13131A] border border-zinc-800 rounded-2xl p-10 text-center space-y-3">
                            <p className="text-sm text-zinc-400">
                              لا توجد أقسام مضافة حالياً.
                            </p>
                            {visibleSections.catalog && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleSelectCircleCategory('all')
                                }
                                className="px-5 py-2.5 rounded-lg bg-violet-600 text-white text-xs font-semibold cursor-pointer"
                              >
                                تصفح جميع المنتجات
                              </button>
                            )}
                          </div>
                        ) : (
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-8 justify-items-center">
                            {storeCategories.map((circle) => {
                              const isActive = activeCircle === circle.id;
                              const count = circleCounts[circle.id] || 0;
                              return (
                                <button
                                  key={`home-cat-${circle.id}`}
                                  type="button"
                                  onClick={() =>
                                    handleSelectCircleCategory(circle.id)
                                  }
                                  className="group flex flex-col items-center text-center gap-3.5 focus:outline-none cursor-pointer"
                                >
                                  <div
                                    className={`w-28 h-28 sm:w-36 sm:h-36 rounded-full overflow-hidden bg-[#14141B] border-2 transition-all duration-200 flex items-center justify-center ${
                                      isActive
                                        ? 'border-violet-500 ring-4 ring-violet-500/25 scale-[1.04]'
                                        : 'border-zinc-700 group-hover:border-violet-400 group-hover:scale-[1.03]'
                                    }`}
                                  >
                                    {circle.imageUrl ? (
                                      <img
                                        src={circle.imageUrl}
                                        alt={circle.label}
                                        referrerPolicy="no-referrer"
                                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                                      />
                                    ) : (
                                      <span className="text-sm font-bold text-zinc-300 px-2">
                                        {circle.label}
                                      </span>
                                    )}
                                  </div>

                                  <div className="space-y-0.5">
                                    <div
                                      className={`text-sm sm:text-base font-bold transition-colors ${
                                        isActive
                                          ? 'text-violet-400'
                                          : 'text-white group-hover:text-violet-300'
                                      }`}
                                    >
                                      {circle.label}
                                    </div>
                                    <div className="text-xs text-zinc-400 font-mono-num">
                                      {count} منتجات
                                    </div>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </section>
                  )}
                  {siteSettings.showInstagramSection !== false &&
                    (siteSettings.instagramUsername?.trim() ||
                      siteSettings.instagramQrUrl?.trim()) && (
                      <section
                        id="home-instagram"
                        className="py-10 sm:py-12 bg-[#0B0B10] border-t border-zinc-800/80"
                      >
                        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
                          <div className="bg-[#13131A] border border-zinc-800 rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row items-center justify-between gap-6">
                            <div className="space-y-2.5 text-center sm:text-right">
                              <p className="text-xs font-semibold text-violet-400">
                                حساب المتجر الرسمي على إنستغرام
                              </p>
                              <h3 className="text-xl sm:text-2xl font-bold text-white">
                                تابع أحدث التصاميم والعروض على إنستغرام
                              </h3>
                              {siteSettings.instagramUsername?.trim() && (
                                <a
                                  href={`https://instagram.com/${siteSettings.instagramUsername
                                    .trim()
                                    .replace(/^@+/, '')}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  dir="ltr"
                                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-violet-600/15 border border-violet-500/40 text-violet-300 hover:bg-violet-600 hover:text-white transition-colors text-sm font-bold font-latin"
                                >
                                  <span>
                                    @
                                    {siteSettings.instagramUsername
                                      .trim()
                                      .replace(/^@+/, '')}
                                  </span>
                                  <ExternalLink className="w-4 h-4 shrink-0" />
                                </a>
                              )}
                            </div>

                            {siteSettings.instagramQrUrl?.trim() ? (
                              <div className="flex flex-col items-center gap-2 shrink-0">
                                <div className="w-32 h-32 sm:w-36 sm:h-36 rounded-2xl bg-white p-2 border border-zinc-200 shadow-lg flex items-center justify-center overflow-hidden">
                                  <img
                                    src={siteSettings.instagramQrUrl}
                                    alt="باركود إنستغرام المتجر"
                                    referrerPolicy="no-referrer"
                                    className="w-full h-full object-contain"
                                  />
                                </div>
                                <span className="text-[11px] text-zinc-400">
                                  امسح الباركود لفتح الحساب
                                </span>
                              </div>
                            ) : (
                              <div className="flex flex-col items-center gap-1.5 shrink-0 px-5 py-4 rounded-2xl bg-[#181820] border border-zinc-800 text-zinc-400">
                                <QrCode className="w-10 h-10 text-violet-400" />
                                <span className="text-[11px]">
                                  باركود إنستغرام المتجر
                                </span>
                              </div>
                            )}
                          </div>
                        </div>
                      </section>
                    )}
                </>
              )}

              {/* SECTION 2: CIRCULAR CATEGORIES PAGE */}
              {activeSection === 'categories' &&
                visibleSections.categories && (
                  <section
                    id="categories"
                    className="py-14 sm:py-20 bg-[#09090B] min-h-[calc(100vh-11rem)]"
                  >
                    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
                      {(siteSettings.categoriesKicker ||
                        siteSettings.categoriesTitle) && (
                        <div className="text-center space-y-2 mb-12">
                          {siteSettings.categoriesKicker && (
                            <p className="text-xs font-semibold text-violet-400">
                              {siteSettings.categoriesKicker}
                            </p>
                          )}
                          {siteSettings.categoriesTitle && (
                            <h2 className="text-2xl sm:text-3xl font-bold text-white text-balance">
                              {siteSettings.categoriesTitle}
                            </h2>
                          )}
                        </div>
                      )}

                      {storeCategories.length === 0 ? (
                        <div className="bg-[#13131A] border border-zinc-800 rounded-2xl p-10 text-center space-y-3">
                          <p className="text-sm text-zinc-400">
                            لا توجد أقسام مضافة حالياً.
                          </p>
                          {visibleSections.catalog && (
                            <button
                              type="button"
                              onClick={() => handleSelectCircleCategory('all')}
                              className="px-5 py-2.5 rounded-lg bg-violet-600 text-white text-xs font-semibold cursor-pointer"
                            >
                              تصفح جميع المنتجات
                            </button>
                          )}
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-8 justify-items-center">
                          {storeCategories.map((circle) => {
                            const isActive = activeCircle === circle.id;
                            const count = circleCounts[circle.id] || 0;
                            return (
                              <button
                                key={circle.id}
                                type="button"
                                onClick={() =>
                                  handleSelectCircleCategory(circle.id)
                                }
                                className="group flex flex-col items-center text-center gap-3.5 focus:outline-none cursor-pointer"
                              >
                                <div
                                  className={`w-28 h-28 sm:w-36 sm:h-36 rounded-full overflow-hidden bg-[#14141B] border-2 transition-all duration-200 flex items-center justify-center ${
                                    isActive
                                      ? 'border-violet-500 ring-4 ring-violet-500/25 scale-[1.04]'
                                      : 'border-zinc-700 group-hover:border-violet-400 group-hover:scale-[1.03]'
                                  }`}
                                >
                                  {circle.imageUrl ? (
                                    <img
                                      src={circle.imageUrl}
                                      alt={circle.label}
                                      referrerPolicy="no-referrer"
                                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                                    />
                                  ) : (
                                    <span className="text-sm font-bold text-zinc-300 px-2">
                                      {circle.label}
                                    </span>
                                  )}
                                </div>

                                <div className="space-y-0.5">
                                  <div
                                    className={`text-sm sm:text-base font-bold transition-colors ${
                                      isActive
                                        ? 'text-violet-400'
                                        : 'text-white group-hover:text-violet-300'
                                    }`}
                                  >
                                    {circle.label}
                                  </div>
                                  <div className="text-xs text-zinc-400 font-mono-num">
                                    {count} منتجات
                                  </div>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </section>
                )}

              {/* SECTION 3: PRODUCTS CATALOG PAGE */}
              {activeSection === 'catalog' && visibleSections.catalog && (
                <section
                  id="catalog"
                  className="py-12 sm:py-16 bg-[#0B0B10] min-h-[calc(100vh-11rem)]"
                >
                  <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div>
                        {(siteSettings.catalogKicker || activeCircleMeta) && (
                          <p className="text-xs font-semibold text-violet-400 mb-1">
                            {activeCircleMeta
                              ? `قسم: ${activeCircleMeta.label}`
                              : siteSettings.catalogKicker}
                          </p>
                        )}
                        <h2 className="text-xl sm:text-2xl font-bold text-white">
                          {activeCircleMeta
                            ? `${activeCircleMeta.label}${
                                activeCircleMeta.subtitle
                                  ? ` — ${activeCircleMeta.subtitle}`
                                  : ''
                              }`
                            : siteSettings.catalogTitle}
                        </h2>
                      </div>

                      {storeCategories.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setActiveCircle('all')}
                            className={`px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                              activeCircle === 'all'
                                ? 'bg-violet-600 text-white border-violet-500'
                                : 'border-zinc-700 bg-[#14141B] text-zinc-300 hover:border-zinc-500'
                            }`}
                          >
                            الكل ({availableProducts.length})
                          </button>
                          {storeCategories.map((circle) => (
                            <button
                              key={`filter-${circle.id}`}
                              type="button"
                              onClick={() => setActiveCircle(circle.id)}
                              className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                activeCircle === circle.id
                                  ? 'bg-violet-600 text-white border-violet-500'
                                  : 'border-zinc-700 bg-[#14141B] text-zinc-300 hover:border-zinc-500'
                              }`}
                            >
                              {circle.imageUrl && (
                                <img
                                  src={circle.imageUrl}
                                  alt=""
                                  referrerPolicy="no-referrer"
                                  className="w-5 h-5 rounded-full object-cover shrink-0"
                                />
                              )}
                              <span>{circle.label}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {visibleProducts.length === 0 ? (
                      <div className="bg-[#13131A] border border-zinc-800 rounded-2xl p-10 text-center space-y-3">
                        <p className="text-sm text-zinc-400">
                          لا توجد منتجات متوفرة في هذا القسم حالياً.
                        </p>
                        {activeCircle !== 'all' && (
                          <button
                            type="button"
                            onClick={() => setActiveCircle('all')}
                            className="px-4 py-2 rounded-lg bg-violet-600 text-white text-xs font-semibold cursor-pointer"
                          >
                            عرض جميع المنتجات
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                        {visibleProducts.map((product) => {
                          const productPhotos = [
                            product.imageUrl,
                            ...(product.extraImages || []).filter(Boolean),
                          ];
                          const activePhotoIdx =
                            (cardImageIndices[product.id] || 0) %
                            productPhotos.length;
                          const activePhotoUrl = productPhotos[activePhotoIdx];

                          return (
                            <article
                              key={product.id}
                              onClick={() => handleOpenProductInStudio(product)}
                              className="group bg-[#13131A] border border-zinc-800 hover:border-violet-500/70 rounded-xl overflow-hidden flex flex-col justify-between text-right transition-all duration-200 hover:-translate-y-0.5 cursor-pointer"
                            >
                              <div className="w-full">
                                <div className="aspect-square bg-[#181820] overflow-hidden relative">
                                  <img
                                    src={activePhotoUrl}
                                    alt={product.name}
                                    referrerPolicy="no-referrer"
                                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                                  />

                                  {productPhotos.length > 1 && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={(e) =>
                                          handleFlipCardImage(
                                            product.id,
                                            productPhotos.length,
                                            -1,
                                            e
                                          )
                                        }
                                        aria-label="الصورة السابقة"
                                        className="absolute right-1.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-black/70 hover:bg-violet-600 text-white border border-white/15 flex items-center justify-center transition-colors cursor-pointer z-10"
                                      >
                                        <ChevronRight className="w-4 h-4" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={(e) =>
                                          handleFlipCardImage(
                                            product.id,
                                            productPhotos.length,
                                            1,
                                            e
                                          )
                                        }
                                        aria-label="الصورة التالية"
                                        className="absolute left-1.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-black/70 hover:bg-violet-600 text-white border border-white/15 flex items-center justify-center transition-colors cursor-pointer z-10"
                                      >
                                        <ChevronLeft className="w-4 h-4" />
                                      </button>

                                      <div className="absolute bottom-2 left-1/2 -translate-x-1/2 flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/65 z-10">
                                        {productPhotos.map((_, dotIdx) => (
                                          <span
                                            key={`dot-${product.id}-${dotIdx}`}
                                            className={`h-1.5 rounded-full transition-all ${
                                              dotIdx === activePhotoIdx
                                                ? 'w-3.5 bg-violet-400'
                                                : 'w-1.5 bg-white/50'
                                            }`}
                                          />
                                        ))}
                                      </div>
                                    </>
                                  )}
                                </div>

                                <div className="p-3 space-y-1">
                                  <h3 className="text-xs sm:text-sm font-bold text-zinc-100 line-clamp-1">
                                    {product.name}
                                  </h3>
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-xs sm:text-sm font-bold font-mono-num text-violet-400">
                                      {formatCurrency(
                                        product.basePrice,
                                        siteSettings.currencyLabel
                                      )}
                                    </span>
                                    <span className="text-[11px] font-latin text-zinc-500">
                                      {product.sizes[0]}–
                                      {product.sizes[product.sizes.length - 1]}
                                    </span>
                                  </div>
                                </div>
                              </div>

                              <div className="px-3 pb-3 space-y-1.5">
                                <button
                                  type="button"
                                  onClick={(e) =>
                                    handleQuickAddProductToCart(product, e)
                                  }
                                  className={`w-full py-2.5 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                                    quickAddedId === product.id
                                      ? 'bg-emerald-600 text-white'
                                      : 'bg-violet-600 hover:bg-violet-500 text-white'
                                  }`}
                                >
                                  {quickAddedId === product.id ? (
                                    <>
                                      <Check className="w-3.5 h-3.5 shrink-0" />
                                      <span>تمت الإضافة للسلة</span>
                                    </>
                                  ) : (
                                    <>
                                      <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                                      <span>إضافة إلى السلة</span>
                                    </>
                                  )}
                                </button>
                                {siteSettings.productCardCtaLabel && (
                                  <div className="w-full py-1 px-2 text-[11px] font-medium text-zinc-400 group-hover:text-violet-300 text-center transition-colors">
                                    {siteSettings.productCardCtaLabel}
                                  </div>
                                )}
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </section>
              )}

              {/* SECTION 4: PRINT & SIZE CONFIGURATOR PAGE */}
              {activeSection === 'studio' && visibleSections.studio && (
                <div className="min-h-[calc(100vh-11rem)] bg-[#0D0D12]">
                  {selectedProduct ? (
                    <PrintStudio
                      studioTitle={siteSettings.studioTitle}
                      studioDescription={siteSettings.studioDescription}
                      currencyLabel={siteSettings.currencyLabel}
                      products={catalogProducts}
                      galleryDesigns={galleryDesigns}
                      selectedProduct={selectedProduct}
                      onSelectProduct={handleSelectProduct}
                      selectedSize={selectedSize}
                      onSelectSize={setSelectedSize}
                      selectedColorIndex={selectedColorIndex}
                      onSelectColorIndex={setSelectedColorIndex}
                      hasCustomPrint={hasCustomPrint}
                      onToggleCustomPrint={setHasCustomPrint}
                      printConfig={printConfig}
                      onChangePrintConfig={setPrintConfig}
                      onAddToCart={handleAddToCart}
                    />
                  ) : (
                    <section className="py-20 px-4 text-center">
                      <div className="max-w-md mx-auto bg-[#14141B] border border-zinc-800 rounded-2xl p-8 space-y-3">
                        <h2 className="text-lg font-bold text-white">
                          لا توجد منتجات مضافة حالياً
                        </h2>
                        <p className="text-sm text-zinc-400">
                          أضف منتجات جديدة من لوحة التحكم لتظهر هنا للتخصيص
                          والطباعة.
                        </p>
                      </div>
                    </section>
                  )}
                </div>
              )}

              {/* SECTION 5: ORDER TRACKING PAGE */}
              {activeSection === 'tracking' && visibleSections.tracking && (
                <div className="min-h-[calc(100vh-11rem)] bg-[#09090B]">
                  <OrderTrackingSection
                    latestOrderCode={latestOrderCode}
                    title={siteSettings.trackingTitle}
                    subtitle={siteSettings.trackingSubtitle}
                    buttonLabel={siteSettings.trackingButtonLabel}
                    currencyLabel={siteSettings.currencyLabel}
                  />
                </div>
              )}
            </>
          )}
        </main>

        {/* Footer (Removable by Owner) */}
        {siteSettings.showFooter !== false && (
          <footer className="bg-[#09090B] border-t border-zinc-800 py-8">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-400">
              <div className="flex flex-wrap items-center gap-3">
                {siteSettings.footerText && (
                  <span className="font-bold text-white">
                    {siteSettings.footerText}
                  </span>
                )}
                {siteSettings.instagramUsername?.trim() && (
                  <>
                    {siteSettings.footerText && (
                      <span aria-hidden="true">·</span>
                    )}
                    <a
                      href={`https://instagram.com/${siteSettings.instagramUsername
                        .trim()
                        .replace(/^@+/, '')}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      dir="ltr"
                      className="inline-flex items-center gap-1.5 text-violet-400 hover:underline font-latin font-semibold"
                    >
                      <span>
                        @
                        {siteSettings.instagramUsername
                          .trim()
                          .replace(/^@+/, '')}
                      </span>
                    </a>
                  </>
                )}
                {siteSettings.instagramQrUrl?.trim() && (
                  <img
                    src={siteSettings.instagramQrUrl}
                    alt="باركود إنستغرام"
                    referrerPolicy="no-referrer"
                    className="w-7 h-7 rounded bg-white p-0.5 object-contain border border-zinc-700"
                  />
                )}
                {siteSettings.whatsappNumber && (
                  <>
                    {(siteSettings.footerText ||
                      siteSettings.instagramUsername?.trim()) && (
                      <span aria-hidden="true">·</span>
                    )}
                    <a
                      href={`https://wa.me/${siteSettings.whatsappNumber.replace(
                        /[^0-9]/g,
                        ''
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-violet-400 hover:underline font-mono-num"
                    >
                      واتساب: {siteSettings.whatsappNumber}
                    </a>
                  </>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-5">
                {enabledNavSections.map((sectionKey) => (
                  <button
                    key={`foot-${sectionKey}`}
                    type="button"
                    onClick={() => navigateToSection(sectionKey)}
                    className="hover:text-white cursor-pointer"
                  >
                    {navLabels[sectionKey]}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setView('admin');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="hover:text-white cursor-pointer"
                >
                  لوحة التحكم الخاصة
                </button>
              </div>
            </div>
          </footer>
        )}

        {/* Cart & Checkout Slide-over Drawer */}
        <CartCheckoutDrawer
          open={cartOpen}
          onClose={() => setCartOpen(false)}
          items={cart}
          onUpdateQty={handleUpdateCartQty}
          onRemoveItem={handleRemoveCartItem}
          onClearCart={() => setCart([])}
          onOrderCreated={(code) => setLatestOrderCode(code)}
        />

        {/* Added to Cart Feedback Toast */}
        {addedToast && (
          <div className="fixed bottom-5 left-5 z-50 bg-[#181820] text-white px-4 py-3 rounded-xl shadow-lg border border-zinc-700 flex items-center gap-3 text-xs">
            <Check className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>تمت إضافة القطعة إلى السلة</span>
            <button
              type="button"
              onClick={() => {
                setAddedToast(false);
                setCartOpen(true);
              }}
              className="px-2.5 py-1 rounded-md bg-violet-600 text-white font-semibold hover:bg-violet-500 cursor-pointer"
            >
              إتمام الطلب
            </button>
          </div>
        )}
      </div>
    </ErrorBoundary>
  );
}
