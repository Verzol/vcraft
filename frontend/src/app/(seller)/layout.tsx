'use client';

import { ClipboardList, FileSpreadsheet, LayoutGrid, MapPin, Package, QrCode, Store } from 'lucide-react';
import { SellerGate } from '@/components/account/area-gate';
import { PortalShell, type PortalNavItem } from '@/components/layout/portal-shell';

const SELLER_NAV: PortalNavItem[] = [
  { label: 'Tổng quan', href: '/seller', icon: LayoutGrid },
  { label: 'Hồ sơ gian hàng', href: '/seller/shop', icon: Store }, // UC-07, UC-13
  { label: 'Sản phẩm', href: '/seller/products', icon: Package }, // UC-09
  { label: 'Lô sản xuất & tem QR', href: '/seller/lots', icon: QrCode }, // UC-14..16
  { label: 'Yêu cầu báo giá', href: '/seller/invitations', icon: FileSpreadsheet }, // UC-19
  { label: 'Đơn hàng', href: '/seller/orders', icon: ClipboardList }, // UC-22, UC-32
  { label: 'Vị trí & giờ đón khách', href: '/seller/visiting', icon: MapPin }, // UC-25
];

export default function SellerLayout({ children }: { children: React.ReactNode }) {
  return (
    <SellerGate>
      <PortalShell
        area="Kênh Xưởng"
        homeHref="/seller"
        storefrontHref="/"
        nav={SELLER_NAV}
        routeLabels={[{ href: '/seller/account', label: 'Tài khoản của tôi' }]}
      >
        {children}
      </PortalShell>
    </SellerGate>
  );
}
