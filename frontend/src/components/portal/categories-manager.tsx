'use client';

import { ChevronLeft, ChevronRight, Layers, Plus } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState, type FormEvent, type PointerEvent } from 'react';
import { Alert } from '@/components/arc/alert/alert';
import { Badge } from '@/components/arc/badge/badge';
import { Button } from '@/components/arc/button/button';
import { Dialog, DialogContent } from '@/components/arc/dialog/dialog';
import { EmptyState } from '@/components/arc/empty-state/empty-state';
import { Input } from '@/components/arc/input/input';
import { useToastStack } from '@/components/arc/toast-stack/toast-stack';
import { LoadingState } from '@/components/layout/loading-state';
import { ApiError, apiFetch } from '@/lib/api-client';
import { buildAreaUrl } from '@/lib/area-url';

interface Category {
  id: string;
  name: string;
  status: 'PUBLISHED' | 'HIDDEN';
  sortOrder: number;
  productCount: number;
}

interface CategoryPage {
  items: Category[];
  page: number;
  total: number;
  totalPages: number;
}

const path = '/admin/categories';
const invalidName = 'Tên phân loại không hợp lệ hoặc đã tồn tại.';
const denied = 'Bạn không có quyền thực hiện thao tác này.';
const columns = [
  { label: 'Tên phân loại', width: 250, min: 155 },
  { label: 'Thứ tự', width: 92, min: 76 },
  { label: 'Sản phẩm hiển thị', width: 174, min: 112 },
  { label: 'Trạng thái', width: 132, min: 116 },
];

function message(error: unknown) {
  return error instanceof ApiError ? error.message : 'Không thể kết nối. Vui lòng thử lại.';
}

function validateName(value: string) {
  const trimmed = value.trim();
  return !trimmed || trimmed.includes('\0') || Array.from(trimmed).length > 100 ? invalidName : '';
}

function CategoryForm({
  category,
  onClose,
  onSaved,
  onDenied,
}: {
  category: Category | null;
  onClose: () => void;
  onSaved: () => void;
  onDenied: () => void;
}) {
  const nameRef = useRef<HTMLInputElement>(null);
  const orderRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(category?.name ?? '');
  const [order, setOrder] = useState(String(category?.sortOrder ?? 0));
  const [nameError, setNameError] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const sortOrder = Number(order);
  const invalidOrder =
    !order.trim() ||
    !Number.isInteger(sortOrder) ||
    sortOrder < -2147483648 ||
    sortOrder > 2147483647;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const error = validateName(name);
    setNameError(error);
    if (error || invalidOrder) {
      const firstInvalid = error ? nameRef : orderRef;
      firstInvalid.current?.focus();
      return;
    }
    const trimmed = name.trim();
    const body: { name?: string; sortOrder?: number } = {};
    if (trimmed !== category?.name) body.name = trimmed;
    if (category && sortOrder !== category.sortOrder) body.sortOrder = sortOrder;
    if (!Object.keys(body).length) return onClose();
    setSaving(true);
    setFormError('');
    try {
      await apiFetch(category ? path + '/' + category.id : path, {
        method: category ? 'PATCH' : 'POST',
        body,
      });
      onSaved();
    } catch (error) {
      if (error instanceof ApiError && error.status === 403) onDenied();
      else if (error instanceof ApiError && error.code === 'ERR-UC12-01') {
        setNameError(invalidName);
        // Wait for the disabled input to be re-enabled after saving.
        requestAnimationFrame(() => nameRef.current?.focus());
      } else setFormError(message(error));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !saving) onClose();
      }}
    >
      <DialogContent
        title={category ? 'Sửa phân loại' : 'Thêm phân loại'}
        description={
          category
            ? 'Tên mới sẽ được cập nhật ở mọi nơi sử dụng phân loại này.'
            : 'Phân loại mới sẽ hiển thị ngay sau khi lưu.'
        }
      >
        <form className="space-y-5" noValidate onSubmit={save}>
          <Input
            ref={nameRef}
            label="Tên phân loại"
            required
            autoFocus
            disabled={saving}
            placeholder="Ví dụ: Giỏ và làn"
            value={name}
            description="Tối đa 100 ký tự, không trùng tên kể cả khi viết hoa khác nhau."
            onChange={(event) => {
              const value = event.target.value;
              setName(value);
              if (nameError) setNameError(validateName(value));
            }}
            onBlur={() => {
              if (name.trim() && !nameError) setNameError(validateName(name));
            }}
            error={nameError || undefined}
          />
          {category && (
            <Input
              ref={orderRef}
              label="Thứ tự hiển thị"
              type="number"
              required
              step={1}
              disabled={saving}
              description="Số nhỏ hơn sẽ được xếp trước."
              value={order}
              onChange={(event) => setOrder(event.target.value)}
              error={invalidOrder ? 'Nhập số nguyên từ -2147483648 đến 2147483647.' : undefined}
            />
          )}
          {formError && <Alert tone="danger" title={formError} />}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" type="button" disabled={saving} onClick={onClose}>
              Hủy
            </Button>
            <Button type="submit" loading={saving}>
              Lưu
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function CategoryTable({
  rows,
  busy,
  pendingId,
  edit,
  toggle,
}: {
  rows: Category[];
  busy: boolean;
  pendingId: string | null;
  edit: (category: Category) => void;
  toggle: (category: Category) => void;
}) {
  const [widths, setWidths] = useState(columns.map((col) => col.width));
  const resize = useRef<{ x: number; width: number } | null>(null);

  function changeWidth(index: number, width: number) {
    setWidths((current) =>
      current.map((value, i) => (i === index ? Math.max(columns[i].min, width) : value)),
    );
  }

  function startResize(index: number, event: PointerEvent<HTMLSpanElement>) {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    resize.current = { x: event.clientX, width: widths[index] };
  }

  return (
    <div className="overflow-x-auto">
      <table
        aria-label="Danh sách phân loại"
        aria-busy={busy}
        className="block w-full table-fixed text-left text-sm md:table md:min-w-[var(--table-width)]"
        style={
          {
            '--table-width': widths.reduce((sum, width) => sum + width, 170) + 'px',
          } as React.CSSProperties
        }
      >
        <colgroup className="hidden md:table-column-group">
          {columns.map((col, index) => (
            <col key={col.label} style={{ width: widths[index] }} />
          ))}
          <col style={{ width: 170 }} />
        </colgroup>
        <thead className="hidden bg-[var(--bg-subtle)] text-[var(--text-secondary)] md:table-header-group">
          <tr>
            {columns.map((col, index) => (
              <th scope="col" key={col.label} className="relative px-4 py-3 font-medium">
                {col.label}
                <span
                  aria-hidden="true"
                  title="Kéo để chỉnh độ rộng · Nhấp đúp để đặt lại"
                  onPointerDown={(event) => startResize(index, event)}
                  onPointerMove={(event) => {
                    if (resize.current && event.currentTarget.hasPointerCapture(event.pointerId)) {
                      changeWidth(index, resize.current.width + event.clientX - resize.current.x);
                    }
                  }}
                  onLostPointerCapture={() => {
                    resize.current = null;
                  }}
                  onDoubleClick={() => changeWidth(index, col.width)}
                  className="absolute inset-y-2 right-0 w-2 cursor-col-resize touch-none select-none border-r-2 border-transparent hover:border-[var(--brand-bamboo)]"
                />
              </th>
            ))}
            <th scope="col" className="px-4 py-3 text-right font-medium">
              Thao tác
            </th>
          </tr>
        </thead>
        <tbody className="block md:table-row-group">
          {rows.map((row) => {
            const visible = row.status === 'PUBLISHED';
            return (
              <tr
                key={row.id}
                className="grid grid-cols-[1fr_auto] items-center gap-x-2 gap-y-2 border-b border-[var(--border)] p-4 last:border-0 hover:bg-[var(--bg-subtle)] md:table-row"
              >
                <th
                  scope="row"
                  className="min-w-0 font-medium text-[var(--text-primary)] [overflow-wrap:anywhere] md:px-4 md:py-3"
                >
                  {row.name}
                </th>
                <td className="text-[var(--text-secondary)] tabular-nums md:px-4 md:py-3">
                  <span className="md:hidden">Thứ tự: </span>
                  {row.sortOrder}
                </td>
                <td className="text-[var(--text-secondary)] tabular-nums md:px-4 md:py-3">
                  {row.productCount}
                  <span className="md:hidden"> sản phẩm hiển thị</span>
                </td>
                <td className="justify-self-end md:px-4 md:py-3">
                  <Badge tone={visible ? 'success' : 'neutral'} dot size="sm">
                    {visible ? 'Hiển thị' : 'Ẩn'}
                  </Badge>
                </td>
                <td className="col-span-2 md:px-4 md:py-2">
                  <div className="flex justify-end gap-2">
                    <Button size="sm" variant="ghost" disabled={busy} onClick={() => edit(row)}>
                      Sửa
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={busy}
                      loading={pendingId === row.id}
                      onClick={() => toggle(row)}
                    >
                      {visible ? 'Ẩn' : 'Hiện lại'}
                    </Button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function CategoriesManager() {
  const { toast } = useToastStack();
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [data, setData] = useState<CategoryPage | null>(null);
  const [error, setError] = useState('');
  const [forbidden, setForbidden] = useState(false);
  const [loading, setLoading] = useState(true);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [editor, setEditor] = useState<{ category: Category | null } | null>(null);
  const busy = loading || pendingId !== null;

  function reload(target = page) {
    setLoading(true);
    setError('');
    setPage(target);
    setRevision((value) => value + 1);
  }

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    apiFetch<CategoryPage>(path + '?page=' + page, { signal, cache: 'no-store' })
      .then((result) => {
        if (!signal.aborted) setData(result);
      })
      .catch((cause: unknown) => {
        if (signal.aborted) return;
        if (cause instanceof ApiError && cause.status === 403) setForbidden(true);
        else setError(message(cause));
      })
      .finally(() => {
        if (!signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [page, revision]);

  async function toggle(row: Category) {
    if (busy) return;
    const hide = row.status === 'PUBLISHED';
    setPendingId(row.id);
    try {
      await apiFetch(path + '/' + row.id, {
        method: 'PATCH',
        body: { status: hide ? 'HIDDEN' : 'PUBLISHED' },
      });
      toast({ type: 'success', title: hide ? 'Đã ẩn phân loại' : 'Đã hiện lại phân loại' });
      reload();
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 403) setForbidden(true);
      else {
        toast({ type: 'error', title: message(cause) });
        if (cause instanceof ApiError && cause.code === 'ERR-UC12-02') reload();
      }
    } finally {
      setPendingId(null);
    }
  }

  if (forbidden) {
    return (
      <EmptyState
        title={denied}
        description="Tài khoản của bạn chưa được giao quyền quản lý phân loại."
        action={
          <Link
            href={buildAreaUrl('ADMIN')}
            className="inline-flex h-10 items-center rounded-[var(--radius-sm)] bg-[var(--cta-bg)] px-4 text-sm font-medium text-[var(--cta-fg)] transition-colors hover:bg-[var(--cta-hover)]"
          >
            Về Trang quản trị
          </Link>
        }
      />
    );
  }

  return (
    <section className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="font-display text-[28px] font-semibold tracking-tight text-[var(--text-primary)]">
            Phân loại sản phẩm
          </h1>
          {data && (
            <Badge tone="neutral" size="sm">
              {data.total}
            </Badge>
          )}
        </div>
        <Button disabled={busy || !data} onClick={() => setEditor({ category: null })}>
          <Plus size={16} />
          Thêm phân loại
        </Button>
      </header>
      {error && (
        <Alert tone="danger" title="Không tải được danh sách phân loại">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {error}
            <Button variant="secondary" size="sm" onClick={() => reload()}>
              Thử lại
            </Button>
          </div>
        </Alert>
      )}
      <div className="overflow-hidden rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-surface)]">
        {!data ? (
          loading && (
            <LoadingState size="inline" label="Đang tải danh sách phân loại..." className="py-14" />
          )
        ) : data.items.length === 0 ? (
          <EmptyState
            icon={<Layers size={20} />}
            title="Chưa có phân loại"
            description="Chọn Thêm phân loại để tạo phân loại sản phẩm đầu tiên."
          />
        ) : (
          <div className={loading ? 'opacity-55' : undefined}>
            <CategoryTable
              rows={data.items}
              busy={busy}
              pendingId={pendingId}
              edit={(category) => setEditor({ category })}
              toggle={toggle}
            />
          </div>
        )}
        {data && data.totalPages > 1 && (
          <nav
            aria-label="Phân trang"
            className="flex items-center justify-end gap-3 border-t border-[var(--border)] px-4 py-3 text-sm tabular-nums"
          >
            <span>
              Trang {data.page} / {data.totalPages}
            </span>
            <Button
              size="sm"
              variant="secondary"
              aria-label="Trang trước"
              disabled={busy || data.page <= 1}
              onClick={() => reload(data.page - 1)}
            >
              <ChevronLeft size={16} />
            </Button>
            <Button
              size="sm"
              variant="secondary"
              aria-label="Trang sau"
              disabled={busy || data.page >= data.totalPages}
              onClick={() => reload(data.page + 1)}
            >
              <ChevronRight size={16} />
            </Button>
          </nav>
        )}
      </div>
      {editor && (
        <CategoryForm
          category={editor.category}
          onClose={() => setEditor(null)}
          onDenied={() => setForbidden(true)}
          onSaved={() => {
            toast({
              type: 'success',
              title: editor.category ? 'Đã cập nhật phân loại' : 'Đã thêm phân loại',
            });
            setEditor(null);
            reload();
          }}
        />
      )}
    </section>
  );
}
