# CI/CD

> Trạng thái: đã áp dụng từ 2026-10-30, tạm tắt từ 2026-11-18, bật lại từ 2026-12-25. Chạy `npm run check` trước khi mở PR để biết lỗi sớm.

Frontend, Portal và Backend nằm chung repo này. Mỗi lần ai đó mở Pull Request vào `main`, GitHub Actions tự kiểm tra phần bị thay đổi. Chỉ merge được khi kiểm tra pass và có người approve. Chưa làm deploy tự động.

## Khi mở một Pull Request

```mermaid
flowchart LR
    pr[Mở PR vào main] --> ci[CI kiểm tra tiêu đề PR và phần bị đổi]
    ci -->|Fail| fix[Sửa, push lại]
    fix --> ci
    ci -->|Pass| review[Chờ 1 người approve]
    review --> merge[Squash merge vào main]
```

1. Tạo branch riêng cho mỗi việc, đặt tên theo [quy ước](#đặt-tên-branch-và-pr).
2. Mở PR vào `main`, tiêu đề theo dạng `loại: mô tả`.
3. Đợi CI chạy xong. Fail thì xem log trong tab **Checks** của PR, sửa rồi push lại.
4. CI pass và có 1 approve thì squash merge. GitHub tự xóa branch sau khi merge.

## Đặt tên branch và PR

Branch và tiêu đề PR dùng chung một bộ loại:

| Loại | Dùng khi | Branch | Tiêu đề PR |
|---|---|---|---|
| `feat` | Thêm chức năng | `feat/uc-01-register` | `feat: đăng ký tài khoản Artisan` |
| `fix` | Sửa lỗi | `fix/upload-size` | `fix: chặn ảnh quá 10 MB` |
| `docs` | Tài liệu | `docs/uc-02` | `docs: thêm BRD UC-02` |
| `refactor` | Sửa code, không đổi hành vi | `refactor/media-service` | `refactor: tách xử lý ảnh khỏi controller` |
| `test` | Thêm hoặc sửa test | `test/uc-01` | `test: thêm test đăng ký Artisan` |
| `chore` | Cấu hình, CI, thư viện | `chore/ci` | `chore: thêm workflow CI` |

- **Branch:** `<loại>/<mô-tả-ngắn>`, chữ thường, nối bằng `-`. Làm theo use case thì ghi số UC (`uc-01`) để dễ nối với BRD/SRS. Tên branch không bị CI kiểm tra.
- **Tiêu đề PR:** `<loại>: <mô tả>`, mô tả tiếng Việt hoặc tiếng Anh đều được. CI kiểm tra tiêu đề; sai dạng thì PR không merge được. Sửa tiêu đề trên GitHub là đủ, không cần push lại code.

Tiêu đề PR quan trọng vì squash merge lấy nó làm commit message trên `main`.

## CI kiểm tra gì

Ngoài tiêu đề PR, CI chỉ chạy phần liên quan đến file bị đổi. PR chỉ sửa tài liệu sẽ không phải chờ build code.

| Sửa ở | CI kiểm tra |
|---|---|
| Mọi PR | Tiêu đề PR đúng dạng `<loại>: <mô tả>` |
| `docs/`, file `.md` | Format Markdown, link giữa các tài liệu không bị gãy |
| `frontend/` | Lint, kiểm tra kiểu, unit test, build, Docker image |
| `backend/` | Prisma schema, format (Prettier), lint, kiểm tra kiểu, unit test, migration khớp schema, seed chạy được 2 lần, build, Docker image |
| `docker-compose.yml`, `docker/`, `scripts/`, `package.json`, `.env.example` | Docker Compose hợp lệ, Postgres và MinIO chạy được |

Format backend sai thì chạy `npm --prefix backend run format`.

## Quy tắc cho `main`

- Không push thẳng vào `main`, mọi thay đổi qua PR.
- Cần CI pass và 1 approve.
- PR làm docs không còn đúng thì phải cập nhật docs trong cùng PR; docs là nguồn chuẩn ([docs/README.md](../README.md#docs-là-nguồn-chuẩn-source-of-truth)).
- PR sửa file dùng chung (`schema.prisma`, `app.module.ts`, `package.json`, layout shell): báo cả nhóm trước, ghi rõ thay đổi trong mô tả PR.
- Chỉ dùng squash merge: mỗi PR thành một commit, lấy tiêu đề PR làm commit message.
- Khi gấp, admin được merge không cần approve. CI vẫn bắt buộc với mọi người, kể cả admin.

## Sau khi PR được merge

Branch trên GitHub tự bị xóa, nhưng branch ở máy vẫn còn. Dọn bằng:

```sh
git checkout main
git pull
git fetch --prune
git branch -D <tên-branch>
```

Phải dùng `-D` vì squash merge tạo commit mới trên `main`, git ở máy không nhận ra branch đã được merge.

## Lộ trình

1. **Đã xong:** kiểm tra tiêu đề PR, kiểm tra tài liệu và các quy tắc cho `main`.
2. **Đã xong:** kiểm tra `frontend/`, `backend/` và hạ tầng local.
3. **Deploy:** chạy tay bằng `npm run gcp:deploy` ([deploy.md](../deploy.md)). Chưa deploy tự động khi merge.
