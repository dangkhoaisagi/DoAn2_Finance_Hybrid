# Hướng dẫn Deploy FinQuant PRO (Miễn phí 100%)

Kiến trúc triển khai khuyến nghị:
- **Frontend (Next.js 14)**: **Vercel** (miễn phí, tự cấp HTTPS & CDN toàn cầu)
- **Backend (Python Starlette + Prophet + TensorFlow LSTM + ODBC 18)**: **Hugging Face Spaces — Docker SDK** (miễn phí **16 GB RAM / 2 vCPU**, đủ dư cho huấn luyện LSTM live; tránh dùng Render Free 512 MB RAM vì sẽ bị lỗi thiếu RAM)
- **Cơ sở dữ liệu**: **Microsoft Azure SQL** (`khoa-safety-server-2026.database.windows.net` / `Finance_Hybrid_DB`)

Các file cấu hình đã được tối ưu sẵn:
- [Dockerfile](Dockerfile): hỗ trợ `uid=1000`, `tensorflow-cpu`, `ODBC Driver 18`, mặc định port `7860` cho Hugging Face Spaces (và tự chạy port `8000` nếu dùng `docker-compose.yml`).
- [market_routes.py](backend/routes/market_routes.py): thêm `GET/HEAD /` và `HEAD /api/health` để Hugging Face Spaces healthcheck lên trạng thái **Running** ngay.
- [.dockerignore](.dockerignore): loại bỏ `.env`, file cache tạm, database SQLite local và thư mục không cần thiết.
- [next.config.mjs](frontend/next.config.mjs): tự cắt dấu `/` thừa cuối biến `BACKEND_URL` tránh lỗi `//api/...`.

---

## Bước 1 — Commit & Push code lên GitHub

Kiểm tra chắc chắn file `.env` **không** được đưa vào Git (`.gitignore` đã chặn sẵn), sau đó commit và push bản mới nhất:

```bash
git status
git add .
git commit -m "Prepare FinQuant PRO for Vercel + Hugging Face Spaces deployment"
git push origin main
```

---

## Bước 2 — Mở Firewall Azure SQL cho Hugging Face Spaces

Vì IP ra mạng (outbound IP) của Hugging Face Spaces thay đổi động, bạn cần mở Firewall trên Azure SQL:

1. Đăng nhập **Azure Portal** → mở SQL Server **`khoa-safety-server-2026`**.
2. Vào mục **Security → Networking**.
3. Chọn **Selected networks** → bật **Allow Azure services and resources to access this server**.
4. Ở bảng **Firewall rules**, thêm 1 rule mới:
   - Rule name: `Allow-Public-Cloud-App`
   - Start IP: `0.0.0.0`
   - End IP: `255.255.255.255`
5. Bấm **Save**.

> **Lưu ý**: Database vẫn được bảo vệ bằng tài khoản & mật khẩu quản trị (`SQLSERVER_USER` / `SQLSERVER_PASSWORD`) và mã hóa TLS (`Encrypt=yes`).

---

## Bước 3 — Deploy Backend lên Hugging Face Spaces (Docker, 16GB RAM)

### 3.1. Tạo Space mới
1. Đăng ký / đăng nhập https://huggingface.co/spaces → bấm **Create new Space**.
2. Điền thông tin:
   - **Space name**: ví dụ `finquant-pro-api`
   - **License**: `mit`
   - **SDK**: chọn **Docker** → template **Blank**
   - **Hardware**: **CPU basic · 2 vCPU · 16 GB RAM · Free**
   - **Visibility**: **Public** *(để Vercel gọi API proxy trực tiếp được mà không cần gửi Hugging Face token)*
3. Bấm **Create Space**.

### 3.2. Khai báo Secrets (Biến môi trường)
Vào tab **Settings → Variables and secrets → New secret**, thêm các giá trị giống trong file `.env` của bạn:

| Tên Secret | Bắt buộc | Giá trị |
| --- | :---: | --- |
| `SQLSERVER_SERVER` | Có | `khoa-safety-server-2026.database.windows.net` |
| `SQLSERVER_DB` | Có | `Finance_Hybrid_DB` |
| `SQLSERVER_USER` | Có | *(username Azure SQL trong `.env`)* |
| `SQLSERVER_PASSWORD` | Có | *(password Azure SQL trong `.env`)* |
| `GEMINI_API_KEY` | Tùy chọn | *(API key Gemini cho Copilot)* |
| `SMTP_EMAIL` | Tùy chọn | *(Gmail gửi OTP & cảnh báo giá)* |
| `SMTP_APP_PASSWORD` | Tùy chọn | *(App Password 16 ký tự của Google)* |
| `CLOUDFLARE_R2_ACCOUNT_ID` | Tùy chọn | *(nếu dùng lưu ảnh Avatar Cloudflare R2)* |
| `CLOUDFLARE_R2_ACCESS_KEY_ID` | Tùy chọn | *(như trên)* |
| `CLOUDFLARE_R2_SECRET_ACCESS_KEY` | Tùy chọn | *(như trên)* |
| `CLOUDFLARE_R2_BUCKET` | Tùy chọn | `finquant-avatars` |
| `CLOUDFLARE_R2_PUBLIC_URL` | Tùy chọn | *(URL public R2)* |

### 3.3. Đẩy code Backend lên Space (bằng `huggingface_hub`, tránh lỗi Git LFS)
1. Vào https://huggingface.co/settings/tokens → tạo token quyền **Write** (`hf_...`).
2. Chạy lệnh tại thư mục `d:\DoAn2_Finance_Hybrid`:

```powershell
.\.venv\Scripts\pip.exe install -U huggingface_hub
.\.venv\Scripts\python.exe -c "from huggingface_hub import HfApi; HfApi(token='DAN_HF_TOKEN_CUA_BAN').upload_folder(folder_path='.', repo_id='TEN_USER_HF/finquant-pro-api', repo_type='space', ignore_patterns=['.git/**', '.venv/**', 'frontend/**', 'notebooks/**', 'tests/**', '.env', '.env.*', 'backend/.env', 'backend/*.db', 'backend/*.db-*', 'backend/*_cache.json', 'backend/*.tmp', 'backend/cloud_uploads/**', 'artifacts/live_models/**', '**/__pycache__/**', '*.pyc'])"
```

3. Mở Space của bạn, chờ **Building** (~4–7 phút ở lần đầu) chuyển sang **Running**.
4. Mở thử URL API kiểm tra:
   - `https://<ten-user-hf>-finquant-pro-api.hf.space/api/health`
   - Kết quả đúng: `{"status":"ok","engine":"Stationary Hybrid Prophet-LSTM"}`

*(Ngoài ra bạn có thể dán thêm block YAML metadata ở đầu file `README.md` của Space nếu tạo tay: `sdk: docker`, `app_port: 7860`.)*

---

## Bước 4 — Deploy Frontend lên Vercel (Miễn phí)

1. Đăng nhập https://vercel.com/new → chọn **Import** repository GitHub của bạn.
2. Tại mục **Configure Project**:
   - **Framework Preset**: `Next.js` (tự nhận diện)
   - **Root Directory**: bấm *Edit* và chọn **`frontend`** *(quan trọng)*
3. Mở mục **Environment Variables**, thêm 1 biến duy nhất:
   - **Key**: `BACKEND_URL`
   - **Value**: `https://<ten-user-hf>-finquant-pro-api.hf.space`
4. Bấm **Deploy** và chờ ~1–2 phút.
5. Mở link `https://<ten-du-an>.vercel.app` và kiểm tra:
   - **Trang chủ** & **Thị trường**: tải đầy đủ `VN-Index`, `VN30-Index`, 3 sàn HOSE/HNX/UPCoM và pill phiên giao dịch.
   - **Cộng đồng**: hiện **SQL Server Live (`Azure SQL Cloud`)**.
   - **Dự báo Trực tuyến**: thử chạy `VNINDEX`, `VN30F1M`, `BTC-USD`.

---

## Bước 5 — Mẹo giữ hệ thống không bị "ngủ đông" (Tùy chọn)

Hugging Face Space gói Free sẽ tự ngủ nếu **48 giờ** không có truy cập:
- Tạo tài khoản miễn phí tại https://uptimerobot.com.
- Thêm 1 Monitor kiểu **HTTP(s)** trỏ vào:
  `https://<ten-user-hf>-finquant-pro-api.hf.space/api/health`
- Chu kỳ kiểm tra: **15 phút/lần**.

---

## Lưu ý khi demo bảo vệ
- Trước giờ bảo vệ ~5 phút, mở sẵn URL backend `/api/health` và trang Vercel để cả Hugging Face Space lẫn Azure SQL Serverless đều đang ở trạng thái **Online** tức thì.
- Vì `artifacts/live_models/` được tạo trong container, các lần dự báo lại trong phiên vẫn chạy nhanh `< 1 giây` nhờ RAM & disk cache; khi Space restart sẽ tự huấn luyện và cache lại mà không mất dữ liệu người dùng (vì toàn bộ tài khoản, bài viết, cảnh báo, Watchlist đều lưu trên **Azure SQL**).
