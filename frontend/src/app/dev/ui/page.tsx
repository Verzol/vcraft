'use client';

import {
  CircleCheck,
  Copy,
  EyeOff,
  Hammer,
  Heart,
  Leaf,
  MessageSquareQuote,
  MoreHorizontal,
  Package,
  Pencil,
  RotateCcw,
  Scissors,
  Store,
  Trash2,
  Truck,
  UserRound,
} from 'lucide-react';
import { notFound } from 'next/navigation';
import { useState } from 'react';
import { Alert } from '@/components/arc/alert/alert';
import { Badge } from '@/components/arc/badge/badge';
import { Button } from '@/components/arc/button/button';
import { Checkbox } from '@/components/arc/checkbox/checkbox';
import { ChipGroup } from '@/components/arc/chip-group/chip-group';
import { DatePicker } from '@/components/arc/date-picker/date-picker';
import { DropdownMenu } from '@/components/arc/dropdown-menu/dropdown-menu';
import { EmptyState } from '@/components/arc/empty-state/empty-state';
import { Input } from '@/components/arc/input/input';
import { MoneyInput } from '@/components/arc/money-input/money-input';
import { NumberField } from '@/components/arc/number-field/number-field';
import { RadioCards } from '@/components/arc/radio-cards/radio-cards';
import SegmentedControl from '@/components/arc/segmented-control/segmented-control';
import { Select } from '@/components/arc/select/select';
import { Skeleton } from '@/components/arc/skeleton/skeleton';
import { Switch } from '@/components/arc/switch/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/arc/tabs/tabs';
import { Textarea } from '@/components/arc/textarea/textarea';
import { Timeline } from '@/components/arc/timeline/timeline';
import { useToastStack } from '@/components/arc/toast-stack/toast-stack';
import { UserMenu } from '@/components/arc/user-menu/user-menu';
import { WeaveMark } from '@/components/brand/brand-mark';

/**
 * DEVELOPMENT ONLY — living style guide: every Arc UI component in the vCraft "mây tre đan" theme,
 * with Vietnamese copy, so the team can check a component before using it. 404 in production.
 */
export default function UiGuidePage() {
  if (process.env.NODE_ENV === 'production') notFound();
  return <UiGuide />;
}

const SORTS = ['Mới nhất', 'Bán chạy', 'Giá thấp đến cao', 'Giá cao đến thấp'];

const SWATCHES = [
  { name: 'Giấy nứa · 60%', token: '--bg-canvas', hex: '#F2F3E8', use: 'Nền trang' },
  { name: 'Lá tre non · 30%', token: '--band-bg', hex: '#CFE0C3', use: 'Khối lớn duy nhất của trang' },
  { name: 'Lá sen · 10%', token: '--cta-bg', hex: '#1A6840', use: 'Nút chính, liên kết, đang chọn' },
  { name: 'Xanh trúc', token: '--accent-jade', hex: '#1BA784', use: 'Điểm nhấn trang trí, không dùng cho chữ' },
  { name: 'Mực lá', token: '--text-primary', hex: '#1A3B2E', use: 'Chữ chính' },
  { name: 'Nứa khô', token: '--brand-rattan', hex: '#7A6A1E', use: 'Đặt làm riêng, eyebrow' },
];

function UiGuide() {
  const { toast } = useToastStack();
  const [filter, setFilter] = useState('all');
  const [chips, setChips] = useState<string[]>(['den']);
  const [payment, setPayment] = useState('zalopay');
  const [pickup, setPickup] = useState<Date | undefined>(undefined);
  const [sort, setSort] = useState(SORTS[0]);
  const [menuRound, setMenuRound] = useState(0);
  const now = Date.parse('2026-11-28T09:00:00+07:00');
  const open = (label: string) => () => toast({ type: 'info', title: `Mở “${label}”` });

  return (
    <main className="mx-auto max-w-[1040px] px-4 py-10 sm:px-6">
      <header className="flex items-center gap-4">
        <WeaveMark size={44} />
        <div>
          <h1 className="text-[32px] font-bold">Giao diện vCraft</h1>
          <p className="text-[15px] text-[var(--text-secondary)]">
            Arc UI trong chủ đề “mây tre đan”. Xem docs/design/design-system.md trước khi dùng.
          </p>
        </div>
      </header>
      <div className="nan-rim mt-6 rounded-sm" aria-hidden="true" />

      <Section title="Bảng màu">
        <div className="grid gap-3 sm:grid-cols-3">
          {SWATCHES.map((s) => (
            <div key={s.token} className="overflow-hidden rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-surface)]">
              <div className="h-16 border-b border-[var(--border)]" style={{ background: `var(${s.token})` }} />
              <div className="p-3 text-sm">
                <p className="font-semibold">{s.name}</p>
                <p className="font-mono-code text-xs text-[var(--text-muted)]">
                  {s.token} · {s.hex}
                </p>
                <p className="mt-1 text-[var(--text-secondary)]">{s.use}</p>
              </div>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Chữ">
        <p className="font-display text-5xl font-bold leading-tight">Đèn thả mây đan mắt cáo</p>
        <p className="mt-2 text-lg text-[var(--text-secondary)]">
          Plus Jakarta Sans thống nhất cho cả tiêu đề và nội dung. Dấu tiếng Việt: ằ ẳ ẵ ặ ề ể ễ ệ ố ồ ổ ỗ ộ ứ ừ ử ữ ự.
        </p>
        <p className="mt-3 flex flex-wrap items-baseline gap-6">
          <span className="price-tabular text-2xl font-semibold">450.000 ₫</span>
          <span className="font-mono-code text-sm text-[var(--text-secondary)]">MH-2026-0042 · LO-0007</span>
        </p>
      </Section>

      <Section title="Dải nan — dấu hiệu duy nhất">
        <p className="mb-4 text-[15px] text-[var(--text-secondary)]">
          Chỉ dùng để đánh dấu “bạn đang ở đây”: vành dưới header, tab đang chọn, mục sidebar đang mở.
          Không dùng làm nền thẻ hay nút.
        </p>
        <Tabs defaultValue="ready">
          <TabsList aria-label="Loại đơn">
            <TabsTrigger value="ready">Đơn mua sẵn</TabsTrigger>
            <TabsTrigger value="custom">Đơn đặt riêng</TabsTrigger>
            <TabsTrigger value="rfq">Yêu cầu báo giá</TabsTrigger>
          </TabsList>
          <TabsContent value="ready">Danh sách đơn mua sẵn của xưởng.</TabsContent>
          <TabsContent value="custom">Đơn làm theo báo giá đã chốt.</TabsContent>
          <TabsContent value="rfq">Các yêu cầu đang chờ xưởng báo giá.</TabsContent>
        </Tabs>
      </Section>

      <Section title="Nút">
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={() => toast({ type: 'success', title: 'Đã thêm vào giỏ', description: 'Đèn thả mây D40 × 1' })}>
            Thêm vào giỏ
          </Button>
          <Button variant="secondary">Gửi yêu cầu báo giá</Button>
          <Button variant="ghost">Để sau</Button>
          <Button variant="danger" onClick={() => toast({ type: 'error', title: 'Chưa hủy được đơn', description: 'ERR-UC33-02 · Đơn đã chuyển sang giao hàng.' })}>
            Hủy đơn
          </Button>
          <Button loading>Đang lưu</Button>
        </div>
      </Section>

      <Section title="Trạng thái">
        <div className="flex flex-wrap gap-2">
          <Badge tone="success" dot>Đang đón khách</Badge>
          <Badge tone="warning" dot>Chờ thanh toán (15 phút)</Badge>
          <Badge tone="danger" dot>Đã hủy</Badge>
          <Badge tone="info" dot>Đang sản xuất</Badge>
          <Badge tone="neutral" dot>Nháp</Badge>
          <Badge color="amber">Đặt làm riêng</Badge>
          <Badge color="amber" outline icon={<CircleCheck size={13} strokeWidth={1.75} />}>
            BQL đã xác minh
          </Badge>
        </div>
      </Section>

      <Section title="Menu tài khoản & dropdown">
        <p className="mb-4 text-[15px] text-[var(--text-secondary)]">
          Kiểu “Gọn”: khung 272px, dòng 40px, chữ 14.5px, icon đơn sắc 18px. Mục đang ở in đậm; lựa chọn hiện tại của
          dropdown có dấu tích Tre già; mục xóa màu đỏ và tách bằng đường kẻ. Trên điện thoại menu tài khoản mở thành
          bottom sheet. Dùng qua <code className="font-mono-code text-[13px]">AccountMenu</code>, không gọi{' '}
          <code className="font-mono-code text-[13px]">UserMenu</code> trực tiếp trong trang.
        </p>
        <div className="grid gap-5 md:grid-cols-[1fr_1fr]">
          <div className="relative h-[400px] rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-canvas)] p-4">
            <div className="flex items-center justify-between">
              <div className="flex flex-col items-start gap-1">
                <span className="text-[13px] text-[var(--text-muted)]">Nghệ nhân, đang ở Kênh Xưởng</span>
                <Button variant="ghost" size="sm" onClick={() => setMenuRound((r) => r + 1)}>
                  <RotateCcw size={14} strokeWidth={1.75} /> Mở lại
                </Button>
              </div>
              <UserMenu
                key={menuRound}
                user={{ name: 'Lê Thị Mai', email: 'artisan.new@vcraft.vn', plan: 'Nghệ nhân' }}
                items={[
                  { label: 'Kênh Xưởng', icon: <Store strokeWidth={1.75} />, current: true, onSelect: open('Kênh Xưởng') },
                  { label: 'Đơn mua của tôi', icon: <Package strokeWidth={1.75} />, onSelect: open('Đơn mua của tôi') },
                  { label: 'Yêu cầu báo giá', icon: <MessageSquareQuote strokeWidth={1.75} />, onSelect: open('Yêu cầu báo giá') },
                  { label: 'Sản phẩm yêu thích', icon: <Heart strokeWidth={1.75} />, onSelect: open('Sản phẩm yêu thích') },
                  { label: 'Tài khoản của tôi', icon: <UserRound strokeWidth={1.75} />, onSelect: open('Tài khoản của tôi') },
                ]}
                showTheme={false}
                showName
                portal={false}
                defaultOpen
                onSignOut={() => new Promise((resolve) => setTimeout(resolve, 900))}
              />
            </div>
          </div>
          <div className="flex flex-wrap content-start gap-3 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-surface)] p-4">
            <DropdownMenu
              align="start"
              label={`Sắp xếp: ${sort}`}
              items={SORTS.map((label) => ({ label, selected: label === sort, onSelect: () => setSort(label) }))}
            />
            <DropdownMenu
              label="Thao tác"
              icon={<MoreHorizontal size={16} strokeWidth={1.75} />}
              items={[
                { label: 'Sửa sản phẩm', icon: <Pencil size={16} strokeWidth={1.75} />, onSelect: open('Sửa sản phẩm') },
                { label: 'Nhân bản', icon: <Copy size={16} strokeWidth={1.75} />, onSelect: open('Nhân bản') },
                { label: 'Tạm ẩn khỏi cửa hàng', icon: <EyeOff size={16} strokeWidth={1.75} />, onSelect: open('Tạm ẩn') },
                {
                  label: 'Xóa sản phẩm',
                  icon: <Trash2 size={16} strokeWidth={1.75} />,
                  destructive: true,
                  separatorBefore: true,
                  onSelect: open('Xóa sản phẩm'),
                },
              ]}
            />
          </div>
        </div>
      </Section>

      <Section title="Biểu mẫu">
        <div className="grid items-start gap-5 sm:grid-cols-2">
          <Input label="Tên sản phẩm" placeholder="Ví dụ: Khay trà mây viền cuốn" description="Tối đa 150 ký tự." />
          <Input label="Số điện thoại công khai" defaultValue="09712" error="Số điện thoại cần đủ 10 chữ số." />
          <Select
            label="Phân loại"
            placeholder="Chọn phân loại"
            options={[
              { value: 'den', label: 'Đèn mây tre' },
              { value: 'khay', label: 'Khay & đĩa đan' },
              { value: 'gio', label: 'Giỏ & sọt lưu trữ' },
            ]}
          />
          <MoneyInput
            label="Giá bán"
            defaultValue={450000}
            currency="VND"
            currencies={['VND']}
            locale="vi-VN"
            step={1000}
            quickAdd={[10000, 50000, 100000]}
          />
          <NumberField label="Số lượng" defaultValue={1} min={1} max={15} locale="vi-VN" description="Còn 15 sản phẩm trong xưởng." />
          <DatePicker label="Ngày nhận tại xưởng" value={pickup} onChange={setPickup} placeholder="Chọn ngày" locale="vi-VN" />
          <div className="sm:col-span-2">
            <Textarea label="Mô tả yêu cầu" placeholder="Kích thước, màu hun, số lượng, ảnh mẫu tham khảo…" />
          </div>
        </div>
        <div className="mt-6 space-y-4">
          <ChipGroup
            label="Lọc theo phân loại"
            value={chips}
            onValueChange={setChips}
            options={[
              { value: 'den', label: 'Đèn' },
              { value: 'khay', label: 'Khay' },
              { value: 'gio', label: 'Giỏ' },
              { value: 'noi-that', label: 'Nội thất' },
            ]}
          />
          <div className="flex flex-wrap gap-8">
            <Switch label="Đang nhận đặt làm riêng" defaultChecked />
            <Checkbox label="Giao tận nhà" description="Phí 35.000 ₫ trong nội thành Hà Nội" defaultChecked />
          </div>
          <SegmentedControl
            label="Lọc thông báo"
            value={filter}
            onValueChange={setFilter}
            options={[
              { value: 'all', label: 'Tất cả' },
              { value: 'unread', label: 'Chưa đọc' },
            ]}
          />
        </div>
      </Section>

      <Section title="Chọn phương thức thanh toán">
        <RadioCards
          aria-label="Phương thức thanh toán"
          value={payment}
          onValueChange={setPayment}
          options={[
            { value: 'zalopay', label: 'ZaloPay', description: 'Thanh toán ngay, giữ hàng 15 phút.' },
            { value: 'cod', label: 'Trả tiền khi nhận', description: 'Xưởng xác nhận đơn trong 72 giờ.' },
          ]}
        />
      </Section>

      <Section title="Thông báo trong trang">
        <div className="space-y-3">
          <Alert tone="warning" title="Còn 12:40 để thanh toán">
            Sau thời gian này đơn tự hủy và sản phẩm trả lại kho.
          </Alert>
          <Alert tone="danger" title="Hoàn tiền chưa thành công">
            Hệ thống sẽ thử lại sau 15 phút. Mã lỗi ERR-UC33-06.
          </Alert>
        </div>
      </Section>

      <Section title="Nhật ký lô sản xuất (QR)">
        <Timeline
          label="Nhật ký lô LO-0007"
          now={now}
          timeZone="Asia/Ho_Chi_Minh"
          locale="vi-VN"
          events={[
            { id: 'ship', at: now - 2 * 3600_000, title: 'Đóng gói, xuất xưởng', meta: 'Lô LO-0007', icon: <Truck size={14} strokeWidth={1.75} />, tone: 'success' },
            { id: 'weave', at: now - 26 * 3600_000, title: 'Đan thân và cạp vành', actor: 'Xưởng Phú Vinh Gia Truyền', icon: <Hammer size={14} strokeWidth={1.75} /> },
            { id: 'smoke', at: now - 3 * 24 * 3600_000, title: 'Hun khói rơm 2 ngày', icon: <Leaf size={14} strokeWidth={1.75} /> },
            { id: 'split', at: now - 5 * 24 * 3600_000, title: 'Chẻ nan, phơi nắng', icon: <Scissors size={14} strokeWidth={1.75} /> },
          ]}
        />
      </Section>

      <Section title="Trống & đang tải">
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-surface)]">
            <EmptyState
              title="Chưa có sản phẩm"
              description="Thêm sản phẩm đầu tiên để mở gian hàng."
              action={<Button size="sm">Thêm sản phẩm</Button>}
            />
          </div>
          <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-surface)] p-5">
            <Skeleton label="Đang tải sản phẩm" lines={3} avatar />
          </div>
        </div>
      </Section>
    </main>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-12">
      <h2 className="mb-4 text-xl font-semibold">{title}</h2>
      {children}
    </section>
  );
}
