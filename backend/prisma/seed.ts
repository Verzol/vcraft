/**
 * Seed data. Idempotent: safe to run again at any time (`npm run db:seed`).
 *
 * - development / test: demo accounts for every role, 3 shops (ACTIVE / PREPARING / PAUSED), 4 more
 *   open shops and over 100 products with images (seed-catalog.ts), categories, ready orders MH-2025-01xx in every state (UC-32, UC-33), workshop change
 *   requests, shop photos (seed-images/) and certificates (UC-02 Alt-05, Alt-06). Every demo account uses the password
 *   DEV_PASSWORD below.
 * - production: only the categories and the single SUPER_ADMIN, whose credentials come from
 *   SEED_SUPER_ADMIN_EMAIL / SEED_SUPER_ADMIN_PASSWORD (never a hard-coded password).
 * - production with SEED_DEMO=true (the public demo site): the same data as development, but every
 *   account uses SEED_DEMO_PASSWORD, because DEV_PASSWORD is public in this repository.
 */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  AccountType,
  AdminStatus,
  ApplicationStatus,
  CategoryStatus,
  DeliveryMethod,
  PaymentMethod,
  PaymentState,
  PermissionGroup,
  Prisma,
  PrismaClient,
  ProductKind,
  ProductVisibility,
  ShopStatus,
  VisitMode,
} from '@prisma/client';
import { Storage } from '@google-cloud/storage';
import bcrypt from 'bcryptjs';
import { Client as MinioClient } from 'minio';
import sharp from 'sharp';
import { CATALOG_PRODUCTS, CATALOG_SHOPS, productImage, SHOP_PHOTOS } from './seed-catalog';

const prisma = new PrismaClient();
const DEV_PASSWORD = 'Vcraft@2026';
const isProduction = process.env.NODE_ENV === 'production';
const isDemoSite = isProduction && process.env.SEED_DEMO === 'true';

const CATEGORY_NAMES = [
  'Đèn mây tre',
  'Khay & Đĩa đan',
  'Giỏ & Sọt lưu trữ',
  'Nội thất mây tre',
  'Quà tặng thủ công',
];

interface AccountSeed {
  email: string;
  fullName: string;
  phone: string;
  accountType: AccountType;
  grants?: PermissionGroup[];
  adminStatus?: AdminStatus;
}

interface ShopSeed {
  owner: AccountSeed;
  name: string;
  slug: string;
  address: string;
  status: ShopStatus;
  visitMode: VisitMode;
  latitude: number;
  longitude: number;
  story: string;
  products: Array<{
    name: string;
    slug: string;
    category: number;
    kind: ProductKind;
    price: number | null;
    qty: number;
    description: string;
  }>;
}

const ADMINS: AccountSeed[] = [
  {
    email: 'moderator@vcraft.vn',
    fullName: 'Cán bộ Kiểm duyệt',
    phone: '0912000001',
    accountType: AccountType.ADMIN,
    grants: [PermissionGroup.MODERATION_CATALOG],
  },
  {
    email: 'news@vcraft.vn',
    fullName: 'Cán bộ Tin tức',
    phone: '0912000002',
    accountType: AccountType.ADMIN,
    grants: [PermissionGroup.NEWS],
  },
  {
    email: 'monitor@vcraft.vn',
    fullName: 'Cán bộ Giám sát Giao dịch',
    phone: '0912000003',
    accountType: AccountType.ADMIN,
    grants: [PermissionGroup.TRANSACTION_MONITORING],
  },
  {
    // UC-04 Alt-10: right password still refused with ERR-UC04-07.
    email: 'admin.locked@vcraft.vn',
    fullName: 'Cán bộ đã nghỉ',
    phone: '0912000004',
    accountType: AccountType.ADMIN,
    grants: [PermissionGroup.NEWS],
    adminStatus: AdminStatus.LOCKED,
  },
];

const BUYERS: AccountSeed[] = [
  {
    email: 'buyer@vcraft.vn',
    fullName: 'Nguyễn Minh An',
    phone: '0987654321',
    accountType: AccountType.BUYER,
  },
  {
    email: 'buyer2@vcraft.vn',
    fullName: 'Trần Thu Hà',
    phone: '0987654322',
    accountType: AccountType.BUYER,
  },
];

/** UC-04 Alt-05: a buyer whose seller application is still waiting for review. */
const PENDING_APPLICANT: AccountSeed = {
  email: 'buyer.pending@vcraft.vn',
  fullName: 'Lê Văn Bình',
  phone: '0987654323',
  accountType: AccountType.BUYER,
};

const SHOPS: ShopSeed[] = [
  {
    owner: {
      email: 'artisan@vcraft.vn',
      fullName: 'Nghệ nhân Nguyễn Văn Vinh',
      phone: '0971234567',
      accountType: AccountType.ARTISAN,
    },
    name: 'Xưởng Mây Tre Đan Phú Vinh Gia Truyền',
    slug: 'xuong-may-tre-dan-phu-vinh-gia-truyen',
    address: 'Thôn Phú Vinh, Xã Phú Nghĩa, Huyện Chương Mỹ, Hà Nội',
    status: ShopStatus.ACTIVE,
    visitMode: VisitMode.ALWAYS_ON,
    latitude: 20.916389,
    longitude: 105.689167,
    story:
      'Hơn 30 năm gìn giữ kỹ thuật đan nong mốt, đan mắt cáo của làng nghề Phú Vinh với nguyên liệu mây song tự nhiên được xử lý hun khói truyền thống.',
    products: [
      {
        name: 'Đèn thả mây đan mắt cáo D40',
        slug: 'den-tha-may-dan-mat-cao-d40',
        category: 0,
        kind: ProductKind.READY,
        price: 450000,
        qty: 15,
        description:
          'Đèn thả trần đan thủ công từ mây tự nhiên, ánh sáng ấm phù hợp phòng ăn và quán cà phê.',
      },
      {
        name: 'Khay trà mây guột viền cuốn thủ công',
        slug: 'khay-tra-may-guot-vien-cuon-thu-cong',
        category: 1,
        kind: ProductKind.READY,
        price: 285000,
        qty: 24,
        description: 'Khay tròn đường kính 32cm, đan dày chắc chắn từ sợi guột tuyển chọn.',
      },
      {
        name: 'Ghế bành mây đặt làm theo kích thước',
        slug: 'ghe-banh-may-dat-lam-theo-kich-thuoc',
        category: 3,
        kind: ProductKind.CUSTOM_ONLY,
        price: null,
        qty: 0,
        description: 'Nhận đặt làm ghế bành mây theo kích thước và màu hun khói yêu cầu.',
      },
    ],
  },
  {
    owner: {
      email: 'artisan.new@vcraft.vn',
      fullName: 'Nghệ nhân Lê Thị Mai',
      phone: '0971234568',
      accountType: AccountType.ARTISAN,
    },
    name: 'Xưởng Giỏ Cói Mai Phú Vinh',
    slug: 'xuong-gio-coi-mai-phu-vinh',
    address: 'Xóm Bãi, Thôn Phú Vinh, Xã Phú Nghĩa, Huyện Chương Mỹ, Hà Nội',
    status: ShopStatus.PREPARING,
    visitMode: VisitMode.OFF,
    latitude: 20.917612,
    longitude: 105.690841,
    story: 'Xưởng mới được duyệt, đang hoàn thiện gian hàng trước khi mở bán.',
    products: [
      {
        name: 'Giỏ cói đựng đồ có nắp',
        slug: 'gio-coi-dung-do-co-nap',
        category: 2,
        kind: ProductKind.READY,
        price: 190000,
        qty: 10,
        description: 'Giỏ cói đan tay, có nắp và quai cầm, dùng đựng đồ hoặc làm quà tặng.',
      },
    ],
  },
  {
    owner: {
      email: 'artisan.paused@vcraft.vn',
      fullName: 'Nghệ nhân Phạm Văn Hùng',
      phone: '0971234569',
      accountType: AccountType.ARTISAN,
    },
    name: 'Xưởng Đan Lục Bình Hùng Phát',
    slug: 'xuong-dan-luc-binh-hung-phat',
    address: 'Thôn Phú Vinh, Xã Phú Nghĩa, Huyện Chương Mỹ, Hà Nội',
    status: ShopStatus.PAUSED,
    visitMode: VisitMode.OFF,
    latitude: 20.914905,
    longitude: 105.687702,
    story: 'Tạm ngừng nhận đơn trong mùa thu hoạch nguyên liệu.',
    products: [
      {
        name: 'Thảm lục bình tròn D90',
        slug: 'tham-luc-binh-tron-d90',
        category: 4,
        kind: ProductKind.READY,
        price: 350000,
        qty: 6,
        description: 'Thảm tròn đan từ lục bình phơi khô, phù hợp phòng khách phong cách mộc.',
      },
    ],
  },
];

async function seedCategories() {
  const categories = [];
  for (const [index, name] of CATEGORY_NAMES.entries()) {
    const existing = await prisma.category.findFirst({ where: { name } });
    categories.push(
      existing ??
        (await prisma.category.create({
          data: {
            name,
            status: CategoryStatus.PUBLISHED,
            sortOrder: index + 1,
          },
        })),
    );
  }
  return categories;
}

async function upsertAccount(seed: AccountSeed, passwordHash: string) {
  const isAdmin =
    seed.accountType === AccountType.ADMIN || seed.accountType === AccountType.SUPER_ADMIN;
  return prisma.account.upsert({
    where: { email: seed.email },
    update: {},
    create: {
      email: seed.email,
      passwordHash,
      fullName: seed.fullName,
      phone: seed.phone,
      accountType: seed.accountType,
      adminStatus: isAdmin ? (seed.adminStatus ?? AdminStatus.ACTIVE) : null,
      adminGrants: seed.grants?.length
        ? {
            create: seed.grants.map((permissionGroup) => ({ permissionGroup })),
          }
        : undefined,
    },
  });
}

async function seedSuperAdmin(email: string, password: string) {
  const existing = await prisma.account.findFirst({
    where: { accountType: AccountType.SUPER_ADMIN },
  });
  if (existing) return existing;
  return upsertAccount(
    {
      email,
      fullName: 'Trưởng Ban Quản Lý Làng Nghề',
      phone: '0912345678',
      accountType: AccountType.SUPER_ADMIN,
      grants: Object.values(PermissionGroup),
    },
    await bcrypt.hash(password, 12),
  );
}

async function seedShop(
  seed: ShopSeed,
  reviewerId: string,
  passwordHash: string,
  categoryIds: string[],
) {
  const owner = await upsertAccount(seed.owner, passwordHash);
  if (await prisma.shop.findUnique({ where: { ownerId: owner.id } })) return;

  // A database seeded before the sample owner emails changed already has this shop under an old
  // account: hand the shop and its application to the current sample owner instead of a reset.
  const legacy = await prisma.shop.findUnique({ where: { slug: seed.slug } });
  if (legacy) {
    await prisma.$transaction([
      prisma.application.update({
        where: { id: legacy.applicationId },
        data: { accountId: owner.id },
      }),
      prisma.shop.update({ where: { id: legacy.id }, data: { ownerId: owner.id } }),
    ]);
    return;
  }

  const decidedAt = new Date();
  await prisma.$transaction(async (tx) => {
    const application = await tx.application.create({
      data: {
        accountId: owner.id,
        revision: 1,
        status: ApplicationStatus.APPROVED,
        shopName: seed.name,
        proposedAddress: seed.address,
        privatePhone: seed.owner.phone,
        startedYear: 1995,
        intro: seed.story.slice(0, 500),
        reviewerId,
        submittedAt: decidedAt,
        decidedAt,
      },
    });
    const shop = await tx.shop.create({
      data: {
        ownerId: owner.id,
        applicationId: application.id,
        name: seed.name,
        slug: seed.slug,
        address: seed.address,
        startedYear: 1995,
        story: seed.story,
        publicPhones: [seed.owner.phone],
        status: seed.status,
        visitMode: seed.visitMode,
        latitude: new Prisma.Decimal(seed.latitude),
        longitude: new Prisma.Decimal(seed.longitude),
        firstOpenedAt: seed.status === ShopStatus.PREPARING ? null : decidedAt,
        deliveryOptions: {
          create: [
            { method: DeliveryMethod.PICKUP, fee: BigInt(0), enabled: true },
            {
              method: DeliveryMethod.SHOP_DELIVERY,
              fee: BigInt(35000),
              enabled: true,
            },
            { method: DeliveryMethod.GHN, fee: BigInt(0), enabled: false },
          ],
        },
      },
    });
    await tx.product.createMany({
      data: seed.products.map((p) => ({
        shopId: shop.id,
        categoryId: categoryIds[p.category],
        name: p.name,
        slug: p.slug,
        description: p.description,
        kind: p.kind,
        price: p.price === null ? null : BigInt(p.price),
        availableQty: p.qty,
        visibility: ProductVisibility.PUBLISHED,
        everPublished: true,
      })),
    });
  });
}

async function seedPendingApplication(seed: AccountSeed, passwordHash: string) {
  const account = await upsertAccount(seed, passwordHash);
  if (await prisma.application.findFirst({ where: { accountId: account.id } })) return;
  await prisma.application.create({
    data: {
      accountId: account.id,
      revision: 1,
      status: ApplicationStatus.PENDING,
      shopName: 'Mây tre Bình An',
      proposedAddress: 'Xóm Đình, Thôn Phú Vinh, Xã Phú Nghĩa, Huyện Chương Mỹ, Hà Nội',
      privatePhone: seed.phone,
      startedYear: 2010,
      intro: 'Xưởng gia đình đan giỏ và khay mây, muốn mở gian hàng trên vCraft.',
      submittedAt: new Date(),
    },
  });
}

/** One sample ready order; `ago` and the other times are offsets from now in hours. */
interface OrderSeed {
  code: string;
  buyer: 'buyer' | 'buyer2';
  state: string;
  delivery: 'PICKUP' | 'SHOP_DELIVERY';
  lines: { slug: string; qty: number }[];
  ago: number;
  /** Steps after CREATED, oldest first: [action, toState, actor, reason?]. */
  steps?: [string, string, 'buyer' | 'shop' | 'system', string?][];
  confirmDueIn?: number;
  deliveredAgo?: number;
  note?: string;
  /** Paid by ZaloPay (mock attempt), so a cancel or reject queues a refund (UC-33). */
  online?: boolean;
}

const HOUR = 60 * 60 * 1000;
const SEED_ORDER_PREFIX = 'MH-2025-01';

/**
 * UC-32, UC-33 test data: orders of buyer@vcraft.vn (and one of buyer2) at the ACTIVE sample shop, one
 * per state and per manual test case. Codes use 2025 so they never collide with real 2026 codes.
 */
const ORDERS: OrderSeed[] = [
  {
    code: 'MH-2025-0101',
    note: 'Gói kỹ giúp tôi, giao giờ hành chính.',
    buyer: 'buyer',
    state: 'PENDING_CONFIRM',
    delivery: 'SHOP_DELIVERY',
    lines: [{ slug: 'khay-tra-may-guot-vien-cuon-thu-cong', qty: 1 }],
    ago: 2,
    confirmDueIn: 70,
  },
  {
    code: 'MH-2025-0102',
    buyer: 'buyer',
    state: 'PENDING_CONFIRM',
    delivery: 'PICKUP',
    lines: [{ slug: 'den-tha-may-dan-mat-cao-d40', qty: 1 }],
    ago: 1,
    confirmDueIn: 71,
  },
  {
    code: 'MH-2025-0103',
    buyer: 'buyer',
    state: 'PENDING_CONFIRM',
    delivery: 'PICKUP',
    lines: [{ slug: 'khay-tra-may-guot-vien-cuon-thu-cong', qty: 2 }],
    ago: 73,
    confirmDueIn: -1,
  },
  {
    code: 'MH-2025-0104',
    buyer: 'buyer',
    state: 'PREPARING',
    delivery: 'SHOP_DELIVERY',
    lines: [{ slug: 'den-tha-may-dan-mat-cao-d40', qty: 1 }],
    ago: 26,
    steps: [['CONFIRM', 'PREPARING', 'shop']],
  },
  {
    code: 'MH-2025-0105',
    buyer: 'buyer',
    state: 'PREPARING',
    delivery: 'PICKUP',
    lines: [{ slug: 'khay-tra-may-guot-vien-cuon-thu-cong', qty: 1 }],
    ago: 25,
    steps: [['CONFIRM', 'PREPARING', 'shop']],
  },
  {
    code: 'MH-2025-0106',
    buyer: 'buyer',
    state: 'SHIPPING',
    delivery: 'SHOP_DELIVERY',
    lines: [
      { slug: 'khay-tra-may-guot-vien-cuon-thu-cong', qty: 1 },
      { slug: 'den-tha-may-dan-mat-cao-d40', qty: 1 },
    ],
    ago: 50,
    steps: [
      ['CONFIRM', 'PREPARING', 'shop'],
      ['START_DELIVERY', 'SHIPPING', 'shop'],
    ],
  },
  {
    code: 'MH-2025-0107',
    buyer: 'buyer',
    state: 'DELIVERED',
    delivery: 'PICKUP',
    lines: [{ slug: 'den-tha-may-dan-mat-cao-d40', qty: 1 }],
    ago: 48,
    deliveredAgo: 24,
    steps: [
      ['CONFIRM', 'PREPARING', 'shop'],
      ['MARK_DELIVERED', 'DELIVERED', 'shop'],
    ],
  },
  {
    code: 'MH-2025-0108',
    buyer: 'buyer',
    state: 'DELIVERED',
    delivery: 'SHOP_DELIVERY',
    lines: [{ slug: 'khay-tra-may-guot-vien-cuon-thu-cong', qty: 1 }],
    ago: 220,
    deliveredAgo: 192,
    steps: [
      ['CONFIRM', 'PREPARING', 'shop'],
      ['START_DELIVERY', 'SHIPPING', 'shop'],
      ['MARK_DELIVERED', 'DELIVERED', 'shop'],
    ],
  },
  {
    code: 'MH-2025-0109',
    buyer: 'buyer',
    state: 'COMPLETED',
    delivery: 'PICKUP',
    lines: [{ slug: 'khay-tra-may-guot-vien-cuon-thu-cong', qty: 1 }],
    ago: 120,
    deliveredAgo: 96,
    steps: [
      ['CONFIRM', 'PREPARING', 'shop'],
      ['MARK_DELIVERED', 'DELIVERED', 'shop'],
      ['CONFIRM_RECEIVED', 'COMPLETED', 'buyer'],
    ],
  },
  {
    code: 'MH-2025-0110',
    buyer: 'buyer',
    state: 'REJECTED',
    delivery: 'SHOP_DELIVERY',
    lines: [{ slug: 'den-tha-may-dan-mat-cao-d40', qty: 2 }],
    ago: 30,
    steps: [['REJECT', 'REJECTED', 'shop', 'Hết nguyên liệu mây đợt này, xưởng xin lỗi.']],
  },
  {
    code: 'MH-2025-0111',
    buyer: 'buyer',
    state: 'CANCELLED',
    delivery: 'PICKUP',
    lines: [{ slug: 'khay-tra-may-guot-vien-cuon-thu-cong', qty: 1 }],
    ago: 80,
    steps: [['CONFIRM_EXPIRED', 'CANCELLED', 'system', 'Xưởng không xác nhận trong 3 ngày']],
  },
  {
    code: 'MH-2025-0112',
    buyer: 'buyer2',
    state: 'PENDING_CONFIRM',
    delivery: 'PICKUP',
    lines: [{ slug: 'khay-tra-may-guot-vien-cuon-thu-cong', qty: 1 }],
    ago: 3,
    confirmDueIn: 69,
  },
  // UC-33: the workshop cancels with damaged items; the buyer and the workshop cancel paid orders.
  {
    code: 'MH-2025-0113',
    buyer: 'buyer',
    state: 'PREPARING',
    delivery: 'SHOP_DELIVERY',
    lines: [
      { slug: 'khay-tra-may-guot-vien-cuon-thu-cong', qty: 3 },
      { slug: 'den-tha-may-dan-mat-cao-d40', qty: 1 },
    ],
    ago: 20,
    steps: [['CONFIRM', 'PREPARING', 'shop']],
  },
  {
    code: 'MH-2025-0114',
    buyer: 'buyer',
    state: 'PENDING_CONFIRM',
    delivery: 'PICKUP',
    lines: [{ slug: 'khay-tra-may-guot-vien-cuon-thu-cong', qty: 2 }],
    ago: 4,
    confirmDueIn: 68,
    online: true,
    steps: [['PAID', 'PENDING_CONFIRM', 'system']],
  },
  {
    code: 'MH-2025-0115',
    buyer: 'buyer',
    state: 'PREPARING',
    delivery: 'SHOP_DELIVERY',
    lines: [{ slug: 'den-tha-may-dan-mat-cao-d40', qty: 1 }],
    ago: 22,
    online: true,
    steps: [
      ['PAID', 'PENDING_CONFIRM', 'system'],
      ['CONFIRM', 'PREPARING', 'shop'],
    ],
  },
];

/** History time of step `i`: an hour apart after creation, then after delivery; expiry at 72 h. */
function stepTime(
  action: string,
  i: number,
  createdAt: Date,
  deliveredAt: Date | null,
  all: readonly (readonly unknown[])[],
) {
  if (action === 'CONFIRM_EXPIRED') return new Date(createdAt.getTime() + 72 * HOUR);
  const delivered = all.findIndex((step) => step[0] === 'MARK_DELIVERED');
  if (deliveredAt && delivered >= 0 && i >= delivered) {
    return new Date(deliveredAt.getTime() + (i - delivered) * HOUR);
  }
  return new Date(createdAt.getTime() + i * HOUR);
}

/** Removes the sample orders (giving their held stock back) and creates them again from now. */
async function seedOrders() {
  const shop = await prisma.shop.findUnique({
    where: { slug: 'xuong-may-tre-dan-phu-vinh-gia-truyen' },
    select: { id: true, ownerId: true, address: true },
  });
  if (!shop) return;
  const buyers = {
    buyer: await prisma.account.findUniqueOrThrow({ where: { email: 'buyer@vcraft.vn' } }),
    buyer2: await prisma.account.findUniqueOrThrow({ where: { email: 'buyer2@vcraft.vn' } }),
  };
  const products = new Map(
    (await prisma.product.findMany({ where: { shopId: shop.id } })).map((p) => [p.slug, p]),
  );
  const now = Date.now();

  await prisma.$transaction(async (tx) => {
    const old = await tx.order.findMany({
      where: { code: { startsWith: SEED_ORDER_PREFIX } },
      include: { lines: true },
    });
    for (const line of old.flatMap((o) => o.lines)) {
      const held = line.quantity - line.restockedQty;
      if (line.productId && held > 0) {
        await tx.product.update({
          where: { id: line.productId },
          data: { availableQty: { increment: held } },
        });
      }
    }
    // Refunds block deleting their payment (onDelete: Restrict), so they go first.
    await tx.refund.deleteMany({ where: { payment: { orderId: { in: old.map((o) => o.id) } } } });
    await tx.order.deleteMany({ where: { id: { in: old.map((o) => o.id) } } });

    for (const seed of ORDERS) {
      const buyer = buyers[seed.buyer];
      const fee = seed.delivery === 'SHOP_DELIVERY' ? 35000 : 0;
      const lines = seed.lines.map((l) => {
        const p = products.get(l.slug)!;
        return { product: p, qty: l.qty, price: Number(p.price) };
      });
      const amount = lines.reduce((sum, l) => sum + l.price * l.qty, 0) + fee;
      const released = seed.state === 'REJECTED' || seed.state === 'CANCELLED';
      const createdAt = new Date(now - seed.ago * HOUR);
      const deliveredAt =
        seed.deliveredAgo !== undefined ? new Date(now - seed.deliveredAgo * HOUR) : null;
      const paid = deliveredAt !== null || seed.online === true;
      const actor = { buyer: buyer.id, shop: shop.ownerId, system: null };
      const steps = seed.steps ?? [];

      await tx.order.create({
        data: {
          kind: 'READY',
          buyerId: buyer.id,
          shopId: shop.id,
          code: seed.code,
          state: seed.state,
          paymentMethod: seed.online ? PaymentMethod.ZALOPAY : PaymentMethod.COD,
          paymentState: paid ? PaymentState.PAID : PaymentState.UNPAID,
          deliveryMethod: seed.delivery,
          recipientSnapshot: {
            fullName: buyer.fullName,
            phone: buyer.phone ?? '0987654321',
            ...(seed.delivery === 'SHOP_DELIVERY'
              ? {
                  provinceCode: '01',
                  provinceName: 'Thành phố Hà Nội',
                  wardCode: '00004',
                  wardName: 'Phường Ba Đình',
                  addressDetail: 'Số 12, ngõ 5, phố Đội Cấn',
                }
              : {}),
          },
          deliverySnapshot: { method: seed.delivery, fee, shopAddress: shop.address },
          note: seed.note ?? null,
          amount: BigInt(amount),
          confirmDueAt:
            seed.confirmDueIn !== undefined
              ? new Date(now + seed.confirmDueIn * HOUR)
              : new Date(createdAt.getTime() + 72 * HOUR),
          deliveredAt,
          balanceCollectedAt: seed.online ? null : deliveredAt,
          ...(seed.online
            ? {
                paymentAttempts: {
                  create: {
                    provider: 'mock',
                    reference: `SEED${seed.code.replace(/\D/g, '')}`,
                    purpose: 'FULL_ORDER',
                    amount: BigInt(amount),
                    status: 'SUCCEEDED',
                    createdAt: new Date(createdAt.getTime() + 60_000),
                  },
                },
              }
            : {}),
          createdAt,
          lines: {
            create: lines.map((l) => ({
              productId: l.product.id,
              productSnapshot: { name: l.product.name, slug: l.product.slug, image: null },
              quantity: l.qty,
              unitPrice: BigInt(l.price),
              restockedQty: released ? l.qty : 0,
            })),
          },
          events: {
            create: [
              ['CREATED', seed.online ? 'PENDING_PAYMENT' : 'PENDING_CONFIRM', 'buyer'] as const,
              ...steps,
            ].map(([action, toState, who, reason], i, all) => ({
              actorId: actor[who],
              action,
              fromState: i === 0 ? null : all[i - 1][1],
              toState,
              reason: reason ?? null,
              occurredAt: stepTime(action, i, createdAt, deliveredAt, all),
            })),
          },
        },
      });
      if (!released) {
        for (const l of lines) {
          await tx.product.update({
            where: { id: l.product.id },
            data: { availableQty: { decrement: l.qty } },
          });
        }
      }
    }
  });
}

const SEED_RFQ_PREFIX = 'YC-2025-01';

/** Quotes that need a deposit, ready for buyer@vcraft.vn to accept (UC-20, UC-33 Alt-20). */
const DEPOSIT_RFQS = [
  { code: 'YC-2025-0101', name: 'Giỏ mây quai tre, cao 30 cm', qty: 20, price: 85000, percent: 30 },
  {
    code: 'YC-2025-0102',
    name: 'Đèn mây thả trần, rộng 50 cm',
    qty: 4,
    price: 450000,
    percent: 50,
  },
];

/** Removes the sample requests with the orders made from them, then creates them again from now. */
async function seedDepositQuotes() {
  const shop = await prisma.shop.findUnique({
    where: { slug: 'xuong-may-tre-dan-phu-vinh-gia-truyen' },
    select: { id: true, ownerId: true },
  });
  if (!shop) return;
  const buyer = await prisma.account.findUniqueOrThrow({ where: { email: 'buyer@vcraft.vn' } });
  const now = Date.now();
  await prisma.$transaction(async (tx) => {
    const made = { rfq: { code: { startsWith: SEED_RFQ_PREFIX } } };
    await tx.lot.deleteMany({ where: { order: made } });
    await tx.refund.deleteMany({ where: { payment: { order: made } } });
    await tx.order.deleteMany({ where: made });
    await tx.rfq.deleteMany({ where: made.rfq });
    for (const seed of DEPOSIT_RFQS) {
      const sentAt = new Date(now - 24 * HOUR);
      await tx.rfq.create({
        data: {
          code: seed.code,
          buyerId: buyer.id,
          source: 'DIRECT_SHOP',
          targetShopId: shop.id,
          specifications: seed.name,
          quantity: seed.qty,
          unit: 'chiếc',
          deliveryMethod: 'PICKUP',
          status: 'RECEIVING_QUOTES',
          firstSentAt: sentAt,
          createdAt: sentAt,
          deadline: new Date(now + 7 * 24 * HOUR),
          events: {
            create: [
              { actorId: buyer.id, action: 'SENT', toState: 'SENT', occurredAt: sentAt },
              {
                actorId: shop.ownerId,
                action: 'FIRST_QUOTE',
                fromState: 'SENT',
                toState: 'RECEIVING_QUOTES',
                occurredAt: new Date(sentAt.getTime() + HOUR),
              },
            ],
          },
          invitations: {
            create: {
              shopId: shop.id,
              status: 'QUOTED',
              quotes: {
                create: {
                  unitPrice: BigInt(seed.price),
                  leadTime: 14,
                  depositPercent: seed.percent,
                  depositDeadlineDays: 3,
                  validUntil: new Date(now + 10 * 24 * HOUR),
                  createdAt: new Date(sentAt.getTime() + HOUR),
                },
              },
            },
          },
        },
      });
    }
  });
}

interface PublicFiles {
  put(key: string, body: Buffer, contentType: string): Promise<unknown>;
  remove(key: string): Promise<unknown>;
}

/** The public bucket of STORAGE_DRIVER; null when it is not configured, then images are left out. */
function publicFiles(): PublicFiles | null {
  if (process.env.STORAGE_DRIVER === 'gcs' && process.env.GCS_PUBLIC_BUCKET) {
    const bucket = new Storage().bucket(process.env.GCS_PUBLIC_BUCKET);
    return {
      put: (key, body, contentType) =>
        bucket.file(key).save(body, { resumable: false, contentType }),
      remove: (key) => bucket.file(key).delete({ ignoreNotFound: true }),
    };
  }
  if (process.env.STORAGE_DRIVER !== 'minio' || !process.env.MINIO_ENDPOINT) return null;
  const bucket = process.env.MINIO_PUBLIC_BUCKET ?? 'vcraft-public';
  const client = new MinioClient({
    endPoint: process.env.MINIO_ENDPOINT,
    port: Number(process.env.MINIO_PORT ?? 9000),
    useSSL: process.env.MINIO_USE_SSL === 'true',
    accessKey: process.env.MINIO_ACCESS_KEY ?? '',
    secretKey: process.env.MINIO_SECRET_KEY ?? '',
  });
  return {
    put: (key, body, contentType) =>
      client.putObject(bucket, key, body, body.length, { 'Content-Type': contentType }),
    remove: (key) => client.removeObject(bucket, key),
  };
}

/**
 * Adds the catalog products that are missing, then an illustration to each one without an image.
 * Existing products are left alone, so edits made in the app survive another run.
 */
async function seedCatalog(categoryIds: string[]) {
  const shops = await prisma.shop.findMany({
    where: { slug: { in: [...new Set(CATALOG_PRODUCTS.map((p) => p.shopSlug))] } },
    select: { id: true, slug: true },
  });
  const shopIds = new Map(shops.map((s) => [s.slug, s.id]));
  const now = Date.now();
  await prisma.product.createMany({
    skipDuplicates: true,
    data: CATALOG_PRODUCTS.flatMap((p, i) => {
      const shopId = shopIds.get(p.shopSlug);
      if (!shopId) return [];
      return {
        shopId,
        categoryId: categoryIds[p.category],
        name: p.name,
        slug: p.slug,
        description: p.description,
        kind: p.kind,
        price: p.price === null ? null : BigInt(p.price),
        availableQty: p.qty,
        visibility: ProductVisibility.PUBLISHED,
        everPublished: true,
        // Spread over the past weeks and mixed between workshops, so "newest" lists look real.
        createdAt: new Date(now - (((i * 37) % CATALOG_PRODUCTS.length) + 1) * 9 * HOUR),
      };
    }),
  });

  const files = publicFiles();
  if (!files) return;
  const seeds = [
    ...SHOPS.flatMap((s) => s.products.map((p) => ({ slug: p.slug, category: p.category }))),
    ...CATALOG_PRODUCTS,
  ];
  const products = await prisma.product.findMany({
    where: { slug: { in: seeds.map((p) => p.slug) } },
    select: { id: true, slug: true },
  });
  const productIds = new Map(products.map((p) => [p.slug, p.id]));
  const withImage = await prisma.asset.findMany({
    where: { ownerKind: 'PRODUCT', ownerId: { in: products.map((p) => p.id) } },
    select: { ownerId: true },
  });
  const done = new Set(withImage.map((a) => a.ownerId));
  for (const [i, seed] of seeds.entries()) {
    const ownerId = productIds.get(seed.slug);
    if (!ownerId || done.has(ownerId)) continue;
    const objectKey = `product/seed/${ownerId}.webp`;
    const thumbnailKey = `product/seed/${ownerId}_thumb.webp`;
    const [body, thumbnail] = await Promise.all([
      productImage(seed.category, i, 1000),
      productImage(seed.category, i, 640),
    ]);
    try {
      await files.put(objectKey, body, 'image/webp');
      await files.put(thumbnailKey, thumbnail, 'image/webp');
    } catch (err) {
      console.warn(
        `Product images not uploaded (${(err as Error).message}); seeding without them.`,
      );
      return;
    }
    await prisma.asset.create({
      data: {
        objectKey,
        thumbnailKey,
        originalFilename: `${seed.slug}.webp`,
        mime: 'image/webp',
        size: body.length,
        ownerKind: 'PRODUCT',
        ownerId,
        purpose: 'GALLERY',
      },
    });
  }
}

/**
 * Gives each sample workshop without photos the ones listed in SHOP_PHOTOS. Workshops that already
 * have a photo are left alone. Sources and licences: seed-images/README.md.
 */
async function seedShopPhotos() {
  const files = publicFiles();
  if (!files) return;
  const shops = await prisma.shop.findMany({
    where: { slug: { in: Object.keys(SHOP_PHOTOS) } },
    select: { id: true, slug: true },
  });
  const withPhoto = await prisma.asset.findMany({
    where: { ownerKind: 'SHOP', purpose: 'GALLERY', ownerId: { in: shops.map((s) => s.id) } },
    select: { ownerId: true },
  });
  const done = new Set(withPhoto.map((a) => a.ownerId));
  for (const shop of shops) {
    if (done.has(shop.id)) continue;
    for (const [position, name] of SHOP_PHOTOS[shop.slug].entries()) {
      const objectKey = `shop/seed/${shop.id}_${position}.webp`;
      const thumbnailKey = `shop/seed/${shop.id}_${position}_thumb.webp`;
      const body = await readFile(join(__dirname, 'seed-images', name));
      const thumbnail = await sharp(body).resize({ width: 640 }).webp({ quality: 80 }).toBuffer();
      try {
        await files.put(objectKey, body, 'image/webp');
        await files.put(thumbnailKey, thumbnail, 'image/webp');
      } catch (err) {
        console.warn(`Shop photos not uploaded (${(err as Error).message}); seeding without them.`);
        return;
      }
      await prisma.asset.create({
        data: {
          objectKey,
          thumbnailKey,
          originalFilename: name,
          mime: 'image/webp',
          size: body.length,
          ownerKind: 'SHOP',
          ownerId: shop.id,
          purpose: 'GALLERY',
          position,
        },
      });
    }
  }
}

/** A certificate-like PNG drawn from SVG, so the seed needs no binary files. */
function certificateImage(title: string, color: string) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="700">
    <rect width="1000" height="700" fill="#fbf8ef"/>
    <rect x="30" y="30" width="940" height="640" fill="none" stroke="${color}" stroke-width="10"/>
    <rect x="55" y="55" width="890" height="590" fill="none" stroke="${color}" stroke-width="2"/>
    <text x="500" y="190" font-family="Arial" font-size="40" text-anchor="middle" fill="${color}">GIẤY CHỨNG NHẬN</text>
    <text x="500" y="320" font-family="Arial" font-size="34" font-weight="bold" text-anchor="middle" fill="#1d2b22">${title}</text>
    <text x="500" y="420" font-family="Arial" font-size="26" text-anchor="middle" fill="#4a5a50">Cấp cho: Xưởng Mây Tre Đan Phú Vinh Gia Truyền</text>
    <circle cx="790" cy="560" r="60" fill="none" stroke="#b3261e" stroke-width="6"/>
    <text x="790" y="568" font-family="Arial" font-size="20" text-anchor="middle" fill="#b3261e">ĐÃ KÝ</text>
  </svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

/**
 * UC-02 Alt-05, Alt-06 test data. UC-07 (where workshops send these) is not built yet, so the seed
 * puts back the sample shops' name, address and pin, then recreates two pending change requests, one
 * rejected request and three certificates with an image each. Images are uploaded only when
 * a storage driver is configured; otherwise the certificates have no image.
 */
async function seedModeration(reviewerId: string) {
  const [main, paused] = await Promise.all([
    prisma.shop.findUnique({ where: { slug: SHOPS[0].slug } }),
    prisma.shop.findUnique({ where: { slug: SHOPS[2].slug } }),
  ]);
  if (!main || !paused) return;
  for (const [shop, seed] of [
    [main, SHOPS[0]],
    [paused, SHOPS[2]],
  ] as const) {
    await prisma.shop.update({
      where: { id: shop.id },
      data: {
        name: seed.name,
        address: seed.address,
        latitude: new Prisma.Decimal(seed.latitude),
        longitude: new Prisma.Decimal(seed.longitude),
      },
    });
  }

  await prisma.shopChange.deleteMany({ where: { shopId: { in: [main.id, paused.id] } } });
  const now = Date.now();
  await prisma.shopChange.createMany({
    data: [
      {
        shopId: main.id,
        proposedName: 'Xưởng Mây Tre Phú Vinh Gia Truyền 1990',
        status: 'REJECTED',
        reviewerId,
        reason: 'Tên mới chứa năm thành lập, chưa có giấy tờ chứng minh năm 1990.',
        createdAt: new Date(now - 240 * HOUR),
        decidedAt: new Date(now - 216 * HOUR),
      },
      {
        shopId: main.id,
        proposedAddress: 'Xóm Đình, Thôn Phú Vinh, Xã Phú Nghĩa, Huyện Chương Mỹ, Hà Nội',
        proposedLatitude: new Prisma.Decimal(20.9181),
        proposedLongitude: new Prisma.Decimal(105.6915),
        createdAt: new Date(now - 26 * HOUR),
      },
      {
        shopId: paused.id,
        proposedName: 'Xưởng Lục Bình Hùng Phát Phú Vinh',
        createdAt: new Date(now - 5 * HOUR),
      },
    ],
  });

  const old = await prisma.certificate.findMany({
    where: { shopId: main.id },
    select: { id: true },
  });
  const oldAssets = await prisma.asset.findMany({
    where: { ownerKind: 'CERTIFICATE', ownerId: { in: old.map((c) => c.id) } },
  });
  const files = publicFiles();
  for (const asset of oldAssets) {
    await files?.remove(asset.objectKey).catch(() => undefined);
  }
  await prisma.asset.deleteMany({ where: { id: { in: oldAssets.map((a) => a.id) } } });
  await prisma.certificate.deleteMany({ where: { shopId: main.id } });

  const certificates = [
    { title: 'Chứng nhận Làng nghề truyền thống Phú Vinh', color: '#1f6442', verified: false },
    { title: 'Nghệ nhân Ưu tú ngành mây tre đan', color: '#9a580c', verified: false },
    { title: 'Sản phẩm OCOP 3 sao: Đèn mây đan', color: '#1d4e89', verified: true },
  ];
  for (const [i, c] of certificates.entries()) {
    const certificate = await prisma.certificate.create({
      data: {
        shopId: main.id,
        title: c.title,
        verification: c.verified ? 'VERIFIED' : 'SELF_PROVIDED',
        verifiedBy: c.verified ? reviewerId : null,
        verifiedAt: c.verified ? new Date(now - 72 * HOUR) : null,
      },
    });
    if (!files) continue;
    const body = await certificateImage(c.title, c.color);
    const objectKey = `certificates/seed/${certificate.id}.png`;
    try {
      await files.put(objectKey, body, 'image/png');
    } catch (err) {
      console.warn(
        `Certificate image not uploaded (${(err as Error).message}); seeding without it.`,
      );
      continue;
    }
    await prisma.asset.create({
      data: {
        objectKey,
        originalFilename: `chung-nhan-${i + 1}.png`,
        mime: 'image/png',
        size: body.length,
        ownerKind: 'CERTIFICATE',
        ownerId: certificate.id,
        purpose: 'GALLERY',
      },
    });
  }
}

async function main() {
  const categories = await seedCategories();

  if (isProduction && !isDemoSite) {
    const email = process.env.SEED_SUPER_ADMIN_EMAIL;
    const password = process.env.SEED_SUPER_ADMIN_PASSWORD;
    if (!email || !password || password.length < 12) {
      throw new Error(
        'Production seed needs SEED_SUPER_ADMIN_EMAIL and SEED_SUPER_ADMIN_PASSWORD (12+ chars).',
      );
    }
    await seedSuperAdmin(email, password);
    console.log('Production seed completed: categories + SUPER_ADMIN.');
    return;
  }

  const password = isDemoSite ? process.env.SEED_DEMO_PASSWORD : DEV_PASSWORD;
  if (!password || (isDemoSite && (password.length < 12 || password === DEV_PASSWORD))) {
    throw new Error('SEED_DEMO=true needs its own SEED_DEMO_PASSWORD (12+ chars).');
  }
  const passwordHash = await bcrypt.hash(password, 10);
  const superAdmin = await seedSuperAdmin('admin@vcraft.vn', password);
  for (const admin of ADMINS) await upsertAccount(admin, passwordHash);
  for (const buyer of BUYERS) await upsertAccount(buyer, passwordHash);
  await seedPendingApplication(PENDING_APPLICANT, passwordHash);
  const catalogShops: ShopSeed[] = CATALOG_SHOPS.map(({ email, fullName, phone, ...shop }) => ({
    ...shop,
    owner: { email, fullName, phone, accountType: AccountType.ARTISAN },
    products: [],
  }));
  for (const shop of [...SHOPS, ...catalogShops]) {
    await seedShop(
      shop,
      superAdmin.id,
      passwordHash,
      categories.map((c) => c.id),
    );
  }
  await seedCatalog(categories.map((c) => c.id));
  await seedShopPhotos();
  await seedOrders();
  await seedDepositQuotes();
  await seedModeration(superAdmin.id);

  console.log(
    `Sample data loaded. All demo accounts use ${isDemoSite ? 'SEED_DEMO_PASSWORD' : `the password ${DEV_PASSWORD}`}.`,
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
