# NailBot — Lễ tân ảo cho tiệm nail 💅

Chatbot Facebook Messenger tự động thu thập thông tin đặt lịch cho tiệm nail nhỏ, kèm dashboard web cho chủ tiệm quản lý.

---

## Tính năng

- 🤖 **Bot lễ tân ảo**: Tự động hỏi thông tin đặt lịch qua Messenger (dịch vụ, ngày, giờ, thợ, liên hệ)
- 🔒 **Phát hiện chủ tiệm chen ngang**: Khi chủ tiệm tự nhắn tin, bot tự dừng 60 phút
- 🧠 **AI phân loại câu hỏi ngoài kịch bản**: Dùng GPT-4o-mini để phân loại, không tự trả lời tự do
- 📊 **Dashboard quản lý**: Xem lịch hẹn, hội thoại, cấu hình tiệm
- 🔐 **Bảo mật**: HMAC-SHA256 signature verification, Supabase RLS, env vars cho mọi key

---

## Kiến trúc

```
Facebook Messenger → Webhook (Next.js API Route) → State Machine → Supabase
                                                         ↑
                                              OpenAI GPT-4o-mini (OOB classifier)
```

---

## Cài đặt local

### 1. Clone và cài dependencies

```bash
cd nail-chatbot
npm install
```

### 2. Tạo file `.env.local`

```bash
cp .env.example .env.local
```

Điền đầy đủ giá trị vào `.env.local` theo hướng dẫn trong file.

### 3. Chạy migration Supabase

Trong Supabase Dashboard → SQL Editor, chạy nội dung file:

```
supabase/migrations/001_initial_schema.sql
supabase/migrations/002_fixes_and_improvements.sql
supabase/migrations/003_salon_knowledge_base.sql
supabase/migrations/004_booking_safety_and_audit.sql
```

### 4. Tạo tài khoản chủ tiệm

Trong Supabase Dashboard → Authentication → Users → Add User:
- Tạo user với email và password cho chủ tiệm

### 5. Khởi động development server

```bash
npm run dev
```

Dashboard tại: http://localhost:3000

---

## Deploy lên Vercel

1. Push code lên GitHub repository
2. Vào [vercel.com](https://vercel.com) → Import Project từ GitHub
3. Thêm tất cả biến môi trường trong tab **Environment Variables**
4. Deploy

### Sau khi deploy, cấu hình webhook Facebook:

1. Lấy URL webhook của bạn: `https://your-domain.vercel.app/api/webhook`
2. Trong Meta for Developers → App → Messenger → Webhooks:
   - Callback URL: URL trên
   - Verify Token: giá trị `FB_VERIFY_TOKEN` bạn đã đặt
   - Subscribe to: `messages`, `messaging_postbacks`
3. Subscribe Webhook vào Facebook Page của tiệm

---

## Checklist — Việc bạn cần tự làm

### Bước 1: Facebook / Meta

- [ ] Đăng ký tài khoản [Meta for Developers](https://developers.facebook.com/)
- [ ] Tạo Facebook App (loại: Business)
- [ ] Thêm sản phẩm **Messenger** vào App
- [ ] Chọn Facebook Page của tiệm nail
- [ ] Lấy **Page Access Token** (token không hết hạn)
- [ ] Lấy **App Secret** trong App Settings → Basic
- [ ] Đặt **Verify Token** (một chuỗi bí mật tự chọn)
- [ ] Cấu hình Webhook sau khi deploy

### Bước 2: Supabase

- [ ] Tạo project tại [supabase.com](https://supabase.com)
- [ ] Chạy lần lượt toàn bộ SQL migration trong `supabase/migrations/`
- [ ] Lấy **Project URL**, **anon key**, **service_role key**
- [ ] Tạo user cho chủ tiệm (Authentication → Users)

### Bước 3: OpenAI

- [ ] Đăng ký tại [platform.openai.com](https://platform.openai.com)
- [ ] Tạo API Key
- [ ] Nạp credit (gpt-4o-mini rất rẻ, ~$0.15/1M input tokens)

### Bước 4: Cấu hình tiệm

- [ ] Đăng nhập Dashboard
- [ ] Vào **Cấu hình tiệm** → điền tên tiệm, Facebook Page ID, giờ làm việc, dịch vụ, tên thợ
- [ ] Test bot bằng cách nhắn tin thử vào Fanpage

---

## Cấu trúc thư mục

```
nail-chatbot/
├── app/
│   ├── (dashboard)/           # Dashboard pages (auth protected)
│   │   ├── page.tsx           # Tổng quan
│   │   ├── conversations/     # Danh sách & chi tiết hội thoại
│   │   ├── bookings/          # Tất cả lịch hẹn
│   │   └── settings/          # Cấu hình tiệm
│   ├── api/
│   │   ├── webhook/           # Facebook webhook
│   │   └── bookings/[id]/     # Confirm/cancel booking APIs
│   └── login/                 # Trang đăng nhập
├── lib/
│   ├── supabase/              # Supabase clients
│   ├── facebook/              # Send API + signature verify
│   ├── state-machine/         # Bot state machine logic
│   └── ai/                    # AI classifier
├── types/database.ts          # TypeScript types
├── supabase/migrations/       # SQL migrations
├── middleware.ts              # Auth middleware
└── .env.example               # Template biến môi trường
```

---

## Biến môi trường

| Biến | Mô tả | Bắt buộc |
|------|--------|----------|
| `FB_PAGE_ACCESS_TOKEN` | Facebook Page Access Token | Yes |
| `FB_APP_SECRET` | Facebook App Secret (verify signature) | Yes |
| `FB_VERIFY_TOKEN` | Token tự đặt để verify webhook | Yes |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase Project URL | Yes |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon key (client-side) | Yes |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service_role key (server-only) | Yes |
| `AI_API_KEY` | OpenAI API Key | Yes |
| `AI_PROVIDER` | `openai` | Yes |

**CẢNH BÁO**: KHÔNG BAO GIỜ commit file `.env.local` lên Git. File này đã được thêm vào `.gitignore`.

---

## Kịch bản hội thoại

```
Khách nhắn tin
    ↓
GREETING → hỏi dịch vụ
    ↓
ASK_SERVICE → hỏi ngày
    ↓
ASK_DATE → hỏi giờ
    ↓
ASK_TIME → hỏi thợ
    ↓
ASK_STAFF → hỏi liên hệ (nếu khách chưa có SĐT)
    ↓
ASK_CONTACT → tóm tắt
    ↓
CONFIRM_SUMMARY → DONE
    ↓
Lịch hẹn lưu vào DB với status='pending'
```

Câu hỏi ngoài kịch bản → AI classifier → NEEDS_HUMAN + câu chuyển hướng

---

## License

MIT
