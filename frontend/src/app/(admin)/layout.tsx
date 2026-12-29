'use client';

import { Activity, FastForward, FileCheck2, FolderTree, LayoutGrid, Newspaper, ShieldCheck } from 'lucide-react';
import { AdminGate } from '@/components/account/area-gate';
import { PortalShell, type PortalNavItem } from '@/components/layout/portal-shell';
import { useAuth, type PermissionGroup } from '@/components/providers/auth-provider';
import { buildAreaUrl } from '@/lib/area-url';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const isSuper = user?.accountType === 'SUPER_ADMIN';
  // BR-9 (UC-34): an admin sees only the groups granted to them. While loading, show everything
  // rather than flashing an empty sidebar; the API enforces the real permission check.
  const can = (group: PermissionGroup) => !user || isSuper || user.adminGrants.includes(group);

  const nav: PortalNavItem[] = [
    { label: 'Tổng quan', href: buildAreaUrl('ADMIN'), icon: LayoutGrid },
    { label: 'Duyệt hồ sơ xưởng', href: buildAreaUrl('ADMIN', '/moderation'), icon: FileCheck2, visible: can('MODERATION_CATALOG') }, // UC-02
    { label: 'Phân loại sản phẩm', href: buildAreaUrl('ADMIN', '/categories'), icon: FolderTree, visible: can('MODERATION_CATALOG') }, // UC-12
    { label: 'Tin làng nghề', href: buildAreaUrl('ADMIN', '/articles'), icon: Newspaper, visible: can('NEWS') }, // UC-27
    { label: 'Giám sát giao dịch', href: buildAreaUrl('ADMIN', '/monitor'), icon: Activity, visible: can('TRANSACTION_MONITORING') }, // UC-35
    { label: 'Quản trị viên', href: buildAreaUrl('ADMIN', '/admins'), icon: ShieldCheck, visible: !user || isSuper }, // UC-34
    { label: 'Công cụ demo', href: buildAreaUrl('ADMIN', '/demo'), icon: FastForward, visible: !user || isSuper },
  ];

  return (
    <AdminGate>
      <PortalShell
        area="Ban Quản lý"
        homeHref={buildAreaUrl('ADMIN')}
        storefrontHref={buildAreaUrl('BUYER')}
        nav={nav}
        routeLabels={[
          { href: buildAreaUrl('ADMIN', '/account'), label: 'Tài khoản của tôi' },
          { href: buildAreaUrl('ADMIN', '/notifications'), label: 'Thông báo' },
        ]}
      >
        {children}
      </PortalShell>
    </AdminGate>
  );
}
