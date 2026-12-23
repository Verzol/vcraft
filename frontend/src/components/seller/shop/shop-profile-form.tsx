"use client";

import { ArrowLeft, Eye, Plus, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Alert } from "@/components/arc/alert/alert";
import { Badge } from "@/components/arc/badge/badge";
import { Button } from "@/components/arc/button/button";
import {
  FileDropzone,
  type FileDropzoneItem,
  type FileDropzoneUpload,
} from "@/components/arc/file-dropzone/file-dropzone";
import { Input } from "@/components/arc/input/input";
import { MoneyInput } from "@/components/arc/money-input/money-input";
import { Switch } from "@/components/arc/switch/switch";
import { Textarea } from "@/components/arc/textarea/textarea";
import { useToastStack } from "@/components/arc/toast-stack/toast-stack";
import { LoadingState } from "@/components/layout/loading-state";
import { MapPinPicker, type LatLng } from "@/components/map/map-pin-picker";
import {
  ShopPublicView,
  type PublicShopData,
  type PublicShopImage,
} from "@/components/storefront/shop/shop-public-view";
import { ApiError } from "@/lib/api-client";
import {
  DELIVERY_LABEL,
  ERR,
  getSellerShop,
  IMAGE_ACCEPT,
  LIMITS,
  MESSAGES,
  acknowledgeShopChange,
  requestShopChange,
  serverFieldErrors,
  STATUS_LABEL,
  updateSellerShop,
  uploadShopImage,
  validateShopForm,
  VERIFICATION_LABEL,
  type DeliveryMethod,
  type FieldErrors,
  type SellerShop,
  type ShopFormValues,
  type ShopImage,
  type UpdateShopInput,
} from "@/lib/seller-shop";

type Image = {
  assetId: string;
  name: string;
  size: number;
  url: string;
  preview: string;
};
type CertForm = ShopFormValues["certificates"][number] & { images: Image[] };
type Values = Omit<ShopFormValues, "certificates"> & {
  avatar: Image | null;
  photos: Image[];
  certificates: CertForm[];
};

const toImage = (img: ShopImage): Image => ({
  assetId: img.id,
  name: img.originalFilename,
  size: img.size,
  url: img.url,
  preview: img.thumbnailUrl ?? img.url,
});

const dropzoneItems = (list: Image[]): FileDropzoneItem[] =>
  list.map((img) => ({
    id: img.assetId,
    name: img.name,
    size: img.size,
    status: "uploaded",
    preview: img.preview,
  }));

let keySeq = 0;
const newKey = () => `cert-${(keySeq += 1)}`;

function valuesFrom(shop: SellerShop): Values {
  const delivery = Object.fromEntries(
    shop.deliveryOptions.map((o) => [
      o.method,
      { enabled: o.enabled, fee: o.fee },
    ]),
  ) as Values["delivery"];
  return {
    name: shop.name,
    address: shop.address,
    pin:
      shop.latitude !== null && shop.longitude !== null
        ? { lat: shop.latitude, lng: shop.longitude }
        : null,
    startedYear: shop.startedYear ? String(shop.startedYear) : "",
    story: shop.story ?? "",
    phones: shop.publicPhones.length ? shop.publicPhones : [""],
    avatar: shop.avatar ? toImage(shop.avatar) : null,
    photos: shop.photos.map(toImage),
    certificates: shop.certificates.map((c) => ({
      key: c.id,
      id: c.id,
      title: c.title,
      assetIds: c.images.map((i) => i.id),
      images: c.images.map(toImage),
    })),
    delivery,
  };
}

/** UC-07: the artisan edits the shop profile, previews it (Alt-07) and saves. */
export function ShopProfileForm() {
  const [shop, setShop] = useState<SellerShop | null>(null);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    getSellerShop()
      .then(setShop)
      .catch((err: unknown) =>
        setLoadError(
          err instanceof ApiError
            ? err.message
            : "Không tải được gian hàng. Vui lòng thử lại.",
        ),
      );
  }, []);

  if (loadError) return <Alert tone="danger" title={loadError} />;
  if (!shop) return <LoadingState size="section" />;
  return <Editor initial={shop} />;
}

function Editor({ initial }: { initial: SellerShop }) {
  const { toast } = useToastStack();
  const [shop, setShop] = useState(initial);
  const [values, setValues] = useState<Values>(() => valuesFrom(initial));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState("");
  const [uploading, setUploading] = useState(0);
  const [saving, setSaving] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  // Dropzone row id → asset id, for rows uploaded in this visit (restored rows use the asset id).
  const rowAsset = useRef(new Map<string, string>());

  const pending = shop.pendingChange;
  const rejected = shop.lastRejectedChange;
  const [acknowledging, setAcknowledging] = useState(false);

  // The NT-UC02-05 link opens /seller/shop#shop-change; the banner renders after the data loads.
  useEffect(() => {
    if (window.location.hash === '#shop-change') {
      document.getElementById('shop-change')?.scrollIntoView({ behavior: 'smooth' });
    }
  }, []);
  const nameChanged = values.name.trim() !== shop.name;
  const addressChanged = values.address.trim() !== shop.address;

  const set = <K extends keyof Values>(
    key: K,
    value: Values[K],
    ...clear: string[]
  ) => {
    setValues((cur) => ({ ...cur, [key]: value }));
    if (clear.some((k) => errors[k])) {
      setErrors((cur) =>
        Object.fromEntries(
          Object.entries(cur).filter(([k]) => !clear.includes(k)),
        ),
      );
    }
    setFormError("");
  };

  // ---- images -------------------------------------------------------------------------------

  const uploadImage = async (
    target: "AVATAR" | "GALLERY" | "CERTIFICATE",
    item: FileDropzoneItem,
    signal: AbortSignal,
    onDone: (img: Image) => void,
  ) => {
    if (!item.file) return;
    setUploading((n) => n + 1);
    try {
      const asset = await uploadShopImage(item.file, target, signal);
      rowAsset.current.set(item.id, asset.id);
      onDone({ ...toImage(asset), name: item.name, size: item.size });
      setFormError("");
    } catch (err) {
      // Alt-02: the row fails with ERR-UC07-02, other images stay.
      throw new Error(
        err instanceof ApiError &&
          (err.code === ERR.INVALID_IMAGE || err.code === "ERR-SYS-08")
          ? MESSAGES[ERR.INVALID_IMAGE]
          : "Tải lên không được. Thử lại.",
      );
    } finally {
      setUploading((n) => n - 1);
    }
  };
  const uploadAvatar: FileDropzoneUpload = (item, { signal }) =>
    uploadImage("AVATAR", item, signal, (img) =>
      set("avatar", img, "avatarAssetId"),
    );
  const uploadPhoto: FileDropzoneUpload = (item, { signal }) =>
    uploadImage("GALLERY", item, signal, (img) =>
      setValues((cur) => ({ ...cur, photos: [...cur.photos, img] })),
    );
  const uploadCertImage =
    (key: string): FileDropzoneUpload =>
    (item, { signal }) =>
      uploadImage("CERTIFICATE", item, signal, (img) =>
        updateCert(key, (c) => ({ ...c, images: [...c.images, img] })),
      );
  const removeAsset = (item: FileDropzoneItem) =>
    rowAsset.current.get(item.id) ?? item.id;

  const updateCert = (key: string, patch: (c: CertForm) => CertForm) =>
    setValues((cur) => ({
      ...cur,
      certificates: cur.certificates.map((c) => (c.key === key ? patch(c) : c)),
    }));

  // ---- save ---------------------------------------------------------------------------------

  const payload = (): UpdateShopInput => {
    const year = values.startedYear.trim();
    return {
      story: values.story.trim() || null,
      startedYear: year ? Number(year) : null,
      publicPhones: values.phones.map((p) => p.trim()).filter(Boolean),
      avatarAssetId: values.avatar?.assetId ?? null,
      photoAssetIds: values.photos.map((p) => p.assetId),
      certificates: values.certificates.map((c) => ({
        id: c.id,
        title: c.title.trim(),
        assetIds: c.images.map((i) => i.assetId),
      })),
      deliveryOptions: (Object.keys(values.delivery) as DeliveryMethod[]).map(
        (method) => {
          const option = values.delivery[method];
          return method === "SHOP_DELIVERY"
            ? { method, enabled: option.enabled, fee: option.fee ?? undefined }
            : { method, enabled: option.enabled };
        },
      ),
    };
  };

  const fail = (message: string, fields: FieldErrors = {}) => {
    setErrors(fields);
    setFormError(message);
    setPreviewing(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  /** Steps 4-6. Profile fields save at once; a new name or address goes to BQL review (Alt-03). */
  const save = async () => {
    const phones = values.phones.map((p) => p.trim()).filter(Boolean);
    const found = validateShopForm(
      {
        ...values,
        phones,
        certificates: values.certificates.map((c) => ({
          ...c,
          assetIds: c.images.map((i) => i.assetId),
        })),
      },
      shop,
    );
    if (Object.keys(found).length)
      return fail(MESSAGES[ERR.INVALID_INFO], found);

    setSaving(true);
    let saved: SellerShop;
    try {
      saved = await updateSellerShop(payload());
    } catch (err) {
      setSaving(false);
      if (!(err instanceof ApiError))
        return fail("Hệ thống đang gặp sự cố. Vui lòng thử lại sau.");
      return fail(
        err.message,
        serverFieldErrors(
          err.details?.fields as Record<string, string> | undefined,
        ),
      );
    }

    const wantsChange = !pending && (nameChanged || addressChanged);
    if (!wantsChange) {
      setSaving(false);
      setShop(saved);
      setValues(valuesFrom(saved));
      setErrors({});
      setPreviewing(false);
      toast({ type: "success", title: "Đã lưu thông tin gian hàng" });
      return;
    }

    try {
      const withChange = await requestShopChange({
        ...(nameChanged ? { proposedName: values.name.trim() } : {}),
        ...(addressChanged
          ? {
              proposedAddress: values.address.trim(),
              proposedLatitude: values.pin?.lat,
              proposedLongitude: values.pin?.lng,
            }
          : {}),
      });
      setShop(withChange);
      setValues(valuesFrom(withChange));
      setErrors({});
      setPreviewing(false);
      toast({
        type: "success",
        title: "Đã lưu thông tin gian hàng",
        description: "Yêu cầu đổi tên hoặc địa chỉ đã gửi BQL duyệt.",
      });
    } catch (err) {
      // The other changes are already saved; keep the typed name/address so the artisan can retry.
      setShop(saved);
      setValues((cur) => ({
        ...valuesFrom(saved),
        name: cur.name,
        address: cur.address,
        pin: cur.pin,
      }));
      const message =
        err instanceof ApiError ? err.message : "Hệ thống đang gặp sự cố.";
      fail(
        `Các thay đổi khác đã được lưu, nhưng chưa gửi được yêu cầu đổi tên hoặc địa chỉ. ${message}`,
        err instanceof ApiError
          ? serverFieldErrors(
              err.details?.fields as Record<string, string> | undefined,
            )
          : {},
      );
    } finally {
      setSaving(false);
    }
  };

  // ---- Alt-08: rejected name or address change ----------------------------------------------

  /** Puts the rejected proposal back into the form so the artisan can fix it and save again. */
  const editRejected = () => {
    if (!rejected) return;
    setValues((cur) => ({
      ...cur,
      ...(rejected.proposedName ? { name: rejected.proposedName } : {}),
      ...(rejected.proposedAddress
        ? {
            address: rejected.proposedAddress,
            pin:
              rejected.proposedLatitude !== null &&
              rejected.proposedLongitude !== null
                ? {
                    lat: rejected.proposedLatitude,
                    lng: rejected.proposedLongitude,
                  }
                : cur.pin,
          }
        : {}),
    }));
    document
      .getElementById("shop-general")
      ?.scrollIntoView({ behavior: "smooth" });
  };

  /** Hides the banner on every device (stored on the server). */
  const acknowledgeRejected = async () => {
    if (!rejected) return;
    setAcknowledging(true);
    try {
      const next = await acknowledgeShopChange(rejected.id);
      setShop((cur) => ({
        ...cur,
        lastRejectedChange: next.lastRejectedChange,
      }));
    } catch (err) {
      toast({
        type: "error",
        title:
          err instanceof ApiError ? err.message : "Hệ thống đang gặp sự cố.",
      });
    } finally {
      setAcknowledging(false);
    }
  };

  // ---- render -------------------------------------------------------------------------------

  if (previewing) {
    return (
      <div className="flex flex-col gap-6">
        <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-surface)] px-4 py-3">
          <p className="text-[14px] text-[var(--text-secondary)]">
            <span className="font-semibold text-[var(--text-primary)]">
              Đang xem trước.
            </span>{" "}
            Thông tin chưa được lưu và chưa công khai.
          </p>
          <div className="flex gap-2">
            <Button
              variant="ghost"
              size="md"
              onClick={() => setPreviewing(false)}
              disabled={saving}
            >
              <ArrowLeft className="h-4 w-4" aria-hidden /> Quay lại sửa
            </Button>
            <Button variant="primary" size="md" onClick={save} loading={saving}>
              Lưu
            </Button>
          </div>
        </div>
        <ShopPublicView shop={previewData(values, shop)} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 pb-24">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-[24px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
              Hồ sơ gian hàng
            </h1>
            <Badge
              tone={
                shop.status === "ACTIVE"
                  ? "success"
                  : shop.status === "PAUSED"
                    ? "warning"
                    : "neutral"
              }
              size="sm"
            >
              {STATUS_LABEL[shop.status]}
            </Badge>
          </div>
          <p className="mt-1 text-[14px] text-[var(--text-secondary)]">
            Thông tin này hiện trên trang gian hàng cho người mua xem.
          </p>
        </div>
      </header>

      {formError && <Alert tone="danger" title={formError} />}

      {pending && (
        <Alert
          tone="info"
          title="Yêu cầu đổi tên hoặc địa chỉ đang chờ BQL duyệt"
        >
          {[
            pending.proposedName && `Tên mới: ${pending.proposedName}`,
            pending.proposedAddress &&
              `Địa chỉ mới: ${pending.proposedAddress}`,
          ]
            .filter(Boolean)
            .join(" · ")}
          . Trong lúc chờ, gian hàng vẫn hiện thông tin cũ.
        </Alert>
      )}

      {rejected && (
        <div id="shop-change" className="scroll-mt-20">
          <Alert
            tone="warning"
            title="Yêu cầu đổi tên hoặc địa chỉ không được duyệt"
          >
            <div className="flex flex-col gap-2">
              <p>
                {[
                  rejected.proposedName &&
                    `Tên đề nghị: ${rejected.proposedName}`,
                  rejected.proposedAddress &&
                    `Địa chỉ đề nghị: ${rejected.proposedAddress}`,
                ]
                  .filter(Boolean)
                  .join(" · ")}
                {" · "}
                {new Date(rejected.decidedAt).toLocaleDateString("vi-VN")}
              </p>
              {rejected.reason && (
                <p className="whitespace-pre-line">
                  <strong>Lý do: </strong>
                  {rejected.reason}
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" size="sm" onClick={editRejected}>
                  Sửa và gửi lại
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={acknowledgeRejected}
                  disabled={acknowledging}
                >
                  Đã hiểu
                </Button>
              </div>
            </div>
          </Alert>
        </div>
      )}

      <Card
        id="shop-general"
        title="Thông tin chung"
        description="Đổi tên xưởng hoặc địa chỉ cần BQL duyệt trước khi hiện công khai."
      >
        <Input
          label="Tên xưởng"
          value={values.name}
          maxLength={LIMITS.name}
          disabled={!!pending}
          error={errors.proposedName}
          onChange={(e) => set("name", e.target.value, "proposedName")}
        />
        <Input
          label="Địa chỉ xưởng"
          value={values.address}
          maxLength={LIMITS.address}
          disabled={!!pending}
          error={errors.proposedAddress}
          onChange={(e) =>
            set(
              "address",
              e.target.value,
              "proposedAddress",
              "proposedLatitude",
            )
          }
        />
        {addressChanged && !pending && (
          <div className="flex flex-col gap-2">
            <p className="text-[14px] text-[var(--text-secondary)]">
              Kiểm tra vị trí xưởng theo địa chỉ mới: bấm lên bản đồ hoặc kéo
              ghim tới đúng chỗ. Vị trí mới chỉ áp dụng khi BQL duyệt.
            </p>
            <MapPinPicker
              label="Bản đồ chọn vị trí xưởng"
              value={values.pin}
              onChange={(pin: LatLng) =>
                set("pin", pin, "proposedLatitude", "proposedLongitude")
              }
            />
            {(errors.proposedLatitude || errors.proposedLongitude) && (
              <p
                className="text-[13px] text-[var(--status-danger-fg)]"
                role="alert"
              >
                {errors.proposedLatitude ?? errors.proposedLongitude}
              </p>
            )}
          </div>
        )}
        <Input
          label="Năm bắt đầu làm nghề (không bắt buộc)"
          inputMode="numeric"
          maxLength={4}
          value={values.startedYear}
          placeholder="1985"
          error={errors.startedYear}
          onChange={(e) =>
            set("startedYear", e.target.value.replace(/\D/g, ""), "startedYear")
          }
          className="sm:max-w-[240px]"
        />
        <Textarea
          label="Mô tả, câu chuyện xưởng"
          value={values.story}
          maxLength={LIMITS.story}
          rows={6}
          error={errors.story}
          description={`${values.story.length}/${LIMITS.story} · Cần có để mở gian hàng.`}
          onChange={(e) => set("story", e.target.value, "story")}
        />
      </Card>

      <Card title="Ảnh gian hàng">
        {(errors.avatarAssetId || errors.photoAssetIds) && (
          <Alert tone="danger" title={MESSAGES[ERR.INVALID_IMAGE]} />
        )}
        <FileDropzone
          label="Ảnh đại diện"
          description="Cần có để mở gian hàng"
          note="1 ảnh JPG, PNG, WebP · đến 10 MB"
          dropLabel="Thả ảnh vào đây"
          accept={IMAGE_ACCEPT}
          maxFiles={1}
          maxSize={LIMITS.imageBytes}
          compactAt={1}
          defaultItems={dropzoneItems(values.avatar ? [values.avatar] : [])}
          onUpload={uploadAvatar}
          onRemove={() => set("avatar", null, "avatarAssetId")}
        />
        <FileDropzone
          label="Ảnh xưởng (không bắt buộc)"
          description="Khu làm việc, nghệ nhân, sản phẩm"
          note={`Tối đa ${LIMITS.photos} ảnh JPG, PNG, WebP · mỗi ảnh đến 10 MB`}
          dropLabel="Thả ảnh vào đây"
          accept={IMAGE_ACCEPT}
          multiple
          maxFiles={LIMITS.photos}
          maxSize={LIMITS.imageBytes}
          compactAt={1}
          defaultItems={dropzoneItems(values.photos)}
          onUpload={uploadPhoto}
          onRemove={(item) =>
            set(
              "photos",
              values.photos.filter((p) => p.assetId !== removeAsset(item)),
              "photoAssetIds",
            )
          }
        />
      </Card>

      <Card
        title="Số điện thoại liên hệ công khai"
        description="Hiện trên trang gian hàng. Tách riêng với số trong hồ sơ bán hàng (chỉ BQL xem). Cần ít nhất 1 số để mở gian hàng."
      >
        {errors.publicPhones && (
          <Alert tone="danger" title={errors.publicPhones} />
        )}
        <div className="flex flex-col gap-3">
          {values.phones.map((phone, i) => (
            <div key={i} className="flex items-start gap-2">
              <Input
                label={`Số ${i + 1}`}
                type="tel"
                inputMode="numeric"
                maxLength={10}
                value={phone}
                placeholder="0912345678"
                error={errors[`publicPhones.${i}`]}
                onChange={(e) =>
                  set(
                    "phones",
                    values.phones.map((p, j) =>
                      j === i ? e.target.value.replace(/\D/g, "") : p,
                    ),
                    `publicPhones.${i}`,
                  )
                }
                className="sm:max-w-[280px]"
              />
              {values.phones.length > 1 && (
                <Button
                  variant="ghost"
                  size="md"
                  className="mt-7"
                  aria-label={`Xóa số ${i + 1}`}
                  onClick={() =>
                    set(
                      "phones",
                      values.phones.filter((_, j) => j !== i),
                    )
                  }
                >
                  <Trash2 className="h-4 w-4" aria-hidden />
                </Button>
              )}
            </div>
          ))}
        </div>
        {values.phones.length < LIMITS.publicPhones && (
          <Button
            variant="secondary"
            size="sm"
            className="self-start"
            onClick={() => set("phones", [...values.phones, ""])}
          >
            <Plus className="h-4 w-4" aria-hidden /> Thêm số
          </Button>
        )}
      </Card>

      <Card
        title="Chứng nhận"
        description={`Tối đa ${LIMITS.certificates} chứng nhận, mỗi chứng nhận 1–${LIMITS.certificateImages} ảnh. Chứng nhận mới hoặc vừa sửa mang nhãn "Do xưởng cung cấp" cho đến khi BQL xác minh.`}
      >
        {errors.certificates && (
          <Alert tone="danger" title={errors.certificates} />
        )}
        {values.certificates.map((cert, i) => {
          const original = shop.certificates.find((c) => c.id === cert.id);
          return (
            <div
              key={cert.key}
              className="flex flex-col gap-4 rounded-[var(--radius-md)] border border-[var(--border)] p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Badge
                  tone={
                    original?.verification === "VERIFIED"
                      ? "success"
                      : "neutral"
                  }
                  size="sm"
                >
                  {
                    VERIFICATION_LABEL[
                      original?.verification ?? "SELF_PROVIDED"
                    ]
                  }
                </Badge>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    set(
                      "certificates",
                      values.certificates.filter((c) => c.key !== cert.key),
                      "certificates",
                    )
                  }
                >
                  <Trash2 className="h-4 w-4" aria-hidden /> Xóa chứng nhận
                </Button>
              </div>
              <Input
                label="Tên chứng nhận"
                value={cert.title}
                maxLength={LIMITS.certificateTitle}
                placeholder="OCOP 3 sao 2024"
                error={errors[`certificates.${i}.title`]}
                onChange={(e) =>
                  set(
                    "certificates",
                    values.certificates.map((c) =>
                      c.key === cert.key ? { ...c, title: e.target.value } : c,
                    ),
                    `certificates.${i}.title`,
                  )
                }
              />
              <FileDropzone
                label="Ảnh chứng nhận"
                note={`1–${LIMITS.certificateImages} ảnh JPG, PNG, WebP · mỗi ảnh đến 10 MB`}
                dropLabel="Thả ảnh vào đây"
                accept={IMAGE_ACCEPT}
                multiple
                maxFiles={LIMITS.certificateImages}
                maxSize={LIMITS.imageBytes}
                compactAt={1}
                defaultItems={dropzoneItems(cert.images)}
                onUpload={uploadCertImage(cert.key)}
                onRemove={(item) =>
                  updateCert(cert.key, (c) => ({
                    ...c,
                    images: c.images.filter(
                      (x) => x.assetId !== removeAsset(item),
                    ),
                  }))
                }
              />
              {errors[`certificates.${i}.assetIds`] && (
                <p
                  className="text-[13px] text-[var(--status-danger-fg)]"
                  role="alert"
                >
                  {errors[`certificates.${i}.assetIds`]}
                </p>
              )}
            </div>
          );
        })}
        {values.certificates.length < LIMITS.certificates && (
          <Button
            variant="secondary"
            size="sm"
            className="self-start"
            onClick={() =>
              set("certificates", [
                ...values.certificates,
                { key: newKey(), title: "", assetIds: [], images: [] },
              ])
            }
          >
            <Plus className="h-4 w-4" aria-hidden /> Thêm chứng nhận
          </Button>
        )}
      </Card>

      <Card
        title="Phương thức giao"
        description={
          shop.hasListedReadyProducts
            ? "Gian hàng đang bán hàng có sẵn nên cần bật ít nhất Nhận tại xưởng hoặc Xưởng tự giao."
            : "Bật ít nhất một phương thức trước khi bán hàng có sẵn."
        }
      >
        <DeliveryRow
          title={DELIVERY_LABEL.PICKUP}
          hint="Miễn phí. Người mua xem đường đi trên bản đồ làng nghề."
          checked={values.delivery.PICKUP.enabled}
          onChange={(on) =>
            set("delivery", {
              ...values.delivery,
              PICKUP: { ...values.delivery.PICKUP, enabled: on },
            })
          }
        />
        <DeliveryRow
          title={DELIVERY_LABEL.SHOP_DELIVERY}
          hint="Xưởng tự mang hàng tới người mua, phí cố định cho mọi đơn."
          checked={values.delivery.SHOP_DELIVERY.enabled}
          onChange={(on) =>
            set(
              "delivery",
              {
                ...values.delivery,
                SHOP_DELIVERY: {
                  ...values.delivery.SHOP_DELIVERY,
                  enabled: on,
                },
              },
              "deliveryOptions.SHOP_DELIVERY.fee",
            )
          }
        >
          {values.delivery.SHOP_DELIVERY.enabled && (
            <MoneyInput
              label="Phí giao mỗi đơn"
              value={values.delivery.SHOP_DELIVERY.fee}
              currency="VND"
              currencies={["VND"]}
              locale="vi-VN"
              step={1000}
              min={0}
              max={LIMITS.shopDeliveryFee}
              quickAdd={[10000, 20000, 50000]}
              error={errors["deliveryOptions.SHOP_DELIVERY.fee"]}
              onValueChange={(fee) =>
                set(
                  "delivery",
                  { ...values.delivery, SHOP_DELIVERY: { enabled: true, fee } },
                  "deliveryOptions.SHOP_DELIVERY.fee",
                )
              }
              className="sm:max-w-[320px]"
            />
          )}
        </DeliveryRow>
        <DeliveryRow
          title={DELIVERY_LABEL.GHN}
          hint="Sắp có. Phí tính theo tuyến và cân nặng đóng gói của sản phẩm."
          checked={values.delivery.GHN.enabled}
          disabled
          onChange={() => undefined}
        />
      </Card>

      <div className="sticky bottom-0 z-10 -mx-4 flex flex-wrap items-center justify-end gap-3 border-t border-[var(--border)] bg-[var(--bg-surface)] px-4 py-3 sm:mx-0 sm:rounded-[var(--radius-md)] sm:border">
        {uploading > 0 && (
          <p className="mr-auto text-[14px] text-[var(--text-muted)]">
            Đang tải ảnh lên…
          </p>
        )}
        <Button
          variant="secondary"
          size="md"
          onClick={() => setPreviewing(true)}
          disabled={saving}
        >
          <Eye className="h-4 w-4" aria-hidden /> Xem trước
        </Button>
        <Button
          variant="primary"
          size="md"
          onClick={save}
          loading={saving}
          disabled={uploading > 0}
        >
          Lưu thay đổi
        </Button>
      </div>
    </div>
  );
}

/** Alt-07: unsaved form values as the buyer would see them; a new name or address shows as applied. */
function previewData(values: Values, shop: SellerShop): PublicShopData {
  const img = (i: Image, alt: string): PublicShopImage => ({
    id: i.assetId,
    url: i.url,
    thumbnailUrl: i.preview,
    alt,
  });
  const year = values.startedYear.trim();
  return {
    name: values.name.trim(),
    address: values.address.trim(),
    status: shop.status,
    startedYear: year ? Number(year) : null,
    story: values.story.trim() || null,
    publicPhones: values.phones.map((p) => p.trim()).filter(Boolean),
    avatar: values.avatar
      ? img(values.avatar, `Ảnh đại diện ${values.name}`)
      : null,
    photos: values.photos.map((p, i) => img(p, `Ảnh xưởng ${i + 1}`)),
    certificates: values.certificates.map((c) => {
      const original = shop.certificates.find((o) => o.id === c.id);
      const unchanged =
        original &&
        original.title === c.title.trim() &&
        original.images.map((i) => i.id).join() ===
          c.images.map((i) => i.assetId).join();
      return {
        id: c.key,
        title: c.title.trim() || "Chứng nhận",
        // BR-9: an edited certificate loses its verified label once saved.
        verification: unchanged ? original.verification : "SELF_PROVIDED",
        images: c.images.map((i) => img(i, c.title)),
      };
    }),
    deliveryOptions: (Object.keys(values.delivery) as DeliveryMethod[])
      .filter((m) => values.delivery[m].enabled)
      .map((method) => ({ method, fee: values.delivery[method].fee ?? 0 })),
  };
}

function Card({
  id,
  title,
  description,
  children,
}: {
  id?: string;
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      className="flex scroll-mt-20 flex-col gap-5 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--bg-surface)] px-5 py-6 sm:px-7"
    >
      <div>
        <h2 className="font-display text-[18px] font-semibold text-[var(--text-primary)]">
          {title}
        </h2>
        {description && (
          <p className="mt-1 text-[14px] text-[var(--text-secondary)]">
            {description}
          </p>
        )}
      </div>
      {children}
    </section>
  );
}

function DeliveryRow({
  title,
  hint,
  checked,
  disabled,
  onChange,
  children,
}: {
  title: string;
  hint: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (on: boolean) => void;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 border-t border-[var(--border-subtle)] pt-4 first-of-type:border-t-0 first-of-type:pt-0">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="font-semibold text-[var(--text-primary)]">{title}</p>
          <p className="text-[14px] text-[var(--text-muted)]">{hint}</p>
        </div>
        <Switch
          aria-label={title}
          checked={checked}
          disabled={disabled}
          onCheckedChange={onChange}
        />
      </div>
      {children}
    </div>
  );
}
