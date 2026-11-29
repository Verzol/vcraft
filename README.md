<h1 align="center">vCraft</h1>

<div align="center">

**Triển lãm số và chợ thủ công cho làng nghề mây tre đan Phú Vinh.**

[Setup](docs/setup.md) · [Plan](docs/plan.md) · [Docs](docs/README.md) · [API](docs/design/api.md) · [Design system](docs/design/design-system.md)

</div>

vCraft giúp các xưởng ở Phú Vinh (Chương Mỹ, Hà Nội) giới thiệu xưởng, bán sản phẩm có sẵn, nhận đặt làm riêng và cho người mua quét mã QR để xem từng lô hàng được làm ra thế nào.

Bài tập lớn môn INT3306 - Phát triển ứng dụng web, Fall 2026.

## Features

- **Triển lãm & gian hàng** - trang xưởng, sản phẩm, tìm kiếm tiếng Việt không dấu.
- **Truy xuất nguồn gốc** - nhật ký từng lô sản xuất, mã QR, trang nguồn gốc công khai.
- **Đặt làm riêng** - yêu cầu báo giá, báo giá kín, đặt cọc.
- **Mua hàng** - giỏ hàng, ZaloPay hoặc COD, hủy đơn và hoàn tiền tự động.
- **Bản đồ làng nghề** - vị trí xưởng và lịch đón khách.
- **Tin tức, thông báo, quản trị** - tin làng nghề, chuông thông báo, duyệt xưởng, giám sát giao dịch.

Chi tiết từng tính năng: [docs/brd/](docs/brd/).

## Quick start

Cần [Node.js 22+](https://nodejs.org/) và [Docker Desktop](https://www.docker.com/products/docker-desktop/) đang chạy.

```bash
git clone https://github.com/Verzol/vcraft.git
cd vcraft
npm run setup
npm run dev
```

Mở <http://localhost:3000/dev/login> và chọn một tài khoản mẫu. Gặp lỗi: [docs/setup.md](docs/setup.md#5-troubleshooting).

## System design

![Kiến trúc hệ thống vCraft](docs/assets/arch-components.drawio.png)
<!-- alt: Kiến trúc hệ thống vCraft. Sơ đồ kiến trúc theo tầng từ Storefront Web, Seller Portal, Admin Portal (Next.js) qua API Gateway vào vCraft Platform trên Google Cloud (NestJS Core API, Background Worker, Media & QR Service, External Adapters, OpenAPI Swagger, PostgreSQL 16 + Prisma, Object Storage GCS/MinIO, CI/CD GitHub Actions & Cloud Run) và các dịch vụ ngoài (ZaloPay/VNPay, OSM & Goong, GHN Sandbox). | edit in draw.io -->

## Built with

- [Next.js](https://nextjs.org/) - web, kênh xưởng, trang quản trị
- [NestJS](https://nestjs.com/) + [Prisma](https://www.prisma.io/) - API `/api/v1`, tác vụ nền
- [PostgreSQL 16](https://www.postgresql.org/) - dữ liệu, tìm kiếm không dấu
- [Leaflet](https://leafletjs.com/) + OpenStreetMap - bản đồ
- [Google Cloud Run](https://cloud.google.com/run) + Cloud SQL + Cloud Storage - production

Kiến trúc chi tiết: [docs/design/architecture.md](docs/design/architecture.md).

## Team

Giang Tuấn Minh · Lê Chi · Hưng Phan
