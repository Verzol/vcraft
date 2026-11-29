export type ProductKind = 'READY' | 'CUSTOM_ONLY';

export interface StoreCategory {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  image: string;
  productCount: number;
}

export interface StoreWorkshop {
  id: string;
  slug: string;
  name: string;
  shortName: string;
  address: string;
  isOpenForVisit: boolean;
  verified: boolean;
  yearsActive: number;
  rating: number;
}

export interface StoreProduct {
  id: string;
  slug: string;
  name: string;
  categoryId: string;
  categoryName: string;
  workshopId: string;
  workshopName: string;
  workshopVerified: boolean;
  price: number;
  originalPrice?: number;
  kind: ProductKind;
  material: 'Mây hun khói' | 'Mây tự nhiên' | 'Tre bánh tẻ' | 'Cói & Lục bình';
  technique: 'Đan mắt cáo' | 'Đan nong mốt' | 'Đan xoắn ốc' | 'Cạp vành truyền thống';
  dimensions: string;
  rating: number;
  reviewCount: number;
  soldCount: number;
  stock: number;
  hasQrTrace: boolean;
  qrBatchCode: string;
  badges: ('Bán chạy' | 'Mới' | 'Đặt làm riêng' | 'Có mã QR')[];
  image: string;
  secondaryImage: string;
  description: string;
  leadTime: string;
  featured?: boolean;
}

export const STORE_CATEGORIES: StoreCategory[] = [
  {
    id: 'cat-lamp',
    slug: 'den-may-tre',
    name: 'Đèn mây tre',
    tagline: 'Ánh sáng ấm cho phòng ăn & quán cà phê',
    image: '/images/home/product-lamp.webp',
    productCount: 3,
  },
  {
    id: 'cat-tray',
    slug: 'khay-dia-dan',
    name: 'Khay & Đĩa đan',
    tagline: 'Khay trà, đĩa hoa quả viền cuốn tinh xảo',
    image: '/images/home/product-tray.webp',
    productCount: 3,
  },
  {
    id: 'cat-basket',
    slug: 'gio-sot-luu-tru',
    name: 'Giỏ & Sọt lưu trữ',
    tagline: 'Gọn gàng không gian sống, bền đẹp tự nhiên',
    image: '/images/home/product-basket.webp',
    productCount: 3,
  },
  {
    id: 'cat-furniture',
    slug: 'noi-that-may-tre',
    name: 'Nội thất mây tre',
    tagline: 'Ghế bành, đôn mây đặt đan theo kích thước',
    image: '/images/home/hero-weaving.webp',
    productCount: 2,
  },
  {
    id: 'cat-gift',
    slug: 'qua-tang-thu-cong',
    name: 'Quà tặng thủ công',
    tagline: 'Hộp quà đan tay kèm mã QR truy xuất lô',
    image: '/images/home/product-tray.webp',
    productCount: 1,
  },
];

export const STORE_WORKSHOPS: StoreWorkshop[] = [
  {
    id: 'shop-giatruyen',
    slug: 'xuong-may-tre-phu-vinh-gia-truyen',
    name: 'Xưởng Mây Tre Đan Phú Vinh Gia Truyền',
    shortName: 'Xưởng Phú Vinh Gia Truyền',
    address: 'Xóm Thượng, Phú Vinh, Phú Nghĩa',
    isOpenForVisit: true,
    verified: true,
    yearsActive: 38,
    rating: 4.9,
  },
  {
    id: 'shop-mai',
    slug: 'xuong-gio-coi-mai-phu-vinh',
    name: 'Xưởng Giỏ Cói Mai Phú Vinh',
    shortName: 'Xưởng Giỏ Cói Mai',
    address: 'Xóm Chợ, Phú Vinh, Phú Nghĩa',
    isOpenForVisit: true,
    verified: true,
    yearsActive: 22,
    rating: 4.8,
  },
  {
    id: 'shop-hungphat',
    slug: 'xuong-dan-luc-binh-hung-phat',
    name: 'Xưởng Đan Lục Bình Hùng Phát',
    shortName: 'Xưởng Hùng Phát',
    address: 'Đường Làng Nghề, Phú Vinh',
    isOpenForVisit: false,
    verified: true,
    yearsActive: 17,
    rating: 4.7,
  },
];

export const STORE_PRODUCTS: StoreProduct[] = [
  {
    id: 'prd-01',
    slug: 'den-tha-may-dan-mat-cao-d40',
    name: 'Đèn thả mây đan mắt cáo D40',
    categoryId: 'cat-lamp',
    categoryName: 'Đèn mây tre',
    workshopId: 'shop-giatruyen',
    workshopName: 'Xưởng Phú Vinh Gia Truyền',
    workshopVerified: true,
    price: 450_000,
    originalPrice: 540_000,
    kind: 'READY',
    material: 'Mây hun khói',
    technique: 'Đan mắt cáo',
    dimensions: 'Đường kính 40cm × Cao 32cm',
    rating: 4.9,
    reviewCount: 42,
    soldCount: 168,
    stock: 14,
    hasQrTrace: true,
    qrBatchCode: 'PV-2026-0412',
    badges: ['Bán chạy', 'Có mã QR'],
    image: '/images/home/product-lamp.webp',
    secondaryImage: '/images/home/hero-weaving.webp',
    description:
      'Chao đèn đan mắt cáo thoáng khí giúp ánh sáng vàng tỏa đều dịu mắt. Nan mây được hun rơm tự nhiên chống mối mọt, tặng kèm đui đèn dây vải 1.2m.',
    leadTime: 'Có sẵn · Giao trong 2–3 ngày',
    featured: true,
  },
  {
    id: 'prd-02',
    slug: 'khay-tra-may-guot-vien-cuon-thu-cong',
    name: 'Khay trà mây guột viền cuốn thủ công',
    categoryId: 'cat-tray',
    categoryName: 'Khay & Đĩa đan',
    workshopId: 'shop-giatruyen',
    workshopName: 'Xưởng Phú Vinh Gia Truyền',
    workshopVerified: true,
    price: 285_000,
    originalPrice: 330_000,
    kind: 'READY',
    material: 'Mây hun khói',
    technique: 'Cạp vành truyền thống',
    dimensions: 'Đường kính 34cm × Cao 4.5cm',
    rating: 5.0,
    reviewCount: 31,
    soldCount: 124,
    stock: 22,
    hasQrTrace: true,
    qrBatchCode: 'PV-2026-0389',
    badges: ['Bán chạy', 'Có mã QR'],
    image: '/images/home/product-tray.webp',
    secondaryImage: '/images/home/hero-weaving.webp',
    description:
      'Khay trà tròn đan dày tay bằng sợi mây guột tuyển chọn, vành cạp chắc chắn giữ phom bền đẹp nhiều năm. Dễ lau chùi, phù hợp bàn trà và tiếp khách.',
    leadTime: 'Có sẵn · Giao trong 2–3 ngày',
    featured: true,
  },
  {
    id: 'prd-03',
    slug: 'gio-may-co-quai-dung-do-phong-khach',
    name: 'Giỏ mây có quai đan tay phòng khách',
    categoryId: 'cat-basket',
    categoryName: 'Giỏ & Sọt lưu trữ',
    workshopId: 'shop-mai',
    workshopName: 'Xưởng Giỏ Cói Mai',
    workshopVerified: true,
    price: 320_000,
    kind: 'READY',
    material: 'Mây tự nhiên',
    technique: 'Đan nong mốt',
    dimensions: 'Đường kính 36cm × Cao 34cm',
    rating: 4.8,
    reviewCount: 27,
    soldCount: 95,
    stock: 9,
    hasQrTrace: true,
    qrBatchCode: 'PV-2026-0421',
    badges: ['Mới', 'Có mã QR'],
    image: '/images/home/product-basket.webp',
    secondaryImage: '/images/home/hero-weaving.webp',
    description:
      'Giỏ lưu trữ chăn mỏng, tạp chí hoặc chậu cây trong nhà. Hai quai bện chắc chịu lực tốt, nan vót mịn không xước tay.',
    leadTime: 'Có sẵn · Giao trong 2–3 ngày',
    featured: true,
  },
  {
    id: 'prd-04',
    slug: 'ghe-banh-may-dat-lam-theo-kich-thuoc',
    name: 'Ghế bành mây đan tay theo kích thước',
    categoryId: 'cat-furniture',
    categoryName: 'Nội thất mây tre',
    workshopId: 'shop-giatruyen',
    workshopName: 'Xưởng Phú Vinh Gia Truyền',
    workshopVerified: true,
    price: 2_450_000,
    kind: 'CUSTOM_ONLY',
    material: 'Mây hun khói',
    technique: 'Đan mắt cáo',
    dimensions: 'Tùy chỉnh (tiêu chuẩn 68 × 72 × 82cm)',
    rating: 4.9,
    reviewCount: 15,
    soldCount: 34,
    stock: 0,
    hasQrTrace: true,
    qrBatchCode: 'PV-2026-0210',
    badges: ['Đặt làm riêng', 'Có mã QR'],
    image: '/images/home/hero-weaving.webp',
    secondaryImage: '/images/home/product-basket.webp',
    description:
      'Khung song mây nguyên cây uốn nhiệt thủ công, tựa lưng đan mắt cáo đàn hồi êm ái. Nhận đặt kích thước và màu hun riêng cho nhà ở hoặc homestay.',
    leadTime: 'Đặt làm riêng · 10–14 ngày hoàn thiện',
    featured: true,
  },
  {
    id: 'prd-05',
    slug: 'den-long-tre-dang-chuong-d35',
    name: 'Đèn lồng tre dáng chuông D35',
    categoryId: 'cat-lamp',
    categoryName: 'Đèn mây tre',
    workshopId: 'shop-hungphat',
    workshopName: 'Xưởng Hùng Phát',
    workshopVerified: true,
    price: 380_000,
    originalPrice: 440_000,
    kind: 'READY',
    material: 'Tre bánh tẻ',
    technique: 'Đan nong mốt',
    dimensions: 'Đường kính 35cm × Cao 38cm',
    rating: 4.8,
    reviewCount: 19,
    soldCount: 73,
    stock: 11,
    hasQrTrace: true,
    qrBatchCode: 'PV-2026-0405',
    badges: ['Có mã QR'],
    image: '/images/home/product-lamp.webp',
    secondaryImage: '/images/home/product-tray.webp',
    description:
      'Đan từ tre bánh tẻ chẻ mảnh đều tay, tạo hiệu ứng bóng sáng mềm mại trên trần và tường. Thích hợp bàn ăn, góc đọc sách hoặc không gian trà đạo.',
    leadTime: 'Có sẵn · Giao trong 2–3 ngày',
    featured: true,
  },
  {
    id: 'prd-06',
    slug: 'gio-coi-dung-do-co-nap-day',
    name: 'Giỏ cói đựng đồ có nắp đậy kín',
    categoryId: 'cat-basket',
    categoryName: 'Giỏ & Sọt lưu trữ',
    workshopId: 'shop-mai',
    workshopName: 'Xưởng Giỏ Cói Mai',
    workshopVerified: true,
    price: 190_000,
    kind: 'READY',
    material: 'Cói & Lục bình',
    technique: 'Đan xoắn ốc',
    dimensions: 'Đường kính 28cm × Cao 22cm',
    rating: 4.7,
    reviewCount: 38,
    soldCount: 210,
    stock: 30,
    hasQrTrace: false,
    qrBatchCode: '',
    badges: ['Bán chạy'],
    image: '/images/home/product-basket.webp',
    secondaryImage: '/images/home/product-tray.webp',
    description:
      'Giỏ cói đan xoắn ốc dày dặn có nắp kín chống bụi, tiện đựng khăn, đồ nhỏ trong phòng ngủ và bàn trang điểm.',
    leadTime: 'Có sẵn · Giao trong 2–3 ngày',
    featured: true,
  },
  {
    id: 'prd-07',
    slug: 'bo-3-dia-treo-tuong-hoa-van-nong-mot',
    name: 'Bộ 3 đĩa mây treo tường hoa văn nong mốt',
    categoryId: 'cat-tray',
    categoryName: 'Khay & Đĩa đan',
    workshopId: 'shop-giatruyen',
    workshopName: 'Xưởng Phú Vinh Gia Truyền',
    workshopVerified: true,
    price: 490_000,
    originalPrice: 560_000,
    kind: 'READY',
    material: 'Mây tự nhiên',
    technique: 'Đan nong mốt',
    dimensions: 'Bộ 3 chiếc: D25, D32, D40cm',
    rating: 4.9,
    reviewCount: 24,
    soldCount: 88,
    stock: 7,
    hasQrTrace: true,
    qrBatchCode: 'PV-2026-0430',
    badges: ['Mới', 'Có mã QR'],
    image: '/images/home/product-tray.webp',
    secondaryImage: '/images/home/hero-weaving.webp',
    description:
      'Bộ 3 đĩa trang trí tường sẵn móc treo phía sau, phối hoa văn nong mốt truyền thống tạo điểm nhấn mộc mạc ấm áp cho phòng khách.',
    leadTime: 'Có sẵn · Giao trong 2–3 ngày',
    featured: true,
  },
  {
    id: 'prd-08',
    slug: 'hop-qua-tet-may-dan-qua-tang-doanh-nghiep',
    name: 'Hộp quà mây đan tay nắp cài thủ công',
    categoryId: 'cat-gift',
    categoryName: 'Quà tặng thủ công',
    workshopId: 'shop-mai',
    workshopName: 'Xưởng Giỏ Cói Mai',
    workshopVerified: true,
    price: 245_000,
    kind: 'READY',
    material: 'Mây hun khói',
    technique: 'Cạp vành truyền thống',
    dimensions: 'Dài 32cm × Rộng 24cm × Cao 11cm',
    rating: 4.9,
    reviewCount: 18,
    soldCount: 140,
    stock: 45,
    hasQrTrace: true,
    qrBatchCode: 'PV-2026-0418',
    badges: ['Có mã QR'],
    image: '/images/home/product-tray.webp',
    secondaryImage: '/images/home/product-basket.webp',
    description:
      'Hộp quà mây tinh tế đựng trà, mứt hoặc quà tặng doanh nghiệp. Tái sử dụng lâu dài như hộp đựng đồ lưu niệm tại nhà.',
    leadTime: 'Có sẵn · Nhận khắc tên số lượng từ 20 hộp',
    featured: true,
  },
  {
    id: 'prd-09',
    slug: 'den-ban-may-tre-chan-go-soi',
    name: 'Đèn bàn mây tre chân gỗ sồi ấm áp',
    categoryId: 'cat-lamp',
    categoryName: 'Đèn mây tre',
    workshopId: 'shop-giatruyen',
    workshopName: 'Xưởng Phú Vinh Gia Truyền',
    workshopVerified: true,
    price: 620_000,
    kind: 'READY',
    material: 'Mây tự nhiên',
    technique: 'Đan mắt cáo',
    dimensions: 'Đường kính 24cm × Cao 36cm',
    rating: 4.9,
    reviewCount: 14,
    soldCount: 52,
    stock: 6,
    hasQrTrace: true,
    qrBatchCode: 'PV-2026-0427',
    badges: ['Mới', 'Có mã QR'],
    image: '/images/home/product-lamp.webp',
    secondaryImage: '/images/home/hero-weaving.webp',
    description:
      'Đèn ngủ để bàn kết hợp chụp mây đan mắt cáo và chân gỗ sồi tiện tròn, ánh sáng dịu nhẹ thư giãn cho phòng ngủ.',
    leadTime: 'Có sẵn · Giao trong 2–3 ngày',
  },
  {
    id: 'prd-10',
    slug: 'sot-luc-binh-dan-day-co-quai-go',
    name: 'Sọt lục bình đan dày quai gỗ tròn',
    categoryId: 'cat-basket',
    categoryName: 'Giỏ & Sọt lưu trữ',
    workshopId: 'shop-hungphat',
    workshopName: 'Xưởng Hùng Phát',
    workshopVerified: true,
    price: 350_000,
    originalPrice: 395_000,
    kind: 'READY',
    material: 'Cói & Lục bình',
    technique: 'Đan xoắn ốc',
    dimensions: 'Đường kính 38cm × Cao 36cm',
    rating: 4.6,
    reviewCount: 21,
    soldCount: 64,
    stock: 16,
    hasQrTrace: false,
    qrBatchCode: '',
    badges: [],
    image: '/images/home/product-basket.webp',
    secondaryImage: '/images/home/hero-weaving.webp',
    description:
      'Sọt bện từ thân lục bình phơi nắng tự nhiên, thành sọt đứng phom tốt, phù hợp đựng đồ giặt hoặc làm vỏ chậu cây lớn.',
    leadTime: 'Có sẵn · Giao trong 2–3 ngày',
  },
  {
    id: 'prd-11',
    slug: 'khay-banh-chu-nhat-tre-banh-te',
    name: 'Khay bánh chữ nhật tre bánh tẻ cạp vành',
    categoryId: 'cat-tray',
    categoryName: 'Khay & Đĩa đan',
    workshopId: 'shop-hungphat',
    workshopName: 'Xưởng Hùng Phát',
    workshopVerified: true,
    price: 215_000,
    kind: 'READY',
    material: 'Tre bánh tẻ',
    technique: 'Cạp vành truyền thống',
    dimensions: 'Dài 38cm × Rộng 25cm × Cao 4cm',
    rating: 4.8,
    reviewCount: 16,
    soldCount: 79,
    stock: 19,
    hasQrTrace: true,
    qrBatchCode: 'PV-2026-0398',
    badges: ['Có mã QR'],
    image: '/images/home/hero-weaving.webp',
    secondaryImage: '/images/home/product-basket.webp',
    description:
      'Đôn ngồi bàn trà chịu tải tới 100kg, nhận đặt theo chiều cao và sắc độ hun khói hài hòa với không gian nội thất của bạn.',
    leadTime: 'Đặt làm riêng · 7–10 ngày hoàn thiện',
  },
];

export const MATERIALS = [
  'Mây hun khói',
  'Mây tự nhiên',
  'Tre bánh tẻ',
  'Cói & Lục bình',
] as const;

export const PRICE_PRESETS = [
  { id: 'under-300k', label: 'Dưới 300.000 ₫', min: 0, max: 300_000 },
  { id: '300k-500k', label: '300.000 – 500.000 ₫', min: 300_000, max: 500_000 },
  { id: '500k-1m', label: '500.000 – 1.000.000 ₫', min: 500_000, max: 1_000_000 },
  { id: 'over-1m', label: 'Trên 1.000.000 ₫', min: 1_000_000, max: Infinity },
] as const;

export function formatVnd(value: number): string {
  return `${new Intl.NumberFormat('vi-VN').format(value)} ₫`;
}

export function normalizeVietnamese(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .trim();
}

export function getDiscountPercent(product: Pick<StoreProduct, 'price' | 'originalPrice'>): number | null {
  if (!product.originalPrice || product.originalPrice <= product.price) return null;
  return Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100);
}
