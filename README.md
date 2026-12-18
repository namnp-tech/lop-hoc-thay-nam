# Lớp học thầy Nam: cổng học tập một cửa

Một website duy nhất thay cho nhóm Zalo lớp, trang tài liệu và thư mục Google Drive nộp review. Cổng dùng cho nhiều lớp ở nhiều trường (UEH, các trường đại học khác, THPT Vinschool).

**Giảng viên:** quản lý lớp theo trường, nhập danh sách lớp từ Excel, đăng bảng tin, ghim thông báo, tạo buổi học kèm link tài liệu, điểm danh (thầy tích tay hoặc người học nhập mã), xem review và tỉ lệ nộp, xuất bảng điểm danh sang Excel, soạn bài đăng Fanpage từ những cảm nhận người học đã đồng ý chia sẻ.

**Người học:** một tài khoản dùng cho mọi lớp. Vào lớp bằng mã lớp và mã số sinh viên, xem tài liệu, điểm danh, hỏi thầy, nộp review ngay trên cổng.

## Cấu trúc

| File | Vai trò |
|---|---|
| `index.html`, `style.css`, `app.js` | Giao diện (HTML/JS thuần, không cần build) |
| `config.js` | Địa chỉ và khoá công khai của Supabase |
| `vendor/supabase-2.119.2.js` | Thư viện Supabase, để sẵn trong kho |
| `supabase/schema.sql` | Bảng dữ liệu, quyền truy cập (RLS), hàm vào lớp và điểm danh |
| `demo/` | Bản demo một file với dữ liệu mẫu, dùng chung `app.js` |

Cách triển khai xem trong [HUONG-DAN.md](HUONG-DAN.md).
