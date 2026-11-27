# PostgreSQL trong Docker

## Chạy database local

```powershell
Copy-Item .env.docker.example .env.docker
# Đổi POSTGRES_PASSWORD trong .env.docker
docker compose up -d postgres
docker compose ps
```

Docker sẽ tự tạo database và chạy lần lượt mọi file trong `supabase/migrations/` ở lần khởi tạo volume đầu tiên.

Kết nối từ công cụ quản trị database:

```text
Host: localhost
Port: 5432
Database: nail_chatbot
User: nailbot
Password: giá trị POSTGRES_PASSWORD trong .env.docker
```

## Lệnh hữu ích

```powershell
docker compose logs -f postgres
docker compose exec postgres psql -U nailbot -d nail_chatbot
docker compose down
```

Để xóa hoàn toàn dữ liệu local và chạy migration lại từ đầu:

```powershell
docker compose down -v
docker compose up -d postgres
```

## Giới hạn hiện tại

Container này cung cấp PostgreSQL và schema ứng dụng. Ứng dụng Next.js hiện vẫn sử dụng Supabase cho Auth, RLS-aware API và server/client SDK; do đó không thể trỏ `NEXT_PUBLIC_SUPABASE_URL` vào container PostgreSQL này. Muốn chạy toàn bộ ứng dụng với PostgreSQL thuần cần thay lớp Supabase bằng driver/ORM PostgreSQL và tự xây Auth/RLS API.
