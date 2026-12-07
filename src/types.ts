import { Timestamp } from 'firebase/firestore';

export type ProductCategory =
  | 'tshirts'
  | 'shorts'
  | 'sets'
  | 'printed_tees'
  | 'oversized'
  | 'compression'
  | 'hoodie'
  | 'tank';

export type ApparelSize = 'S' | 'M' | 'L' | 'XL' | 'XXL';

export interface ProductColor {
  name: string;
  hex: string;
}

export interface Product {
  id: string;
  name: string;
  category: ProductCategory;
  description: string;
  basePrice: number;
  printExtraPrice: number;
  imageUrl: string;
  extraImages?: string[];
  printable: boolean;
  inStock: boolean;
  sizes: ApparelSize[];
  colors: ProductColor[];
  createdAt?: Timestamp | Date;
  updatedAt?: Timestamp | Date;
}

export interface PrintDesign {
  id: string;
  title: string;
  categoryLabel: string;
  imageUrl: string;
  active: boolean;
  createdAt?: Timestamp | Date;
  updatedAt?: Timestamp | Date;
}

export type StoreSectionKey =
  | 'home'
  | 'categories'
  | 'catalog'
  | 'studio'
  | 'tracking';

export interface SiteCategoryItem {
  id: string;
  label: string;
  subtitle: string;
  imageUrl: string;
  matchCategories: ProductCategory[];
}

export interface SiteVisibleSections {
  home: boolean;
  categories: boolean;
  catalog: boolean;
  studio: boolean;
  tracking: boolean;
}

export interface SiteNavLabels {
  home: string;
  categories: string;
  catalog: string;
  studio: string;
  tracking: string;
}

export interface SiteSettings {
  storeName: string;
  storeSubtitle: string;
  logoUrl: string;
  showLogo?: boolean;
  heroKicker: string;
  heroTitle: string;
  heroSubtitle: string;
  heroPrimaryCta: string;
  heroSecondaryCta: string;
  heroImageUrl: string;
  showHeroImage?: boolean;
  heroHighlights: string;
  categoriesKicker?: string;
  categoriesTitle?: string;
  categories?: SiteCategoryItem[];
  catalogKicker?: string;
  catalogTitle: string;
  productCardCtaLabel?: string;
  studioTitle: string;
  studioDescription: string;
  trackingTitle?: string;
  trackingSubtitle?: string;
  trackingButtonLabel?: string;
  cartButtonLabel?: string;
  currencyLabel: string;
  whatsappNumber?: string;
  instagramUsername?: string;
  instagramQrUrl?: string;
  showInstagramSection?: boolean;
  printFrontMockupUrl?: string;
  printBackMockupUrl?: string;
  footerText: string;
  showFooter?: boolean;
  catalogInitialized?: boolean;
  galleryInitialized?: boolean;
  visibleSections?: SiteVisibleSections;
  navLabels?: SiteNavLabels;
  updatedAt?: Timestamp | Date;
}

export type PrintSide = 'front' | 'back';

export type PrintPlacement =
  | 'center_chest'
  | 'left_chest'
  | 'right_shoulder'
  | 'left_shoulder'
  | 'back_upper'
  | 'back_full';

export type PrintFontStyle = 'athletic' | 'modern' | 'classic';

export type BuiltInMotifId =
  | 'none'
  | 'myrn_logo'
  | 'barbell'
  | 'mountain_peak'
  | 'shield_crest';

export interface PrintConfig {
  side: PrintSide;
  text: string;
  textColor: string;
  fontStyle: PrintFontStyle;
  fontSize: number;
  imageScale?: number;
  placement: PrintPlacement;
  motifId: BuiltInMotifId;
  galleryDesignId?: string;
  galleryDesignTitle?: string;
  galleryImageUrl?: string;
  customImageDataUrl?: string;
  customImages?: string[];
  printNotes?: string;
  offsetX: number;
  offsetY: number;
}

export interface CartItem {
  cartId: string;
  productId: string;
  productName: string;
  imageUrl: string;
  size: ApparelSize;
  colorName: string;
  colorHex: string;
  quantity: number;
  unitPrice: number;
  printFee: number;
  hasCustomPrint: boolean;
  printConfig?: PrintConfig;
  category: ProductCategory;
}

export type OrderStatus =
  | 'pending'
  | 'printing'
  | 'shipped'
  | 'completed'
  | 'cancelled';

export interface OrderItemPayload {
  productId: string;
  productName: string;
  size: string;
  colorName: string;
  colorHex: string;
  quantity: number;
  unitPrice: number;
  printFee: number;
  hasCustomPrint: boolean;
  printConfig?: PrintConfig;
}

export interface OrderRecord {
  id: string;
  orderCode: string;
  customerName: string;
  customerPhone: string;
  customerBackupPhone?: string;
  customerInstagram?: string;
  customerCity: string;
  customerAddress: string;
  locationCoords?: string;
  notes?: string;
  items: OrderItemPayload[];
  subtotal: number;
  printFeeTotal: number;
  totalPrice: number;
  status: OrderStatus;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface OrderTrackingRecord {
  orderId: string;
  orderCode: string;
  status: OrderStatus;
  itemCount: number;
  totalPrice: number;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}
