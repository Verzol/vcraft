/**
 * Seed data. Idempotent: safe to run again at any time (`npm run db:seed`).
 *
 * - development / test: demo accounts for every role, 3 shops (ACTIVE / PREPARING / PAUSED),
 *   categories and products. Every demo account uses the password DEV_PASSWORD below.
 * - production: only the categories and the single SUPER_ADMIN, whose credentials come from
 *   SEED_SUPER_ADMIN_EMAIL / SEED_SUPER_ADMIN_PASSWORD (never a hard-coded password).
 */
import {
  AccountType,
  AdminStatus,
  ApplicationStatus,
  CategoryStatus,
  DeliveryMethod,
  PermissionGroup,
  Prisma,
  PrismaClient,
  ProductKind,
  ProductVisibility,
  ShopStatus,
  VisitMode,
} from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();
const DEV_PASSWORD = 'Vcraft@2026';
const isProduction = process.env.NODE_ENV === 'production';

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

async function main() {
  const categories = await seedCategories();

  if (isProduction) {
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

  const passwordHash = await bcrypt.hash(DEV_PASSWORD, 10);
  const superAdmin = await seedSuperAdmin('admin@vcraft.vn', DEV_PASSWORD);
  for (const admin of ADMINS) await upsertAccount(admin, passwordHash);
  for (const buyer of BUYERS) await upsertAccount(buyer, passwordHash);
  await seedPendingApplication(PENDING_APPLICANT, passwordHash);
  for (const shop of SHOPS) {
    await seedShop(
      shop,
      superAdmin.id,
      passwordHash,
      categories.map((c) => c.id),
    );
  }

  console.log(`Development seed completed. All demo accounts use the password ${DEV_PASSWORD}.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
