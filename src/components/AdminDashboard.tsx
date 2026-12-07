import React, { useEffect, useMemo, useRef, useState } from 'react';
import { User, signInWithPopup, signOut } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  LogOut,
  Package,
  Search,
  Phone,
  MapPin,
  Download,
  Copy,
  Check,
  Trash2,
  Plus,
  ShieldCheck,
  ExternalLink,
  RefreshCw,
  Pencil,
  Upload,
  Image as ImageIcon,
  Settings,
} from 'lucide-react';
import {
  ADMIN_EMAIL,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import {
  ApparelSize,
  OrderRecord,
  OrderStatus,
  PrintDesign,
  Product,
  ProductCategory,
  SiteSettings,
} from '../types';
import {
  BLACK_COMPRESSION_BACK_URL,
  BLACK_COMPRESSION_SHIRT_URL,
  CATEGORY_LABELS,
  DEFAULT_PRINT_GALLERY,
  DEFAULT_PRODUCTS,
  DEFAULT_SITE_SETTINGS,
  ORDER_STATUS_META,
  PLACEMENT_LABELS,
  STANDARD_WHITE_BLACK_COLORS,
  STORE_CATEGORY_CIRCLES,
} from '../data/defaultCatalog';
import {
  compressImageToDataUrl,
  downloadDataUrl,
  exportPrintArtworkPng,
  FIELD_LIMITS,
  formatCurrency,
  slugifyId,
  slugifyProductId,
} from '../utils/validation';
import { TshirtPreview } from './TshirtPreview';

interface AdminDashboardProps {
  user: User | null;
  authReady: boolean;
  firestoreProducts: Product[];
  firestoreGallery: PrintDesign[];
  siteSettings: SiteSettings;
  onRefreshStoreData: () => Promise<void>;
  onBackToStore: () => void;
}

const STATUS_TABS: { id: 'all' | OrderStatus; label: string }[] = [
  { id: 'all', label: 'الكل' },
  { id: 'pending', label: 'طلب جديد' },
  { id: 'printing', label: 'قيد الطباعة' },
  { id: 'shipped', label: 'تم الشحن' },
  { id: 'completed', label: 'مكتمل' },
  { id: 'cancelled', label: 'ملغي' },
];

const ALL_SIZES: ApparelSize[] = ['S', 'M', 'L', 'XL', 'XXL'];

const PRESET_STUDIO_IMAGES = [
  {
    label: 'تيشيرت أوفرسايز أسود',
    url: '/src/assets/images/product_oversized_tee_black_1796494009989.jpg',
  },
  {
    label: 'تيشيرت كومبريشن بنفسجي',
    url: '/src/assets/images/product_compression_tee_violet_1796494009490.jpg',
  },
  {
    label: 'شورت جيم أسود سحاب',
    url: '/src/assets/images/product_gym_shorts_black_1796564530278.jpg',
  },
  {
    label: 'شورت شبكي رمادي وبنفسجي',
    url: '/src/assets/images/product_gym_shorts_charcoal_1796564530416.jpg',
  },
  {
    label: 'سيت جيم أسود كامل',
    url: '/src/assets/images/product_gym_set_black_1796564531135.jpg',
  },
  {
    label: 'سيت أوفرسايز وبنفسجي',
    url: '/src/assets/images/product_gym_set_violet_1796564531341.jpg',
  },
  {
    label: 'تيشيرت مطبوع قمة مايرن (الظهر)',
    url: '/src/assets/images/product_printed_tee_back_1796564531724.jpg',
  },
  {
    label: 'تيشيرت مطبوع شعار الدرع (الصدر)',
    url: '/src/assets/images/product_printed_tee_chest_1796564532259.jpg',
  },
  {
    label: 'هودي رياضي رمادي',
    url: '/src/assets/images/product_gym_hoodie_slate_1796494010782.jpg',
  },
  {
    label: 'تانك توب سترينجر أبيض',
    url: '/src/assets/images/product_stringer_tank_white_1796494010953.jpg',
  },
];

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  user,
  authReady,
  firestoreProducts,
  firestoreGallery,
  siteSettings,
  onRefreshStoreData,
  onBackToStore,
}) => {
  const [activeTab, setActiveTab] = useState<
    'orders' | 'products' | 'gallery' | 'site'
  >('orders');

  // Orders state
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [confirmDeleteOrderId, setConfirmDeleteOrderId] = useState<string | null>(
    null
  );
  const [copiedPhone, setCopiedPhone] = useState(false);
  const [newOrderNotice, setNewOrderNotice] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const prevOrderCountRef = useRef<number | null>(null);

  // Product Form State (Create / Edit)
  const [showProductForm, setShowProductForm] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [prodName, setProdName] = useState('');
  const [prodCategory, setProdCategory] = useState<ProductCategory>('oversized');
  const [prodDesc, setProdDesc] = useState('');
  const [prodPrice, setProdPrice] = useState('28000');
  const [prodPrintFee, setProdPrintFee] = useState('5000');
  const [prodImage, setProdImage] = useState(PRESET_STUDIO_IMAGES[0].url);
  const [prodExtraImages, setProdExtraImages] = useState<string[]>([]);
  const [prodImageError, setProdImageError] = useState<string | null>(null);
  const [prodPrintable, setProdPrintable] = useState(true);
  const [prodInStock, setProdInStock] = useState(true);
  const [prodSizes, setProdSizes] = useState<ApparelSize[]>([
    'S',
    'M',
    'L',
    'XL',
    'XXL',
  ]);
  const [savingProduct, setSavingProduct] = useState(false);
  const [seedingDefaults, setSeedingDefaults] = useState(false);
  const [confirmDeleteAllProducts, setConfirmDeleteAllProducts] =
    useState(false);

  // Print Gallery Form State
  const [designTitle, setDesignTitle] = useState('');
  const [designCategory, setDesignCategory] = useState('تصاميم مايرن');
  const [designImageUrl, setDesignImageUrl] = useState('');
  const [savingDesign, setSavingDesign] = useState(false);
  const [seedingGallery, setSeedingGallery] = useState(false);
  const [confirmDeleteAllGallery, setConfirmDeleteAllGallery] = useState(false);
  const [galleryError, setGalleryError] = useState<string | null>(null);

  // Site Settings Form State
  const [siteDraft, setSiteDraft] = useState<SiteSettings>(siteSettings);
  const [savingSite, setSavingSite] = useState(false);
  const [siteSavedToast, setSiteSavedToast] = useState(false);
  const [siteError, setSiteError] = useState<string | null>(null);

  useEffect(() => {
    setSiteDraft(siteSettings);
  }, [siteSettings]);

  const isAdminUser = Boolean(
    user && user.emailVerified && user.email === ADMIN_EMAIL
  );

  useEffect(() => {
    if (!authReady || !isAdminUser) {
      setOrders([]);
      setLoadingOrders(false);
      return;
    }

    setLoadingOrders(true);
    const q = query(
      collection(db, 'orders'),
      orderBy('createdAt', 'desc'),
      limit(50)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list: OrderRecord[] = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<OrderRecord, 'id'>),
        }));

        if (
          prevOrderCountRef.current !== null &&
          list.length > prevOrderCountRef.current
        ) {
          setNewOrderNotice(true);
        }
        prevOrderCountRef.current = list.length;

        setOrders(list);
        setLoadingOrders(false);
        setSelectedOrderId((prev) => {
          if (prev && list.some((o) => o.id === prev)) return prev;
          return list[0]?.id || null;
        });
      },
      (error) => {
        setLoadingOrders(false);
        handleFirestoreError(error, OperationType.LIST, 'orders');
      }
    );

    return () => unsubscribe();
  }, [authReady, isAdminUser]);

  const handleGoogleLogin = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : 'تعذر تسجيل الدخول عبر Google. حاول مرة أخرى.'
      );
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
  };

  const filteredOrders = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return orders.filter((order) => {
      if (statusFilter !== 'all' && order.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        order.orderCode.toLowerCase().includes(q) ||
        order.customerName.toLowerCase().includes(q) ||
        order.customerPhone.toLowerCase().includes(q) ||
        order.customerCity.toLowerCase().includes(q)
      );
    });
  }, [orders, statusFilter, searchTerm]);

  const selectedOrder = useMemo(
    () =>
      filteredOrders.find((o) => o.id === selectedOrderId) ||
      filteredOrders[0] ||
      null,
    [filteredOrders, selectedOrderId]
  );

  const metrics = useMemo(() => {
    const totalOrders = orders.length;
    const pendingCount = orders.filter((o) => o.status === 'pending').length;
    const printingCount = orders.filter((o) => o.status === 'printing').length;
    const totalRevenue = orders
      .filter((o) => o.status !== 'cancelled')
      .reduce((acc, o) => acc + (o.totalPrice || 0), 0);
    return { totalOrders, pendingCount, printingCount, totalRevenue };
  }, [orders]);

  // --- Orders Actions ---
  const handleUpdateOrderStatus = async (
    order: OrderRecord,
    nextStatus: OrderStatus
  ) => {
    if (order.status === nextStatus) return;
    setUpdatingStatus(true);
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'orders', order.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'order_tracking', order.orderCode), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleDeleteOrder = async (order: OrderRecord) => {
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'orders', order.id));
      batch.delete(doc(db, 'order_tracking', order.orderCode));
      await batch.commit();
      setConfirmDeleteOrderId(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `orders/${order.id}`);
    }
  };

  // --- Products Actions ---
  const openNewProductForm = () => {
    setEditingProductId(null);
    setProdName('');
    setProdCategory('oversized');
    setProdDesc('');
    setProdPrice('28000');
    setProdPrintFee('5000');
    setProdImage(PRESET_STUDIO_IMAGES[0].url);
    setProdExtraImages([]);
    setProdImageError(null);
    setProdPrintable(true);
    setProdInStock(true);
    setProdSizes(['S', 'M', 'L', 'XL', 'XXL']);
    setShowProductForm(true);
  };

  const openEditProductForm = (prod: Product) => {
    setEditingProductId(prod.id);
    setProdName(prod.name);
    setProdCategory(prod.category);
    setProdDesc(prod.description);
    setProdPrice(String(prod.basePrice));
    setProdPrintFee(String(prod.printExtraPrice));
    setProdImage(prod.imageUrl);
    setProdExtraImages(prod.extraImages || []);
    setProdImageError(null);
    setProdPrintable(prod.printable);
    setProdInStock(prod.inStock);
    setProdSizes(prod.sizes);
    setShowProductForm(true);
  };

  const handleUploadExtraProductImages = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setProdImageError(null);

    const remaining = 6 - prodExtraImages.length;
    if (remaining <= 0) {
      setProdImageError('الحد الأقصى للصور الإضافية هو 6 صور لكل منتج.');
      e.target.value = '';
      return;
    }

    const picked = Array.from(files).slice(0, remaining);
    const added: string[] = [];
    for (const f of picked) {
      try {
        const compressed = await compressImageToDataUrl(f, 440, 62000);
        added.push(compressed);
      } catch (err) {
        setProdImageError(
          err instanceof Error ? err.message : 'تعذر ضغط إحدى الصور الإضافية'
        );
      }
    }
    if (added.length > 0) {
      setProdExtraImages((prev) => [...prev, ...added].slice(0, 6));
    }
    e.target.value = '';
  };

  const handlePromoteExtraImageToPrimary = (idx: number) => {
    const chosen = prodExtraImages[idx];
    if (!chosen) return;
    const prevPrimary = prodImage;
    setProdImage(chosen);
    setProdExtraImages((prev) => {
      const next = [...prev];
      if (prevPrimary) {
        next[idx] = prevPrimary;
      } else {
        next.splice(idx, 1);
      }
      return next;
    });
  };

  const handleSeedDefaultProducts = async () => {
    setSeedingDefaults(true);
    try {
      const batch = writeBatch(db);
      for (const prod of DEFAULT_PRODUCTS) {
        batch.set(doc(db, 'products', prod.id), {
          ...prod,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      await persistSiteSettings({ ...siteDraft, catalogInitialized: true });
      await onRefreshStoreData();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'products');
    } finally {
      setSeedingDefaults(false);
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prodName.trim() || prodSizes.length === 0) return;

    setSavingProduct(true);
    const id = editingProductId || slugifyProductId(prodName);
    const existsInDb = firestoreProducts.some((p) => p.id === id);
    const cleanExtraImages = prodExtraImages
      .filter(
        (img) => typeof img === 'string' && img.trim().length > 0 && img.length <= 75000
      )
      .slice(0, 6);

    try {
      // If editing/saving when defaults were not seeded yet, seed defaults first if editing an existing default
      if (!siteSettings.catalogInitialized && firestoreProducts.length === 0 && editingProductId) {
        const batch = writeBatch(db);
        for (const defProd of DEFAULT_PRODUCTS) {
          if (defProd.id !== id) {
            batch.set(doc(db, 'products', defProd.id), {
              ...defProd,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        }
        await batch.commit();
      }

      if (existsInDb) {
        await updateDoc(doc(db, 'products', id), {
          name: prodName.trim().slice(0, FIELD_LIMITS.productName.max),
          category: prodCategory,
          description: prodDesc
            .trim()
            .slice(0, FIELD_LIMITS.productDescription.max),
          basePrice: Math.max(0, Number(prodPrice) || 0),
          printExtraPrice: Math.max(0, Number(prodPrintFee) || 0),
          imageUrl: prodImage.trim() || PRESET_STUDIO_IMAGES[0].url,
          extraImages: cleanExtraImages,
          printable: prodPrintable,
          inStock: prodInStock,
          sizes: prodSizes,
          colors: STANDARD_WHITE_BLACK_COLORS,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'products', id), {
          id,
          name: prodName.trim().slice(0, FIELD_LIMITS.productName.max),
          category: prodCategory,
          description: prodDesc
            .trim()
            .slice(0, FIELD_LIMITS.productDescription.max),
          basePrice: Math.max(0, Number(prodPrice) || 0),
          printExtraPrice: Math.max(0, Number(prodPrintFee) || 0),
          imageUrl: prodImage.trim() || PRESET_STUDIO_IMAGES[0].url,
          extraImages: cleanExtraImages,
          printable: prodPrintable,
          inStock: prodInStock,
          sizes: prodSizes,
          colors: STANDARD_WHITE_BLACK_COLORS,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      if (!siteSettings.catalogInitialized) {
        await persistSiteSettings({ ...siteDraft, catalogInitialized: true });
      }
      setShowProductForm(false);
      setEditingProductId(null);
      await onRefreshStoreData();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `products/${id}`);
    } finally {
      setSavingProduct(false);
    }
  };

  const handleToggleProductStock = async (prod: Product) => {
    try {
      if (!siteSettings.catalogInitialized && firestoreProducts.length === 0) {
        const batch = writeBatch(db);
        for (const defProd of DEFAULT_PRODUCTS) {
          batch.set(doc(db, 'products', defProd.id), {
            ...defProd,
            inStock: defProd.id === prod.id ? !defProd.inStock : defProd.inStock,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
        await persistSiteSettings({ ...siteDraft, catalogInitialized: true });
      } else {
        await updateDoc(doc(db, 'products', prod.id), {
          inStock: !prod.inStock,
          updatedAt: serverTimestamp(),
        });
      }
      await onRefreshStoreData();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `products/${prod.id}`);
    }
  };

  const handleDeleteProduct = async (productId: string) => {
    try {
      if (!siteSettings.catalogInitialized && firestoreProducts.length === 0) {
        const remaining = DEFAULT_PRODUCTS.filter((p) => p.id !== productId);
        if (remaining.length > 0) {
          const batch = writeBatch(db);
          for (const defProd of remaining) {
            batch.set(doc(db, 'products', defProd.id), {
              ...defProd,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
          await batch.commit();
        }
        await persistSiteSettings({ ...siteDraft, catalogInitialized: true });
      } else {
        await deleteDoc(doc(db, 'products', productId));
        if (!siteSettings.catalogInitialized) {
          await persistSiteSettings({ ...siteDraft, catalogInitialized: true });
        }
      }
      await onRefreshStoreData();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `products/${productId}`);
    }
  };

  const handleDeleteAllProducts = async () => {
    try {
      if (firestoreProducts.length > 0) {
        const batch = writeBatch(db);
        for (const p of firestoreProducts) {
          batch.delete(doc(db, 'products', p.id));
        }
        await batch.commit();
      }
      setConfirmDeleteAllProducts(false);
      await persistSiteSettings({ ...siteDraft, catalogInitialized: true });
      await onRefreshStoreData();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, 'products');
    }
  };

  // --- Print Gallery Actions ---
  const handleSeedDefaultGallery = async () => {
    setSeedingGallery(true);
    try {
      const batch = writeBatch(db);
      for (const design of DEFAULT_PRINT_GALLERY) {
        batch.set(doc(db, 'print_gallery', design.id), {
          ...design,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      await persistSiteSettings({ ...siteDraft, galleryInitialized: true });
      await onRefreshStoreData();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'print_gallery');
    } finally {
      setSeedingGallery(false);
    }
  };

  const handleUploadGalleryImage = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setGalleryError(null);
    try {
      const dataUrl = await compressImageToDataUrl(file, 300);
      setDesignImageUrl(dataUrl);
    } catch (err) {
      setGalleryError(
        err instanceof Error ? err.message : 'تعذر رفع الصورة'
      );
    }
  };

  const handleAddGalleryDesign = async (e: React.FormEvent) => {
    e.preventDefault();
    setGalleryError(null);
    if (!designTitle.trim() || !designImageUrl.trim()) {
      setGalleryError('يرجى إدخال اسم التصميم ورفع صورته أولاً.');
      return;
    }

    setSavingDesign(true);
    const id = slugifyId(designTitle, 'design');
    try {
      await setDoc(doc(db, 'print_gallery', id), {
        id,
        title: designTitle.trim().slice(0, FIELD_LIMITS.galleryTitle.max),
        categoryLabel: designCategory.trim().slice(0, 50) || 'تصاميم مايرن',
        imageUrl: designImageUrl,
        active: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      if (!siteSettings.galleryInitialized) {
        await persistSiteSettings({ ...siteDraft, galleryInitialized: true });
      }
      setDesignTitle('');
      setDesignImageUrl('');
      await onRefreshStoreData();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `print_gallery/${id}`);
    } finally {
      setSavingDesign(false);
    }
  };

  const handleToggleGalleryDesign = async (design: PrintDesign) => {
    try {
      if (!siteSettings.galleryInitialized && firestoreGallery.length === 0) {
        const batch = writeBatch(db);
        for (const d of DEFAULT_PRINT_GALLERY) {
          batch.set(doc(db, 'print_gallery', d.id), {
            ...d,
            active: d.id === design.id ? !d.active : d.active,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
        await persistSiteSettings({ ...siteDraft, galleryInitialized: true });
      } else {
        await updateDoc(doc(db, 'print_gallery', design.id), {
          active: !design.active,
          updatedAt: serverTimestamp(),
        });
      }
      await onRefreshStoreData();
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `print_gallery/${design.id}`
      );
    }
  };

  const handleDeleteGalleryDesign = async (designId: string) => {
    try {
      if (!siteSettings.galleryInitialized && firestoreGallery.length === 0) {
        const remaining = DEFAULT_PRINT_GALLERY.filter(
          (d) => d.id !== designId
        );
        if (remaining.length > 0) {
          const batch = writeBatch(db);
          for (const d of remaining) {
            batch.set(doc(db, 'print_gallery', d.id), {
              ...d,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
          await batch.commit();
        }
        await persistSiteSettings({ ...siteDraft, galleryInitialized: true });
      } else {
        await deleteDoc(doc(db, 'print_gallery', designId));
        if (!siteSettings.galleryInitialized) {
          await persistSiteSettings({ ...siteDraft, galleryInitialized: true });
        }
      }
      await onRefreshStoreData();
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.DELETE,
        `print_gallery/${designId}`
      );
    }
  };

  const handleDeleteAllGalleryDesigns = async () => {
    try {
      if (firestoreGallery.length > 0) {
        const batch = writeBatch(db);
        for (const d of firestoreGallery) {
          batch.delete(doc(db, 'print_gallery', d.id));
        }
        await batch.commit();
      }
      setConfirmDeleteAllGallery(false);
      await persistSiteSettings({ ...siteDraft, galleryInitialized: true });
      await onRefreshStoreData();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, 'print_gallery');
    }
  };

  // --- Site Settings, Categories & Print Mockup Actions ---
  const handleSiteImageUpload = async (
    field:
      | 'logoUrl'
      | 'heroImageUrl'
      | 'printFrontMockupUrl'
      | 'printBackMockupUrl'
      | 'instagramQrUrl',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSiteError(null);
    try {
      const isPrintMockup =
        field === 'printFrontMockupUrl' || field === 'printBackMockupUrl';
      const maxSize = isPrintMockup ? 640 : field === 'heroImageUrl' ? 680 : 280;
      const maxChars = isPrintMockup ? 82000 : 75000;
      const dataUrl = await compressImageToDataUrl(file, maxSize, maxChars);
      setSiteDraft((prev) => ({
        ...prev,
        [field]: dataUrl,
        ...(field === 'logoUrl' ? { showLogo: true } : {}),
        ...(field === 'heroImageUrl' ? { showHeroImage: true } : {}),
        ...(field === 'instagramQrUrl' ? { showInstagramSection: true } : {}),
      }));
    } catch (err) {
      setSiteError(
        err instanceof Error ? err.message : 'تعذر معالجة الصورة المختارة'
      );
    } finally {
      e.target.value = '';
    }
  };

  const handleCategoryImageUpload = async (
    catIndex: number,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSiteError(null);
    try {
      const dataUrl = await compressImageToDataUrl(file, 260, 42000);
      setSiteDraft((prev) => {
        const list = [...(prev.categories || STORE_CATEGORY_CIRCLES)];
        if (list[catIndex]) {
          list[catIndex] = { ...list[catIndex], imageUrl: dataUrl };
        }
        return { ...prev, categories: list };
      });
    } catch (err) {
      setSiteError(
        err instanceof Error ? err.message : 'تعذر ضغط صورة القسم المختارة'
      );
    } finally {
      e.target.value = '';
    }
  };

  const persistSiteSettings = async (draft: SiteSettings) => {
    setSavingSite(true);
    setSiteError(null);
    try {
      const cleanCategories = (
        Array.isArray(draft.categories) ? draft.categories : STORE_CATEGORY_CIRCLES
      )
        .slice(0, 10)
        .map((cat, idx) => ({
          id:
            String(cat.id || `cat_${idx + 1}`)
              .replace(/[^a-zA-Z0-9_-]/g, '')
              .slice(0, 40) || `cat_${idx + 1}`,
          label: String(cat.label || 'قسم').trim().slice(0, 60) || 'قسم',
          subtitle: String(cat.subtitle || '').trim().slice(0, 100),
          imageUrl: String(cat.imageUrl || '').slice(0, 60000),
          matchCategories:
            Array.isArray(cat.matchCategories) && cat.matchCategories.length > 0
              ? cat.matchCategories.map((c) => String(c)).slice(0, 8)
              : (['tshirts'] as ProductCategory[]),
        }));

      const payload: Record<string, unknown> = {
        storeName: String(draft.storeName ?? '').trim().slice(0, 80),
        storeSubtitle: String(draft.storeSubtitle ?? '').trim().slice(0, 120),
        logoUrl: String(draft.logoUrl ?? '').slice(0, 90000),
        showLogo: draft.showLogo !== false,
        heroKicker: String(draft.heroKicker ?? '').trim().slice(0, 120),
        heroTitle: String(draft.heroTitle ?? '').trim().slice(0, 200),
        heroSubtitle: String(draft.heroSubtitle ?? '').trim().slice(0, 450),
        heroPrimaryCta: String(draft.heroPrimaryCta ?? '').trim().slice(0, 60),
        heroSecondaryCta: String(draft.heroSecondaryCta ?? '').trim().slice(0, 60),
        heroImageUrl: String(draft.heroImageUrl ?? '').slice(0, 90000),
        showHeroImage: draft.showHeroImage !== false,
        heroHighlights: String(draft.heroHighlights ?? '').trim().slice(0, 240),
        categoriesKicker: String(draft.categoriesKicker ?? '').trim().slice(0, 120),
        categoriesTitle: String(draft.categoriesTitle ?? '').trim().slice(0, 120),
        categories: cleanCategories,
        catalogKicker: String(draft.catalogKicker ?? '').trim().slice(0, 120),
        catalogTitle: String(draft.catalogTitle ?? '').trim().slice(0, 120),
        productCardCtaLabel: String(draft.productCardCtaLabel ?? '')
          .trim()
          .slice(0, 60),
        studioTitle: String(draft.studioTitle ?? '').trim().slice(0, 120),
        studioDescription: String(draft.studioDescription ?? '').trim().slice(0, 350),
        trackingTitle: String(draft.trackingTitle ?? '').trim().slice(0, 120),
        trackingSubtitle: String(draft.trackingSubtitle ?? '').trim().slice(0, 240),
        trackingButtonLabel: String(draft.trackingButtonLabel ?? '')
          .trim()
          .slice(0, 60),
        cartButtonLabel: String(draft.cartButtonLabel ?? '').trim().slice(0, 40),
        currencyLabel: String(draft.currencyLabel ?? 'د.ع').trim().slice(0, 20),
        whatsappNumber: String(draft.whatsappNumber ?? '').trim().slice(0, 30),
        instagramUsername: String(draft.instagramUsername ?? '').trim().slice(0, 60),
        instagramQrUrl: String(draft.instagramQrUrl ?? '').slice(0, 90000),
        showInstagramSection: draft.showInstagramSection !== false,
        printFrontMockupUrl: String(draft.printFrontMockupUrl ?? '').slice(0, 90000),
        printBackMockupUrl: String(draft.printBackMockupUrl ?? '').slice(0, 90000),
        footerText: String(draft.footerText ?? '').trim().slice(0, 180),
        showFooter: draft.showFooter !== false,
        catalogInitialized: Boolean(draft.catalogInitialized),
        galleryInitialized: Boolean(draft.galleryInitialized),
        visibleSections: {
          home: draft.visibleSections?.home !== false,
          categories: draft.visibleSections?.categories !== false,
          catalog: draft.visibleSections?.catalog !== false,
          studio: draft.visibleSections?.studio !== false,
          tracking: draft.visibleSections?.tracking !== false,
        },
        navLabels: {
          home: String(draft.navLabels?.home ?? 'الرئيسية').trim().slice(0, 40),
          categories: String(draft.navLabels?.categories ?? 'الأقسام')
            .trim()
            .slice(0, 40),
          catalog: String(draft.navLabels?.catalog ?? 'المنتجات').trim().slice(0, 40),
          studio: String(draft.navLabels?.studio ?? 'الطباعة والقياس')
            .trim()
            .slice(0, 40),
          tracking: String(draft.navLabels?.tracking ?? 'تتبع الطلب')
            .trim()
            .slice(0, 40),
        },
        updatedAt: serverTimestamp(),
      };
      await setDoc(doc(db, 'site_settings', 'main'), payload);
      await onRefreshStoreData();
      setSiteSavedToast(true);
      setTimeout(() => setSiteSavedToast(false), 2600);
    } catch (err) {
      setSiteError(
        err instanceof Error
          ? err.message
          : 'تعذر حفظ التعديلات، يرجى التحقق من تسجيل الدخول والصلاحيات.'
      );
      handleFirestoreError(err, OperationType.WRITE, 'site_settings/main');
    } finally {
      setSavingSite(false);
    }
  };

  const handleSaveSiteSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await persistSiteSettings(siteDraft);
  };

  const formatDate = (ts: OrderRecord['createdAt']) => {
    if (!ts || typeof ts.toDate !== 'function') return 'الآن';
    return ts.toDate().toLocaleString('ar-IQ', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  // Auth Gate UI
  if (!authReady) {
    return (
      <section className="min-h-[70vh] flex items-center justify-center p-6">
        <div className="text-sm text-zinc-500">جاري التحقق من الجلسة...</div>
      </section>
    );
  }

  if (!user) {
    return (
      <section className="min-h-[75vh] flex items-center justify-center p-6 bg-[#F8F8FA]">
        <div className="max-w-md w-full bg-white border border-zinc-200 rounded-2xl p-8 text-center space-y-5">
          <div className="w-12 h-12 rounded-xl bg-violet-50 border border-violet-200 flex items-center justify-center mx-auto">
            <ShieldCheck className="w-6 h-6 text-violet-700" />
          </div>
          <div className="space-y-2">
            <h2 className="text-xl font-bold text-zinc-900">
              لوحة تحكم مايرن الخاصة
            </h2>
            <p className="text-sm text-zinc-600 leading-relaxed">
              هذا القسم محصور بمالك المتجر فقط لاستلام الطلبات، إدارة معرض
              صور الطباعة، وتعديل نصوص وصور ومنتجات الموقع بالكامل.
            </p>
          </div>
          {authError && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
              {authError}
            </div>
          )}
          <div className="space-y-3 pt-2">
            <button
              type="button"
              onClick={handleGoogleLogin}
              className="w-full py-3 px-5 rounded-xl bg-[#111115] text-white text-sm font-semibold hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              تسجيل الدخول بحساب المالك (Google)
            </button>
            <button
              type="button"
              onClick={onBackToStore}
              className="w-full py-2.5 px-5 rounded-xl border border-zinc-200 text-zinc-700 text-xs font-medium hover:bg-zinc-50 transition-colors cursor-pointer"
            >
              العودة إلى المتجر
            </button>
          </div>
        </div>
      </section>
    );
  }

  if (!isAdminUser) {
    return (
      <section className="min-h-[75vh] flex items-center justify-center p-6 bg-[#F8F8FA]">
        <div className="max-w-md w-full bg-white border border-zinc-200 rounded-2xl p-8 text-center space-y-5">
          <h2 className="text-xl font-bold text-zinc-900">
            حساب غير مصرح له بالدخول
          </h2>
          <p className="text-sm text-zinc-600 leading-relaxed">
            أنت مسجل حالياً بالبريد{' '}
            <span className="font-mono-num text-zinc-900">{user.email}</span>.
            لوحة التحكم مخصصة حصراً لحساب مالك متجر مايرن.
          </p>
          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={handleLogout}
              className="w-full py-3 rounded-xl bg-[#111115] text-white text-sm font-semibold hover:bg-zinc-800 cursor-pointer"
            >
              تسجيل الخروج والتبديل لحساب آخر
            </button>
            <button
              type="button"
              onClick={onBackToStore}
              className="w-full py-2.5 rounded-xl border border-zinc-200 text-zinc-700 text-xs font-medium hover:bg-zinc-50 cursor-pointer"
            >
              العودة إلى المتجر
            </button>
          </div>
        </div>
      </section>
    );
  }

  const displayedProducts = siteSettings.catalogInitialized
    ? firestoreProducts
    : firestoreProducts.length > 0
    ? firestoreProducts
    : DEFAULT_PRODUCTS;
  const displayedGallery = siteSettings.galleryInitialized
    ? firestoreGallery
    : firestoreGallery.length > 0
    ? firestoreGallery
    : DEFAULT_PRINT_GALLERY;

  const draftCategories = Array.isArray(siteDraft.categories)
    ? siteDraft.categories
    : STORE_CATEGORY_CIRCLES;

  return (
    <section className="min-h-screen bg-[#F8F8FA] py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        {/* Top Dashboard Bar */}
        <div className="bg-white border border-zinc-200 rounded-2xl p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div>
            <div className="text-xs text-zinc-500">
              لوحة التحكم الخاصة · {user.email}
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-zinc-900 mt-0.5">
              إدارة متجر مايرن بالكامل
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-zinc-100 rounded-xl">
              <button
                type="button"
                onClick={() => setActiveTab('orders')}
                className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === 'orders'
                    ? 'bg-white text-zinc-900 shadow-sm'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                الطلبات الواردة ({orders.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('products')}
                className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === 'products'
                    ? 'bg-white text-zinc-900 shadow-sm'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                المنتجات ({displayedProducts.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('gallery')}
                className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === 'gallery'
                    ? 'bg-white text-zinc-900 shadow-sm'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                الأقسام وصور الطباعة
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('site')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === 'site'
                    ? 'bg-white text-zinc-900 shadow-sm'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                <Settings className="w-3.5 h-3.5" />
                <span>تعديل الموقع</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-zinc-700 border border-zinc-200 rounded-lg hover:bg-zinc-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>خروج</span>
            </button>
          </div>
        </div>

        {/* New Order Arrival Notice */}
        {newOrderNotice && (
          <div className="bg-violet-50 border border-violet-200 rounded-xl px-4 py-3 flex items-center justify-between gap-4">
            <span className="text-sm font-semibold text-violet-900">
              وصل طلب جديد الآن إلى قائمة الطلبات الواردة.
            </span>
            <button
              type="button"
              onClick={() => setNewOrderNotice(false)}
              className="text-xs font-medium text-violet-700 hover:text-violet-900 cursor-pointer"
            >
              إخفاء التنبيه
            </button>
          </div>
        )}

        {/* TAB 1: ORDERS */}
        {activeTab === 'orders' && (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white border border-zinc-200 rounded-xl p-5">
                <div className="text-xs text-zinc-500">إجمالي الطلبات</div>
                <div className="text-2xl font-bold font-mono-num text-zinc-900 mt-1">
                  {metrics.totalOrders}
                </div>
              </div>
              <div className="bg-white border border-zinc-200 rounded-xl p-5">
                <div className="text-xs text-zinc-500">طلبات جديدة بانتظار المراجعة</div>
                <div className="text-2xl font-bold font-mono-num text-amber-600 mt-1">
                  {metrics.pendingCount}
                </div>
              </div>
              <div className="bg-white border border-zinc-200 rounded-xl p-5">
                <div className="text-xs text-zinc-500">قيد الطباعة والتجهيز</div>
                <div className="text-2xl font-bold font-mono-num text-violet-700 mt-1">
                  {metrics.printingCount}
                </div>
              </div>
              <div className="bg-white border border-zinc-200 rounded-xl p-5">
                <div className="text-xs text-zinc-500">إجمالي المبيعات</div>
                <div className="text-2xl font-bold font-mono-num text-emerald-700 mt-1">
                  {formatCurrency(metrics.totalRevenue, siteSettings.currencyLabel)}
                </div>
              </div>
            </div>

            <div className="bg-white border border-zinc-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-1 p-1 bg-zinc-100 rounded-lg">
                {STATUS_TABS.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setStatusFilter(tab.id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      statusFilter === tab.id
                        ? 'bg-white text-zinc-900 shadow-sm'
                        : 'text-zinc-600 hover:text-zinc-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="relative w-full lg:w-72">
                <Search className="w-4 h-4 text-zinc-400 absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="بحث بالاسم، الهاتف، المدينة، أو الكود..."
                  className="w-full pr-9 pl-3 py-2 text-xs border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-600"
                />
              </div>
            </div>

            {loadingOrders ? (
              <div className="bg-white border border-zinc-200 rounded-2xl p-10 text-center text-sm text-zinc-500">
                جاري تحميل الطلبات...
              </div>
            ) : filteredOrders.length === 0 ? (
              <div className="bg-white border border-zinc-200 rounded-2xl p-12 text-center space-y-3">
                <Package className="w-8 h-8 text-zinc-400 mx-auto" />
                <h3 className="text-base font-bold text-zinc-900">
                  لا توجد طلبات مطابقة حالياً
                </h3>
                <p className="text-sm text-zinc-500 max-w-md mx-auto">
                  بمجرد أن يقوم أي زبون باختيار منتج وقياسه وتصميمه وتعبئة
                  معلوماته، سيصل طلبه هنا مباشرة.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-5 bg-white border border-zinc-200 rounded-2xl divide-y divide-zinc-100 overflow-hidden">
                  {filteredOrders.map((order) => {
                    const active = selectedOrder?.id === order.id;
                    const meta = ORDER_STATUS_META[order.status];
                    return (
                      <button
                        key={order.id}
                        type="button"
                        onClick={() => {
                          setSelectedOrderId(order.id);
                          setConfirmDeleteOrderId(null);
                        }}
                        className={`w-full text-right p-4 transition-colors cursor-pointer ${
                          active ? 'bg-violet-50/70' : 'hover:bg-zinc-50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold text-zinc-900 truncate">
                            {order.customerName}
                          </span>
                          <span className="text-xs font-mono-num text-zinc-500 shrink-0">
                            {order.orderCode}
                          </span>
                        </div>
                        <div className="mt-1.5 text-xs text-zinc-500 flex flex-wrap items-center gap-1.5">
                          <span>{order.customerCity}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-num">
                            {order.customerPhone}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{formatDate(order.createdAt)}</span>
                        </div>
                        <div className="mt-2.5 flex items-center justify-between gap-2">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border text-[11px] font-semibold ${
                              meta?.colorClass || 'bg-zinc-100 text-zinc-700'
                            }`}
                          >
                            {meta?.label || order.status}
                          </span>
                          <span className="text-sm font-bold font-mono-num text-zinc-900">
                            {formatCurrency(
                              order.totalPrice,
                              siteSettings.currencyLabel
                            )}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {selectedOrder && (
                  <div className="lg:col-span-7 bg-white border border-zinc-200 rounded-2xl p-6 space-y-6">
                    <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-zinc-200">
                      <div>
                        <div className="text-xs text-zinc-500 font-mono-num">
                          {selectedOrder.orderCode} ·{' '}
                          {formatDate(selectedOrder.createdAt)}
                        </div>
                        <h2 className="text-xl font-bold text-zinc-900 mt-1">
                          {selectedOrder.customerName}
                        </h2>
                      </div>

                      <div className="flex items-center gap-2">
                        {confirmDeleteOrderId === selectedOrder.id ? (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleDeleteOrder(selectedOrder)}
                              className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 cursor-pointer"
                            >
                              تأكيد الحذف
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteOrderId(null)}
                              className="px-3 py-1.5 rounded-lg border border-zinc-200 text-xs text-zinc-700 cursor-pointer"
                            >
                              إلغاء
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmDeleteOrderId(selectedOrder.id)
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 text-xs text-zinc-600 hover:text-rose-600 hover:border-rose-200 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>حذف الطلب</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-[#F8F8FA] border border-zinc-200 rounded-xl p-4">
                      <div className="space-y-2.5">
                        <div>
                          <div className="text-xs text-zinc-500">
                            رقم الهاتف الأساسي
                          </div>
                          <div className="flex items-center gap-2 mt-0.5">
                            <a
                              href={`tel:${selectedOrder.customerPhone}`}
                              dir="ltr"
                              className="text-sm font-bold font-mono-num text-zinc-900 hover:text-violet-700"
                            >
                              {selectedOrder.customerPhone}
                            </a>
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await navigator.clipboard.writeText(
                                    selectedOrder.customerPhone
                                  );
                                  setCopiedPhone(true);
                                  setTimeout(() => setCopiedPhone(false), 1800);
                                } catch {
                                  // Ignore
                                }
                              }}
                              className="p-1 rounded border border-zinc-200 bg-white text-zinc-600 cursor-pointer"
                              title="نسخ الرقم"
                            >
                              {copiedPhone ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                            <a
                              href={`https://wa.me/${selectedOrder.customerPhone.replace(
                                /[^0-9]/g,
                                ''
                              )}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs text-emerald-700 hover:underline"
                            >
                              <Phone className="w-3 h-3" />
                              <span>واتساب</span>
                            </a>
                          </div>
                        </div>

                        {selectedOrder.customerBackupPhone && (
                          <div>
                            <div className="text-xs text-zinc-500">
                              رقم الهاتف الاحتياطي
                            </div>
                            <div className="flex items-center gap-2 mt-0.5">
                              <a
                                href={`tel:${selectedOrder.customerBackupPhone}`}
                                dir="ltr"
                                className="text-sm font-bold font-mono-num text-zinc-900 hover:text-violet-700"
                              >
                                {selectedOrder.customerBackupPhone}
                              </a>
                              <a
                                href={`https://wa.me/${selectedOrder.customerBackupPhone.replace(
                                  /[^0-9]/g,
                                  ''
                                )}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-xs text-emerald-700 hover:underline"
                              >
                                <Phone className="w-3 h-3" />
                                <span>واتساب</span>
                              </a>
                            </div>
                          </div>
                        )}

                        {selectedOrder.customerInstagram && (
                          <div>
                            <div className="text-xs text-zinc-500">
                              إنستغرام الزبون
                            </div>
                            <a
                              href={`https://instagram.com/${selectedOrder.customerInstagram
                                .trim()
                                .replace(/^@+/, '')}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              dir="ltr"
                              className="inline-flex items-center gap-1.5 text-sm font-bold font-latin text-violet-700 hover:underline mt-0.5"
                            >
                              <span>
                                @
                                {selectedOrder.customerInstagram
                                  .trim()
                                  .replace(/^@+/, '')}
                              </span>
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          </div>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <div className="text-xs text-zinc-500">الموقع والعنوان</div>
                        <div className="text-sm font-medium text-zinc-900">
                          {selectedOrder.customerCity} —{' '}
                          {selectedOrder.customerAddress}
                        </div>
                        {selectedOrder.locationCoords && (
                          <a
                            href={`https://maps.google.com/?q=${encodeURIComponent(
                              selectedOrder.locationCoords
                            )}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-medium text-violet-700 hover:underline"
                          >
                            <MapPin className="w-3.5 h-3.5" />
                            <span>فتح الموقع على الخريطة</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>

                      {selectedOrder.notes && (
                        <div className="sm:col-span-2 pt-2 border-t border-zinc-200 text-xs text-zinc-700">
                          <span className="font-semibold">ملاحظات الزبون: </span>
                          {selectedOrder.notes}
                        </div>
                      )}
                    </div>

                    <div className="space-y-2">
                      <div className="text-xs font-semibold text-zinc-500">
                        تحديث حالة الطلب
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {(
                          [
                            'pending',
                            'printing',
                            'shipped',
                            'completed',
                            'cancelled',
                          ] as OrderStatus[]
                        ).map((st) => {
                          const active = selectedOrder.status === st;
                          return (
                            <button
                              key={st}
                              type="button"
                              disabled={updatingStatus}
                              onClick={() =>
                                handleUpdateOrderStatus(selectedOrder, st)
                              }
                              className={`px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                active
                                  ? 'bg-[#111115] text-white border-[#111115]'
                                  : 'bg-white text-zinc-700 border-zinc-200 hover:border-zinc-400'
                              }`}
                            >
                              {ORDER_STATUS_META[st]?.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-4">
                      <div className="text-xs font-semibold text-zinc-500">
                        المنتجات وتفاصيل الطباعة ({selectedOrder.items.length})
                      </div>

                      {selectedOrder.items.map((item, idx) => (
                        <div
                          key={`${item.productId}-${idx}`}
                          className="border border-zinc-200 rounded-xl p-4 flex flex-col sm:flex-row gap-5"
                        >
                          <div className="w-full sm:w-44 h-44 bg-[#ECECF1] border border-zinc-200 rounded-xl p-2 shrink-0 flex items-center justify-center">
                            <TshirtPreview
                              category={
                                item.productId.includes('hoodie')
                                  ? 'hoodie'
                                  : item.productId.includes('tank')
                                  ? 'tank'
                                  : item.productId.includes('compression')
                                  ? 'compression'
                                  : 'oversized'
                              }
                              colorHex={item.colorHex}
                              hasCustomPrint={item.hasCustomPrint}
                              frontShirtUrl={siteSettings.printFrontMockupUrl}
                              backShirtUrl={siteSettings.printBackMockupUrl}
                              printConfig={
                                item.printConfig || {
                                  side: 'front',
                                  text: '',
                                  textColor: '#FFFFFF',
                                  fontStyle: 'athletic',
                                  fontSize: 22,
                                  placement: 'center_chest',
                                  motifId: 'none',
                                  offsetX: 0,
                                  offsetY: 0,
                                }
                              }
                              compact={true}
                            />
                          </div>

                          <div className="flex-1 space-y-2.5">
                            <div className="flex items-start justify-between gap-2">
                              <h4 className="text-base font-bold text-zinc-900">
                                {item.productName}
                              </h4>
                              <span className="text-sm font-bold font-mono-num text-zinc-900">
                                {formatCurrency(
                                  (item.unitPrice + item.printFee) *
                                    item.quantity,
                                  siteSettings.currencyLabel
                                )}
                              </span>
                            </div>

                            <div className="grid grid-cols-3 gap-2 text-xs bg-zinc-50 border border-zinc-200 rounded-lg p-2.5">
                              <div>
                                <span className="text-zinc-500">القياس: </span>
                                <span className="font-bold font-latin text-zinc-900">
                                  {item.size}
                                </span>
                              </div>
                              <div>
                                <span className="text-zinc-500">اللون: </span>
                                <span className="font-semibold text-zinc-900">
                                  {item.colorName}
                                </span>
                              </div>
                              <div>
                                <span className="text-zinc-500">الكمية: </span>
                                <span className="font-bold font-mono-num text-zinc-900">
                                  {item.quantity}
                                </span>
                              </div>
                            </div>

                            {item.hasCustomPrint && item.printConfig ? (
                              <div className="space-y-3 pt-1">
                                {item.printConfig.printNotes && (
                                  <div className="p-2.5 rounded-lg bg-violet-50 border border-violet-200 text-xs text-violet-950">
                                    <span className="font-bold">
                                      مكان وملاحظات الطباعة:{' '}
                                    </span>
                                    <span>{item.printConfig.printNotes}</span>
                                  </div>
                                )}

                                {item.printConfig.customImages &&
                                item.printConfig.customImages.length > 0 ? (
                                  <div className="space-y-2">
                                    <div className="text-xs font-semibold text-zinc-700">
                                      صور الطباعة المرفوعة (
                                      {item.printConfig.customImages.length})
                                    </div>
                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                                      {item.printConfig.customImages.map(
                                        (imgUrl, imgIdx) => (
                                          <div
                                            key={`order-img-${idx}-${imgIdx}`}
                                            className="rounded-lg border border-zinc-200 bg-zinc-50 p-1.5 flex flex-col gap-1.5"
                                          >
                                            <div className="aspect-square rounded bg-white border border-zinc-100 overflow-hidden flex items-center justify-center p-1">
                                              <img
                                                src={imgUrl}
                                                alt={`صورة الطباعة ${imgIdx + 1}`}
                                                className="w-full h-full object-contain"
                                              />
                                            </div>
                                            <button
                                              type="button"
                                              onClick={() =>
                                                downloadDataUrl(
                                                  imgUrl,
                                                  `${selectedOrder.orderCode}-item${
                                                    idx + 1
                                                  }-print${imgIdx + 1}.png`
                                                )
                                              }
                                              className="inline-flex items-center justify-center gap-1 px-2 py-1 rounded bg-violet-600 text-white text-[11px] font-semibold hover:bg-violet-700 transition-colors cursor-pointer"
                                            >
                                              <Download className="w-3 h-3" />
                                              <span>تحميل {imgIdx + 1}</span>
                                            </button>
                                          </div>
                                        )
                                      )}
                                    </div>
                                  </div>
                                ) : (
                                  <>
                                    <div className="text-xs text-zinc-600 space-y-1">
                                      <div>
                                        <span className="font-semibold text-zinc-800">
                                          مكان الطباعة:{' '}
                                        </span>
                                        <span className="font-bold text-zinc-900">
                                          {PLACEMENT_LABELS[
                                            item.printConfig.placement
                                          ] || item.printConfig.placement}
                                        </span>
                                      </div>
                                      {item.printConfig.galleryDesignTitle && (
                                        <div>
                                          <span className="font-semibold text-zinc-800">
                                            تصميم المعرض:{' '}
                                          </span>
                                          <span>
                                            {item.printConfig.galleryDesignTitle}
                                          </span>
                                        </div>
                                      )}
                                      {item.printConfig.text && (
                                        <div>
                                          <span className="font-semibold text-zinc-800">
                                            النص المطبوع:{' '}
                                          </span>
                                          <span className="font-bold text-violet-700">
                                            "{item.printConfig.text}"
                                          </span>{' '}
                                          (لون {item.printConfig.textColor})
                                        </div>
                                      )}
                                    </div>

                                    <button
                                      type="button"
                                      onClick={() =>
                                        exportPrintArtworkPng(
                                          item.printConfig!,
                                          selectedOrder.orderCode,
                                          idx
                                        )
                                      }
                                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-violet-600 text-white text-xs font-semibold hover:bg-violet-700 transition-colors cursor-pointer"
                                    >
                                      <Download className="w-3.5 h-3.5" />
                                      <span>تحميل تصميم الطباعة PNG</span>
                                    </button>
                                  </>
                                )}
                              </div>
                            ) : (
                              <div className="text-xs text-zinc-500">
                                القطعة مطلوبة سادة بدون طباعة.
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {/* TAB 2: PRODUCTS MANAGER */}
        {activeTab === 'products' && (
          <div className="space-y-6">
            <div className="bg-white border border-zinc-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-zinc-900">
                  إدارة وتعديل وحذف منتجات المتجر
                </h2>
                <p className="text-xs text-zinc-500 mt-1">
                  يمكنك تعديل أو إخفاء أو حذف أي منتج (بما فيها المنتجات
                  الافتراضية) أو حذف الكل وإضافة منتجاتك الخاصة.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                {displayedProducts.length > 0 &&
                  (confirmDeleteAllProducts ? (
                    <div className="flex items-center gap-2 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5">
                      <button
                        type="button"
                        onClick={handleDeleteAllProducts}
                        className="px-2.5 py-1 rounded bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 cursor-pointer"
                      >
                        تأكيد حذف جميع المنتجات
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteAllProducts(false)}
                        className="px-2.5 py-1 rounded bg-white border border-zinc-200 text-xs text-zinc-700 cursor-pointer"
                      >
                        إلغاء
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteAllProducts(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 text-xs font-semibold hover:bg-rose-100 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>حذف جميع المنتجات</span>
                    </button>
                  ))}

                <button
                  type="button"
                  disabled={seedingDefaults}
                  onClick={handleSeedDefaultProducts}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-zinc-300 bg-white text-zinc-800 text-xs font-semibold hover:bg-zinc-50 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>
                    {seedingDefaults
                      ? 'جاري الاستعادة...'
                      : 'استعادة المنتجات الافتراضية'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    showProductForm
                      ? setShowProductForm(false)
                      : openNewProductForm()
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-violet-600 text-white text-xs font-semibold hover:bg-violet-700 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>
                    {showProductForm ? 'إغلاق النموذج' : 'إضافة منتج جديد'}
                  </span>
                </button>
              </div>
            </div>

            {showProductForm && (
              <form
                onSubmit={handleSaveProduct}
                className="bg-white border border-zinc-200 rounded-2xl p-6 space-y-4"
              >
                <h3 className="text-base font-bold text-zinc-900">
                  {editingProductId
                    ? 'تعديل بيانات المنتج'
                    : 'إضافة منتج جيم جديد'}
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      اسم المنتج *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={FIELD_LIMITS.productName.max}
                      value={prodName}
                      onChange={(e) => setProdName(e.target.value)}
                      placeholder="تيشيرت مايرن بيسك"
                      className="w-full px-3.5 py-2 text-sm border border-zinc-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      التصنيف *
                    </label>
                    <select
                      value={prodCategory}
                      onChange={(e) =>
                        setProdCategory(e.target.value as ProductCategory)
                      }
                      className="w-full px-3.5 py-2 text-sm border border-zinc-200 rounded-lg bg-white"
                    >
                      <option value="tshirts">تشيرتات</option>
                      <option value="shorts">شورتات</option>
                      <option value="sets">سيتات</option>
                      <option value="printed_tees">تشيرتات مطبوعة</option>
                      <option value="oversized">تيشيرت أوفرسايز</option>
                      <option value="compression">تيشيرت كومبريشن</option>
                      <option value="hoodie">هودي رياضي</option>
                      <option value="tank">تانك توب</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      الصورة الأساسية للمنتج *
                    </label>
                    <div className="flex items-center gap-2">
                      <img
                        src={prodImage}
                        alt="الصورة الأساسية"
                        referrerPolicy="no-referrer"
                        className="w-10 h-10 rounded-lg object-cover border border-zinc-200 shrink-0"
                      />
                      <select
                        value={
                          PRESET_STUDIO_IMAGES.some((i) => i.url === prodImage)
                            ? prodImage
                            : ''
                        }
                        onChange={(e) => {
                          if (e.target.value) setProdImage(e.target.value);
                        }}
                        className="flex-1 min-w-0 px-2.5 py-2 text-xs border border-zinc-200 rounded-lg bg-white"
                      >
                        <option value="">صورة مخصصة مرفوعة</option>
                        {PRESET_STUDIO_IMAGES.map((img) => (
                          <option key={img.url} value={img.url}>
                            {img.label}
                          </option>
                        ))}
                      </select>
                      <label className="px-3 py-2 rounded-lg border border-zinc-200 bg-zinc-50 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 cursor-pointer whitespace-nowrap shrink-0">
                        رفع
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={async (e) => {
                            const f = e.target.files?.[0];
                            if (!f) return;
                            try {
                              const url = await compressImageToDataUrl(
                                f,
                                480,
                                68000
                              );
                              setProdImage(url);
                            } catch {
                              setProdImageError(
                                'حجم الصورة الأساسية كبير جداً، اختر صورة أصغر.'
                              );
                            }
                          }}
                        />
                      </label>
                    </div>
                  </div>
                </div>

                {/* Extra Product Gallery Photos (Model / Different Angles) */}
                <div className="p-4 rounded-xl bg-zinc-50 border border-zinc-200 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold text-zinc-900">
                        صور إضافية لنفس المنتج (ناس يرتدون المنتج / وضعيات
                        مختلفة)
                      </div>
                      <p className="text-[11px] text-zinc-500 mt-0.5">
                        يمكن للزبون التقليب بين هذه الصور والصورة الأساسية
                        ({prodExtraImages.length} / 6)
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {prodExtraImages.length < 6 && (
                        <>
                          <select
                            value=""
                            onChange={(e) => {
                              const val = e.target.value;
                              if (val && prodExtraImages.length < 6) {
                                setProdExtraImages((prev) =>
                                  [...prev, val].slice(0, 6)
                                );
                              }
                            }}
                            className="px-2.5 py-1.5 text-xs border border-zinc-200 rounded-lg bg-white"
                          >
                            <option value="">+ إضافة من صور الاستوديو</option>
                            {PRESET_STUDIO_IMAGES.map((img) => (
                              <option key={`extra-${img.url}`} value={img.url}>
                                {img.label}
                              </option>
                            ))}
                          </select>

                          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-violet-600 text-white text-xs font-semibold hover:bg-violet-700 cursor-pointer whitespace-nowrap">
                            <Upload className="w-3.5 h-3.5" />
                            <span>رفع صور إضافية</span>
                            <input
                              type="file"
                              accept="image/*"
                              multiple
                              className="hidden"
                              onChange={handleUploadExtraProductImages}
                            />
                          </label>
                        </>
                      )}
                    </div>
                  </div>

                  {prodImageError && (
                    <p className="text-xs text-rose-600 font-medium">
                      {prodImageError}
                    </p>
                  )}

                  {prodExtraImages.length > 0 ? (
                    <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2.5">
                      {prodExtraImages.map((extraUrl, idx) => (
                        <div
                          key={`admin-extra-${idx}`}
                          className="rounded-lg border border-zinc-200 bg-white p-1.5 flex flex-col gap-1.5"
                        >
                          <div className="aspect-square rounded bg-zinc-100 overflow-hidden">
                            <img
                              src={extraUrl}
                              alt={`صورة إضافية ${idx + 1}`}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="flex items-center justify-between gap-1">
                            <button
                              type="button"
                              onClick={() => handlePromoteExtraImageToPrimary(idx)}
                              className="text-[10px] font-semibold text-violet-700 hover:underline cursor-pointer"
                            >
                              جعلها أساسية
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setProdExtraImages((prev) =>
                                  prev.filter((_, i) => i !== idx)
                                )
                              }
                              aria-label="حذف الصورة الإضافية"
                              className="p-0.5 text-zinc-400 hover:text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-xs text-zinc-400 py-2">
                      لم تُضف صور إضافية بعد. ارفع صوراً لموديلات يرتدون المنتج
                      أو زوايا أخرى.
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      السعر الأساسي *
                    </label>
                    <input
                      type="number"
                      required
                      min={0}
                      value={prodPrice}
                      onChange={(e) => setProdPrice(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm font-mono-num border border-zinc-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      سعر الطباعة الإضافي
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={prodPrintFee}
                      onChange={(e) => setProdPrintFee(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm font-mono-num border border-zinc-200 rounded-lg"
                    />
                  </div>
                  <div className="flex items-end gap-5 pb-2">
                    <label className="inline-flex items-center gap-2 text-sm text-zinc-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={prodPrintable}
                        onChange={(e) => setProdPrintable(e.target.checked)}
                        className="accent-violet-600 w-4 h-4"
                      />
                      <span>قابل للطباعة</span>
                    </label>
                    <label className="inline-flex items-center gap-2 text-sm text-zinc-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={prodInStock}
                        onChange={(e) => setProdInStock(e.target.checked)}
                        className="accent-violet-600 w-4 h-4"
                      />
                      <span>متوفر</span>
                    </label>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    القياسات المتوفرة
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {ALL_SIZES.map((s) => {
                      const active = prodSizes.includes(s);
                      return (
                        <button
                          key={s}
                          type="button"
                          onClick={() =>
                            setProdSizes((prev) =>
                              prev.includes(s)
                                ? prev.length > 1
                                  ? prev.filter((x) => x !== s)
                                  : prev
                                : [...prev, s]
                            )
                          }
                          className={`px-3 py-1.5 text-xs font-bold font-latin rounded-lg border cursor-pointer ${
                            active
                              ? 'bg-[#111115] text-white border-[#111115]'
                              : 'bg-white text-zinc-700 border-zinc-200'
                          }`}
                        >
                          {s}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    وصف المنتج (اختياري)
                  </label>
                  <textarea
                    rows={2}
                    maxLength={FIELD_LIMITS.productDescription.max}
                    value={prodDesc}
                    onChange={(e) => setProdDesc(e.target.value)}
                    placeholder="وصف الخامة والقصة الرياضية..."
                    className="w-full px-3.5 py-2 text-sm border border-zinc-200 rounded-lg"
                  />
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowProductForm(false);
                      setEditingProductId(null);
                    }}
                    className="px-4 py-2.5 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-700 cursor-pointer"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    disabled={savingProduct}
                    className="px-6 py-2.5 rounded-xl bg-[#111115] text-white text-sm font-semibold hover:bg-zinc-800 cursor-pointer"
                  >
                    {savingProduct ? 'جاري الحفظ...' : 'حفظ المنتج'}
                  </button>
                </div>
              </form>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {displayedProducts.map((prod) => {
                const isStoredInDb = firestoreProducts.some(
                  (fp) => fp.id === prod.id
                );
                return (
                  <div
                    key={prod.id}
                    className="bg-white border border-zinc-200 rounded-2xl overflow-hidden flex flex-col"
                  >
                    <div className="aspect-[4/3] bg-zinc-100 overflow-hidden">
                      <img
                        src={prod.imageUrl}
                        alt={prod.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                      <div>
                        <div className="text-xs text-zinc-500">
                          {CATEGORY_LABELS[prod.category]} ·{' '}
                          {isStoredInDb ? 'محفوظ بالقاعدة' : 'افتراضي'}
                          {prod.extraImages && prod.extraImages.length > 0
                            ? ` · ${prod.extraImages.length + 1} صور`
                            : ''}
                        </div>
                        <h3 className="text-base font-bold text-zinc-900 mt-1">
                          {prod.name}
                        </h3>
                        <div className="text-sm font-bold font-mono-num text-violet-700 mt-1">
                          {formatCurrency(
                            prod.basePrice,
                            siteSettings.currencyLabel
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-3 border-t border-zinc-100">
                        <button
                          type="button"
                          onClick={() => openEditProductForm(prod)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-900 text-white text-xs font-semibold hover:bg-zinc-800 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>تعديل</span>
                        </button>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleToggleProductStock(prod)}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                              prod.inStock
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-zinc-100 text-zinc-600 border-zinc-200'
                            }`}
                          >
                            {prod.inStock ? 'متوفر' : 'نفذ'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteProduct(prod.id)}
                            className="p-1.5 text-zinc-400 hover:text-rose-600 cursor-pointer"
                            title="حذف المنتج"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            {displayedProducts.length === 0 && (
              <div className="bg-white border border-zinc-200 rounded-2xl p-10 text-center space-y-3">
                <p className="text-sm text-zinc-600">
                  تم حذف جميع المنتجات. يمكنك إضافة منتج جديد أو استعادة
                  المنتجات الافتراضية.
                </p>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: CATEGORIES, PRINT MOCKUPS & PRINT GALLERY */}
        {activeTab === 'gallery' && (
          <div className="space-y-6">
            {/* A. Editable Store Categories (Images + Labels + Add/Delete) */}
            <div className="bg-white border border-zinc-200 rounded-2xl p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-zinc-200">
                <div>
                  <h2 className="text-lg font-bold text-zinc-900">
                    إدارة أقسام المتجر وصورها الدائرية ({draftCategories.length})
                  </h2>
                  <p className="text-xs text-zinc-500 mt-1">
                    غيّر صورة أي قسم دائري في المتجر أو عدّل اسمه أو احذفه أو
                    أضف أقساماً جديدة بالكامل.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {draftCategories.length < 10 && (
                    <button
                      type="button"
                      onClick={() =>
                        setSiteDraft((prev) => ({
                          ...prev,
                          categories: [
                            ...(prev.categories || STORE_CATEGORY_CIRCLES),
                            {
                              id: `cat_${Date.now().toString(36)}`,
                              label: 'قسم جديد',
                              subtitle: 'تشكيلة جديدة',
                              imageUrl: PRESET_STUDIO_IMAGES[0].url,
                              matchCategories: ['tshirts'],
                            },
                          ],
                        }))
                      }
                      className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg bg-zinc-900 text-white text-xs font-semibold hover:bg-zinc-800 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>إضافة قسم</span>
                    </button>
                  )}

                  {draftCategories.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setSiteDraft((prev) => ({ ...prev, categories: [] }))
                      }
                      className="px-3 py-2 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 text-xs font-semibold hover:bg-rose-100 cursor-pointer"
                    >
                      حذف كل الأقسام
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      setSiteDraft((prev) => ({
                        ...prev,
                        categories: STORE_CATEGORY_CIRCLES,
                      }))
                    }
                    className="px-3.5 py-2 rounded-lg border border-zinc-200 text-xs font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer"
                  >
                    استعادة الافتراضي
                  </button>

                  <button
                    type="button"
                    disabled={savingSite}
                    onClick={() => void persistSiteSettings(siteDraft)}
                    className="px-5 py-2 rounded-lg bg-violet-600 text-white text-xs font-bold hover:bg-violet-700 cursor-pointer"
                  >
                    {savingSite ? 'جاري الحفظ...' : 'حفظ الأقسام'}
                  </button>
                </div>
              </div>

              {draftCategories.length === 0 ? (
                <div className="p-6 rounded-xl bg-zinc-50 border border-zinc-200 text-center text-xs text-zinc-500">
                  لا توجد أقسام حالياً. اضغط «إضافة قسم» أو «استعادة الافتراضي»
                  ثم «حفظ الأقسام».
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {draftCategories.map((cat, catIdx) => (
                    <div
                      key={`${cat.id}-${catIdx}`}
                      className="p-4 rounded-xl border border-zinc-200 bg-zinc-50 space-y-3"
                    >
                      <div className="flex items-start gap-4">
                        <div className="w-20 h-20 rounded-full overflow-hidden bg-[#14141B] border-2 border-zinc-300 shrink-0 flex items-center justify-center">
                          {cat.imageUrl ? (
                            <img
                              src={cat.imageUrl}
                              alt={cat.label}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <span className="text-[11px] font-bold text-zinc-400 px-1 text-center">
                              بدون صورة
                            </span>
                          )}
                        </div>

                        <div className="flex-1 space-y-2 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <input
                              type="text"
                              maxLength={60}
                              value={cat.label}
                              onChange={(e) => {
                                const val = e.target.value;
                                setSiteDraft((prev) => {
                                  const next = [
                                    ...(prev.categories ||
                                      STORE_CATEGORY_CIRCLES),
                                  ];
                                  next[catIdx] = { ...next[catIdx], label: val };
                                  return { ...prev, categories: next };
                                });
                              }}
                              placeholder="اسم القسم"
                              className="flex-1 px-3 py-1.5 text-sm font-bold border border-zinc-200 rounded-lg bg-white"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setSiteDraft((prev) => {
                                  const next = (
                                    prev.categories || STORE_CATEGORY_CIRCLES
                                  ).filter((_, i) => i !== catIdx);
                                  return { ...prev, categories: next };
                                })
                              }
                              aria-label="حذف القسم"
                              className="p-1.5 rounded-lg border border-zinc-200 bg-white text-zinc-500 hover:text-rose-600 hover:border-rose-200 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>

                          <input
                            type="text"
                            maxLength={100}
                            value={cat.subtitle}
                            onChange={(e) => {
                              const val = e.target.value;
                              setSiteDraft((prev) => {
                                const next = [
                                  ...(prev.categories ||
                                    STORE_CATEGORY_CIRCLES),
                                ];
                                next[catIdx] = {
                                  ...next[catIdx],
                                  subtitle: val,
                                };
                                return { ...prev, categories: next };
                              });
                            }}
                            placeholder="وصف القسم القصير"
                            className="w-full px-3 py-1.5 text-xs border border-zinc-200 rounded-lg bg-white"
                          />

                          <div className="flex flex-wrap items-center gap-2">
                            <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-zinc-300 text-xs font-semibold text-zinc-800 hover:bg-zinc-100 cursor-pointer">
                              <Upload className="w-3.5 h-3.5" />
                              <span>رفع صورة</span>
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) =>
                                  void handleCategoryImageUpload(catIdx, e)
                                }
                              />
                            </label>

                            <select
                              value={
                                PRESET_STUDIO_IMAGES.some(
                                  (i) => i.url === cat.imageUrl
                                )
                                  ? cat.imageUrl
                                  : ''
                              }
                              onChange={(e) => {
                                if (!e.target.value) return;
                                const url = e.target.value;
                                setSiteDraft((prev) => {
                                  const next = [
                                    ...(prev.categories ||
                                      STORE_CATEGORY_CIRCLES),
                                  ];
                                  next[catIdx] = {
                                    ...next[catIdx],
                                    imageUrl: url,
                                  };
                                  return { ...prev, categories: next };
                                });
                              }}
                              className="px-2 py-1.5 text-xs border border-zinc-200 rounded-lg bg-white max-w-[160px]"
                            >
                              <option value="">صورة من الاستوديو</option>
                              {PRESET_STUDIO_IMAGES.map((img) => (
                                <option key={img.url} value={img.url}>
                                  {img.label}
                                </option>
                              ))}
                            </select>

                            {cat.imageUrl && (
                              <button
                                type="button"
                                onClick={() =>
                                  setSiteDraft((prev) => {
                                    const next = [
                                      ...(prev.categories ||
                                        STORE_CATEGORY_CIRCLES),
                                    ];
                                    next[catIdx] = {
                                      ...next[catIdx],
                                      imageUrl: '',
                                    };
                                    return { ...prev, categories: next };
                                  })
                                }
                                className="px-2 py-1.5 rounded-lg text-xs text-rose-600 hover:bg-rose-50 cursor-pointer"
                              >
                                إزالة الصورة
                              </button>
                            )}
                          </div>

                          <div className="pt-1 flex flex-wrap items-center gap-1.5">
                            <span className="text-[11px] text-zinc-500">
                              يعرض تصنيفات:
                            </span>
                            {(
                              [
                                'tshirts',
                                'oversized',
                                'compression',
                                'hoodie',
                                'tank',
                                'shorts',
                                'sets',
                                'printed_tees',
                              ] as ProductCategory[]
                            ).map((catKey) => {
                              const checked =
                                cat.matchCategories.includes(catKey);
                              return (
                                <button
                                  key={`${cat.id}-${catKey}`}
                                  type="button"
                                  onClick={() =>
                                    setSiteDraft((prev) => {
                                      const next = [
                                        ...(prev.categories ||
                                          STORE_CATEGORY_CIRCLES),
                                      ];
                                      const curMatches =
                                        next[catIdx].matchCategories || [];
                                      const updatedMatches = checked
                                        ? curMatches.length > 1
                                          ? curMatches.filter(
                                              (m) => m !== catKey
                                            )
                                          : curMatches
                                        : [...curMatches, catKey];
                                      next[catIdx] = {
                                        ...next[catIdx],
                                        matchCategories: updatedMatches,
                                      };
                                      return { ...prev, categories: next };
                                    })
                                  }
                                  className={`px-2 py-0.5 rounded text-[11px] border cursor-pointer ${
                                    checked
                                      ? 'bg-violet-600 text-white border-violet-600'
                                      : 'bg-white text-zinc-600 border-zinc-200'
                                  }`}
                                >
                                  {CATEGORY_LABELS[catKey]}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* B. Editable Customer Print Shirt Mockups (Front & Back) */}
            <div className="bg-white border border-zinc-200 rounded-2xl p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-zinc-200">
                <div>
                  <h2 className="text-lg font-bold text-zinc-900">
                    صور قوالب الطباعة التي تظهر للزبون (الأمام والظهر)
                  </h2>
                  <p className="text-xs text-zinc-500 mt-1">
                    عندما يختار الزبون الطباعة على التشيرت، ستظهر له هذه الصور
                    للأمام والأكتاف أو الظهر مع تغيير اللون تلقائياً للأبيض
                    والأسود.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setSiteDraft((prev) => ({
                        ...prev,
                        printFrontMockupUrl: BLACK_COMPRESSION_SHIRT_URL,
                        printBackMockupUrl: BLACK_COMPRESSION_BACK_URL,
                      }))
                    }
                    className="px-3.5 py-2 rounded-lg border border-zinc-200 text-xs font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer"
                  >
                    استعادة الصور الأصلية
                  </button>
                  <button
                    type="button"
                    disabled={savingSite}
                    onClick={() => void persistSiteSettings(siteDraft)}
                    className="px-5 py-2 rounded-lg bg-violet-600 text-white text-xs font-bold hover:bg-violet-700 cursor-pointer"
                  >
                    {savingSite ? 'جاري الحفظ...' : 'حفظ صور الطباعة'}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="p-4 rounded-xl border border-zinc-200 bg-zinc-50 flex items-center gap-4">
                  <div className="w-24 h-28 rounded-xl bg-[#111115] border border-zinc-200 p-1.5 flex items-center justify-center shrink-0 overflow-hidden">
                    <img
                      src={
                        siteDraft.printFrontMockupUrl ||
                        BLACK_COMPRESSION_SHIRT_URL
                      }
                      alt="قالب الطباعة الأمامي"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <div className="space-y-2 flex-1">
                    <div className="text-sm font-bold text-zinc-900">
                      صورة الأمام والأكتاف عند الطباعة
                    </div>
                    <p className="text-xs text-zinc-500">
                      تظهر عند اختيار الطباعة على الصدر أو الأكتاف.
                    </p>
                    <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-zinc-300 text-xs font-semibold text-zinc-800 hover:bg-zinc-100 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>تغيير صورة الأمام</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) =>
                          void handleSiteImageUpload('printFrontMockupUrl', e)
                        }
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>

                <div className="p-4 rounded-xl border border-zinc-200 bg-zinc-50 flex items-center gap-4">
                  <div className="w-24 h-28 rounded-xl bg-[#111115] border border-zinc-200 p-1.5 flex items-center justify-center shrink-0 overflow-hidden">
                    <img
                      src={
                        siteDraft.printBackMockupUrl ||
                        BLACK_COMPRESSION_BACK_URL
                      }
                      alt="قالب الطباعة الخلفي"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <div className="space-y-2 flex-1">
                    <div className="text-sm font-bold text-zinc-900">
                      صورة الظهر عند الطباعة
                    </div>
                    <p className="text-xs text-zinc-500">
                      تظهر للزبون عند اختيار الطباعة على الظهر.
                    </p>
                    <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-zinc-300 text-xs font-semibold text-zinc-800 hover:bg-zinc-100 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>تغيير صورة الظهر</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) =>
                          void handleSiteImageUpload('printBackMockupUrl', e)
                        }
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>
              </div>

              {siteError && (
                <p className="text-xs text-rose-600">{siteError}</p>
              )}
              {siteSavedToast && (
                <p className="text-xs font-semibold text-emerald-700">
                  تم حفظ التعديلات وتحديث المتجر بنجاح!
                </p>
              )}
            </div>

            {/* C. Print Gallery Manager */}
            <div className="bg-white border border-zinc-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-zinc-900">
                  معرض التصاميم والملصقات الجاهزة ({displayedGallery.length})
                </h2>
                <p className="text-xs text-zinc-500 mt-1">
                  يمكنك تعديل حالة أو حذف أي تصميم أو حذف الكل أو استعادة
                  الافتراضي.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {displayedGallery.length > 0 &&
                  (confirmDeleteAllGallery ? (
                    <div className="flex items-center gap-2 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5">
                      <button
                        type="button"
                        onClick={handleDeleteAllGalleryDesigns}
                        className="px-2.5 py-1 rounded bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 cursor-pointer"
                      >
                        تأكيد حذف كل التصاميم
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteAllGallery(false)}
                        className="px-2.5 py-1 rounded bg-white border border-zinc-200 text-xs text-zinc-700 cursor-pointer"
                      >
                        إلغاء
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteAllGallery(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 text-xs font-semibold hover:bg-rose-100 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>حذف كل التصاميم</span>
                    </button>
                  ))}

                <button
                  type="button"
                  disabled={seedingGallery}
                  onClick={handleSeedDefaultGallery}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-zinc-300 bg-white text-zinc-800 text-xs font-semibold hover:bg-zinc-50 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>
                    {seedingGallery
                      ? 'جاري الاستعادة...'
                      : 'استعادة التصاميم الافتراضية'}
                  </span>
                </button>
              </div>
            </div>

            {/* Add New Gallery Design Form */}
            <form
              onSubmit={handleAddGalleryDesign}
              className="bg-white border border-zinc-200 rounded-2xl p-6 space-y-4"
            >
              <h3 className="text-base font-bold text-zinc-900">
                إضافة تصميم جديد إلى المعرض
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    اسم التصميم *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.galleryTitle.max}
                    value={designTitle}
                    onChange={(e) => setDesignTitle(e.target.value)}
                    placeholder="مثال: شعار التحدي الذهبي"
                    className="w-full px-3.5 py-2.5 text-sm border border-zinc-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    تصنيف التصميم
                  </label>
                  <input
                    type="text"
                    maxLength={50}
                    value={designCategory}
                    onChange={(e) => setDesignCategory(e.target.value)}
                    placeholder="شعارات مايرن / رموز الجيم"
                    className="w-full px-3.5 py-2.5 text-sm border border-zinc-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    رفع صورة التصميم (PNG / JPG / WebP) *
                  </label>
                  <label className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-dashed border-violet-400 bg-violet-50 text-violet-800 text-xs font-semibold hover:bg-violet-100 cursor-pointer">
                    <Upload className="w-4 h-4" />
                    <span>
                      {designImageUrl
                        ? 'تم اختيار الصورة — تغيير'
                        : 'اختر صورة من جهازك'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleUploadGalleryImage}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              {designImageUrl && (
                <div className="flex items-center gap-4 p-3 rounded-xl bg-zinc-50 border border-zinc-200">
                  <img
                    src={designImageUrl}
                    alt="معاينة التصميم"
                    className="w-16 h-16 object-contain rounded-lg bg-zinc-900 p-1"
                  />
                  <div className="text-xs text-zinc-600">
                    جاهز للإضافة إلى معرض الطباعة للزبائن.
                  </div>
                </div>
              )}

              {galleryError && (
                <p className="text-xs text-rose-600">{galleryError}</p>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingDesign}
                  className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-xl bg-violet-600 text-white text-sm font-semibold hover:bg-violet-700 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>
                    {savingDesign ? 'جاري الإضافة...' : 'إضافة للمعرض'}
                  </span>
                </button>
              </div>
            </form>

            {/* Existing Gallery Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
              {displayedGallery.map((design) => {
                const isDb = firestoreGallery.some((d) => d.id === design.id);
                return (
                  <div
                    key={design.id}
                    className="bg-white border border-zinc-200 rounded-2xl p-4 flex flex-col justify-between space-y-3"
                  >
                    <div className="aspect-square rounded-xl bg-[#141418] flex items-center justify-center p-4 overflow-hidden">
                      <img
                        src={design.imageUrl}
                        alt={design.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <div>
                      <div className="text-[11px] text-zinc-500">
                        {design.categoryLabel} · {isDb ? 'محفوظ' : 'افتراضي'}
                      </div>
                      <h4 className="text-sm font-bold text-zinc-900 mt-0.5">
                        {design.title}
                      </h4>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-zinc-100">
                      <button
                        type="button"
                        onClick={() => handleToggleGalleryDesign(design)}
                        className={`px-2.5 py-1 rounded-md text-xs font-semibold border cursor-pointer ${
                          design.active
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-zinc-100 text-zinc-600 border-zinc-200'
                        }`}
                      >
                        {design.active ? 'مفعّل' : 'مخفي'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteGalleryDesign(design.id)}
                        className="p-1 text-zinc-400 hover:text-rose-600 cursor-pointer"
                        title="حذف التصميم"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 4: FULL SITE SETTINGS EDITOR (EDIT OR REMOVE EVERYTHING) */}
        {activeTab === 'site' && (
          <form
            onSubmit={handleSaveSiteSettings}
            className="bg-white border border-zinc-200 rounded-2xl p-6 space-y-7"
          >
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-zinc-200">
              <div>
                <h2 className="text-lg font-bold text-zinc-900">
                  تعديل أو إزالة كل شيء بالموقع بالكامل
                </h2>
                <p className="text-xs text-zinc-500 mt-1">
                  يمكنك إخفاء أو إزالة أي قسم أو صورة أو نص أو زر أو تعديله
                  بالكامل، والتغييرات تظهر فوراً للزوار.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('gallery')}
                  className="px-3.5 py-2 rounded-lg border border-violet-200 bg-violet-50 text-xs font-semibold text-violet-700 hover:bg-violet-100 cursor-pointer"
                >
                  تعديل صور الأقسام الدائرية
                </button>
                <button
                  type="button"
                  onClick={() => setSiteDraft(DEFAULT_SITE_SETTINGS)}
                  className="px-3.5 py-2 rounded-lg border border-zinc-200 text-xs font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer"
                >
                  استعادة الإعدادات الافتراضية
                </button>
              </div>
            </div>

            {/* 1. Section Visibility & Top Nav Controls */}
            <div className="space-y-4">
              <h3 className="text-sm font-bold text-zinc-900">
                1. إظهار أو إزالة أقسام وعناصر الموقع وأسماء التنقل العلوي
              </h3>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {(
                  [
                    { key: 'home', label: 'قسم الرئيسية (Hero)' },
                    { key: 'categories', label: 'قسم الأقسام الدائرية' },
                    { key: 'catalog', label: 'قسم المنتجات' },
                    { key: 'studio', label: 'قسم الطباعة والقياس' },
                    { key: 'tracking', label: 'قسم تتبع الطلب' },
                  ] as const
                ).map((sec) => {
                  const enabled = siteDraft.visibleSections?.[sec.key] !== false;
                  return (
                    <label
                      key={sec.key}
                      className={`p-3 rounded-xl border flex items-center justify-between gap-2 text-xs font-semibold cursor-pointer ${
                        enabled
                          ? 'bg-violet-50 border-violet-200 text-violet-900'
                          : 'bg-zinc-50 border-zinc-200 text-zinc-500'
                      }`}
                    >
                      <span>{sec.label}</span>
                      <input
                        type="checkbox"
                        checked={enabled}
                        onChange={(e) =>
                          setSiteDraft((prev) => ({
                            ...prev,
                            visibleSections: {
                              home: prev.visibleSections?.home !== false,
                              categories:
                                prev.visibleSections?.categories !== false,
                              catalog: prev.visibleSections?.catalog !== false,
                              studio: prev.visibleSections?.studio !== false,
                              tracking:
                                prev.visibleSections?.tracking !== false,
                              [sec.key]: e.target.checked,
                            },
                          }))
                        }
                        className="accent-violet-600 w-4 h-4"
                      />
                    </label>
                  );
                })}

                <label className="p-3 rounded-xl border bg-zinc-50 border-zinc-200 flex items-center justify-between gap-2 text-xs font-semibold text-zinc-800 cursor-pointer">
                  <span>إظهار الشعار (Logo)</span>
                  <input
                    type="checkbox"
                    checked={siteDraft.showLogo !== false}
                    onChange={(e) =>
                      setSiteDraft({ ...siteDraft, showLogo: e.target.checked })
                    }
                    className="accent-violet-600 w-4 h-4"
                  />
                </label>

                <label className="p-3 rounded-xl border bg-zinc-50 border-zinc-200 flex items-center justify-between gap-2 text-xs font-semibold text-zinc-800 cursor-pointer">
                  <span>صورة الواجهة (Hero)</span>
                  <input
                    type="checkbox"
                    checked={siteDraft.showHeroImage !== false}
                    onChange={(e) =>
                      setSiteDraft({
                        ...siteDraft,
                        showHeroImage: e.target.checked,
                      })
                    }
                    className="accent-violet-600 w-4 h-4"
                  />
                </label>

                <label className="p-3 rounded-xl border bg-zinc-50 border-zinc-200 flex items-center justify-between gap-2 text-xs font-semibold text-zinc-800 cursor-pointer">
                  <span>شريط التذييل (Footer)</span>
                  <input
                    type="checkbox"
                    checked={siteDraft.showFooter !== false}
                    onChange={(e) =>
                      setSiteDraft({
                        ...siteDraft,
                        showFooter: e.target.checked,
                      })
                    }
                    className="accent-violet-600 w-4 h-4"
                  />
                </label>

                <label className="p-3 rounded-xl border bg-zinc-50 border-zinc-200 flex items-center justify-between gap-2 text-xs font-semibold text-zinc-800 cursor-pointer">
                  <span>إنستغرام والباركود</span>
                  <input
                    type="checkbox"
                    checked={siteDraft.showInstagramSection !== false}
                    onChange={(e) =>
                      setSiteDraft({
                        ...siteDraft,
                        showInstagramSection: e.target.checked,
                      })
                    }
                    className="accent-violet-600 w-4 h-4"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3 pt-2">
                {(
                  [
                    { key: 'home', title: 'تبويب الرئيسية' },
                    { key: 'categories', title: 'تبويب الأقسام' },
                    { key: 'catalog', title: 'تبويب المنتجات' },
                    { key: 'studio', title: 'تبويب الطباعة' },
                    { key: 'tracking', title: 'تبويب التتبع' },
                  ] as const
                ).map((nav) => (
                  <div key={`nav-label-${nav.key}`}>
                    <label className="block text-[11px] font-medium text-zinc-600 mb-1">
                      {nav.title}
                    </label>
                    <input
                      type="text"
                      maxLength={40}
                      value={
                        siteDraft.navLabels?.[nav.key] ??
                        DEFAULT_SITE_SETTINGS.navLabels![nav.key]
                      }
                      onChange={(e) =>
                        setSiteDraft((prev) => ({
                          ...prev,
                          navLabels: {
                            home:
                              prev.navLabels?.home ??
                              DEFAULT_SITE_SETTINGS.navLabels!.home,
                            categories:
                              prev.navLabels?.categories ??
                              DEFAULT_SITE_SETTINGS.navLabels!.categories,
                            catalog:
                              prev.navLabels?.catalog ??
                              DEFAULT_SITE_SETTINGS.navLabels!.catalog,
                            studio:
                              prev.navLabels?.studio ??
                              DEFAULT_SITE_SETTINGS.navLabels!.studio,
                            tracking:
                              prev.navLabels?.tracking ??
                              DEFAULT_SITE_SETTINGS.navLabels!.tracking,
                            [nav.key]: e.target.value,
                          },
                        }))
                      }
                      className="w-full px-3 py-1.5 text-xs border border-zinc-200 rounded-lg"
                    />
                  </div>
                ))}

                  <div>
                    <label className="block text-[11px] font-medium text-zinc-600 mb-1">
                      زر سلة الطلبات العلوي
                    </label>
                    <input
                      type="text"
                      maxLength={40}
                      value={siteDraft.cartButtonLabel ?? 'سلة الطلبات'}
                    onChange={(e) =>
                      setSiteDraft({
                        ...siteDraft,
                        cartButtonLabel: e.target.value,
                      })
                    }
                    className="w-full px-3 py-1.5 text-xs border border-zinc-200 rounded-lg"
                  />
                </div>
              </div>
            </div>

            {/* 2. Identity & All Images */}
            <div className="space-y-4 pt-4 border-t border-zinc-200">
              <h3 className="text-sm font-bold text-zinc-900">
                2. الهوية والشعار وجميع صور الموقع (تغيير أو إزالة)
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    اسم المتجر
                  </label>
                  <input
                    type="text"
                    value={siteDraft.storeName}
                    onChange={(e) =>
                      setSiteDraft({ ...siteDraft, storeName: e.target.value })
                    }
                    className="w-full px-3.5 py-2 text-sm border border-zinc-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    وصف الشعار القصير
                  </label>
                  <input
                    type="text"
                    value={siteDraft.storeSubtitle}
                    onChange={(e) =>
                      setSiteDraft({
                        ...siteDraft,
                        storeSubtitle: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2 text-sm border border-zinc-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    العملة المعروضة
                  </label>
                  <input
                    type="text"
                    value={siteDraft.currencyLabel}
                    onChange={(e) =>
                      setSiteDraft({
                        ...siteDraft,
                        currencyLabel: e.target.value,
                      })
                    }
                    placeholder="د.ع أو ر.س أو $"
                    className="w-full px-3.5 py-2 text-sm border border-zinc-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    رقم واتساب المتجر (اختياري)
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={siteDraft.whatsappNumber || ''}
                    onChange={(e) =>
                      setSiteDraft({
                        ...siteDraft,
                        whatsappNumber: e.target.value,
                      })
                    }
                    placeholder="07700000000"
                    className="w-full px-3.5 py-2 text-sm text-right font-mono-num border border-zinc-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
                <div className="flex items-center gap-4 p-3 rounded-xl border border-zinc-200 bg-zinc-50">
                  {siteDraft.logoUrl ? (
                    <img
                      src={siteDraft.logoUrl}
                      alt="شعار المتجر"
                      className="w-14 h-14 object-contain rounded-lg bg-white border border-zinc-200 p-1"
                    />
                  ) : (
                    <div className="w-14 h-14 rounded-lg bg-zinc-200 flex items-center justify-center text-[10px] text-zinc-500">
                      مزال
                    </div>
                  )}
                  <div className="space-y-1.5 flex-1">
                    <div className="text-xs font-semibold text-zinc-800">
                      شعار المتجر (Header Logo)
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-zinc-300 text-xs font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer">
                        <ImageIcon className="w-3.5 h-3.5" />
                        <span>تغيير الشعار</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => handleSiteImageUpload('logoUrl', e)}
                          className="hidden"
                        />
                      </label>
                      {siteDraft.logoUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            setSiteDraft({
                              ...siteDraft,
                              logoUrl: '',
                              showLogo: false,
                            })
                          }
                          className="px-2.5 py-1.5 rounded-lg text-xs text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          إزالة
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-4 p-3 rounded-xl border border-zinc-200 bg-zinc-50">
                  {siteDraft.heroImageUrl ? (
                    <img
                      src={siteDraft.heroImageUrl}
                      alt="صورة الواجهة"
                      className="w-20 h-14 object-cover rounded-lg border border-zinc-200"
                    />
                  ) : (
                    <div className="w-20 h-14 rounded-lg bg-zinc-200 flex items-center justify-center text-[10px] text-zinc-500">
                      مزالة
                    </div>
                  )}
                  <div className="space-y-1.5 flex-1">
                    <div className="text-xs font-semibold text-zinc-800">
                      صورة الواجهة الرئيسية (Hero)
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-zinc-300 text-xs font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer">
                        <ImageIcon className="w-3.5 h-3.5" />
                        <span>رفع صورة جديدة</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) =>
                            handleSiteImageUpload('heroImageUrl', e)
                          }
                          className="hidden"
                        />
                      </label>
                      {siteDraft.heroImageUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            setSiteDraft({
                              ...siteDraft,
                              heroImageUrl: '',
                              showHeroImage: false,
                            })
                          }
                          className="px-2.5 py-1.5 rounded-lg text-xs text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          إزالة
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
                <div className="flex items-center gap-4 p-3 rounded-xl border border-zinc-200 bg-zinc-50">
                  <img
                    src={
                      siteDraft.printFrontMockupUrl ||
                      BLACK_COMPRESSION_SHIRT_URL
                    }
                    alt="صورة الطباعة للأمام"
                    className="w-14 h-16 object-contain rounded-lg bg-[#111115] border border-zinc-200 p-1"
                  />
                  <div className="space-y-1.5">
                    <div className="text-xs font-semibold text-zinc-800">
                      صورة التشيرت للطباعة (الأمام)
                    </div>
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-zinc-300 text-xs font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer">
                      <ImageIcon className="w-3.5 h-3.5" />
                      <span>تغيير صورة الأمام</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) =>
                          handleSiteImageUpload('printFrontMockupUrl', e)
                        }
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>

                <div className="flex items-center gap-4 p-3 rounded-xl border border-zinc-200 bg-zinc-50">
                  <img
                    src={
                      siteDraft.printBackMockupUrl ||
                      BLACK_COMPRESSION_BACK_URL
                    }
                    alt="صورة الطباعة للظهر"
                    className="w-14 h-16 object-contain rounded-lg bg-[#111115] border border-zinc-200 p-1"
                  />
                  <div className="space-y-1.5">
                    <div className="text-xs font-semibold text-zinc-800">
                      صورة التشيرت للطباعة (الظهر)
                    </div>
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-zinc-300 text-xs font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer">
                      <ImageIcon className="w-3.5 h-3.5" />
                      <span>تغيير صورة الظهر</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) =>
                          handleSiteImageUpload('printBackMockupUrl', e)
                        }
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>
              </div>

              {/* Store Instagram Username & Barcode Image */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center p-4 rounded-xl border border-violet-200 bg-violet-50/40">
                <div>
                  <label className="block text-xs font-semibold text-zinc-800 mb-1">
                    يوزر المتجر على إنستغرام (يظهر نهاية الواجهة الرئيسية والتذييل)
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    maxLength={60}
                    value={siteDraft.instagramUsername ?? ''}
                    onChange={(e) =>
                      setSiteDraft({
                        ...siteDraft,
                        instagramUsername: e.target.value,
                      })
                    }
                    placeholder="@myrn.store"
                    className="w-full px-3.5 py-2 text-sm text-right font-latin bg-white border border-zinc-200 rounded-lg"
                  />
                </div>

                <div className="flex items-center gap-4">
                  {siteDraft.instagramQrUrl ? (
                    <img
                      src={siteDraft.instagramQrUrl}
                      alt="باركود إنستغرام المتجر"
                      className="w-16 h-16 object-contain rounded-lg bg-white border border-zinc-200 p-1 shrink-0"
                    />
                  ) : (
                    <div className="w-16 h-16 rounded-lg bg-zinc-200 flex items-center justify-center text-[10px] text-zinc-600 text-center px-1 shrink-0">
                      بدون باركود
                    </div>
                  )}
                  <div className="space-y-1.5 flex-1">
                    <div className="text-xs font-semibold text-zinc-800">
                      صورة باركود الإنستغرام (QR Code)
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-zinc-300 text-xs font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer">
                        <ImageIcon className="w-3.5 h-3.5" />
                        <span>
                          {siteDraft.instagramQrUrl
                            ? 'تغيير صورة الباركود'
                            : 'رفع صورة الباركود'}
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) =>
                            void handleSiteImageUpload('instagramQrUrl', e)
                          }
                          className="hidden"
                        />
                      </label>
                      {siteDraft.instagramQrUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            setSiteDraft({
                              ...siteDraft,
                              instagramQrUrl: '',
                            })
                          }
                          className="px-2.5 py-1.5 rounded-lg text-xs text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          إزالة
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* 3. Hero Texts (All clearable) */}
            <div className="space-y-4 pt-4 border-t border-zinc-200">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-zinc-900">
                  3. نصوص الواجهة الرئيسية (اترك أي حقل فارغاً لإزالته)
                </h3>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    السطر التعريفي العلوي
                  </label>
                  <input
                    type="text"
                    value={siteDraft.heroKicker}
                    onChange={(e) =>
                      setSiteDraft({ ...siteDraft, heroKicker: e.target.value })
                    }
                    className="w-full px-3.5 py-2 text-sm border border-zinc-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    شريط المزايا أسفل الأزرار
                  </label>
                  <input
                    type="text"
                    value={siteDraft.heroHighlights}
                    onChange={(e) =>
                      setSiteDraft({
                        ...siteDraft,
                        heroHighlights: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2 text-sm border border-zinc-200 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">
                  العنوان الرئيسي الكبير
                </label>
                <input
                  type="text"
                  value={siteDraft.heroTitle}
                  onChange={(e) =>
                    setSiteDraft({ ...siteDraft, heroTitle: e.target.value })
                  }
                  className="w-full px-3.5 py-2 text-sm border border-zinc-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">
                  النص التوضيحي تحت العنوان
                </label>
                <textarea
                  rows={2}
                  value={siteDraft.heroSubtitle}
                  onChange={(e) =>
                    setSiteDraft({ ...siteDraft, heroSubtitle: e.target.value })
                  }
                  className="w-full px-3.5 py-2 text-sm border border-zinc-200 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    نص زر الطباعة في الرئيسية
                  </label>
                  <input
                    type="text"
                    value={siteDraft.heroPrimaryCta}
                    onChange={(e) =>
                      setSiteDraft({
                        ...siteDraft,
                        heroPrimaryCta: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2 text-sm border border-zinc-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    نص زر تصفح الأقسام في الرئيسية
                  </label>
                  <input
                    type="text"
                    value={siteDraft.heroSecondaryCta}
                    onChange={(e) =>
                      setSiteDraft({
                        ...siteDraft,
                        heroSecondaryCta: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2 text-sm border border-zinc-200 rounded-lg"
                  />
                </div>
              </div>
            </div>

            {/* 4. All Section Headings, Tracking & Footer */}
            <div className="space-y-4 pt-4 border-t border-zinc-200">
              <h3 className="text-sm font-bold text-zinc-900">
                4. عناوين الأقسام والمنتجات والطباعة وتتبع الطلب والتذييل
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    عنوان صفحة الأقسام الدائرية
                  </label>
                  <input
                    type="text"
                    value={siteDraft.categoriesTitle ?? ''}
                    onChange={(e) =>
                      setSiteDraft({
                        ...siteDraft,
                        categoriesTitle: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2 text-sm border border-zinc-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    العنوان الصغير فوق الأقسام
                  </label>
                  <input
                    type="text"
                    value={siteDraft.categoriesKicker ?? ''}
                    onChange={(e) =>
                      setSiteDraft({
                        ...siteDraft,
                        categoriesKicker: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2 text-sm border border-zinc-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    عنوان صفحة المنتجات
                  </label>
                  <input
                    type="text"
                    value={siteDraft.catalogTitle}
                    onChange={(e) =>
                      setSiteDraft({
                        ...siteDraft,
                        catalogTitle: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2 text-sm border border-zinc-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    السطر الصغير فوق المنتجات
                  </label>
                  <input
                    type="text"
                    value={siteDraft.catalogKicker ?? ''}
                    onChange={(e) =>
                      setSiteDraft({
                        ...siteDraft,
                        catalogKicker: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2 text-sm border border-zinc-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    نص زر بطاقة المنتج
                  </label>
                  <input
                    type="text"
                    value={siteDraft.productCardCtaLabel ?? ''}
                    onChange={(e) =>
                      setSiteDraft({
                        ...siteDraft,
                        productCardCtaLabel: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2 text-sm border border-zinc-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    عنوان استوديو الطباعة
                  </label>
                  <input
                    type="text"
                    value={siteDraft.studioTitle}
                    onChange={(e) =>
                      setSiteDraft({
                        ...siteDraft,
                        studioTitle: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2 text-sm border border-zinc-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    وصف استوديو الطباعة
                  </label>
                  <input
                    type="text"
                    value={siteDraft.studioDescription}
                    onChange={(e) =>
                      setSiteDraft({
                        ...siteDraft,
                        studioDescription: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2 text-sm border border-zinc-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    عنوان صفحة تتبع الطلب
                  </label>
                  <input
                    type="text"
                    value={siteDraft.trackingTitle ?? ''}
                    onChange={(e) =>
                      setSiteDraft({
                        ...siteDraft,
                        trackingTitle: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2 text-sm border border-zinc-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    وصف صفحة تتبع الطلب
                  </label>
                  <input
                    type="text"
                    value={siteDraft.trackingSubtitle ?? ''}
                    onChange={(e) =>
                      setSiteDraft({
                        ...siteDraft,
                        trackingSubtitle: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2 text-sm border border-zinc-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    نص زر تتبع الطلب
                  </label>
                  <input
                    type="text"
                    value={siteDraft.trackingButtonLabel ?? ''}
                    onChange={(e) =>
                      setSiteDraft({
                        ...siteDraft,
                        trackingButtonLabel: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2 text-sm border border-zinc-200 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">
                  نص التذييل (Footer)
                </label>
                <input
                  type="text"
                  value={siteDraft.footerText}
                  onChange={(e) =>
                    setSiteDraft({ ...siteDraft, footerText: e.target.value })
                  }
                  className="w-full px-3.5 py-2 text-sm border border-zinc-200 rounded-lg"
                />
              </div>
            </div>

            {siteError && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
                {siteError}
              </div>
            )}

            <div className="flex items-center justify-between gap-4 pt-4 border-t border-zinc-200">
              {siteSavedToast ? (
                <span className="text-xs font-semibold text-emerald-700">
                  تم حفظ التعديلات وتحديث الموقع بنجاح!
                </span>
              ) : (
                <span className="text-xs text-zinc-500">
                  التغييرات تنعكس فوراً في المتجر.
                </span>
              )}

              <button
                type="submit"
                disabled={savingSite}
                className="px-6 py-3 rounded-xl bg-violet-600 text-white text-sm font-bold hover:bg-violet-700 transition-colors cursor-pointer"
              >
                {savingSite ? 'جاري الحفظ...' : 'حفظ جميع تعديلات الموقع'}
              </button>
            </div>
          </form>
        )}
      </div>
    </section>
  );
};
