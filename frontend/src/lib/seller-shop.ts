/** UC-07 shop profile: API calls, field rules and copy shared by /seller/shop. */
import { apiFetch } from "./api-client";

export type ShopStatus = "PREPARING" | "ACTIVE" | "PAUSED";
export type DeliveryMethod = "PICKUP" | "SHOP_DELIVERY" | "GHN";
export type CertificateVerification = "SELF_PROVIDED" | "VERIFIED";

export interface ShopImage {
  id: string;
  originalFilename: string;
  size: number;
  url: string;
  thumbnailUrl: string | null;
}

export interface ShopCertificate {
  id: string;
  title: string;
  verification: CertificateVerification;
  verifiedAt: string | null;
  version: number;
  images: ShopImage[];
}

export interface ShopDeliveryOption {
  method: DeliveryMethod;
  enabled: boolean;
  fee: number;
}

export interface PendingShopChange {
  id: string;
  proposedName: string | null;
  proposedAddress: string | null;
  proposedLatitude: number | null;
  proposedLongitude: number | null;
  createdAt: string;
}

/** UC-07 Alt-08: the latest rejected request, shown until dismissed, superseded or 14 days old. */
export interface RejectedShopChange {
  id: string;
  proposedName: string | null;
  proposedAddress: string | null;
  proposedLatitude: number | null;
  proposedLongitude: number | null;
  reason: string | null;
  decidedAt: string;
}

export interface SellerShop {
  id: string;
  slug: string;
  status: ShopStatus;
  name: string;
  address: string;
  latitude: number | null;
  longitude: number | null;
  startedYear: number | null;
  story: string | null;
  publicPhones: string[];
  avatar: ShopImage | null;
  photos: ShopImage[];
  certificates: ShopCertificate[];
  deliveryOptions: ShopDeliveryOption[];
  hasListedReadyProducts: boolean;
  pendingChange: PendingShopChange | null;
  lastRejectedChange: RejectedShopChange | null;
}

export interface UpdateShopInput {
  story?: string | null;
  startedYear?: number | null;
  publicPhones?: string[];
  avatarAssetId?: string | null;
  photoAssetIds?: string[];
  certificates?: { id?: string; title: string; assetIds: string[] }[];
  deliveryOptions?: {
    method: DeliveryMethod;
    enabled: boolean;
    fee?: number;
  }[];
}

export interface ShopChangeInput {
  proposedName?: string;
  proposedAddress?: string;
  proposedLatitude?: number;
  proposedLongitude?: number;
}

/** UC-07 Data Fields. */
export const LIMITS = {
  name: 150,
  address: 200,
  story: 2000,
  publicPhones: 3,
  photos: 10,
  certificates: 5,
  certificateTitle: 150,
  certificateImages: 3,
  shopDeliveryFee: 1_000_000,
  imageBytes: 10 * 1024 * 1024,
} as const;
export const IMAGE_ACCEPT = "image/jpeg,image/png,image/webp";
export const MIN_STARTED_YEAR = 1900;
const VN_PHONE = /^0\d{9}$/;

export const ERR = {
  INVALID_INFO: "ERR-UC07-01",
  INVALID_IMAGE: "ERR-UC07-02",
  CHANGE_PENDING: "ERR-UC07-03",
  NO_DELIVERY: "ERR-UC07-04",
  FORBIDDEN: "ERR-UC07-05",
} as const;

export const MESSAGES = {
  [ERR.INVALID_INFO]:
    "Thông tin chưa hợp lệ. Vui lòng kiểm tra các trường được đánh dấu.",
  [ERR.INVALID_IMAGE]:
    "Ảnh không hợp lệ. Chỉ chấp nhận JPG, PNG, WebP, tối đa 10 MB.",
  [ERR.CHANGE_PENDING]:
    "Yêu cầu đổi tên hoặc địa chỉ trước đó đang chờ BQL duyệt. Vui lòng chờ kết quả.",
  [ERR.NO_DELIVERY]:
    "Gian hàng đang bán hàng có sẵn nên cần ít nhất một phương thức giao.",
  [ERR.FORBIDDEN]: "Bạn không có quyền thực hiện thao tác này.",
} as const;

export const STATUS_LABEL: Record<ShopStatus, string> = {
  PREPARING: "Đang chuẩn bị",
  ACTIVE: "Đang hoạt động",
  PAUSED: "Tạm ngừng",
};

/** BR-5 labels. */
export const VERIFICATION_LABEL: Record<CertificateVerification, string> = {
  SELF_PROVIDED: "Do xưởng cung cấp",
  VERIFIED: "BQL đã xác minh",
};

export const DELIVERY_LABEL: Record<DeliveryMethod, string> = {
  PICKUP: "Nhận tại xưởng",
  SHOP_DELIVERY: "Xưởng tự giao",
  GHN: "Giao Hàng Nhanh (GHN)",
};

export const getSellerShop = () => apiFetch<SellerShop>("/seller/shop");

export const updateSellerShop = (input: UpdateShopInput) =>
  apiFetch<SellerShop>("/seller/shop", { method: "PATCH", body: input });

export const requestShopChange = (input: ShopChangeInput) =>
  apiFetch<SellerShop>("/seller/shop/change-requests", {
    method: "POST",
    body: input,
  });

export const acknowledgeShopChange = (id: string) =>
  apiFetch<SellerShop>(`/seller/shop/change-requests/${id}/acknowledge`, {
    method: "POST",
  });

/** Uploads one shop or certificate image; saving the form afterwards attaches it (BR-7 thumbnail). */
export async function uploadShopImage(
  file: File,
  target: "AVATAR" | "GALLERY" | "CERTIFICATE",
  signal?: AbortSignal,
) {
  const form = new FormData();
  form.append("file", file);
  form.append("ownerKind", target === "CERTIFICATE" ? "CERTIFICATE" : "SHOP");
  form.append("purpose", target === "AVATAR" ? "AVATAR" : "GALLERY");
  return apiFetch<ShopImage>("/assets/upload", {
    method: "POST",
    body: form,
    signal,
  });
}

/** Field key → inline message. Keys follow the API `details.fields` keys (e.g. `publicPhones.1`). */
export type FieldErrors = Record<string, string>;

const SERVER_COPY: Record<string, string> = {
  required: "Vui lòng nhập trường này.",
  tooLong: "Nội dung quá dài.",
  tooMany: "Vượt số lượng cho phép.",
  invalid: "Giá trị không hợp lệ.",
  duplicate: "Bị trùng.",
  unchanged: "Chưa có thay đổi nào để gửi duyệt.",
  notFound: "Không tìm thấy, vui lòng tải lại trang.",
};

const FIELD_COPY: Record<string, Partial<Record<string, string>>> = {
  story: { tooLong: `Tối đa ${LIMITS.story} ký tự.` },
  startedYear: { invalid: `Nhập năm từ ${MIN_STARTED_YEAR} đến năm hiện tại.` },
  publicPhones: { tooMany: `Tối đa ${LIMITS.publicPhones} số.` },
  phone: {
    invalid: "Số di động gồm 10 chữ số, bắt đầu bằng 0.",
    duplicate: "Số này đã nhập ở trên.",
  },
  proposedName: { required: "Nhập tên xưởng." },
  proposedAddress: { required: "Nhập địa chỉ xưởng." },
  proposedLatitude: { invalid: "Đặt ghim vị trí mới trên bản đồ." },
  proposedLongitude: { invalid: "Đặt ghim vị trí mới trên bản đồ." },
  fee: {
    invalid: "Phí giao từ 0 đến 1.000.000 đ.",
    required: "Nhập phí giao.",
  },
};

/** Maps API `details.fields` to inline copy. */
export function serverFieldErrors(
  fields: Record<string, string> | undefined,
): FieldErrors {
  const out: FieldErrors = {};
  for (const [key, reason] of Object.entries(fields ?? {})) {
    const group = key.startsWith("publicPhones.")
      ? "phone"
      : key.endsWith(".fee")
        ? "fee"
        : key;
    out[key] =
      FIELD_COPY[group]?.[reason] ?? SERVER_COPY[reason] ?? SERVER_COPY.invalid;
  }
  return out;
}

export interface ShopFormValues {
  name: string;
  address: string;
  pin: { lat: number; lng: number } | null;
  startedYear: string;
  story: string;
  phones: string[];
  certificates: {
    key: string;
    id?: string;
    title: string;
    assetIds: string[];
  }[];
  delivery: Record<DeliveryMethod, { enabled: boolean; fee: number | null }>;
}

/** Same rules as SellerShopService, so most mistakes are marked before the request. */
export function validateShopForm(
  v: ShopFormValues,
  current: SellerShop,
): FieldErrors {
  const errors: FieldErrors = {};
  const name = v.name.trim();
  const address = v.address.trim();
  if (!name) errors.proposedName = FIELD_COPY.proposedName.required!;
  if (!address) errors.proposedAddress = FIELD_COPY.proposedAddress.required!;
  if (address && address !== current.address && !v.pin) {
    errors.proposedLatitude = FIELD_COPY.proposedLatitude.invalid!;
  }

  const year = v.startedYear.trim();
  if (
    year &&
    (Number(year) < MIN_STARTED_YEAR || Number(year) > new Date().getFullYear())
  ) {
    errors.startedYear = FIELD_COPY.startedYear.invalid!;
  }
  if (v.story.trim().length > LIMITS.story)
    errors.story = FIELD_COPY.story.tooLong!;

  const seen = new Set<string>();
  v.phones.forEach((raw, i) => {
    const phone = raw.trim();
    if (!VN_PHONE.test(phone))
      errors[`publicPhones.${i}`] = FIELD_COPY.phone.invalid!;
    else if (seen.has(phone))
      errors[`publicPhones.${i}`] = FIELD_COPY.phone.duplicate!;
    seen.add(phone);
  });

  v.certificates.forEach((c, i) => {
    if (!c.title.trim())
      errors[`certificates.${i}.title`] = "Nhập tên chứng nhận.";
    if (c.assetIds.length === 0)
      errors[`certificates.${i}.assetIds`] = "Thêm ít nhất 1 ảnh.";
  });

  const ship = v.delivery.SHOP_DELIVERY;
  if (
    ship.enabled &&
    (ship.fee === null || ship.fee < 0 || ship.fee > LIMITS.shopDeliveryFee)
  ) {
    errors["deliveryOptions.SHOP_DELIVERY.fee"] = FIELD_COPY.fee.invalid!;
  }
  return errors;
}
