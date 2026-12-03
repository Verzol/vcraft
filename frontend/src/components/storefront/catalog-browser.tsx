'use client';

import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  ChevronDown,
  Heart,
  QrCode,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { useStorefront } from '@/components/providers/storefront-provider';
import { Breadcrumbs } from '@/components/storefront/breadcrumbs';
import { ProductCard } from '@/components/storefront/product-card';
import {
  formatVnd,
  MATERIALS,
  normalizeVietnamese,
  PRICE_PRESETS,
  STORE_CATEGORIES,
  STORE_PRODUCTS,
  STORE_WORKSHOPS,
  type ProductKind,
} from '@/lib/catalog-data';
import { cn } from '@/lib/cn';

type SortOption = 'featured' | 'bestselling' | 'price-asc' | 'price-desc' | 'rating';

const SORT_OPTIONS: { value: SortOption; label: string }[] = [
  { value: 'featured', label: 'Nổi bật nhất' },
  { value: 'bestselling', label: 'Bán chạy nhất' },
  { value: 'price-asc', label: 'Giá: Thấp đến Cao' },
  { value: 'price-desc', label: 'Giá: Cao đến Thấp' },
  { value: 'rating', label: 'Đánh giá cao nhất' },
];

/** Filters that links can preset through the URL (home page bands, header search, footer). */
function filtersFromUrl(params: Pick<URLSearchParams, 'get'>) {
  const catSlug = params.get('category');
  const matched = catSlug ? STORE_CATEGORIES.find((c) => c.slug === catSlug || c.id === catSlug) : undefined;
  const workshopParam = params.get('workshop');
  const priceParam = params.get('price');
  return {
    query: params.get('q') ?? '',
    selectedCategories: matched ? [matched.id] : [],
    selectedWorkshops: workshopParam ? [workshopParam] : [],
    onlySaved: params.get('saved') === '1',
    // Links from the home page: a price band (PriceRail) and "món có mã QR" (WorkshopsBand).
    pricePresetId: PRICE_PRESETS.some((p) => p.id === priceParam) ? priceParam : null,
    onlyQr: params.get('qr') === '1',
  };
}

export function CatalogBrowser() {
  const searchParams = useSearchParams();
  const { wishlist } = useStorefront();
  const searchKey = searchParams.toString();
  const [prevSearchKey, setPrevSearchKey] = useState(searchKey);
  const fromUrl = filtersFromUrl(searchParams);

  const [query, setQuery] = useState(fromUrl.query);
  const [selectedCategories, setSelectedCategories] = useState<string[]>(fromUrl.selectedCategories);
  const [selectedMaterials, setSelectedMaterials] = useState<string[]>([]);
  const [selectedWorkshops, setSelectedWorkshops] = useState<string[]>(fromUrl.selectedWorkshops);
  const [pricePresetId, setPricePresetId] = useState<string | null>(fromUrl.pricePresetId);
  const [kindFilter, setKindFilter] = useState<'ALL' | ProductKind>('ALL');
  const [onlyQr, setOnlyQr] = useState(fromUrl.onlyQr);
  const [onlyDiscount, setOnlyDiscount] = useState(false);
  const [onlySaved, setOnlySaved] = useState(fromUrl.onlySaved);
  const [minRating, setMinRating] = useState<number>(0);
  const [sortBy, setSortBy] = useState<SortOption>('featured');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  // A new URL (link click, back/forward) re-applies its filters; done during render, not in an effect.
  if (searchKey !== prevSearchKey) {
    setPrevSearchKey(searchKey);
    setQuery(fromUrl.query);
    setSelectedCategories(fromUrl.selectedCategories);
    setSelectedWorkshops(fromUrl.selectedWorkshops);
    setOnlySaved(fromUrl.onlySaved);
    setPricePresetId(fromUrl.pricePresetId);
    setOnlyQr(fromUrl.onlyQr);
  }

  function toggleValue(list: string[], value: string, setter: (next: string[]) => void) {
    setter(list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);
  }

  function clearAllFilters() {
    setQuery('');
    setSelectedCategories([]);
    setSelectedMaterials([]);
    setSelectedWorkshops([]);
    setPricePresetId(null);
    setKindFilter('ALL');
    setOnlyQr(false);
    setOnlyDiscount(false);
    setOnlySaved(false);
    setMinRating(0);
  }

  const filteredProducts = useMemo(() => {
    const q = normalizeVietnamese(query);
    const activePreset = PRICE_PRESETS.find((p) => p.id === pricePresetId);

    const list = STORE_PRODUCTS.filter((p) => {
      if (q) {
        const hay = normalizeVietnamese(
          `${p.name} ${p.categoryName} ${p.workshopName} ${p.material} ${p.technique}`,
        );
        if (!hay.includes(q)) return false;
      }
      if (selectedCategories.length > 0 && !selectedCategories.includes(p.categoryId)) return false;
      if (selectedMaterials.length > 0 && !selectedMaterials.includes(p.material)) return false;
      if (selectedWorkshops.length > 0 && !selectedWorkshops.includes(p.workshopId)) return false;
      if (activePreset && (p.price < activePreset.min || p.price > activePreset.max)) return false;
      if (kindFilter !== 'ALL' && p.kind !== kindFilter) return false;
      if (onlyQr && !p.hasQrTrace) return false;
      if (onlyDiscount && !p.originalPrice) return false;
      if (onlySaved && !wishlist.includes(p.id)) return false;
      if (minRating > 0 && p.rating < minRating) return false;
      return true;
    });

    const sorted = [...list];
    switch (sortBy) {
      case 'bestselling':
        sorted.sort((a, b) => b.soldCount - a.soldCount);
        break;
      case 'price-asc':
        sorted.sort((a, b) => a.price - b.price);
        break;
      case 'price-desc':
        sorted.sort((a, b) => b.price - a.price);
        break;
      case 'rating':
        sorted.sort((a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount);
        break;
      default:
        sorted.sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)) || b.soldCount - a.soldCount);
        break;
    }
    return sorted;
  }, [
    query,
    selectedCategories,
    selectedMaterials,
    selectedWorkshops,
    pricePresetId,
    kindFilter,
    onlyQr,
    onlyDiscount,
    onlySaved,
    minRating,
    sortBy,
    wishlist,
  ]);

  // Active filter chips for 1-click removal
  const activeChips = useMemo(() => {
    const chips: { key: string; label: string; onRemove: () => void }[] = [];
    if (query.trim()) {
      chips.push({ key: 'q', label: `Từ khóa: "${query.trim()}"`, onRemove: () => setQuery('') });
    }
    for (const catId of selectedCategories) {
      const cat = STORE_CATEGORIES.find((c) => c.id === catId);
      if (cat) {
        chips.push({
          key: `cat-${catId}`,
          label: cat.name,
          onRemove: () => setSelectedCategories((prev) => prev.filter((id) => id !== catId)),
        });
      }
    }
    if (pricePresetId) {
      const preset = PRICE_PRESETS.find((p) => p.id === pricePresetId);
      if (preset) {
        chips.push({ key: 'price', label: preset.label, onRemove: () => setPricePresetId(null) });
      }
    }
    if (kindFilter !== 'ALL') {
      chips.push({
        key: 'kind',
        label: kindFilter === 'READY' ? 'Có sẵn giao ngay' : 'Đặt làm riêng',
        onRemove: () => setKindFilter('ALL'),
      });
    }
    for (const mat of selectedMaterials) {
      chips.push({
        key: `mat-${mat}`,
        label: mat,
        onRemove: () => setSelectedMaterials((prev) => prev.filter((m) => m !== mat)),
      });
    }
    for (const shopId of selectedWorkshops) {
      const shop = STORE_WORKSHOPS.find((s) => s.id === shopId);
      if (shop) {
        chips.push({
          key: `shop-${shopId}`,
          label: shop.shortName,
          onRemove: () => setSelectedWorkshops((prev) => prev.filter((id) => id !== shopId)),
        });
      }
    }
    if (onlyQr) chips.push({ key: 'qr', label: 'Có mã QR', onRemove: () => setOnlyQr(false) });
    if (onlyDiscount) chips.push({ key: 'sale', label: 'Đang giảm giá', onRemove: () => setOnlyDiscount(false) });
    if (onlySaved) chips.push({ key: 'saved', label: 'Đã yêu thích', onRemove: () => setOnlySaved(false) });
    if (minRating > 0) {
      chips.push({ key: 'rating', label: `Từ ${minRating}★ trở lên`, onRemove: () => setMinRating(0) });
    }
    return chips;
  }, [
    query,
    selectedCategories,
    pricePresetId,
    kindFilter,
    selectedMaterials,
    selectedWorkshops,
    onlyQr,
    onlyDiscount,
    onlySaved,
    minRating,
  ]);

  const filterPanelContent = (
    <div className="space-y-6">
      {/* Inline search inside filters */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Lọc theo tên, kỹ thuật..."
          className="h-10 w-full rounded-full bg-[var(--bg-subtle)] pl-10 pr-4 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:bg-[var(--bg-surface)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-bamboo)]/35"
        />
      </div>

      {/* Category facet */}
      <FilterGroup title="Danh mục sản phẩm" defaultOpen>
        <div className="space-y-1.5">
          {STORE_CATEGORIES.map((cat) => {
            const checked = selectedCategories.includes(cat.id);
            const count = STORE_PRODUCTS.filter((p) => p.categoryId === cat.id).length;
            return (
              <FilterCheckbox
                key={cat.id}
                label={cat.name}
                count={count}
                checked={checked}
                onChange={() => toggleValue(selectedCategories, cat.id, setSelectedCategories)}
              />
            );
          })}
        </div>
      </FilterGroup>

      {/* Price range facet */}
      <FilterGroup title="Khoảng giá" defaultOpen>
        <div className="flex flex-wrap gap-1.5">
          {PRICE_PRESETS.map((preset) => {
            const active = pricePresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => setPricePresetId(active ? null : preset.id)}
                className={cn(
                  'rounded-full px-3 py-1.5 text-xs font-medium transition-all',
                  active
                    ? 'bg-[var(--brand-bamboo)] text-white'
                    : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]',
                )}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </FilterGroup>

      {/* Availability / Kind facet */}
      <FilterGroup title="Hình thức mua" defaultOpen>
        <div className="grid grid-cols-3 gap-1.5 rounded-full bg-[var(--bg-subtle)] p-1 text-xs">
          {(
            [
              { id: 'ALL', label: 'Tất cả' },
              { id: 'READY', label: 'Có sẵn' },
              { id: 'CUSTOM_ONLY', label: 'Đặt làm' },
            ] as const
          ).map((item) => {
            const active = kindFilter === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setKindFilter(item.id)}
                className={cn(
                  'rounded-full py-1.5 font-medium transition-all',
                  active
                    ? 'bg-[var(--bg-surface)] text-[var(--brand-bamboo)] shadow-[var(--shadow-xs)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                )}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </FilterGroup>

      {/* Material facet */}
      <FilterGroup title="Chất liệu tự nhiên" defaultOpen>
        <div className="space-y-1.5">
          {MATERIALS.map((mat) => {
            const checked = selectedMaterials.includes(mat);
            const count = STORE_PRODUCTS.filter((p) => p.material === mat).length;
            return (
              <FilterCheckbox
                key={mat}
                label={mat}
                count={count}
                checked={checked}
                onChange={() => toggleValue(selectedMaterials, mat, setSelectedMaterials)}
              />
            );
          })}
        </div>
      </FilterGroup>

      {/* Workshop facet */}
      <FilterGroup title="Xưởng sản xuất" defaultOpen={false}>
        <div className="space-y-1.5">
          {STORE_WORKSHOPS.map((shop) => {
            const checked = selectedWorkshops.includes(shop.id);
            const count = STORE_PRODUCTS.filter((p) => p.workshopId === shop.id).length;
            return (
              <FilterCheckbox
                key={shop.id}
                label={shop.shortName}
                count={count}
                checked={checked}
                onChange={() => toggleValue(selectedWorkshops, shop.id, setSelectedWorkshops)}
              />
            );
          })}
        </div>
      </FilterGroup>

      {/* Trust & rating toggles */}
      <FilterGroup title="Tiện ích & Đánh giá" defaultOpen>
        <div className="space-y-2">
          <FilterTogglePill
            active={onlyQr}
            onClick={() => setOnlyQr((v) => !v)}
            icon={<QrCode className="h-3.5 w-3.5" />}
            label="Có mã QR truy xuất"
          />
          <FilterTogglePill
            active={onlyDiscount}
            onClick={() => setOnlyDiscount((v) => !v)}
            icon={<Sparkles className="h-3.5 w-3.5" />}
            label="Đang ưu đãi giảm giá"
          />
          <FilterTogglePill
            active={onlySaved}
            onClick={() => setOnlySaved((v) => !v)}
            icon={<Heart className="h-3.5 w-3.5" />}
            label={`Đã lưu yêu thích (${wishlist.length})`}
          />
          <FilterTogglePill
            active={minRating === 4.8}
            onClick={() => setMinRating((v) => (v === 4.8 ? 0 : 4.8))}
            icon={<Star className="h-3.5 w-3.5 fill-current" />}
            label="Đánh giá từ 4.8★ trở lên"
          />
        </div>
      </FilterGroup>
    </div>
  );

  return (
    <div className="mx-auto max-w-[var(--page-max)] px-4 py-8 sm:px-6">
      <Breadcrumbs
        items={[
          { label: 'Trang chủ', href: '/' },
          { label: 'Sản phẩm mây tre' },
        ]}
      />

      {/* Soft catalog header */}
      <div className="mt-4 flex flex-col justify-between gap-4 rounded-[24px] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-xs)] ring-1 ring-[var(--border-subtle)] sm:flex-row sm:items-end sm:p-8">
        <div>
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[var(--brand-rattan)]">
            <span aria-hidden="true" className="nan-strip" />
            Bộ sưu tập Phú Vinh
          </p>
          <h1 className="mt-2 font-display text-[28px] font-bold text-[var(--text-primary)] sm:text-[34px]">
            Sản phẩm mây tre đan thủ công
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-[var(--text-secondary)]">
            Chọn lọc từ các hộ xưởng truyền thống tại làng Phú Vinh. Lọc nhanh theo chất liệu,
            khoảng giá, xưởng sản xuất hoặc mã QR truy xuất nguồn gốc.
          </p>
        </div>
        <div className="shrink-0 text-sm text-[var(--text-muted)]">
          Giá từ <strong className="price-tabular text-[var(--text-primary)]">{formatVnd(190_000)}</strong>
        </div>
      </div>

      {/* Horizontal quick category pills */}
      <div className="mt-5 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
        <button
          type="button"
          onClick={() => setSelectedCategories([])}
          className={cn(
            'shrink-0 rounded-full px-4 py-2 text-sm font-medium transition-all',
            selectedCategories.length === 0
              ? 'bg-[var(--brand-bamboo)] text-white shadow-[var(--shadow-cta)]'
              : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] ring-1 ring-[var(--border)] hover:bg-[var(--bg-subtle)]',
          )}
        >
          Tất cả ({STORE_PRODUCTS.length})
        </button>
        {STORE_CATEGORIES.map((cat) => {
          const active = selectedCategories.length === 1 && selectedCategories[0] === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategories(active ? [] : [cat.id])}
              className={cn(
                'shrink-0 rounded-full px-4 py-2 text-sm font-medium transition-all',
                active
                  ? 'bg-[var(--brand-bamboo)] text-white shadow-[var(--shadow-cta)]'
                  : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] ring-1 ring-[var(--border)] hover:bg-[var(--bg-subtle)]',
              )}
            >
              {cat.name}
            </button>
          );
        })}
      </div>

      {/* Main 2-column layout: Sidebar + Grid */}
      <div className="mt-7 grid items-start gap-7 lg:grid-cols-[276px_1fr]">
        {/* Desktop Filter Sidebar */}
        <aside className="sticky top-[124px] hidden rounded-[var(--radius-md)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-xs)] ring-1 ring-[var(--border-subtle)] lg:block">
          <div className="mb-4 flex items-center justify-between border-b border-[var(--border-subtle)] pb-3.5">
            <h2 className="flex items-center gap-2 font-display text-base font-semibold text-[var(--text-primary)]">
              <SlidersHorizontal className="h-4 w-4 text-[var(--brand-bamboo)]" />
              Bộ lọc sản phẩm
            </h2>
            {activeChips.length > 0 && (
              <button
                type="button"
                onClick={clearAllFilters}
                className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-terracotta)] hover:underline"
              >
                <RotateCcw className="h-3 w-3" />
                Đặt lại
              </button>
            )}
          </div>
          {filterPanelContent}
        </aside>

        {/* Product Listing Column */}
        <div>
          {/* Toolbar: Mobile Filter Trigger + Result Count + Sort */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] bg-[var(--bg-surface)] px-4 py-3 shadow-[var(--shadow-xs)] ring-1 ring-[var(--border-subtle)]">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(true)}
                className="inline-flex h-9 items-center gap-2 rounded-full bg-[var(--brand-bamboo-soft)] px-4 text-sm font-semibold text-[var(--brand-bamboo)] lg:hidden"
              >
                <SlidersHorizontal className="h-4 w-4" />
                Bộ lọc
                {activeChips.length > 0 && (
                  <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[var(--brand-bamboo)] px-1 text-[11px] text-white">
                    {activeChips.length}
                  </span>
                )}
              </button>

              <p className="text-sm text-[var(--text-secondary)]">
                Hiển thị <strong className="font-semibold text-[var(--text-primary)]">{filteredProducts.length}</strong>{' '}
                / {STORE_PRODUCTS.length} sản phẩm
              </p>
            </div>

            <div className="flex items-center gap-2 text-sm">
              <label htmlFor="catalog-sort" className="hidden text-[var(--text-muted)] sm:inline">
                Sắp xếp:
              </label>
              <select
                id="catalog-sort"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                className="h-9 rounded-full bg-[var(--bg-subtle)] px-3.5 pr-8 text-sm font-medium text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-bamboo)]/35"
              >
                {SORT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Active filter chips */}
          {activeChips.length > 0 && (
            <div className="mt-3.5 flex flex-wrap items-center gap-2">
              {activeChips.map((chip) => (
                <span
                  key={chip.key}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[var(--brand-bamboo-soft)] px-3 py-1.5 text-xs font-medium text-[var(--brand-bamboo)]"
                >
                  {chip.label}
                  <button
                    type="button"
                    onClick={chip.onRemove}
                    aria-label={`Bỏ lọc ${chip.label}`}
                    className="rounded-full p-0.5 hover:bg-[var(--brand-bamboo)]/15"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
              <button
                type="button"
                onClick={clearAllFilters}
                className="px-2 py-1 text-xs font-medium text-[var(--text-muted)] underline-offset-2 hover:text-[var(--accent-terracotta)] hover:underline"
              >
                Xóa tất cả
              </button>
            </div>
          )}

          {/* Product Grid or Friendly Empty State */}
          {filteredProducts.length > 0 ? (
            <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {filteredProducts.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          ) : (
            <div className="mt-6 flex flex-col items-center justify-center rounded-[var(--radius-lg)] bg-[var(--bg-surface)] px-6 py-16 text-center shadow-[var(--shadow-xs)] ring-1 ring-[var(--border-subtle)]">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--brand-rattan)]">
                <Search className="h-6 w-6" strokeWidth={1.6} />
              </div>
              <h3 className="mt-4 font-display text-lg font-semibold text-[var(--text-primary)]">
                Chưa có sản phẩm khớp với bộ lọc
              </h3>
              <p className="mt-1.5 max-w-md text-sm text-[var(--text-secondary)]">
                Thử nới lỏng khoảng giá, bỏ bớt chất liệu đang chọn hoặc đặt lại bộ lọc để xem toàn
                bộ sản phẩm từ làng Phú Vinh.
              </p>
              <button
                type="button"
                onClick={clearAllFilters}
                className="mt-5 inline-flex h-11 items-center gap-2 rounded-full bg-[var(--cta-bg)] px-6 text-sm font-semibold text-[var(--cta-fg)] transition-colors hover:bg-[var(--cta-hover)]"
              >
                <RotateCcw className="h-4 w-4" />
                Đặt lại toàn bộ bộ lọc
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Mobile Filter Drawer */}
      <AnimatePresence>
        {mobileFiltersOpen && (
          <div className="fixed inset-0 z-50 flex justify-end lg:hidden" role="dialog" aria-modal="true" aria-label="Bộ lọc sản phẩm">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileFiltersOpen(false)}
              className="fixed inset-0 bg-[color-mix(in_oklab,var(--ink-primary)_35%,transparent)] backdrop-blur-[2px]"
            />
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', stiffness: 360, damping: 36 }}
              className="relative z-10 mt-auto flex max-h-[86vh] w-full flex-col rounded-t-[24px] bg-[var(--bg-surface)] shadow-[var(--shadow-md)]"
            >
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-4">
                <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                  Bộ lọc sản phẩm
                </h2>
                <button
                  type="button"
                  onClick={() => setMobileFiltersOpen(false)}
                  aria-label="Đóng bộ lọc"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--text-secondary)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto px-5 py-4">{filterPanelContent}</div>
              <div className="flex items-center gap-3 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-4">
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="inline-flex h-11 items-center justify-center rounded-full bg-[var(--bg-subtle)] px-5 text-sm font-medium text-[var(--text-secondary)]"
                >
                  Xóa lọc
                </button>
                <button
                  type="button"
                  onClick={() => setMobileFiltersOpen(false)}
                  className="inline-flex h-11 flex-1 items-center justify-center rounded-full bg-[var(--cta-bg)] px-6 text-sm font-semibold text-[var(--cta-fg)]"
                >
                  Xem {filteredProducts.length} sản phẩm
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

function FilterGroup({
  title,
  defaultOpen = true,
  children,
}: {
  title: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-b border-[var(--border-subtle)] pb-5 last:border-b-0 last:pb-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between text-left font-display text-[13.5px] font-semibold text-[var(--text-primary)]"
      >
        <span>{title}</span>
        <ChevronDown
          className={cn('h-4 w-4 text-[var(--text-muted)] transition-transform duration-200', open && 'rotate-180')}
        />
      </button>
      {open && <div className="mt-3">{children}</div>}
    </div>
  );
}

function FilterCheckbox({
  label,
  count,
  checked,
  onChange,
}: {
  label: string;
  count: number;
  checked: boolean;
  onChange: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onChange}
      className="flex w-full items-center justify-between rounded-[10px] px-2 py-1.5 text-left text-[13.5px] transition-colors hover:bg-[var(--bg-subtle)]"
    >
      <span className="flex items-center gap-2.5">
        <span
          className={cn(
            'inline-flex h-[18px] w-[18px] items-center justify-center rounded-[6px] transition-colors',
            checked
              ? 'bg-[var(--brand-bamboo)] text-white'
              : 'bg-[var(--bg-surface)] ring-1 ring-[var(--border-strong)]',
          )}
        >
          {checked && <Check className="h-3 w-3" strokeWidth={2.5} />}
        </span>
        <span className={checked ? 'font-medium text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'}>
          {label}
        </span>
      </span>
      <span className="price-tabular text-xs text-[var(--text-muted)]">{count}</span>
    </button>
  );
}

function FilterTogglePill({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex w-full items-center gap-2 rounded-full px-3.5 py-2 text-xs font-medium transition-all',
        active
          ? 'bg-[var(--brand-bamboo-soft)] text-[var(--brand-bamboo)] ring-1 ring-[var(--brand-bamboo)]/40'
          : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]',
      )}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}
