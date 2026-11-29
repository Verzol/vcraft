<!-- markdownlint-disable-file MD041 -->
<!-- Tiêu đề PR: `<loại>: <mô tả>` (feat, fix, docs, refactor, test, chore). Xem docs/design/ci-cd.md. -->

## Thay đổi

<!-- 1–3 dòng: làm gì, vì sao. -->

- UC / Jira:

## Docs (nguồn chuẩn)

`docs/` là nguồn chuẩn của dự án. Bảng "đổi gì → sửa file nào" nằm ở `docs/README.md`.

- [ ] Đã cập nhật docs liên quan trong PR này
- [ ] PR không làm docs nào sai (không cần sửa docs)

Docs đã sửa:

## File dùng chung

- [ ] PR có sửa `schema.prisma`, migration, `app.module.ts`, `package.json` hoặc layout shell
  - [ ] Đã báo cả nhóm trước khi sửa
  - Đổi gì, vì sao:

## Kiểm tra

- [ ] `npm run lint` và `npm run typecheck` pass
- [ ] Đã chạy thử trên máy (ghi cách kiểm tra hoặc ảnh chụp nếu đổi giao diện)
