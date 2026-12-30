/** Sample catalog for development and demos: extra open workshops and over 100 products with images. */
import { ProductKind, ShopStatus, VisitMode } from '@prisma/client';
import sharp from 'sharp';

export type Shape = 'lamp' | 'tray' | 'basket' | 'chair' | 'gift';

/** Index = position in CATEGORY_NAMES of seed.ts. */
const SHAPES: Shape[] = ['lamp', 'tray', 'basket', 'chair', 'gift'];

export interface CatalogShop {
  email: string;
  fullName: string;
  phone: string;
  name: string;
  slug: string;
  address: string;
  latitude: number;
  longitude: number;
  visitMode: VisitMode;
  status: ShopStatus;
  story: string;
}

export interface CatalogProduct {
  shopSlug: string;
  name: string;
  slug: string;
  category: number;
  kind: ProductKind;
  price: number | null;
  qty: number;
  description: string;
}

const PHU_NGHIA = 'Xã Phú Nghĩa, Huyện Chương Mỹ, Hà Nội';
const MAIN = 'xuong-may-tre-dan-phu-vinh-gia-truyen';
const LAMP = 'xuong-den-may-hoa-sen';
const HOME = 'xuong-noi-that-may-tre-an-khang';
const BASKET = 'xuong-gio-lang-hoa-thu-huong';
const GIFT = 'xuong-qua-tang-may-tre-minh-duc';

const shop = (
  n: number,
  fullName: string,
  name: string,
  slug: string,
  lane: string,
  latitude: number,
  longitude: number,
  visitMode: VisitMode,
  story: string,
): CatalogShop => ({
  email: `artisan${n}@vcraft.vn`,
  fullName: `Nghệ nhân ${fullName}`,
  phone: `097123457${n}`,
  name,
  slug,
  address: `${lane}, Thôn Phú Vinh, ${PHU_NGHIA}`,
  latitude,
  longitude,
  visitMode,
  status: ShopStatus.ACTIVE,
  story,
});

export const CATALOG_SHOPS: CatalogShop[] = [
  shop(
    2,
    'Đỗ Văn Sen',
    'Xưởng Đèn Mây Hoa Sen',
    LAMP,
    'Xóm Đình',
    20.918043,
    105.688214,
    VisitMode.ALWAYS_ON,
    'Xưởng chuyên đèn mây tre cho nhà ở, quán cà phê và homestay. Mỗi chụp đèn được đan trên khuôn gỗ rồi sấy để giữ dáng.',
  ),
  shop(
    3,
    'Trần Văn Khang',
    'Xưởng Nội Thất Mây Tre An Khang',
    HOME,
    'Xóm Thượng',
    20.915127,
    105.691502,
    VisitMode.ALWAYS_ON,
    'Ba thế hệ làm bàn ghế mây. Khung uốn bằng hơi nước, mối buộc bằng sợi mây chẻ, nhận đóng theo kích thước.',
  ),
  shop(
    4,
    'Nguyễn Thu Hương',
    'Xưởng Giỏ Làng Hoa Thu Hương',
    BASKET,
    'Xóm Bãi',
    20.919208,
    105.690377,
    VisitMode.OFF,
    'Nhóm thợ nữ đan giỏ, làn và sọt từ mây, cói và lục bình, dùng hằng ngày trong gia đình.',
  ),
  shop(
    5,
    'Phạm Minh Đức',
    'Xưởng Quà Tặng Mây Tre Minh Đức',
    GIFT,
    'Xóm Giữa',
    20.916901,
    105.686945,
    VisitMode.ALWAYS_ON,
    'Làm quà tặng, đồ trang trí nhỏ và hộp mây theo số lượng cho doanh nghiệp, khách du lịch.',
  ),
];

/**
 * Photos in seed-images/ by workshop; the first one is the cover. The workshop being prepared
 * (xuong-gio-coi-mai-phu-vinh) has none on purpose, to show the state without photos.
 */
export const SHOP_PHOTOS: Record<string, string[]> = {
  [MAIN]: ['phu-vinh-yellow-pots.webp'],
  [LAMP]: ['rattan-lamps.webp', 'bamboo-lampshade.webp'],
  [HOME]: ['phu-vinh-chair-frames.webp', 'rattan-armchair-making.webp'],
  [BASKET]: ['phu-vinh-baskets.webp'],
  [GIFT]: ['rattan-wall-decor.webp'],
  'xuong-dan-luc-binh-hung-phat': ['phu-vinh-bowls.webp'],
};

/** [workshop, category, name, description, first price, [variants]]; a null price means made to order. */
type Line = [string, number, string, string, number | null, [string, string, string]];

const LINES: Line[] = [
  [
    LAMP,
    0,
    'Đèn thả mây hình chuông',
    'Chụp đèn đan nong mốt, tỏa sáng dịu cho bàn ăn.',
    390000,
    ['D30', 'D40', 'D50'],
  ],
  [
    LAMP,
    0,
    'Đèn thả tre hình giọt nước',
    'Nan tre vót mỏng, đan thưa để lấy ánh sáng.',
    420000,
    ['D25', 'D35', 'D45'],
  ],
  [
    LAMP,
    0,
    'Đèn lồng mây tròn',
    'Đèn lồng treo hiên, khung tre chắc, sợi mây chẻ đều.',
    260000,
    ['D20', 'D30', 'D40'],
  ],
  [
    LAMP,
    0,
    'Đèn bàn mây chân gỗ',
    'Chân gỗ tiện, chụp mây đan mắt cáo, hợp phòng ngủ.',
    480000,
    ['màu tự nhiên', 'màu hun khói', 'màu nâu trầm'],
  ],
  [
    LAMP,
    0,
    'Đèn cây mây đứng',
    'Đèn đứng góc phòng khách, thân đan liền khối.',
    890000,
    ['cao 90 cm', 'cao 120 cm', 'cao 150 cm'],
  ],
  [
    LAMP,
    0,
    'Đèn ốp tường mây bán nguyệt',
    'Hắt sáng lên tường, hợp hành lang và cầu thang.',
    310000,
    ['rộng 20 cm', 'rộng 25 cm', 'rộng 30 cm'],
  ],
  [
    LAMP,
    0,
    'Chụp đèn tre đặt theo bản vẽ',
    'Nhận làm theo kích thước và kiểu đan của khách.',
    null,
    ['cho quán cà phê', 'cho homestay', 'cho nhà hàng'],
  ],
  [
    MAIN,
    1,
    'Khay mây tròn đan dày',
    'Đáy đan hai lớp, viền cuốn tay, dùng bày trà bánh.',
    180000,
    ['D25', 'D30', 'D35'],
  ],
  [
    MAIN,
    1,
    'Khay tre chữ nhật có quai',
    'Quai mây bện chắc, tiện bưng đồ ăn sáng.',
    220000,
    ['30 x 20 cm', '40 x 28 cm', '45 x 32 cm'],
  ],
  [
    MAIN,
    1,
    'Đĩa mây đựng hoa quả',
    'Dáng lòng nông, đan hoa văn vòng xoáy.',
    150000,
    ['D22', 'D28', 'D34'],
  ],
  [
    MAIN,
    1,
    'Mẹt tre trang trí',
    'Mẹt tre đan nong đôi, treo tường hoặc bày món ăn.',
    90000,
    ['D25', 'D35', 'D45'],
  ],
  [
    MAIN,
    1,
    'Lót nồi mây đan xoắn',
    'Chịu nhiệt tốt, giữ mặt bàn không bị hằn.',
    45000,
    ['D15', 'D18', 'D22'],
  ],
  [
    GIFT,
    1,
    'Khay mứt mây có nắp',
    'Chia ngăn, nắp đan hoa văn, dùng dịp Tết.',
    320000,
    ['4 ngăn', '5 ngăn', '6 ngăn'],
  ],
  [
    BASKET,
    2,
    'Giỏ mây đi chợ quai da',
    'Quai da bò, đáy phẳng, đựng đồ nặng không méo.',
    350000,
    ['cỡ nhỏ', 'cỡ vừa', 'cỡ lớn'],
  ],
  [
    BASKET,
    2,
    'Làn cói quai tròn',
    'Cói phơi nắng tự nhiên, nhẹ, hợp đi biển.',
    210000,
    ['màu mộc', 'viền xanh', 'viền đỏ gạch'],
  ],
  [
    BASKET,
    2,
    'Sọt lục bình đựng đồ giặt',
    'Có nắp và tay cầm, lòng rộng, thoáng khí.',
    380000,
    ['cao 40 cm', 'cao 50 cm', 'cao 60 cm'],
  ],
  [
    BASKET,
    2,
    'Giỏ mây đan hoa cúc',
    'Mặt giỏ đan hoa cúc tám cánh, kiểu đan cổ của làng.',
    250000,
    ['cỡ nhỏ', 'cỡ vừa', 'cỡ lớn'],
  ],
  [
    BASKET,
    2,
    'Hộp mây lưu trữ có nắp',
    'Xếp chồng được, dùng cho tủ quần áo hoặc kệ sách.',
    230000,
    ['25 x 20 cm', '30 x 25 cm', '40 x 30 cm'],
  ],
  [
    BASKET,
    2,
    'Giỏ treo tường mây tre',
    'Đựng hoa khô, thư từ hoặc đồ nhỏ ở lối vào.',
    160000,
    ['một tầng', 'hai tầng', 'ba tầng'],
  ],
  [
    BASKET,
    2,
    'Giỏ cắm trại mây có nắp',
    'Nắp hai cánh, khóa cài, đủ chỗ cho bữa ăn gia đình.',
    520000,
    ['2 người', '4 người', '6 người'],
  ],
  [
    HOME,
    3,
    'Ghế mây tựa lưng cong',
    'Khung mây uốn hơi nước, mặt ngồi đan mắt cáo.',
    1250000,
    ['màu tự nhiên', 'màu hun khói', 'màu nâu trầm'],
  ],
  [
    HOME,
    3,
    'Ghế đôn mây tròn',
    'Đôn thấp dùng làm ghế phụ hoặc bàn nhỏ.',
    590000,
    ['cao 35 cm', 'cao 40 cm', 'cao 45 cm'],
  ],
  [
    HOME,
    3,
    'Bàn trà mây mặt kính',
    'Chân mây bện, mặt kính cường lực 8 mm.',
    1850000,
    ['D60', 'D70', 'D80'],
  ],
  [
    HOME,
    3,
    'Kệ mây tre nhiều tầng',
    'Khung tre già, đợt đan mây, để sách hoặc cây.',
    1100000,
    ['3 tầng', '4 tầng', '5 tầng'],
  ],
  [
    HOME,
    3,
    'Bộ bàn ghế mây ban công',
    'Gồm hai ghế và một bàn, chịu ẩm tốt.',
    3200000,
    ['màu tự nhiên', 'màu hun khói', 'màu trắng kem'],
  ],
  [
    HOME,
    3,
    'Sofa mây đặt theo kích thước',
    'Nhận đo tại nhà, chọn màu mây và vải đệm.',
    null,
    ['hai chỗ', 'ba chỗ', 'góc chữ L'],
  ],
  [
    HOME,
    3,
    'Vách ngăn mây mắt cáo',
    'Ngăn phòng khách và bếp mà vẫn thoáng sáng.',
    1450000,
    ['hai cánh', 'ba cánh', 'bốn cánh'],
  ],
  [
    GIFT,
    4,
    'Hộp mây đựng trang sức',
    'Lót nhung bên trong, nắp đan hoa văn.',
    190000,
    ['cỡ nhỏ', 'cỡ vừa', 'cỡ lớn'],
  ],
  [
    GIFT,
    4,
    'Quạt tre đan tay',
    'Nan tre nhuộm màu tự nhiên, cán cuốn mây.',
    85000,
    ['hoa văn sóng', 'hoa văn lá', 'hoa văn quả trám'],
  ],
  [
    GIFT,
    4,
    'Bộ lót ly mây',
    'Bộ sáu chiếc kèm hộp đựng, hợp làm quà tặng.',
    120000,
    ['hình tròn', 'hình vuông', 'hình hoa'],
  ],
  [
    GIFT,
    4,
    'Tranh mây tre treo tường',
    'Đan từ sợi mây nhiều sắc độ, khung tre.',
    680000,
    ['cổng làng', 'cây tre', 'hoa sen'],
  ],
  [
    GIFT,
    4,
    'Set quà doanh nghiệp mây tre',
    'Khắc logo, đóng hộp theo số lượng đặt.',
    null,
    ['20 bộ', '50 bộ', '100 bộ'],
  ],
  [
    GIFT,
    4,
    'Bình hoa mây lõi gốm',
    'Lõi gốm giữ nước, vỏ mây ôm sát.',
    270000,
    ['cao 20 cm', 'cao 25 cm', 'cao 30 cm'],
  ],
];

const slugify = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

export const CATALOG_PRODUCTS: CatalogProduct[] = LINES.flatMap(
  ([shopSlug, category, base, description, price, variants], line) =>
    variants.map((variant, i) => {
      const name = `${base} ${variant}`;
      return {
        shopSlug,
        category,
        name,
        slug: slugify(name),
        description,
        kind: price === null ? ProductKind.CUSTOM_ONLY : ProductKind.READY,
        // Each variant costs about a quarter more, rounded to 5,000 VND.
        price: price === null ? null : Math.round((price * (1 + i * 0.25)) / 5000) * 5000,
        // One product in eleven is sold out, so lists and carts show that state too.
        qty: price === null || (line * 3 + i) % 11 === 10 ? 0 : 4 + ((line * 7 + i * 5) % 27),
      };
    }),
);

const PALETTE = [
  ['#f3ead7', '#b9853f', '#7a5223'],
  ['#e9efe2', '#a9803f', '#5d4a24'],
  ['#f6e8dc', '#c08a4e', '#83501f'],
  ['#eee9df', '#8f6b3c', '#4c371c'],
];

const DRAWINGS: Record<Shape, string> = {
  lamp: '<path d="M400 90V210" stroke="DARK" stroke-width="8"/><path d="M330 210H470C480 340 560 400 600 540H200C240 400 320 340 330 210Z" fill="url(#w)" stroke="DARK" stroke-width="10"/><ellipse cx="400" cy="552" rx="110" ry="22" fill="#ffe9a8"/>',
  tray: '<ellipse cx="400" cy="420" rx="290" ry="170" fill="url(#w)" stroke="DARK" stroke-width="22"/><ellipse cx="400" cy="420" rx="200" ry="110" fill="none" stroke="DARK" stroke-width="6"/>',
  basket:
    '<path d="M250 330C250 130 550 130 550 330" fill="none" stroke="DARK" stroke-width="20"/><path d="M190 330H610L560 620H240Z" fill="url(#w)" stroke="DARK" stroke-width="12"/><path d="M180 330H620" stroke="DARK" stroke-width="26" stroke-linecap="round"/>',
  chair:
    '<path d="M250 150H550V420H250Z" fill="url(#w)" stroke="DARK" stroke-width="16"/><path d="M220 420H580V480H220Z" fill="url(#w)" stroke="DARK" stroke-width="14"/><path d="M245 480V680M555 480V680" stroke="DARK" stroke-width="20" stroke-linecap="round"/>',
  gift: '<path d="M210 340H590V620H210Z" fill="url(#w)" stroke="DARK" stroke-width="12"/><path d="M190 270H610V350H190Z" fill="url(#w)" stroke="DARK" stroke-width="12"/><path d="M400 270V620" stroke="#a33b2a" stroke-width="22"/><path d="M400 265C330 170 260 230 400 265C540 230 470 170 400 265Z" fill="none" stroke="#a33b2a" stroke-width="16"/>',
};

/** A simple woven illustration (WebP), so the seed needs no photos. `size` is the edge in pixels. */
export function productImage(category: number, index: number, size: number): Promise<Buffer> {
  const [background, fill, dark] = PALETTE[index % PALETTE.length];
  const step = 24 + (index % 3) * 8;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 800 800">
    <defs><pattern id="w" width="${step}" height="${step}" patternUnits="userSpaceOnUse" patternTransform="rotate(${index % 2 ? 45 : 0})">
      <rect width="${step}" height="${step}" fill="${fill}"/>
      <path d="M0 ${step / 4}H${step / 2}M${step / 2} ${(step * 3) / 4}H${step}M${step / 4} ${step / 2}V${step}M${(step * 3) / 4} 0V${step / 2}" stroke="${dark}" stroke-width="3" opacity="0.55"/>
    </pattern></defs>
    <rect width="800" height="800" fill="${background}"/>
    <ellipse cx="400" cy="690" rx="250" ry="28" fill="${dark}" opacity="0.12"/>
    ${DRAWINGS[SHAPES[category]].replaceAll('DARK', dark)}
  </svg>`;
  return sharp(Buffer.from(svg)).webp({ quality: 80 }).toBuffer();
}
