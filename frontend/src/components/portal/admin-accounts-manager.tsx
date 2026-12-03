'use client';

import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Circle,
  Copy,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Unlock,
  UserCog,
  Users,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion, type Variants } from 'motion/react';
import {
  useCallback,
  useEffect,
  useState,
  type FormEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import { PasswordField } from '@/components/account/password-field';
import { Alert } from '@/components/arc/alert/alert';
import { Badge } from '@/components/arc/badge/badge';
import { Button } from '@/components/arc/button/button';
import { Checkbox } from '@/components/arc/checkbox/checkbox';
import { Dialog, DialogContent } from '@/components/arc/dialog/dialog';
import { EmptyState } from '@/components/arc/empty-state/empty-state';
import { Input } from '@/components/arc/input/input';
import { motionTokens } from '@/components/arc/motion-tokens';
import { SearchField } from '@/components/arc/search-field/search-field';
import { Select } from '@/components/arc/select/select';
import { Textarea } from '@/components/arc/textarea/textarea';
import { useToastStack } from '@/components/arc/toast-stack/toast-stack';
import { LoadingState } from '@/components/layout/loading-state';
import type { AccountType, PermissionGroup } from '@/components/providers/auth-provider';
import { ApiError, apiFetch } from '@/lib/api-client';
import { EMAIL_PATTERN, passwordRules } from '@/lib/auth-messages';

type AdminStatus = 'ACTIVE' | 'LOCKED';

interface AdminAccountItem {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  accountType: AccountType;
  adminStatus: AdminStatus;
  lockReason: string | null;
  adminGrants: PermissionGroup[];
  createdAt: string;
}

const PERMISSION_GROUPS: { value: PermissionGroup; label: string; hint: string }[] = [
  {
    value: 'MODERATION_CATALOG',
    label: 'Kiểm duyệt & Danh mục',
    hint: 'Duyệt hồ sơ xưởng, đổi thông tin xưởng, xác minh chứng nhận và quản lý phân loại.',
  },
  {
    value: 'NEWS',
    label: 'Tin tức cộng đồng',
    hint: 'Soạn, đăng, sửa và ẩn bài viết tin tức làng nghề.',
  },
  {
    value: 'TRANSACTION_MONITORING',
    label: 'Giám sát giao dịch',
    hint: 'Xem thống kê và tra cứu đơn mua, đơn đặt riêng, yêu cầu báo giá (chỉ đọc).',
  },
];

const PERMISSION_LABEL: Record<PermissionGroup, string> = {
  MODERATION_CATALOG: 'Kiểm duyệt & Danh mục',
  NEWS: 'Tin tức cộng đồng',
  TRANSACTION_MONITORING: 'Giám sát giao dịch',
};

const STATUS_OPTIONS = [
  { value: 'ALL', label: 'Tất cả trạng thái' },
  { value: 'ACTIVE', label: 'Đang hoạt động' },
  { value: 'LOCKED', label: 'Đã khóa' },
];

const GROUP_OPTIONS = [
  { value: 'ALL', label: 'Tất cả nhóm quyền' },
  ...PERMISSION_GROUPS.map((g) => ({ value: g.value, label: g.label })),
];

const VN_PHONE_PATTERN = /^0\d{9}$/;
const PAGE_SIZE = 8;
const LOAD_ERROR_MESSAGE = 'Chưa tải được danh sách tài khoản quản trị. Vui lòng thử lại.';

type ResizableCol = 'fullName' | 'email' | 'phone' | 'roles' | 'status' | 'lockReason' | 'createdAt';

const DEFAULT_COL_WIDTHS: Record<ResizableCol, number> = {
  fullName: 175,
  email: 245,
  phone: 140,
  roles: 195,
  status: 145,
  lockReason: 185,
  createdAt: 145,
};

const MIN_COL_WIDTH = 96;
const MAX_COL_WIDTH = 520;

interface AdminListResponse {
  items: AdminAccountItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

function buildPageList(current: number, total: number): (number | 'ellipsis')[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const pages: (number | 'ellipsis')[] = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  if (start > 2) pages.push('ellipsis');
  for (let p = start; p <= end; p++) pages.push(p);
  if (end < total - 1) pages.push('ellipsis');
  pages.push(total);
  return pages;
}

function formatVnDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  const parts = new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('day')}/${get('month')}/${get('year')} ${get('hour')}:${get('minute')}`;
}

/** UC-34 — Quản lý tài khoản và phân quyền quản trị viên (chỉ Trưởng BQL). */
export function AdminAccountsManager() {
  const { toast } = useToastStack();
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [groupFilter, setGroupFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<AdminAccountItem[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  // Loading flags are derived from which request last settled, so no state is set synchronously in the effect.
  const [reloadSeq, setReloadSeq] = useState(0);
  const requestKey = `${page}|${statusFilter}|${groupFilter}|${searchQuery}|${reloadSeq}`;
  const [settledKey, setSettledKey] = useState('');
  const [settledError, setSettledError] = useState<string | null>(null);
  const initialLoading = settledKey === '';
  const refreshing = settledKey !== requestKey;
  const loadError = settledKey === requestKey ? settledError : null;

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [colWidths, setColWidths] = useState<Record<ResizableCol, number>>(DEFAULT_COL_WIDTHS);
  const [resizingCol, setResizingCol] = useState<ResizableCol | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  function startResize(col: ResizableCol, event: ReactPointerEvent<HTMLSpanElement>) {
    event.preventDefault();
    event.stopPropagation();
    const startX = event.clientX;
    const startWidth = colWidths[col];
    setResizingCol(col);

    const onMove = (moveEvent: PointerEvent) => {
      const next = Math.min(MAX_COL_WIDTH, Math.max(MIN_COL_WIDTH, startWidth + (moveEvent.clientX - startX)));
      setColWidths((prev) => (prev[col] === next ? prev : { ...prev, [col]: next }));
    };
    const onUp = () => {
      setResizingCol(null);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }
  const [editing, setEditing] = useState<AdminAccountItem | null>(null);
  const [lockTarget, setLockTarget] = useState<AdminAccountItem | null>(null);
  const [resetTarget, setResetTarget] = useState<AdminAccountItem | null>(null);

  const hasFilters = statusFilter !== 'ALL' || groupFilter !== 'ALL' || searchQuery.length > 0;

  function submitSearch(event: FormEvent) {
    event.preventDefault();
    setPage(1);
    setSearchQuery(searchInput.trim());
  }

  function handleSearchChange(next: string) {
    setSearchInput(next);
    // Clearing via the built-in X button resets the active query immediately.
    if (next === '' && searchQuery !== '') {
      setPage(1);
      setSearchQuery('');
    }
  }

  function handleStatusChange(next: string) {
    setPage(1);
    setStatusFilter(next);
  }

  function handleGroupChange(next: string) {
    setPage(1);
    setGroupFilter(next);
  }

  async function copyText(key: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      toast({ type: 'error', title: 'Không thể sao chép vào bộ nhớ tạm' });
    }
  }

  const fetchAdmins = useCallback(() => setReloadSeq((n) => n + 1), []);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams();
    params.set('page', String(page));
    params.set('limit', String(PAGE_SIZE));
    if (statusFilter !== 'ALL') params.set('status', statusFilter);
    if (groupFilter !== 'ALL') params.set('permissionGroup', groupFilter);
    if (searchQuery) params.set('q', searchQuery);
    apiFetch<AdminListResponse>(`/admin/admins?${params.toString()}`)
      .then((data) => {
        if (!active) return;
        setItems(data.items);
        setTotal(data.total);
        setTotalPages(data.totalPages);
        setSettledError(null);
        setSettledKey(requestKey);
      })
      .catch(() => {
        if (!active) return;
        // Alt-09 / ERR-UC34-05: do not show stale data when the list fails to load.
        setItems([]);
        setTotal(0);
        setTotalPages(1);
        setSettledError(LOAD_ERROR_MESSAGE);
        setSettledKey(requestKey);
      });
    return () => {
      active = false;
    };
  }, [page, statusFilter, groupFilter, searchQuery, requestKey]);

  function resetFilters() {
    setPage(1);
    setSearchInput('');
    setSearchQuery('');
    setStatusFilter('ALL');
    setGroupFilter('ALL');
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <h1 className="font-display text-[28px] font-semibold tracking-tight text-[var(--text-primary)]">
            Quản trị viên
          </h1>
          {!initialLoading && !loadError && (
            <Badge tone="neutral" size="sm">
              {total}
            </Badge>
          )}
        </div>
        <Button onClick={() => setCreateOpen(true)} className="shrink-0">
          <Plus size={16} strokeWidth={2} />
          Thêm quản trị viên
        </Button>
      </div>

      {/* Filters */}
      <form
        onSubmit={submitSearch}
        className="flex flex-wrap items-end justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-surface)] px-4 py-3.5"
      >
        <div className="flex flex-1 flex-wrap items-end gap-3">
          <div className="w-full sm:min-w-[260px] sm:flex-1 lg:max-w-[380px]">
            <SearchField
              label="Tìm kiếm"
              placeholder="Họ tên, email hoặc số điện thoại..."
              value={searchInput}
              onValueChange={handleSearchChange}
            />
          </div>
          <div className="w-full sm:w-[190px]">
            <Select
              label="Trạng thái"
              value={statusFilter}
              onValueChange={handleStatusChange}
              options={STATUS_OPTIONS}
            />
          </div>
          <div className="w-full sm:w-[230px]">
            <Select
              label="Nhóm quyền"
              value={groupFilter}
              onValueChange={handleGroupChange}
              options={GROUP_OPTIONS}
            />
          </div>
        </div>
        <div className="ml-auto flex items-center gap-2">
          {hasFilters && (
            <Button type="button" variant="ghost" onClick={resetFilters}>
              Xóa bộ lọc
            </Button>
          )}
          <span className="group relative inline-flex shrink-0">
            <Button
              type="submit"
              variant="primary"
              aria-label="Tìm kiếm"
              className="!w-[var(--control-height-md)] !px-0"
            >
              <Search size={16} strokeWidth={2} />
            </Button>
            <span
              role="tooltip"
              className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-1.5 -translate-x-1/2 translate-y-1 whitespace-nowrap rounded-[6px] bg-[var(--text-primary)] px-2 py-1 text-[12px] font-medium text-[var(--bg-surface)] opacity-0 shadow-sm transition-all duration-150 group-hover:translate-y-0 group-hover:opacity-100 group-has-[:focus-visible]:translate-y-0 group-has-[:focus-visible]:opacity-100"
            >
              Tìm kiếm
            </span>
          </span>
        </div>
      </form>

      {/* Table / Error / Empty */}
      {loadError ? (
        <Alert tone="danger" title="Không tải được danh sách">
          <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
            <span>{loadError}</span>
            <Button variant="secondary" size="sm" onClick={() => void fetchAdmins()}>
              <RefreshCw size={14} strokeWidth={1.75} />
              Thử lại
            </Button>
          </div>
        </Alert>
      ) : initialLoading ? (
        <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-surface)]">
          <LoadingState size="inline" label="Đang tải danh sách quản trị viên..." className="py-14" />
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-surface)]">
          <EmptyState
            icon={<Users size={20} strokeWidth={1.5} />}
            title="Không tìm thấy tài khoản phù hợp"
            description={
              hasFilters
                ? 'Thử bỏ bớt điều kiện lọc trạng thái hoặc nhóm quyền.'
                : 'Chưa có tài khoản quản trị viên nào.'
            }
            action={
              hasFilters ? (
                <Button variant="secondary" onClick={resetFilters}>
                  Xóa bộ lọc
                </Button>
              ) : undefined
            }
          />
        </div>
      ) : (
        <div
          className={`overflow-x-auto rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-surface)] ${
            resizingCol ? 'select-none' : ''
          }`}
        >
          <table
            className="w-full table-fixed border-separate border-spacing-0 text-left text-[13.5px]"
            style={{
              minWidth:
                Object.values(colWidths).reduce((sum, w) => sum + w, 0) + 116,
            }}
          >
            <colgroup>
              <col style={{ width: colWidths.fullName }} />
              <col style={{ width: colWidths.email }} />
              <col style={{ width: colWidths.phone }} />
              <col style={{ width: colWidths.roles }} />
              <col style={{ width: colWidths.status }} />
              <col style={{ width: colWidths.lockReason }} />
              <col style={{ width: colWidths.createdAt }} />
              <col style={{ width: 116 }} />
            </colgroup>
            <thead>
              <tr className="text-[11.5px] font-semibold uppercase tracking-[0.05em] text-[var(--text-muted)]">
                {(
                  [
                    { key: 'fullName', label: 'Họ tên', first: true },
                    { key: 'email', label: 'Email' },
                    { key: 'phone', label: 'Số điện thoại' },
                    { key: 'roles', label: 'Vai trò / Nhóm quyền' },
                    { key: 'status', label: 'Trạng thái' },
                    { key: 'lockReason', label: 'Lý do khóa' },
                    { key: 'createdAt', label: 'Ngày tạo' },
                  ] as { key: ResizableCol; label: string; first?: boolean }[]
                ).map((col) => (
                  <th
                    key={col.key}
                    className={`relative whitespace-nowrap border-b border-[var(--border)] bg-[var(--bg-subtle)] py-2.5 ${
                      col.first ? 'rounded-tl-[calc(var(--radius-md)-1px)] pl-4 pr-3' : 'px-3.5'
                    }`}
                  >
                    <span className="block truncate">{col.label}</span>
                    <span
                      role="separator"
                      aria-orientation="vertical"
                      aria-label={`Kéo chỉnh độ rộng cột ${col.label}`}
                      onPointerDown={(e) => startResize(col.key, e)}
                      onDoubleClick={() =>
                        setColWidths((prev) => ({ ...prev, [col.key]: DEFAULT_COL_WIDTHS[col.key] }))
                      }
                      title="Kéo để chỉnh độ rộng · Nhấp đúp để đặt lại"
                      className={`absolute inset-y-1.5 right-0 w-2 cursor-col-resize after:absolute after:inset-y-0 after:right-0.5 after:w-[2px] after:rounded-full after:transition-colors ${
                        resizingCol === col.key
                          ? 'after:bg-[var(--brand-bamboo)]'
                          : 'after:bg-transparent hover:after:bg-[var(--brand-bamboo)]/70'
                      }`}
                    />
                  </th>
                ))}
                <th className="whitespace-nowrap rounded-tr-[calc(var(--radius-md)-1px)] border-b border-[var(--border)] bg-[var(--bg-subtle)] px-4 py-2.5 text-right">
                  Thao tác
                </th>
              </tr>
            </thead>
            <tbody
              aria-busy={refreshing || undefined}
              className={`transition-opacity duration-150 ${refreshing ? 'pointer-events-none opacity-55' : 'opacity-100'}`}
            >
              {items.map((admin, index) => {
                const isSuper = admin.accountType === 'SUPER_ADMIN';
                const isLocked = admin.adminStatus === 'LOCKED';
                const emailCopied = copiedKey === `${admin.id}:email`;
                const phoneCopied = copiedKey === `${admin.id}:phone`;
                const isLast = index === items.length - 1;
                const cellBorder = isLast ? '' : 'border-b border-[var(--border-subtle)]';
                const roundBottom = isLast && totalPages <= 1;
                return (
                  <tr key={admin.id} className="align-middle transition-colors hover:bg-[var(--bg-subtle)]/50">
                    <td
                      title={admin.fullName}
                      className={`truncate px-4 py-2 font-medium text-[var(--text-primary)] ${cellBorder} ${
                        roundBottom ? 'rounded-bl-[calc(var(--radius-md)-1px)]' : ''
                      }`}
                    >
                      {admin.fullName}
                    </td>
                    <td className={`group/copy px-3.5 py-2 text-[13px] text-[var(--text-secondary)] ${cellBorder}`}>
                      <span className="flex min-w-0 items-center gap-1">
                        <span title={admin.email} className="min-w-0 truncate">
                          {admin.email}
                        </span>
                        <ActionIconButton
                          label="Sao chép email"
                          tooltip={emailCopied ? 'Đã sao chép' : 'Sao chép email'}
                          onClick={() => void copyText(`${admin.id}:email`, admin.email)}
                          className={`shrink-0 transition-opacity duration-150 ${
                            emailCopied
                              ? 'pointer-events-auto opacity-100 text-[var(--brand-bamboo)]'
                              : 'pointer-events-none opacity-0 text-[var(--text-muted)] group-hover/copy:pointer-events-auto group-hover/copy:opacity-100 focus-visible:pointer-events-auto focus-visible:opacity-100 [@media(hover:none)]:pointer-events-auto [@media(hover:none)]:opacity-100'
                          }`}
                        >
                          {emailCopied ? (
                            <Check size={13.5} strokeWidth={2} />
                          ) : (
                            <Copy size={13.5} strokeWidth={1.75} />
                          )}
                        </ActionIconButton>
                      </span>
                    </td>
                    <td className={`group/copy px-3.5 py-2 text-[13px] tabular-nums text-[var(--text-secondary)] ${cellBorder}`}>
                      {admin.phone ? (
                        <span className="flex min-w-0 items-center gap-1">
                          <span className="min-w-0 truncate">{admin.phone}</span>
                          <ActionIconButton
                            label="Sao chép số điện thoại"
                            tooltip={phoneCopied ? 'Đã sao chép' : 'Sao chép SĐT'}
                            onClick={() => void copyText(`${admin.id}:phone`, admin.phone!)}
                            className={`shrink-0 transition-opacity duration-150 ${
                              phoneCopied
                                ? 'pointer-events-auto opacity-100 text-[var(--brand-bamboo)]'
                                : 'pointer-events-none opacity-0 text-[var(--text-muted)] group-hover/copy:pointer-events-auto group-hover/copy:opacity-100 focus-visible:pointer-events-auto focus-visible:opacity-100 [@media(hover:none)]:pointer-events-auto [@media(hover:none)]:opacity-100'
                            }`}
                          >
                            {phoneCopied ? (
                              <Check size={13.5} strokeWidth={2} />
                            ) : (
                              <Copy size={13.5} strokeWidth={1.75} />
                            )}
                          </ActionIconButton>
                        </span>
                      ) : (
                        <span className="text-[var(--text-muted)]">—</span>
                      )}
                    </td>
                    <td className={`px-3.5 py-2 ${cellBorder}`}>
                      {isSuper ? (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge tone="info" size="sm" icon={<ShieldCheck size={12} />}>
                            Trưởng BQL
                          </Badge>
                          <span className="truncate text-[12px] text-[var(--text-muted)]">Toàn quyền</span>
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-1">
                          {admin.adminGrants.map((group) => (
                            <Badge key={group} tone="neutral" size="sm" outline>
                              {PERMISSION_LABEL[group]}
                            </Badge>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className={`whitespace-nowrap px-3.5 py-2 ${cellBorder}`}>
                      <Badge tone={isLocked ? 'danger' : 'success'} size="sm" dot>
                        {isLocked ? 'Đã khóa' : 'Đang hoạt động'}
                      </Badge>
                    </td>
                    <td
                      title={isLocked && admin.lockReason ? admin.lockReason : undefined}
                      className={`truncate px-3.5 py-2 text-[13px] text-[var(--text-secondary)] ${cellBorder}`}
                    >
                      {isLocked && admin.lockReason ? (
                        admin.lockReason
                      ) : (
                        <span className="text-[var(--text-muted)]">—</span>
                      )}
                    </td>
                    <td className={`truncate whitespace-nowrap px-3.5 py-2 text-[13px] tabular-nums text-[var(--text-secondary)] ${cellBorder}`}>
                      {formatVnDateTime(admin.createdAt)}
                    </td>
                    <td
                      className={`whitespace-nowrap px-4 py-2 text-right ${cellBorder} ${
                        roundBottom ? 'rounded-br-[calc(var(--radius-md)-1px)]' : ''
                      }`}
                    >
                      {isSuper ? (
                        <span className="text-[12.5px] text-[var(--text-muted)]">—</span>
                      ) : (
                        <div className="inline-flex flex-nowrap items-center justify-end gap-1">
                          <ActionIconButton
                            label="Sửa"
                            tooltip="Sửa thông tin & quyền"
                            onClick={() => setEditing(admin)}
                          >
                            <UserCog size={16} strokeWidth={1.75} />
                          </ActionIconButton>
                          <ActionIconButton
                            label="Đặt lại mật khẩu"
                            tooltip="Đặt lại mật khẩu"
                            onClick={() => setResetTarget(admin)}
                          >
                            <KeyRound size={16} strokeWidth={1.75} />
                          </ActionIconButton>
                          <ActionIconButton
                            label={isLocked ? 'Mở khóa' : 'Khóa'}
                            tooltip={isLocked ? 'Mở khóa tài khoản' : 'Khóa tài khoản'}
                            onClick={() => setLockTarget(admin)}
                            className={isLocked ? 'text-[var(--brand-bamboo)]' : 'text-[var(--state-danger)]'}
                          >
                            {isLocked ? (
                              <Unlock size={16} strokeWidth={1.75} />
                            ) : (
                              <Lock size={16} strokeWidth={1.75} />
                            )}
                          </ActionIconButton>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {totalPages > 1 && (
            <nav
              aria-label="Phân trang danh sách quản trị viên"
              className="flex items-center justify-between border-t border-[var(--border)] px-4 py-2 text-[13px] text-[var(--text-muted)]"
            >
              <span>
                Trang <strong className="font-medium text-[var(--text-primary)]">{page}</strong> / {totalPages}
              </span>
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label="Trang trước"
                  disabled={page <= 1 || refreshing}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="!h-8 !w-8 !min-h-0 !px-0"
                >
                  <ChevronLeft size={15} strokeWidth={1.75} />
                </Button>
                {buildPageList(page, totalPages).map((entry, idx) =>
                  entry === 'ellipsis' ? (
                    <span key={`e-${idx}`} className="px-1.5 text-[var(--text-muted)]">
                      …
                    </span>
                  ) : (
                    <Button
                      key={entry}
                      type="button"
                      variant={entry === page ? 'primary' : 'ghost'}
                      size="sm"
                      aria-current={entry === page ? 'page' : undefined}
                      disabled={refreshing}
                      onClick={() => setPage(entry)}
                      className="!h-8 !min-w-8 !min-h-0 !px-2 tabular-nums"
                    >
                      {entry}
                    </Button>
                  ),
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label="Trang sau"
                  disabled={page >= totalPages || refreshing}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="!h-8 !w-8 !min-h-0 !px-0"
                >
                  <ChevronRight size={15} strokeWidth={1.75} />
                </Button>
              </div>
            </nav>
          )}
        </div>
      )}

      <CreateAdminDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreated={() => {
          toast({ type: 'success', title: 'Đã tạo tài khoản quản trị viên' });
          void fetchAdmins();
        }}
      />

      <EditAdminDialog
        admin={editing}
        onClose={() => setEditing(null)}
        onUpdated={() => {
          toast({ type: 'success', title: 'Đã cập nhật quản trị viên' });
          void fetchAdmins();
        }}
      />

      <LockAdminDialog
        admin={lockTarget}
        onClose={() => setLockTarget(null)}
        onDone={(locked) => {
          toast({
            type: 'success',
            title: locked ? 'Đã khóa tài khoản quản trị viên' : 'Đã mở khóa tài khoản quản trị viên',
          });
          void fetchAdmins();
        }}
      />

      <ResetPasswordDialog
        admin={resetTarget}
        onClose={() => setResetTarget(null)}
        onDone={() => {
          toast({ type: 'success', title: 'Đã đặt lại mật khẩu' });
        }}
      />
    </div>
  );
}

type FormField = 'fullName' | 'email' | 'phone' | 'password' | 'permissionGroups' | 'actorPassword';

function ActionIconButton({
  label,
  tooltip,
  onClick,
  className,
  children,
}: {
  label: string;
  tooltip: string;
  onClick: () => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span className="group relative inline-flex">
      <Button
        variant="ghost"
        size="sm"
        aria-label={label}
        onClick={onClick}
        className={`!h-8 !w-8 !min-h-0 !px-0 ${className ?? ''}`}
      >
        {children}
      </Button>
      <span
        role="tooltip"
        className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-1.5 -translate-x-1/2 translate-y-1 whitespace-nowrap rounded-[6px] bg-[var(--text-primary)] px-2 py-1 text-[12px] font-medium text-[var(--bg-surface)] opacity-0 shadow-sm transition-all duration-150 group-hover:translate-y-0 group-hover:opacity-100 group-has-[:focus-visible]:translate-y-0 group-has-[:focus-visible]:opacity-100"
      >
        {tooltip}
      </span>
    </span>
  );
}

const CREATE_STEPS = [
  {
    id: 0,
    short: 'Thông tin',
    title: 'Thêm quản trị viên — Thông tin tài khoản',
    description: 'Nhập họ tên, email đăng nhập và mật khẩu khởi tạo cho cán bộ quản lý.',
  },
  {
    id: 1,
    short: 'Phân quyền',
    title: 'Thêm quản trị viên — Phân nhóm quyền',
    description: 'Chọn ít nhất một nhóm quyền nghiệp vụ. Có thể điều chỉnh bất kỳ lúc nào.',
  },
  {
    id: 2,
    short: 'Xác nhận',
    title: 'Thêm quản trị viên — Xem lại và tạo',
    description: 'Kiểm tra lại thông tin trước khi kích hoạt tài khoản trên Trang quản trị.',
  },
] as const;

const stepVariants: Variants = {
  enter: ({ direction, reduce }: { direction: number; reduce: boolean }) =>
    reduce ? { opacity: 0 } : { opacity: 0, x: direction * 20 },
  center: ({ reduce }: { direction: number; reduce: boolean }) => ({
    opacity: 1,
    x: 0,
    transition: reduce
      ? { duration: motionTokens.duration.instant }
      : {
          x: motionTokens.spring.smooth,
          opacity: { duration: motionTokens.duration.standard, ease: [...motionTokens.ease.enter] },
        },
  }),
  exit: ({ direction, reduce }: { direction: number; reduce: boolean }) =>
    reduce
      ? { opacity: 0, transition: { duration: 0 } }
      : {
          opacity: 0,
          x: direction * -16,
          transition: { duration: motionTokens.duration.fast, ease: [...motionTokens.ease.standard] },
        },
};

function CreateAdminDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: () => void;
}) {
  const reduce = !!useReducedMotion();
  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [direction, setDirection] = useState(1);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [actorPassword, setActorPassword] = useState('');
  const [groups, setGroups] = useState<PermissionGroup[]>([]);
  const [errors, setErrors] = useState<Partial<Record<FormField, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Reset the form when the dialog closes; done during render, not in an effect.
  const [prevOpen, setPrevOpen] = useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (!open) {
      setStep(0);
      setDirection(1);
      setFullName('');
      setEmail('');
      setPhone('');
      setPassword('');
      setActorPassword('');
      setGroups([]);
      setErrors({});
      setFormError(null);
    }
  }

  function toggleGroup(group: PermissionGroup, checked: boolean) {
    setGroups((prev) => (checked ? [...prev, group] : prev.filter((g) => g !== group)));
    setErrors((prev) => ({ ...prev, permissionGroups: undefined }));
  }

  function validateStep0(): boolean {
    const nextErrors: Partial<Record<FormField, string>> = {};
    if (!fullName.trim()) nextErrors.fullName = 'Vui lòng nhập họ tên.';
    if (!EMAIL_PATTERN.test(email.trim())) nextErrors.email = 'Email chưa đúng định dạng.';
    if (phone.trim() && !VN_PHONE_PATTERN.test(phone.trim())) {
      nextErrors.phone = 'Số điện thoại cần gồm đúng 10 chữ số (bắt đầu bằng 0).';
    }
    if (!passwordRules(password).every((r) => r.met)) {
      nextErrors.password = 'Mật khẩu cần từ 8 đến 64 ký tự, gồm cả chữ và số.';
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return false;
    }
    setErrors({});
    return true;
  }

  function validateStep1(): boolean {
    if (groups.length === 0) {
      setErrors({ permissionGroups: 'Vui lòng chọn ít nhất một nhóm quyền.' });
      return false;
    }
    setErrors({});
    return true;
  }

  function goTo(target: 0 | 1 | 2) {
    setFormError(null);
    setDirection(target > step ? 1 : -1);
    setStep(target);
  }

  function handleNext() {
    if (step === 0 && validateStep0()) goTo(1);
    else if (step === 1 && validateStep1()) goTo(2);
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (step < 2) {
      handleNext();
      return;
    }

    if (!actorPassword) {
      setErrors({ actorPassword: 'Vui lòng nhập mật khẩu Trưởng BQL để xác nhận.' });
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      await apiFetch('/admin/admins', {
        method: 'POST',
        body: {
          fullName: fullName.trim(),
          email: email.trim(),
          phone: phone.trim() || undefined,
          password,
          permissionGroups: groups,
          actorPassword,
        },
      });
      onOpenChange(false);
      onCreated();
    } catch (err) {
      if (err instanceof ApiError) {
        const field = err.details?.field as FormField | undefined;
        if (field === 'actorPassword') {
          setActorPassword('');
          setErrors({ actorPassword: err.message });
        } else if (field === 'permissionGroups') {
          setPassword('');
          setActorPassword('');
          setErrors({ permissionGroups: err.message });
          goTo(1);
        } else if (field) {
          setPassword('');
          setActorPassword('');
          setErrors({ [field]: err.message });
          goTo(0);
        } else {
          setActorPassword('');
          setFormError(err.message);
        }
      } else {
        setActorPassword('');
        setFormError('Hệ thống đang gặp sự cố. Vui lòng thử lại sau.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  const meta = CREATE_STEPS[step];
  const rules = passwordRules(password);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={meta.title}
        description={meta.description}
        className="!w-[min(calc(100vw-2rem),560px)]"
      >
        {/* Connected workflow stepper */}
        <ol className="mb-6 flex items-center" aria-label="Các bước tạo quản trị viên">
          {CREATE_STEPS.map((item, idx) => {
            const done = item.id < step;
            const current = item.id === step;
            const clickable = item.id < step;
            const isLastStep = idx === CREATE_STEPS.length - 1;
            return (
              <li key={item.id} className={`flex items-center ${isLastStep ? 'shrink-0' : 'flex-1'}`}>
                <button
                  type="button"
                  disabled={!clickable}
                  onClick={() => clickable && goTo(item.id)}
                  className={`group flex shrink-0 items-center gap-2 rounded-full pr-1 text-[13px] transition-colors ${
                    clickable ? 'cursor-pointer' : 'cursor-default'
                  }`}
                >
                  <span
                    className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[12px] font-semibold transition-all duration-200 ${
                      done
                        ? 'bg-[var(--brand-bamboo)] text-white group-hover:opacity-90'
                        : current
                          ? 'bg-[var(--text-primary)] text-[var(--bg-surface)] ring-4 ring-[var(--brand-bamboo-soft)]'
                          : 'border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[var(--text-muted)]'
                    }`}
                  >
                    {done ? <Check size={13.5} strokeWidth={2.5} /> : item.id + 1}
                  </span>
                  <span
                    className={`whitespace-nowrap transition-colors ${
                      current
                        ? 'font-semibold text-[var(--text-primary)]'
                        : done
                          ? 'font-medium text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]'
                          : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {item.short}
                  </span>
                </button>
                {!isLastStep && (
                  <div
                    aria-hidden="true"
                    className="relative mx-3 h-[2px] flex-1 overflow-hidden rounded-full bg-[var(--border)]"
                  >
                    <motion.div
                      className="absolute inset-0 origin-left bg-[var(--brand-bamboo)]"
                      initial={false}
                      animate={{ scaleX: done ? 1 : 0 }}
                      transition={
                        reduce
                          ? { duration: 0 }
                          : { duration: motionTokens.duration.standard, ease: [...motionTokens.ease.enter] }
                      }
                    />
                  </div>
                )}
              </li>
            );
          })}
        </ol>

        <form noValidate onSubmit={onSubmit}>
          <div className="min-h-[260px] overflow-x-hidden px-0.5">
            <AnimatePresence mode="wait" initial={false} custom={{ direction, reduce }}>
              {step === 0 && (
                <motion.div
                  key="step-0"
                  custom={{ direction, reduce }}
                  variants={stepVariants}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  className="space-y-4"
                >
                  <Input
                    label="Họ tên"
                    placeholder="Nguyễn Văn Minh"
                    maxLength={100}
                    value={fullName}
                    onChange={(e) => {
                      setFullName(e.target.value);
                      setErrors((p) => ({ ...p, fullName: undefined }));
                    }}
                    error={errors.fullName}
                  />
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Input
                      label="Email"
                      type="email"
                      placeholder="canbo@phuvinh.vn"
                      maxLength={100}
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        setErrors((p) => ({ ...p, email: undefined }));
                      }}
                      error={errors.email}
                    />
                    <Input
                      label="Số điện thoại (không bắt buộc)"
                      placeholder="0912345678"
                      maxLength={10}
                      value={phone}
                      onChange={(e) => {
                        setPhone(e.target.value);
                        setErrors((p) => ({ ...p, phone: undefined }));
                      }}
                      error={errors.phone}
                    />
                  </div>
                  <div className="space-y-2">
                    <PasswordField
                      label="Mật khẩu khởi tạo"
                      autoComplete="new-password"
                      maxLength={64}
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        setErrors((p) => ({ ...p, password: undefined }));
                      }}
                      error={errors.password}
                    />
                    <div className="flex flex-wrap gap-3 text-[12.5px]">
                      {rules.map((rule) => {
                        const Icon = rule.met ? Check : Circle;
                        return (
                          <span
                            key={rule.label}
                            className={`inline-flex items-center gap-1.5 ${
                              rule.met ? 'text-[var(--brand-bamboo)]' : 'text-[var(--text-muted)]'
                            }`}
                          >
                            <Icon size={rule.met ? 13 : 8} strokeWidth={rule.met ? 2.25 : 3} aria-hidden="true" />
                            {rule.label}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                </motion.div>
              )}

              {step === 1 && (
                <motion.div
                  key="step-1"
                  custom={{ direction, reduce }}
                  variants={stepVariants}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  className="space-y-3"
                >
                  {PERMISSION_GROUPS.map((group) => {
                    const checked = groups.includes(group.value);
                    return (
                      <div
                        key={group.value}
                        className={`rounded-[var(--radius-sm)] border px-2 py-1.5 transition-colors ${
                          checked
                            ? 'border-[var(--brand-bamboo)] bg-[var(--brand-bamboo-soft)]/35'
                            : 'border-[var(--border)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)]'
                        }`}
                      >
                        <Checkbox
                          label={group.label}
                          description={group.hint}
                          checked={checked}
                          onCheckedChange={(val) => toggleGroup(group.value, val === true)}
                        />
                      </div>
                    );
                  })}
                  {errors.permissionGroups && (
                    <p role="alert" className="text-[13px] text-[var(--state-danger)]">
                      {errors.permissionGroups}
                    </p>
                  )}
                </motion.div>
              )}

              {step === 2 && (
                <motion.div
                  key="step-2"
                  custom={{ direction, reduce }}
                  variants={stepVariants}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  className="space-y-4"
                >
                  <dl className="divide-y divide-[var(--border-subtle)] rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg-canvas)] text-[14px]">
                    <div className="grid grid-cols-[130px_1fr] gap-3 px-4 py-2.5">
                      <dt className="text-[var(--text-muted)]">Họ tên</dt>
                      <dd className="font-medium text-[var(--text-primary)]">{fullName.trim()}</dd>
                    </div>
                    <div className="grid grid-cols-[130px_1fr] gap-3 px-4 py-2.5">
                      <dt className="text-[var(--text-muted)]">Email</dt>
                      <dd className="text-[var(--text-primary)]">{email.trim().toLowerCase()}</dd>
                    </div>
                    <div className="grid grid-cols-[130px_1fr] gap-3 px-4 py-2.5">
                      <dt className="text-[var(--text-muted)]">Số điện thoại</dt>
                      <dd className="tabular-nums text-[var(--text-primary)]">{phone.trim() || '—'}</dd>
                    </div>
                    <div className="grid grid-cols-[130px_1fr] gap-3 px-4 py-2.5">
                      <dt className="text-[var(--text-muted)]">Nhóm quyền</dt>
                      <dd className="flex flex-wrap gap-1.5">
                        {groups.map((g) => (
                          <Badge key={g} tone="neutral" size="sm" outline>
                            {PERMISSION_LABEL[g]}
                          </Badge>
                        ))}
                      </dd>
                    </div>
                  </dl>
                  <PasswordField
                    label="Mật khẩu Trưởng BQL để xác nhận"
                    placeholder="Nhập mật khẩu đăng nhập hiện tại của bạn"
                    autoComplete="current-password"
                    maxLength={64}
                    value={actorPassword}
                    onChange={(e) => {
                      setActorPassword(e.target.value);
                      setErrors((p) => ({ ...p, actorPassword: undefined }));
                    }}
                    error={errors.actorPassword}
                  />
                  {formError && (
                    <p role="alert" className="text-[13.5px] text-[var(--state-danger)]">
                      {formError}
                    </p>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <div className="mt-5 flex items-center justify-between border-t border-[var(--border)] pt-4">
            {step === 0 ? (
              <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
                Hủy
              </Button>
            ) : (
              <Button type="button" variant="ghost" onClick={() => goTo((step - 1) as 0 | 1)}>
                <ArrowLeft size={15} strokeWidth={1.75} />
                Quay lại
              </Button>
            )}

            {step < 2 ? (
              <Button type="submit">
                Tiếp theo
                <ArrowRight size={15} strokeWidth={1.75} />
              </Button>
            ) : (
              <Button type="submit" loading={submitting}>
                Tạo tài khoản
              </Button>
            )}
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function EditAdminDialog({
  admin,
  onClose,
  onUpdated,
}: {
  admin: AdminAccountItem | null;
  onClose: () => void;
  onUpdated: () => void;
}) {
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [groups, setGroups] = useState<PermissionGroup[]>([]);
  const [actorPassword, setActorPassword] = useState('');
  const [errors, setErrors] = useState<Partial<Record<FormField, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Seed the form when a new target opens; done during render, not in an effect.
  const [prevAdmin, setPrevAdmin] = useState<AdminAccountItem | null>(null);
  if (admin !== prevAdmin) {
    setPrevAdmin(admin);
    if (admin) {
      setFullName(admin.fullName);
      setPhone(admin.phone ?? '');
      setGroups([...admin.adminGrants]);
      setActorPassword('');
      setErrors({});
      setFormError(null);
    }
  }

  function toggleGroup(group: PermissionGroup, checked: boolean) {
    setGroups((prev) => (checked ? [...prev, group] : prev.filter((g) => g !== group)));
    setErrors((prev) => ({ ...prev, permissionGroups: undefined }));
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!admin) return;
    const nextErrors: Partial<Record<FormField, string>> = {};
    if (!fullName.trim()) nextErrors.fullName = 'Vui lòng nhập họ tên.';
    if (phone.trim() && !VN_PHONE_PATTERN.test(phone.trim())) {
      nextErrors.phone = 'Số điện thoại cần gồm đúng 10 chữ số (bắt đầu bằng 0).';
    }
    if (groups.length === 0) {
      nextErrors.permissionGroups = 'Vui lòng chọn ít nhất một nhóm quyền.';
    }
    if (!actorPassword) {
      nextErrors.actorPassword = 'Vui lòng nhập mật khẩu Trưởng BQL để xác nhận.';
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      await apiFetch(`/admin/admins/${admin.id}`, {
        method: 'PATCH',
        body: {
          fullName: fullName.trim(),
          phone: phone.trim(),
          permissionGroups: groups,
          actorPassword,
        },
      });
      onClose();
      onUpdated();
    } catch (err) {
      setActorPassword('');
      if (err instanceof ApiError) {
        const field = err.details?.field as FormField | undefined;
        if (field) setErrors({ [field]: err.message });
        else setFormError(err.message);
      } else {
        setFormError('Hệ thống đang gặp sự cố. Vui lòng thử lại sau.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={admin !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        title="Cập nhật quản trị viên"
        description="Quyền mới có hiệu lực ngay từ thao tác kế tiếp mà không cần đăng nhập lại."
        className="!w-[min(calc(100vw-2rem),760px)]"
      >
        <form noValidate onSubmit={onSubmit}>
          <div className="grid gap-6 sm:grid-cols-2">
            <div className="space-y-4">
              <Input label="Email" value={admin?.email ?? ''} disabled />
              <Input
                label="Họ tên"
                maxLength={100}
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                  setErrors((p) => ({ ...p, fullName: undefined }));
                }}
                error={errors.fullName}
              />
              <Input
                label="Số điện thoại (không bắt buộc)"
                maxLength={10}
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  setErrors((p) => ({ ...p, phone: undefined }));
                }}
                error={errors.phone}
              />
              <PasswordField
                label="Mật khẩu Trưởng BQL để xác nhận"
                placeholder="Nhập mật khẩu đăng nhập hiện tại của bạn"
                autoComplete="current-password"
                maxLength={64}
                value={actorPassword}
                onChange={(e) => {
                  setActorPassword(e.target.value);
                  setErrors((p) => ({ ...p, actorPassword: undefined }));
                }}
                error={errors.actorPassword}
              />
            </div>

            <div className="space-y-2.5">
              <div className="text-[13.5px] font-medium text-[var(--text-primary)]">Nhóm quyền quản trị</div>
              <div className="space-y-2.5">
                {PERMISSION_GROUPS.map((group) => {
                  const checked = groups.includes(group.value);
                  return (
                    <div
                      key={group.value}
                      className={`rounded-[var(--radius-sm)] border px-2 py-1.5 transition-colors ${
                        checked
                          ? 'border-[var(--brand-bamboo)] bg-[var(--brand-bamboo-soft)]/35'
                          : 'border-[var(--border)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <Checkbox
                        label={group.label}
                        description={group.hint}
                        checked={checked}
                        onCheckedChange={(val) => toggleGroup(group.value, val === true)}
                      />
                    </div>
                  );
                })}
              </div>
              {errors.permissionGroups && (
                <p role="alert" className="text-[13px] text-[var(--state-danger)]">
                  {errors.permissionGroups}
                </p>
              )}
            </div>
          </div>

          {formError && (
            <p role="alert" className="mt-4 text-[13.5px] text-[var(--state-danger)]">
              {formError}
            </p>
          )}
          <div className="mt-6 flex justify-end gap-2 border-t border-[var(--border)] pt-4">
            <Button type="button" variant="ghost" onClick={onClose}>
              Hủy
            </Button>
            <Button type="submit" loading={submitting}>
              Lưu thay đổi
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function LockAdminDialog({
  admin,
  onClose,
  onDone,
}: {
  admin: AdminAccountItem | null;
  onClose: () => void;
  onDone: (locked: boolean) => void;
}) {
  const { toast } = useToastStack();
  const [reason, setReason] = useState('');
  const [actorPassword, setActorPassword] = useState('');
  const [reasonError, setReasonError] = useState<string | undefined>();
  const [actorError, setActorError] = useState<string | undefined>();
  const [submitting, setSubmitting] = useState(false);
  const willLock = admin?.adminStatus !== 'LOCKED';

  // Seed the form when a new target opens; done during render, not in an effect.
  const [prevAdmin, setPrevAdmin] = useState<AdminAccountItem | null>(null);
  if (admin !== prevAdmin) {
    setPrevAdmin(admin);
    if (admin) {
      setReason('');
      setActorPassword('');
      setReasonError(undefined);
      setActorError(undefined);
    }
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!admin) return;
    let invalid = false;
    if (willLock && reason.trim().length > 300) {
      setReasonError('Lý do khóa tối đa 300 ký tự.');
      invalid = true;
    }
    if (!actorPassword) {
      setActorError('Vui lòng nhập mật khẩu Trưởng BQL để xác nhận.');
      invalid = true;
    }
    if (invalid) return;

    setSubmitting(true);
    setReasonError(undefined);
    setActorError(undefined);
    try {
      await apiFetch(`/admin/admins/${admin.id}/lock`, {
        method: 'POST',
        body: {
          status: willLock ? 'LOCKED' : 'ACTIVE',
          ...(willLock && reason.trim() ? { reason: reason.trim() } : {}),
          actorPassword,
        },
      });
      onClose();
      onDone(willLock);
    } catch (err) {
      setActorPassword('');
      if (err instanceof ApiError && err.details?.field === 'reason') {
        setReasonError(err.message);
      } else if (err instanceof ApiError && err.details?.field === 'actorPassword') {
        setActorError(err.message);
      } else {
        toast({
          type: 'error',
          title: err instanceof ApiError ? err.message : 'Hệ thống đang gặp sự cố. Vui lòng thử lại sau.',
        });
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={admin !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        title={willLock ? 'Khóa tài khoản quản trị viên?' : 'Mở khóa tài khoản quản trị viên?'}
        description={admin ? `${admin.fullName} (${admin.email})` : undefined}
      >
        <form noValidate onSubmit={onSubmit} className="space-y-4">
          <p className="text-[14.5px] leading-relaxed text-[var(--text-secondary)]">
            {willLock
              ? 'Tài khoản này sẽ bị đăng xuất ngay lập tức, không thể đăng nhập lại và ngừng nhận thông báo mới cho đến khi được mở khóa. Lịch sử thao tác cũ vẫn được giữ nguyên.'
              : 'Tài khoản sẽ hoạt động trở lại với các nhóm quyền đang được gán và có thể đăng nhập vào Trang quản trị.'}
          </p>
          {willLock && (
            <Textarea
              label="Lý do khóa (không bắt buộc)"
              placeholder="Ví dụ: Cán bộ chuyển công tác, nghỉ việc..."
              maxLength={300}
              rows={3}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                setReasonError(undefined);
              }}
              error={reasonError}
            />
          )}
          <PasswordField
            label="Mật khẩu Trưởng BQL để xác nhận"
            placeholder="Nhập mật khẩu đăng nhập hiện tại của bạn"
            autoComplete="current-password"
            maxLength={64}
            value={actorPassword}
            onChange={(e) => {
              setActorPassword(e.target.value);
              setActorError(undefined);
            }}
            error={actorError}
          />
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="ghost" onClick={onClose}>
              Hủy
            </Button>
            <Button type="submit" variant={willLock ? 'danger' : 'primary'} loading={submitting}>
              {willLock ? 'Xác nhận khóa' : 'Xác nhận mở khóa'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ResetPasswordDialog({
  admin,
  onClose,
  onDone,
}: {
  admin: AdminAccountItem | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const [password, setPassword] = useState('');
  const [actorPassword, setActorPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | undefined>();
  const [actorError, setActorError] = useState<string | undefined>();
  const [submitting, setSubmitting] = useState(false);

  // Seed the form when a new target opens; done during render, not in an effect.
  const [prevAdmin, setPrevAdmin] = useState<AdminAccountItem | null>(null);
  if (admin !== prevAdmin) {
    setPrevAdmin(admin);
    if (admin) {
      setPassword('');
      setActorPassword('');
      setPasswordError(undefined);
      setActorError(undefined);
    }
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!admin) return;
    let invalid = false;
    if (!passwordRules(password).every((r) => r.met)) {
      setPasswordError('Mật khẩu cần từ 8 đến 64 ký tự, gồm cả chữ và số.');
      invalid = true;
    }
    if (!actorPassword) {
      setActorError('Vui lòng nhập mật khẩu Trưởng BQL để xác nhận.');
      invalid = true;
    }
    if (invalid) return;

    setSubmitting(true);
    setPasswordError(undefined);
    setActorError(undefined);
    try {
      await apiFetch(`/admin/admins/${admin.id}/reset-password`, {
        method: 'POST',
        body: { password, actorPassword },
      });
      onClose();
      onDone();
    } catch (err) {
      setActorPassword('');
      if (err instanceof ApiError && err.details?.field === 'actorPassword') {
        setActorError(err.message);
      } else {
        setPassword('');
        setPasswordError(err instanceof ApiError ? err.message : 'Hệ thống đang gặp sự cố. Vui lòng thử lại sau.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={admin !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        title="Đặt lại mật khẩu"
        description={
          admin
            ? `Cấp mật khẩu mới cho ${admin.fullName}. Mọi phiên đăng nhập hiện tại sẽ kết thúc ngay.`
            : undefined
        }
      >
        <form noValidate onSubmit={onSubmit} className="space-y-4">
          <PasswordField
            label="Mật khẩu mới"
            autoComplete="new-password"
            maxLength={64}
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              setPasswordError(undefined);
            }}
            error={passwordError}
          />
          <PasswordField
            label="Mật khẩu Trưởng BQL để xác nhận"
            placeholder="Nhập mật khẩu đăng nhập hiện tại của bạn"
            autoComplete="current-password"
            maxLength={64}
            value={actorPassword}
            onChange={(e) => {
              setActorPassword(e.target.value);
              setActorError(undefined);
            }}
            error={actorError}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Hủy
            </Button>
            <Button type="submit" loading={submitting}>
              Đặt lại mật khẩu
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
