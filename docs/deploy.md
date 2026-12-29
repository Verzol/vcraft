# Deploy lên Google Cloud

## 1. Summary

| Item | Detail |
|---|---|
| Project | `vcraft-519110`, khu vực `asia-southeast1` (Singapore) |
| Web | <https://vcraft-web-379565246622.asia-southeast1.run.app> |
| API | <https://vcraft-api-379565246622.asia-southeast1.run.app> |
| Công cụ | `scripts/gcp.mjs`, chạy lại nhiều lần được: tài nguyên đã có thì giữ nguyên |
| Trạng thái | Chưa deploy, đang chờ bật tài khoản thanh toán |
| PIC | Minh ([VCR-41](https://vcraft-uet.atlassian.net/browse/VCR-41)) |

```mermaid
flowchart LR
    user[Trình duyệt] --> web[Cloud Run<br/>vcraft-web]
    web -->|/api/v1| api[Cloud Run<br/>vcraft-api]
    zalo[ZaloPay sandbox] -->|webhook| api
    cron[Cloud Scheduler] -->|OIDC| api
    api --> db[(Cloud SQL<br/>PostgreSQL 16)]
    api --> gcs[(Cloud Storage<br/>public, private)]
    api --> sec[Secret Manager]
```

## 2. Steps

| Step | Action | Check |
|---|---|---|
| 1 | Chủ project bấm **Start free** trong Google Cloud Console để nhận 300 USD | **Billing** hiện credit và ngày hết hạn (90 ngày) |
| 2 | Tạo cảnh báo chi phí: **Billing → Budgets & alerts**, mức 50, 100 và 200 USD | Có email xác nhận hoặc thấy budget trong danh sách |
| 3 | Cài [Google Cloud CLI](https://cloud.google.com/sdk/docs/install), chạy `gcloud auth login` bằng tài khoản Owner | `gcloud projects describe vcraft-519110` không báo lỗi |
| 4 | Điền `ZALOPAY_APP_ID`, `ZALOPAY_KEY1`, `ZALOPAY_KEY2` trong `backend/.env` ([vendor/README.md](design/vendor/README.md)) | — |
| 5 | `npm run gcp:setup` | Lần đầu mất khoảng 10 phút vì tạo database |
| 6 | `npm run gcp:deploy` từ commit đã nằm trên `main` | Ba địa chỉ kiểm tra cuối cùng đều đạt |
| 7 | `npm run gcp:seed` | Đăng nhập được bằng tài khoản mẫu, thấy sản phẩm có ảnh |

Xem trước các lệnh mà không thay đổi gì: `node scripts/gcp.mjs deploy --dry-run`.

Deploy bản mới chỉ cần chạy lại bước 6. Migration chạy trước khi API mới nhận request, nên migration phải tương thích với bản API đang chạy.

## 3. Rules

| Rules | Detail |
|---|---|
| Mật khẩu tài khoản mẫu | Không dùng mật khẩu trong [setup.md](setup.md), vì repo công khai. Lấy bằng `gcloud secrets versions access latest --secret=vcraft-demo-password --project=vcraft-519110` |
| Secret | Nằm trong Secret Manager. Không ghi vào repo, log hay tin nhắn nhóm |
| Hoàn tiền | Giả lập (`ZALOPAY_REFUND_MODE=mock`), vì sandbox chặn API hoàn tiền |
| Job nền | Cloud Scheduler gọi `/internal/jobs/schedules/{cadence}` bằng token của `vcraft-scheduler`. Thêm nhịp chạy mới thì thêm vào `SCHEDULES` trong `scripts/gcp.mjs` |
| Dữ liệu mẫu | `gcp:seed` tạo lại đơn và yêu cầu báo giá mẫu, giữ sản phẩm đã sửa |
| Chạy trên project khác | Đặt `GCP_PROJECT`, `GCP_PROJECT_NUMBER`, `GCP_REGION` |

## 4. Cost

Database chạy liên tục nên tốn nhiều nhất. Cloud Run tự giảm về 0 khi không có người dùng.

| Task | Command |
|---|---|
| Tạm dừng database khi không demo | `gcloud sql instances patch vcraft-db --activation-policy=NEVER --project=vcraft-519110` |
| Bật lại trước khi demo | `gcloud sql instances patch vcraft-db --activation-policy=ALWAYS --project=vcraft-519110` |

Khi dừng database, web báo lỗi và job nền thất bại cho đến khi bật lại.

## 5. DoD

| Check | Expected |
|---|---|
| Mở web bằng HTTPS | Trang chủ hiện, đăng nhập được |
| Quét mã QR đã in bằng điện thoại dùng 4G | Mở đúng trang nguồn gốc |
| Trả một đơn qua ZaloPay sandbox | Đơn tự cập nhật nhờ webhook, không cần bấm Kiểm tra lại |
| Tạo đơn rồi chờ 2 phút | Xưởng nhận được thông báo (Cloud Scheduler chạy đúng) |

## 6. Troubleshooting

| Error | Fix |
|---|---|
| `Billing is off` | Làm bước 1 bằng tài khoản chủ project |
| `No access to the project` | `gcloud auth login` bằng tài khoản có quyền Owner |
| `Commit or stash your changes first` | Ảnh được gắn mã commit, nên phải commit trước khi deploy |
| Trang mở được nhưng API báo 500 | Xem log: `gcloud run services logs read vcraft-api --region=asia-southeast1 --project=vcraft-519110` |
| Migration thất bại | API cũ vẫn chạy. Xem log của job `vcraft-migrate`, sửa rồi deploy lại |
