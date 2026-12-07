import {
  PrintConfig,
  PrintDesign,
  PrintPlacement,
  Product,
  ProductCategory,
  ProductColor,
  SiteCategoryItem,
  SiteSettings,
} from '../types';

export const MYRN_LOGO_URL = '/assets/aistudio/1796487354151_91906069.png';

export const BLACK_COMPRESSION_SHIRT_URL =
  '/assets/aistudio/1795973390428_0da2939f.png';

export const BLACK_COMPRESSION_BACK_URL =
  '/assets/aistudio/IMG_________________411_1e3d96e6.png';

export const HERO_IMAGE_URL =
  '/src/assets/images/hero_myrn_gym_apparel_1796494009231.jpg';

export const STANDARD_WHITE_BLACK_COLORS: ProductColor[] = [
  { name: 'أسود', hex: '#111115' },
  { name: 'أبيض', hex: '#F4F4F5' },
];

export type StoreCircleId = string;

export type StoreCategoryCircle = SiteCategoryItem;

export const STORE_CATEGORY_CIRCLES: StoreCategoryCircle[] = [
  {
    id: 'tshirts',
    label: 'تشيرتات',
    subtitle: 'أوفرسايز وكومبريشن',
    imageUrl: '/src/assets/images/product_oversized_tee_black_1796494009989.jpg',
    matchCategories: ['tshirts', 'oversized', 'compression', 'tank', 'hoodie'],
  },
  {
    id: 'shorts',
    label: 'شورتات',
    subtitle: 'شورتات التمرين المريحة',
    imageUrl: '/src/assets/images/product_gym_shorts_black_1796564530278.jpg',
    matchCategories: ['shorts'],
  },
  {
    id: 'sets',
    label: 'سيتات',
    subtitle: 'أطقم متكاملة للجيم',
    imageUrl: '/src/assets/images/product_gym_set_black_1796564531135.jpg',
    matchCategories: ['sets'],
  },
  {
    id: 'printed_tees',
    label: 'تشيرتات مطبوعة',
    subtitle: 'تصاميم وطباعة خاصة',
    imageUrl: '/src/assets/images/product_printed_tee_back_1796564531724.jpg',
    matchCategories: ['printed_tees'],
  },
];

const svgToDataUrl = (svg: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;

export const DEFAULT_PRINT_GALLERY: PrintDesign[] = [
  {
    id: 'myrn-official-crest',
    title: 'شعار مايرن الرسمي',
    categoryLabel: 'شعارات مايرن',
    imageUrl: MYRN_LOGO_URL,
    active: true,
  },
  {
    id: 'iron-barbell-club',
    title: 'بار الحديد الثقيل',
    categoryLabel: 'رموز الجيم',
    imageUrl: svgToDataUrl(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 120"><rect width="220" height="120" rx="16" fill="#141418"/><rect x="40" y="55" width="140" height="10" rx="3" fill="#FFFFFF"/><rect x="26" y="30" width="16" height="60" rx="4" fill="#8B5CF6"/><rect x="10" y="40" width="12" height="40" rx="3" fill="#FFFFFF"/><rect x="178" y="30" width="16" height="60" rx="4" fill="#8B5CF6"/><rect x="198" y="40" width="12" height="40" rx="3" fill="#FFFFFF"/></svg>`
    ),
    active: true,
  },
  {
    id: 'myrn-peak-geometry',
    title: 'قمة التحدي الهندسية',
    categoryLabel: 'شعارات مايرن',
    imageUrl: svgToDataUrl(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 160"><rect width="200" height="160" rx="16" fill="#141418"/><path d="M25 128L82 32L116 88L142 52L178 128H25Z" fill="none" stroke="#FFFFFF" stroke-width="8" stroke-linejoin="round"/><path d="M116 88L142 52L178 128H140Z" fill="#8B5CF6"/></svg>`
    ),
    active: true,
  },
  {
    id: 'power-shield-crest',
    title: 'درع القوة والانضباط',
    categoryLabel: 'شعارات القوة',
    imageUrl: svgToDataUrl(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 180"><rect width="180" height="180" rx="16" fill="#141418"/><path d="M40 30H140V88C140 122 90 152 90 152C90 152 40 122 40 88V30Z" fill="none" stroke="#FFFFFF" stroke-width="7" stroke-linejoin="round"/><path d="M90 54L114 88L90 122L66 88L90 54Z" fill="#8B5CF6"/></svg>`
    ),
    active: true,
  },
];

export const DEFAULT_PRODUCTS: Product[] = [
  // 1. تشيرتات
  {
    id: 'myrn-oversized-heavy',
    name: 'تيشيرت أوفرسايز ثقيل 280GSM',
    category: 'tshirts',
    description:
      'قصة أوفرسايز مريحة للتمارين الشاقة من القطن الفاخر بنسبة 100% مع قابلية الطباعة المخصصة.',
    basePrice: 28000,
    printExtraPrice: 5000,
    imageUrl: '/src/assets/images/product_oversized_tee_black_1796494009989.jpg',
    extraImages: [
      '/src/assets/images/product_printed_tee_back_1796564531724.jpg',
      '/src/assets/images/product_printed_tee_chest_1796564532259.jpg',
    ],
    printable: true,
    inStock: true,
    sizes: ['S', 'M', 'L', 'XL', 'XXL'],
    colors: STANDARD_WHITE_BLACK_COLORS,
  },
  {
    id: 'myrn-pro-compression',
    name: 'تيشيرت كومبريشن احترافي',
    category: 'compression',
    description:
      'نسيج مرن طارد للتعرق يبرز تفاصيل العضلات ويوفر دعماً حرارياً أثناء التمرين.',
    basePrice: 32000,
    printExtraPrice: 5000,
    imageUrl: '/src/assets/images/product_compression_tee_violet_1796494009490.jpg',
    extraImages: [
      BLACK_COMPRESSION_SHIRT_URL,
      BLACK_COMPRESSION_BACK_URL,
    ],
    printable: true,
    inStock: true,
    sizes: ['S', 'M', 'L', 'XL', 'XXL'],
    colors: STANDARD_WHITE_BLACK_COLORS,
  },
  {
    id: 'myrn-athlete-hoodie',
    name: 'هودي مايرن للشتاء والإحماء',
    category: 'hoodie',
    description:
      'هودي رياضي ثقيل ببطانة ناعمة وقصة أكتاف عريضة مثالية للإحماء والخروج.',
    basePrice: 45000,
    printExtraPrice: 7000,
    imageUrl: '/src/assets/images/product_gym_hoodie_slate_1796494010782.jpg',
    printable: true,
    inStock: true,
    sizes: ['M', 'L', 'XL', 'XXL'],
    colors: STANDARD_WHITE_BLACK_COLORS,
  },
  {
    id: 'myrn-stringer-tank',
    name: 'تانك توب سترينجر رياضي',
    category: 'tank',
    description:
      'قصة جيم كلاسيكية بحرية حركة كاملة للأكتاف والظهر ونسيج قطني مريح.',
    basePrice: 22000,
    printExtraPrice: 4000,
    imageUrl: '/src/assets/images/product_stringer_tank_white_1796494010953.jpg',
    printable: true,
    inStock: true,
    sizes: ['S', 'M', 'L', 'XL'],
    colors: STANDARD_WHITE_BLACK_COLORS,
  },

  // 2. شورتات
  {
    id: 'myrn-pro-zip-shorts',
    name: 'شورت تمرين أسود بجيوب سحاب',
    category: 'shorts',
    description:
      'شورت رياضي خفيف الوزن سريع الجفاف مع جيوب بسحاب مخفي لحفظ الهاتف والمفاتيح أثناء التمرين.',
    basePrice: 24000,
    printExtraPrice: 0,
    imageUrl: '/src/assets/images/product_gym_shorts_black_1796564530278.jpg',
    printable: false,
    inStock: true,
    sizes: ['S', 'M', 'L', 'XL', 'XXL'],
    colors: STANDARD_WHITE_BLACK_COLORS,
  },
  {
    id: 'myrn-mesh-5inch-shorts',
    name: 'شورت شبكي رياضي 5 إنش',
    category: 'shorts',
    description:
      'شورت جيم بقصة 5 إنش تبرز عضلات الأرجل مع خياطة جانبية متينة وتهوية ممتازة.',
    basePrice: 25000,
    printExtraPrice: 0,
    imageUrl: '/src/assets/images/product_gym_shorts_charcoal_1796564530416.jpg',
    printable: false,
    inStock: true,
    sizes: ['S', 'M', 'L', 'XL', 'XXL'],
    colors: STANDARD_WHITE_BLACK_COLORS,
  },

  // 3. سيتات
  {
    id: 'myrn-stealth-black-set',
    name: 'سيت مايرن الأسود (تيشيرت + شورت)',
    category: 'sets',
    description:
      'طقم تدريب متكامل من تيشيرت رياضي وشورت متناسق بنفس الخامة الطاردة للتعرق.',
    basePrice: 48000,
    printExtraPrice: 5000,
    imageUrl: '/src/assets/images/product_gym_set_black_1796564531135.jpg',
    extraImages: [
      '/src/assets/images/product_gym_set_violet_1796564531341.jpg',
      '/src/assets/images/product_gym_shorts_black_1796564530278.jpg',
    ],
    printable: true,
    inStock: true,
    sizes: ['S', 'M', 'L', 'XL', 'XXL'],
    colors: STANDARD_WHITE_BLACK_COLORS,
  },
  {
    id: 'myrn-violet-oversized-set',
    name: 'سيت أوفرسايز رياضي (تيشيرت + شورت)',
    category: 'sets',
    description:
      'سيت مكون من تيشيرت أوفرسايز ثقيل وشورت رياضي متناسق بجودة عالية.',
    basePrice: 52000,
    printExtraPrice: 5000,
    imageUrl: '/src/assets/images/product_gym_set_violet_1796564531341.jpg',
    extraImages: [
      '/src/assets/images/product_gym_set_black_1796564531135.jpg',
    ],
    printable: true,
    inStock: true,
    sizes: ['M', 'L', 'XL', 'XXL'],
    colors: STANDARD_WHITE_BLACK_COLORS,
  },

  // 4. تشيرتات مطبوعة
  {
    id: 'myrn-printed-peak-back',
    name: 'تيشيرت مطبوع قمة مايرن (الظهر)',
    category: 'printed_tees',
    description:
      'تيشيرت أوفرسايز بطباعة حرارية عالية الدقة على الظهر أو حسب الصورة التي ترفعها بنفسك.',
    basePrice: 33000,
    printExtraPrice: 5000,
    imageUrl: '/src/assets/images/product_printed_tee_back_1796564531724.jpg',
    extraImages: [
      '/src/assets/images/product_oversized_tee_black_1796494009989.jpg',
      BLACK_COMPRESSION_BACK_URL,
    ],
    printable: true,
    inStock: true,
    sizes: ['S', 'M', 'L', 'XL', 'XXL'],
    colors: STANDARD_WHITE_BLACK_COLORS,
  },
  {
    id: 'myrn-printed-shield-chest',
    name: 'تيشيرت مطبوع شعار الدرع (الصدر)',
    category: 'printed_tees',
    description:
      'تيشيرت رياضي بطباعة شعار هندسي على الصدر مع إمكانية رفع صورك الخاصة وتحديد مكان الطباعة.',
    basePrice: 31000,
    printExtraPrice: 5000,
    imageUrl: '/src/assets/images/product_printed_tee_chest_1796564532259.jpg',
    extraImages: [
      '/src/assets/images/product_printed_tee_back_1796564531724.jpg',
    ],
    printable: true,
    inStock: true,
    sizes: ['S', 'M', 'L', 'XL', 'XXL'],
    colors: STANDARD_WHITE_BLACK_COLORS,
  },
];

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  storeName: 'مايرن MYRN',
  storeSubtitle: 'متجر ملابس الجيم والطباعة المخصصة',
  logoUrl: MYRN_LOGO_URL,
  showLogo: true,
  heroKicker: 'مايرن للملابس الرياضية · خامات احترافية وطباعة مخصصة',
  heroTitle: 'ارتدِ قوة الأداء بتصميمك الخاص',
  heroSubtitle:
    'تصفح تشكيلة مايرن من التشيرتات، الشورتات، السيتات، والتشيرتات المطبوعة، وارفع صورك لطباعتها بجودة عالية على الصدر أو الظهر أو الأكتاف.',
  heroPrimaryCta: 'ابدأ الطباعة الآن',
  heroSecondaryCta: 'تصفح الأقسام',
  heroImageUrl: HERO_IMAGE_URL,
  showHeroImage: true,
  heroHighlights:
    'تشيرتات · شورتات · سيتات · طباعة مخصصة عالية الجودة · توصيل سريع لباب البيت',
  categoriesKicker: 'أقسام المتجر',
  categoriesTitle: 'اختر القسم الذي يناسب تمرينك',
  categories: STORE_CATEGORY_CIRCLES,
  catalogKicker: 'تشكيلة مايرن',
  catalogTitle: 'منتجات القسم المختار',
  productCardCtaLabel: 'اختيار وطلب',
  studioTitle: 'تخصيص القياس والطباعة',
  studioDescription:
    'اختر القطعة واللون والقياس، وحدد إذا كنت تريدها سادة أو مع طباعة مخصصة مع فحص جودة الصور تلقائياً.',
  trackingTitle: 'تتبع حالة طلبك',
  trackingSubtitle:
    'أدخل كود الطلب الذي حصلت عليه لمعرفة مرحلة الطباعة والتوصيل مباشرة.',
  trackingButtonLabel: 'تحقق من الحالة',
  cartButtonLabel: 'سلة الطلبات',
  currencyLabel: 'د.ع',
  whatsappNumber: '',
  instagramUsername: '@myrn.store',
  instagramQrUrl: '',
  showInstagramSection: true,
  printFrontMockupUrl: BLACK_COMPRESSION_SHIRT_URL,
  printBackMockupUrl: BLACK_COMPRESSION_BACK_URL,
  footerText: 'مايرن MYRN · متجر ملابس الجيم والطباعة المخصصة',
  showFooter: true,
  catalogInitialized: false,
  galleryInitialized: false,
  visibleSections: {
    home: true,
    categories: true,
    catalog: true,
    studio: true,
    tracking: true,
  },
  navLabels: {
    home: 'الرئيسية',
    categories: 'الأقسام',
    catalog: 'المنتجات',
    studio: 'الطباعة والقياس',
    tracking: 'تتبع الطلب',
  },
};

export const CATEGORY_LABELS: Record<string, string> = {
  all: 'جميع المنتجات',
  tshirts: 'تشيرتات',
  shorts: 'شورتات',
  sets: 'سيتات',
  printed_tees: 'تشيرتات مطبوعة',
  oversized: 'أوفرسايز',
  compression: 'كومبريشن',
  hoodie: 'هودي',
  tank: 'تانك توب',
};

export const PLACEMENT_LABELS: Record<PrintPlacement, string> = {
  center_chest: 'وسط الصدر',
  left_chest: 'أعلى يسار الصدر',
  right_shoulder: 'الكتف الأيمن',
  left_shoulder: 'الكتف الأيسر',
  back_upper: 'أعلى الظهر',
  back_full: 'منتصف الظهر (كبير)',
};

export const ORDER_STATUS_META: Record<
  string,
  { label: string; colorClass: string; darkColorClass: string; dotClass: string }
> = {
  pending: {
    label: 'طلب جديد',
    colorClass: 'text-amber-700 bg-amber-50 border-amber-200',
    darkColorClass: 'text-amber-300 bg-amber-500/10 border-amber-500/30',
    dotClass: 'bg-amber-600',
  },
  printing: {
    label: 'قيد الطباعة والتجهيز',
    colorClass: 'text-violet-700 bg-violet-50 border-violet-200',
    darkColorClass: 'text-violet-300 bg-violet-500/10 border-violet-500/30',
    dotClass: 'bg-violet-600',
  },
  shipped: {
    label: 'تم الشحن للتوصيل',
    colorClass: 'text-blue-700 bg-blue-50 border-blue-200',
    darkColorClass: 'text-blue-300 bg-blue-500/10 border-blue-500/30',
    dotClass: 'bg-blue-600',
  },
  completed: {
    label: 'مكتمل ومسلّم',
    colorClass: 'text-emerald-700 bg-emerald-50 border-emerald-200',
    darkColorClass: 'text-emerald-300 bg-emerald-500/10 border-emerald-500/30',
    dotClass: 'bg-emerald-600',
  },
  cancelled: {
    label: 'ملغي',
    colorClass: 'text-rose-700 bg-rose-50 border-rose-200',
    darkColorClass: 'text-rose-300 bg-rose-500/10 border-rose-500/30',
    dotClass: 'bg-rose-600',
  },
};

export const DEFAULT_PRINT_CONFIG: PrintConfig = {
  side: 'front',
  text: '',
  textColor: '#FFFFFF',
  fontStyle: 'athletic',
  fontSize: 24,
  imageScale: 1,
  placement: 'center_chest',
  motifId: 'none',
  customImages: [],
  printNotes: '',
  offsetX: 0,
  offsetY: 0,
};
