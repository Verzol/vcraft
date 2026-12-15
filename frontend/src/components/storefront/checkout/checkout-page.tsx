"use client";

import {
  ArrowLeft,
  Banknote,
  MapPin,
  Navigation,
  Plus,
  Store,
  Truck,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import Alert from "@/components/arc/alert/alert";
import { Button } from "@/components/arc/button/button";
import { Combobox } from "@/components/arc/combobox/combobox";
import { Input } from "@/components/arc/input/input";
import RadioCards from "@/components/arc/radio-cards/radio-cards";
import { Textarea } from "@/components/arc/textarea/textarea";
import { LoadingState } from "@/components/layout/loading-state";
import { useAuth } from "@/components/providers/auth-provider";
import { useStorefront } from "@/components/providers/storefront-provider";
import { ApiError } from "@/lib/api-client";
import { loginHref } from "@/lib/auth-redirect";
import { formatVnd } from "@/lib/catalog-data";
import {
  DELIVERY_LABEL,
  ERR_DELIVERY_CHANGED,
  ERR_INVALID_RECIPIENT,
  ERR_ITEMS_UNAVAILABLE,
  ERR_PRICE_CHANGED,
  loadProvinces,
  placeOrder,
  previewCheckout,
  resultHref,
  VN_PHONE,
  type CheckoutPreview,
  type DeliveryMethod,
  type DeliveryOption,
  type PaymentMethod,
  type Province,
} from "@/lib/checkout";
import { CartThumb } from "../cart-line";

type Field =
  "fullName" | "phone" | "provinceCode" | "wardCode" | "addressDetail" | "note";
const FIELD_LABEL: Record<Field, string> = {
  fullName: "họ tên người nhận",
  phone: "số điện thoại",
  provinceCode: "tỉnh/thành phố",
  wardCode: "phường/xã",
  addressDetail: "số nhà, tên đường",
  note: "ghi chú (tối đa 500 ký tự)",
};
const invalid = (field: Field) => `Vui lòng nhập ${FIELD_LABEL[field]} hợp lệ.`;
const NOTE_MAX = 500;

/** Saved for the result page: why the gateway link could not be created (UC-31 Alt-03). */
export const PAY_ERROR_KEY = (orderId: string) => `vcraft_pay_error_${orderId}`;

/** UC-31 step 1-6: one workshop's selected cart items, delivery, recipient, payment, then "Đặt hàng". */
export function CheckoutPage() {
  const router = useRouter();
  const params = useSearchParams();
  const { user, loading: authLoading } = useAuth();
  const { reloadCart } = useStorefront();
  const productIds = useMemo(
    () => (params.get("items") ?? "").split(",").filter(Boolean),
    [params],
  );

  const [preview, setPreview] = useState<CheckoutPreview | null>(null);
  const [loadError, setLoadError] = useState<ApiError | null>(null);
  const [provinces, setProvinces] = useState<Province[]>([]);
  const [delivery, setDelivery] = useState<DeliveryMethod | null>(null);
  const [payment, setPayment] = useState<PaymentMethod>("COD");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [provinceCode, setProvinceCode] = useState("");
  const [wardCode, setWardCode] = useState("");
  const [addressDetail, setAddressDetail] = useState("");
  const [note, setNote] = useState("");
  const [noteOpen, setNoteOpen] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [banner, setBanner] = useState<{
    tone: "danger" | "warning";
    title: string;
    cart?: boolean;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  // One key per visit: a double click or a resend of the same order returns the same order (Alt-11).
  const [idempotencyKey] = useState(() => crypto.randomUUID());

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace(
        loginHref(
          `/checkout?items=${encodeURIComponent(productIds.join(","))}`,
        ),
      );
      return;
    }
    if (productIds.length === 0) {
      router.replace("/cart");
      return;
    }
    let active = true;
    previewCheckout(productIds)
      .then((p) => {
        if (!active) return;
        setPreview(p);
        setFullName((v) => v || p.buyer.fullName);
        setPhone((v) => v || (p.buyer.phone ?? ""));
        setDelivery((d) => d ?? p.deliveryOptions[0]?.method ?? null);
      })
      .catch((err: unknown) => {
        if (active)
          setLoadError(
            err instanceof ApiError
              ? err
              : new ApiError(
                  500,
                  "ERR-SYS-04",
                  "Không tải được trang thanh toán.",
                ),
          );
      });
    loadProvinces()
      .then((list) => active && setProvinces(list))
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [authLoading, user, productIds, router]);

  const option =
    preview?.deliveryOptions.find((o) => o.method === delivery) ?? null;
  const shippingFee = option?.fee ?? 0;
  const total = (preview?.subtotal ?? 0) + shippingFee;
  const delivers = delivery === "SHOP_DELIVERY";
  const province = provinces.find((p) => p.code === provinceCode);
  const provinceOptions = useMemo(
    () => provinces.map((p) => ({ value: p.code, label: p.name })),
    [provinces],
  );
  const wardOptions = useMemo(
    () => (province?.wards ?? []).map(([value, label]) => ({ value, label })),
    [province],
  );

  if (loadError) {
    return (
      <Shell>
        <Alert tone="danger" title={loadError.message}>
          <Link href="/cart" className="mt-2 inline-flex font-medium underline">
            Quay lại giỏ hàng
          </Link>
        </Alert>
      </Shell>
    );
  }
  if (!preview) {
    return (
      <Shell>
        <LoadingState size="section" label="Đang chuẩn bị đơn hàng..." />
      </Shell>
    );
  }

  const validate = () => {
    const next: Partial<Record<Field, string>> = {};
    const name = fullName.trim();
    if (name.length < 1 || name.length > 100)
      next.fullName = invalid("fullName");
    if (!VN_PHONE.test(phone.trim())) next.phone = invalid("phone");
    if (delivers) {
      if (!provinceCode) next.provinceCode = invalid("provinceCode");
      else if (!province?.wards.some(([code]) => code === wardCode))
        next.wardCode = invalid("wardCode");
      const detail = addressDetail.trim();
      if (detail.length < 5 || detail.length > 255)
        next.addressDetail = invalid("addressDetail");
    }
    if (note.trim().length > NOTE_MAX) next.note = invalid("note");
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const submit = async () => {
    setBanner(null);
    // Alt-06: checked here first; nothing is sent while a field is wrong.
    if (!delivery || !validate()) return;
    setBusy(true);
    try {
      const result = await placeOrder(
        {
          productIds: preview.items.map((i) => i.productId),
          deliveryMethod: delivery,
          shippingFee,
          prices: preview.items.map((i) => ({
            productId: i.productId,
            price: i.price,
          })),
          paymentMethod: payment,
          recipient: {
            fullName: fullName.trim(),
            phone: phone.trim(),
            ...(delivers
              ? { provinceCode, wardCode, addressDetail: addressDetail.trim() }
              : {}),
          },
          note: note.trim() || undefined,
        },
        idempotencyKey,
      );
      reloadCart();
      try {
        if (result.paymentError)
          sessionStorage.setItem(
            PAY_ERROR_KEY(result.order.id),
            result.paymentError.message,
          );
      } catch {
        // Private mode: the result page still offers "Thanh toán lại".
      }
      if (result.payUrl) {
        // Alt-02 step 2: the checkout entry becomes the result page, so Back from the gateway lands there.
        window.history.replaceState(null, "", resultHref(result.order.id));
        window.location.assign(result.payUrl);
        return;
      }
      router.replace(resultHref(result.order.id));
    } catch (err) {
      setBusy(false);
      if (!(err instanceof ApiError)) {
        setBanner({
          tone: "danger",
          title: "Hệ thống đang gặp sự cố. Vui lòng thử lại sau.",
        });
        return;
      }
      if (err.code === ERR_INVALID_RECIPIENT) {
        const field = (err.details?.field as Field | undefined) ?? "fullName";
        setErrors({ [field]: err.message });
      } else if (err.code === ERR_ITEMS_UNAVAILABLE) {
        setBanner({ tone: "danger", title: err.message, cart: true });
      } else if (err.code === ERR_DELIVERY_CHANGED) {
        // Alt-07: show the current methods and fees; the buyer picks again.
        const options =
          (err.details?.options as DeliveryOption[] | undefined) ?? [];
        setPreview({ ...preview, deliveryOptions: options });
        if (!options.some((o) => o.method === delivery))
          setDelivery(options[0]?.method ?? null);
        setBanner({ tone: "warning", title: err.message });
      } else if (err.code === ERR_PRICE_CHANGED) {
        // Alt-08: new prices on screen; ordering again locks them.
        const prices = new Map(
          (
            (err.details?.items as { productId: string; price: number }[]) ?? []
          ).map((i) => [i.productId, i.price]),
        );
        const items = preview.items.map((i) => {
          const price = prices.get(i.productId) ?? i.price;
          return { ...i, price, lineTotal: price * i.quantity };
        });
        setPreview({
          ...preview,
          items,
          subtotal: items.reduce((s, i) => s + i.lineTotal, 0),
        });
        setBanner({ tone: "warning", title: err.message });
      } else if (err.status !== 401) {
        setBanner({ tone: "danger", title: err.message });
      }
    }
  };

  const clearError = (field: Field) =>
    setErrors((e) => (e[field] ? { ...e, [field]: undefined } : e));

  const pickup =
    preview.deliveryOptions.length === 1 ? preview.deliveryOptions[0] : null;
  const fee = (value: number) => (value === 0 ? "Miễn phí" : formatVnd(value));

  return (
    <Shell>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="divide-y divide-[var(--border-subtle)] rounded-[var(--radius-md)] bg-[var(--bg-surface)] ring-1 ring-[var(--border-subtle)]">
          <Section step={1} title="Giao hàng">
            {pickup ? (
              // Only one method: nothing to choose, so it is stated, not offered.
              <p className="flex items-baseline justify-between gap-3 text-[14.5px]">
                <span className="font-medium">
                  {DELIVERY_LABEL[pickup.method]}
                </span>
                <span className="price-tabular text-[var(--text-secondary)]">
                  {fee(pickup.fee)}
                </span>
              </p>
            ) : (
              <RadioCards
                aria-label="Phương thức giao"
                layout="grid"
                minColumnWidth={300}
                value={delivery}
                onValueChange={(v) => setDelivery(v as DeliveryMethod)}
                options={preview.deliveryOptions.map((o) => ({
                  value: o.method,
                  label: DELIVERY_LABEL[o.method],
                  icon:
                    o.method === "PICKUP" ? (
                      <Store className="h-4 w-4" strokeWidth={1.75} />
                    ) : (
                      <Truck className="h-4 w-4" strokeWidth={1.75} />
                    ),
                  meta: <span className="price-tabular">{fee(o.fee)}</span>,
                }))}
              />
            )}
            {delivery === "PICKUP" && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[14px]">
                <span className="flex items-start gap-2 text-[var(--text-secondary)]">
                  <MapPin
                    className="mt-0.5 h-4 w-4 shrink-0"
                    strokeWidth={1.75}
                  />
                  {preview.shop.address}
                </span>
                <a
                  href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(preview.shop.address)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-[var(--brand-bamboo)] hover:underline"
                >
                  <Navigation className="h-4 w-4" strokeWidth={1.75} />
                  Chỉ đường
                </a>
              </div>
            )}

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <Input
                label="Họ tên người nhận"
                value={fullName}
                maxLength={100}
                autoComplete="name"
                error={errors.fullName}
                onChange={(e) => (
                  setFullName(e.target.value),
                  clearError("fullName")
                )}
              />
              <Input
                label="Số điện thoại"
                value={phone}
                inputMode="tel"
                autoComplete="tel"
                maxLength={10}
                error={errors.phone}
                onChange={(e) => (
                  setPhone(e.target.value.replace(/\D/g, "")),
                  clearError("phone")
                )}
              />
              {delivers && (
                <>
                  <div>
                    <Combobox
                      label="Tỉnh/Thành phố"
                      placeholder="Chọn tỉnh/thành phố"
                      emptyMessage="Không có tỉnh/thành phố phù hợp"
                      options={provinceOptions}
                      value={provinceCode}
                      onValueChange={(v) => {
                        setProvinceCode(v);
                        setWardCode("");
                        clearError("provinceCode");
                      }}
                    />
                    <FieldError message={errors.provinceCode} />
                  </div>
                  <div>
                    <Combobox
                      key={provinceCode}
                      label="Phường/Xã"
                      placeholder={
                        provinceCode
                          ? "Chọn phường/xã"
                          : "Chọn tỉnh/thành phố trước"
                      }
                      emptyMessage="Không có phường/xã phù hợp"
                      options={wardOptions}
                      value={wardCode}
                      disabled={!provinceCode}
                      onValueChange={(v) => (
                        setWardCode(v),
                        clearError("wardCode")
                      )}
                    />
                    <FieldError message={errors.wardCode} />
                  </div>
                  <div className="sm:col-span-2">
                    <Input
                      label="Số nhà, tên đường"
                      value={addressDetail}
                      maxLength={255}
                      autoComplete="street-address"
                      placeholder="Ví dụ: Số 12, ngõ 5, đường Phú Vinh"
                      error={errors.addressDetail}
                      onChange={(e) => (
                        setAddressDetail(e.target.value),
                        clearError("addressDetail")
                      )}
                    />
                  </div>
                </>
              )}
            </div>
            <p className="mt-2 text-[12.5px] text-[var(--text-muted)]">
              Chỉ dùng cho đơn này, không thay đổi hồ sơ của bạn.
            </p>
          </Section>

          <Section step={2} title="Thanh toán">
            <RadioCards
              aria-label="Phương thức thanh toán"
              layout="grid"
              minColumnWidth={300}
              value={payment}
              onValueChange={(v) => setPayment(v as PaymentMethod)}
              options={[
                {
                  value: "COD",
                  label: "Tiền mặt khi nhận hàng",
                  description: "Trả cho xưởng khi nhận (COD)",
                  icon: <Banknote className="h-4 w-4" strokeWidth={1.75} />,
                },
                {
                  value: "ZALOPAY",
                  label: (
                    // eslint-disable-next-line @next/next/no-img-element -- static SVG, no resizing needed
                    <img
                      src="/brand/zalopay.svg"
                      alt="ZaloPay"
                      width={80}
                      height={18}
                      className="h-[18px] w-auto"
                    />
                  ),
                  description:
                    "Ví ZaloPay, thẻ ATM, thẻ quốc tế · bản thử nghiệm",
                },
              ]}
            />
            {noteOpen || note ? (
              <div className="mt-4">
                <Textarea
                  label="Ghi chú cho xưởng"
                  value={note}
                  rows={2}
                  maxLength={NOTE_MAX}
                  autoFocus={!note}
                  description={`${note.trim().length}/${NOTE_MAX} · không bắt buộc`}
                  error={errors.note}
                  onChange={(e) => (
                    setNote(e.target.value),
                    clearError("note")
                  )}
                />
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setNoteOpen(true)}
                className="mt-3 inline-flex cursor-pointer items-center gap-1.5 text-[14px] font-medium text-[var(--brand-bamboo)] hover:underline"
              >
                <Plus className="h-4 w-4" strokeWidth={1.75} />
                Thêm ghi chú cho xưởng
              </button>
            )}
          </Section>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-[128px]">
          {banner && (
            <Alert tone={banner.tone} title={banner.title}>
              {banner.cart && (
                <Link
                  href="/cart"
                  className="mt-1 inline-flex cursor-pointer font-medium underline"
                >
                  Quay lại giỏ hàng
                </Link>
              )}
            </Alert>
          )}
          <div className="rounded-[var(--radius-md)] bg-[var(--bg-surface)] p-5 ring-1 ring-[var(--border-subtle)]">
            <h2 className="flex items-center gap-2 text-[15.5px] font-semibold">
              <Store
                className="h-4 w-4 text-[var(--brand-rattan)]"
                strokeWidth={1.75}
              />
              {preview.shop.name}
            </h2>
            <ul className="mt-2 max-h-[240px] divide-y divide-[var(--border-subtle)] overflow-y-auto">
              {preview.items.map((item) => (
                <li
                  key={item.productId}
                  className="flex items-center gap-3 py-2.5"
                >
                  <CartThumb src={item.image} className="h-12 w-12" />
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 text-[14px] font-medium leading-snug">
                      {item.name}
                    </p>
                    <p className="price-tabular text-[13px] text-[var(--text-secondary)]">
                      {formatVnd(item.price)} × {item.quantity}
                    </p>
                  </div>
                  <span className="price-tabular text-[14px] font-medium">
                    {formatVnd(item.lineTotal)}
                  </span>
                </li>
              ))}
            </ul>
            <dl className="mt-2 space-y-2 border-t border-[var(--border-subtle)] pt-3 text-[14.5px]">
              <Row
                label={`Tiền hàng (${preview.items.length} món)`}
                value={formatVnd(preview.subtotal)}
              />
              <Row
                label="Phí giao"
                value={shippingFee === 0 ? "0 ₫" : formatVnd(shippingFee)}
              />
              <div className="border-t border-[var(--border-subtle)] pt-3">
                <Row label="Tổng thanh toán" value={formatVnd(total)} strong />
              </div>
            </dl>
            <Button
              className="mt-4 w-full"
              size="lg"
              loading={busy}
              disabled={!delivery}
              onClick={() => void submit()}
            >
              Đặt hàng
            </Button>
            <p className="mt-3 text-[12.5px] text-[var(--text-muted)]">
              Hàng được giữ cho bạn ngay khi đặt.{" "}
              {payment === "ZALOPAY"
                ? "Đơn chưa thanh toán sau 15 phút sẽ tự hủy."
                : "Xưởng xác nhận đơn trong 3 ngày."}
            </p>
          </div>
        </aside>
      </div>
    </Shell>
  );
}

function Row({
  label,
  value,
  strong,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className={strong ? "font-semibold" : "text-[var(--text-secondary)]"}>
        {label}
      </dt>
      <dd className={`price-tabular ${strong ? "text-[20px] font-bold" : ""}`}>
        {value}
      </dd>
    </div>
  );
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p
      role="alert"
      className="mt-1.5 text-[13px] text-[var(--status-danger-fg)]"
    >
      {message}
    </p>
  );
}

function Section({
  step,
  title,
  children,
}: {
  step: number;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="p-5 sm:p-6">
      <h2 className="mb-4 flex items-center gap-2.5 text-[16px] font-semibold">
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--brand-bamboo)] text-[12.5px] text-white">
          {step}
        </span>
        {title}
      </h2>
      {children}
    </section>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-[var(--page-max)] px-4 pb-10 pt-6 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="font-display text-[28px] font-bold">Thanh toán</h1>
        <Link
          href="/cart"
          className="inline-flex cursor-pointer items-center gap-1.5 text-[14px] font-medium text-[var(--brand-bamboo)] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Quay lại giỏ hàng
        </Link>
      </div>
      <div className="mt-5">{children}</div>
    </div>
  );
}
