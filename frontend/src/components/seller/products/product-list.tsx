'use client';

import { Package, Plus, RefreshCw } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Alert } from '@/components/arc/alert/alert';
import { Button } from '@/components/arc/button/button';
import ChipGroup from '@/components/arc/chip-group/chip-group';
import { Dialog, DialogContent } from '@/components/arc/dialog/dialog';
import { EmptyState } from '@/components/arc/empty-state/empty-state';
import { SearchField } from '@/components/arc/search-field/search-field';
import { useToastStack } from '@/components/arc/toast-stack/toast-stack';
import { LoadingState } from '@/components/layout/loading-state';
import { Pagination } from '@/components/storefront/pagination';
import { ApiError } from '@/lib/api-client';
import {
  DELIVERY_HREF,
  deleteProduct,
  ERR,
  KIND_LABEL,
  listSellerProducts,
  PRODUCT_SEARCH_MAX,
  PRODUCTS_PATH,
  updateProduct,
  VISIBILITY_LABEL,
  type SellerProductPage,
  type SellerProductSummary,
} from '@/lib/seller-products';
import { pageParam } from '@/lib/shops';
import { useUrlQuery } from '@/lib/use-url-query';
import type { ProductVisibility } from './product-model';
import { errorText, primaryLink, ProductDenied, VisibilityBadge } from './product-ui';

const SEARCH_DELAY_MS = 300;
const STATUSES: ProductVisibility[] = ['PUBLISHED', 'DRAFT', 'HIDDEN'];
const inlineLink = 'font-semibold underline underline-offset-4';

/** UC-09 step 1, Alt-05 to Alt-08, BR-14. */
export function ProductList() {
  const { toast } = useToastStack();
  const { params, setQuery } = useUrlQuery();
  const q = (params.get('q') ?? '').trim().slice(0, PRODUCT_SEARCH_MAX);
  const visibility = STATUSES.find((s) => s === params.get('status')) ?? '';
  const page = pageParam(params.get('page'));

  const [text, setText] = useState(q);
  const [syncedQ, setSyncedQ] = useState(q);
  const [data, setData] = useState<SellerProductPage | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [blocked, setBlocked] = useState<{ product: SellerProductSummary; error: ApiError } | null>(
    null,
  );
  const [deleting, setDeleting] = useState<SellerProductSummary | null>(null);
  const typing = useRef<number | undefined>(undefined);
  const results = useRef<HTMLDivElement>(null);
  const key = JSON.stringify([q, visibility, page, attempt]);
  const loading = loadedKey !== key;
  const reload = () => setAttempt((n) => n + 1);

  // Back, Forward or a link changed the keyword: show it in the box, unless it is what was typed.
  if (q !== syncedQ) {
    setSyncedQ(q);
    if (text.trim() !== q) setText(q);
  }

  useEffect(() => () => window.clearTimeout(typing.current), []);

  useEffect(() => {
    const request = new AbortController();
    listSellerProducts({ q, visibility, page }, request.signal)
      .then((next) => {
        setData(next);
        setLoadError(null);
        setLoadedKey(key);
      })
      .catch((cause: unknown) => {
        if (request.signal.aborted) return;
        setLoadError(cause);
        setLoadedKey(key);
      });
    return () => request.abort();
  }, [q, visibility, page, key]);

  // The last product of the last page was deleted or filtered out: go to the last page that exists.
  const lastPage = data && !loading && !loadError && page > data.totalPages ? data.totalPages : null;
  useEffect(() => {
    if (lastPage) setQuery({ page: lastPage > 1 ? String(lastPage) : null }, { replace: true });
  });

  const search = (value: string) => {
    setText(value);
    window.clearTimeout(typing.current);
    typing.current = window.setTimeout(
      () => setQuery({ q: value.trim(), page: null }, { replace: true }),
      SEARCH_DELAY_MS,
    );
  };
  const clear = () => {
    window.clearTimeout(typing.current);
    setText('');
    setQuery({ q: null, status: null, page: null });
  };
  const goTo = (next: number) => {
    setQuery({ page: next > 1 ? String(next) : null });
    results.current?.scrollIntoView({ block: 'start' });
  };

  /** Alt-05 Ẩn, Alt-06 Hiển thị lại. */
  const setVisibility = async (product: SellerProductSummary, next: 'PUBLISHED' | 'HIDDEN') => {
    setPendingId(product.id);
    setBlocked(null);
    try {
      await updateProduct(product.id, { visibility: next });
      toast({
        type: 'success',
        title: next === 'HIDDEN' ? 'Đã ẩn sản phẩm' : 'Sản phẩm đã hiển thị lại',
        description: product.name,
      });
      reload();
    } catch (err) {
      if (
        err instanceof ApiError &&
        (err.code === ERR.INCOMPLETE || err.code === ERR.NO_DELIVERY)
      ) {
        setBlocked({ product, error: err });
        results.current?.scrollIntoView({ block: 'start' });
      } else {
        toast({ type: 'error', title: errorText(err) });
        reload();
      }
    } finally {
      setPendingId(null);
    }
  };

  /** Alt-07, Alt-08. */
  const confirmDelete = async () => {
    if (!deleting) return;
    setPendingId(deleting.id);
    try {
      await deleteProduct(deleting.id);
      toast({ type: 'success', title: 'Đã xóa sản phẩm nháp', description: deleting.name });
    } catch (err) {
      toast({ type: 'error', title: errorText(err) });
    } finally {
      setPendingId(null);
      setDeleting(null);
      reload();
    }
  };

  if (loadError instanceof ApiError && loadError.status === 403) return <ProductDenied />;
  const filtered = q !== '' || visibility !== '';
  const busy = loading || pendingId !== null;

  return (
    <section className="flex flex-col gap-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-[24px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
            Sản phẩm
          </h1>
          <p className="mt-1 text-[14px] text-[var(--text-secondary)]">
            Đăng bán, cập nhật giá, tồn kho và trạng thái hiển thị.
          </p>
        </div>
        <Link href={`${PRODUCTS_PATH}/new`} className={primaryLink}>
          <Plus size={16} aria-hidden /> Thêm sản phẩm
        </Link>
      </header>

      {data?.shopStatus === 'PREPARING' && (
        <Alert tone="info" title="Gian hàng chưa mở">
          Sản phẩm ở trạng thái Hiển thị sẽ công khai khi bạn mở gian hàng.
        </Alert>
      )}

      <div className="flex flex-col gap-4 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-surface)] p-4">
        <div className="w-full sm:max-w-[420px]">
          <SearchField
            label="Tên sản phẩm"
            placeholder="Ví dụ: giỏ mây"
            value={text}
            maxLength={PRODUCT_SEARCH_MAX}
            onValueChange={search}
          />
        </div>
        <ChipGroup
          label="Lọc theo trạng thái"
          options={[
            { value: '', label: 'Tất cả' },
            ...STATUSES.map((value) => ({ value, label: VISIBILITY_LABEL[value] })),
          ]}
          value={[visibility]}
          onValueChange={(v) => setQuery({ status: v[0] ?? null, page: null })}
          multiple={false}
        />
      </div>

      <div ref={results} className="flex scroll-mt-20 flex-col gap-4" aria-busy={loading}>
        {blocked && (
          <Alert tone="danger" title={`${blocked.product.name}: ${blocked.error.message}`}>
            {blocked.error.code === ERR.NO_DELIVERY ? (
              <Link href={DELIVERY_HREF} className={inlineLink}>
                Mở Phương thức giao
              </Link>
            ) : (
              <Link href={`${PRODUCTS_PATH}/${blocked.product.id}`} className={inlineLink}>
                Bổ sung thông tin
              </Link>
            )}
          </Alert>
        )}
        {loadError !== null && (
          <Alert tone="danger" title={errorText(loadError)}>
            <Button
              variant="secondary"
              size="sm"
              className="mt-2"
              loading={loading}
              onClick={reload}
            >
              <RefreshCw size={14} strokeWidth={1.75} aria-hidden />
              Thử lại
            </Button>
          </Alert>
        )}
        {!data ? (
          loadError === null && <LoadingState size="inline" label="Đang tải sản phẩm..." />
        ) : data.total === 0 ? (
          <EmptyState
            icon={<Package size={20} strokeWidth={1.5} />}
            title={filtered ? 'Không tìm thấy sản phẩm phù hợp' : 'Chưa có sản phẩm nào'}
            description={
              filtered
                ? 'Thử tên khác hoặc chọn trạng thái khác.'
                : 'Thêm sản phẩm đầu tiên; bạn có thể lưu nháp rồi bổ sung sau.'
            }
            action={
              filtered ? (
                <Button variant="secondary" onClick={clear}>
                  Xóa bộ lọc
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            <p role="status" className="text-[14px] text-[var(--text-secondary)]">
              {data.total} sản phẩm
            </p>
            <ul
              className={`overflow-hidden rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-surface)] transition-opacity ${loading ? 'opacity-55' : ''}`}
            >
              {data.items.map((product) => (
                <ProductRow
                  key={product.id}
                  product={product}
                  busy={busy}
                  pending={pendingId === product.id}
                  onVisibility={(next) => setVisibility(product, next)}
                  onDelete={() => setDeleting(product)}
                />
              ))}
            </ul>
            <Pagination
              label="Trang danh sách sản phẩm"
              page={data.page}
              totalPages={data.totalPages}
              onPageChange={goTo}
            />
          </>
        )}
      </div>

      <Dialog
        open={deleting !== null}
        onOpenChange={(open) => {
          if (!open && pendingId === null) setDeleting(null);
        }}
      >
        <DialogContent
          title="Xóa sản phẩm nháp?"
          description={deleting ? `"${deleting.name}" sẽ bị xóa và không khôi phục được.` : ''}
        >
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              disabled={pendingId !== null}
              onClick={() => setDeleting(null)}
            >
              Hủy
            </Button>
            <Button variant="danger" loading={pendingId !== null} onClick={confirmDelete}>
              Xóa
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}

function ProductRow({
  product,
  busy,
  pending,
  onVisibility,
  onDelete,
}: {
  product: SellerProductSummary;
  busy: boolean;
  pending: boolean;
  onVisibility: (next: 'PUBLISHED' | 'HIDDEN') => void;
  onDelete: () => void;
}) {
  const href = `${PRODUCTS_PATH}/${product.id}`;
  return (
    <li className="grid grid-cols-[64px_minmax(0,1fr)] items-center gap-x-4 gap-y-3 border-b border-[var(--border)] p-4 last:border-b-0 md:grid-cols-[64px_minmax(0,1fr)_150px_96px_176px]">
      <span className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-[var(--radius-sm)] bg-[var(--brand-rattan-soft)] text-[var(--brand-rattan)]">
        {product.image ? (
          // eslint-disable-next-line @next/next/no-img-element -- served by the object store
          <img
            src={product.image.thumbnailUrl ?? product.image.url}
            alt=""
            loading="lazy"
            className="h-full w-full object-cover"
          />
        ) : (
          <Package className="h-6 w-6" strokeWidth={1.25} aria-hidden />
        )}
      </span>
      <div className="min-w-0">
        <Link
          href={href}
          className="font-semibold text-[var(--text-primary)] underline-offset-4 [overflow-wrap:anywhere] hover:underline"
        >
          {product.name}
        </Link>
        <p className="mt-0.5 text-[14px] text-[var(--text-secondary)]">
          {product.category?.name ?? 'Chưa chọn phân loại'}
        </p>
      </div>
      <div className="col-start-2 text-[14px] tabular-nums md:col-start-auto md:text-right">
        {product.kind === 'READY' ? (
          <>
            <p className="font-medium text-[var(--text-primary)]">
              {product.price === null
                ? 'Chưa có giá'
                : `${product.price.toLocaleString('vi-VN')} đ`}
            </p>
            <p className="text-[var(--text-secondary)]">
              {product.availableQty > 0
                ? `Còn ${product.availableQty.toLocaleString('vi-VN')}`
                : 'Hết hàng'}
            </p>
          </>
        ) : (
          <p className="text-[var(--text-secondary)]">{KIND_LABEL.CUSTOM_ONLY}</p>
        )}
      </div>
      <div className="col-start-2 md:col-start-auto">
        <VisibilityBadge visibility={product.visibility} />
      </div>
      <div className="col-span-2 flex justify-end gap-2 md:col-span-1">
        <Link
          href={href}
          aria-label={`Sửa ${product.name}`}
          className="inline-flex min-h-11 items-center px-2 text-[14px] font-medium text-[var(--brand-bamboo)] underline-offset-4 hover:underline"
        >
          Sửa
        </Link>
        {product.visibility === 'DRAFT' ? (
          <Button
            size="sm"
            variant="ghost"
            disabled={busy}
            aria-label={`Xóa ${product.name}`}
            onClick={onDelete}
          >
            Xóa
          </Button>
        ) : (
          <Button
            size="sm"
            variant="secondary"
            disabled={busy}
            loading={pending}
            aria-label={`${product.visibility === 'PUBLISHED' ? 'Ẩn' : 'Hiển thị lại'} ${product.name}`}
            onClick={() => onVisibility(product.visibility === 'PUBLISHED' ? 'HIDDEN' : 'PUBLISHED')}
          >
            {product.visibility === 'PUBLISHED' ? 'Ẩn' : 'Hiển thị lại'}
          </Button>
        )}
      </div>
    </li>
  );
}
