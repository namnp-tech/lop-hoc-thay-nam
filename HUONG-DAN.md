# Hướng dẫn đưa "Lớp học thầy Nam" lên mạng

Mất khoảng 20 phút, làm một lần. Không tốn phí ở quy mô khoảng 20 lớp mỗi năm.

## 1. Tạo cơ sở dữ liệu trên Supabase

1. Vào https://supabase.com/dashboard/new (dùng tài khoản Supabase sẵn có), tạo dự án **mới** để không lẫn với dữ liệu website bán sách. Đặt tên `lophocthaynam`, chọn vùng **Southeast Asia (Singapore)**, đặt mật khẩu cơ sở dữ liệu (cất giữ cẩn thận).
2. Khi dự án đã tạo xong, mở **SQL Editor**, bấm **New query**. Dán toàn bộ nội dung file `supabase/schema.sql` vào, rồi bấm **Run**. Làm tương tự với các file cập nhật `supabase/002_...sql` theo thứ tự số.
3. Mở **Authentication → Sign In / Providers → Email** và **tắt "Confirm email"**. Như vậy người học tạo tài khoản là dùng được ngay. Gói miễn phí của Supabase chỉ gửi được vài email mỗi giờ, nên nếu để bật thì người học sẽ phải chờ.
4. Mở **Project Settings → API** (hoặc **API Keys**). Chép hai giá trị **Project URL** và **anon / publishable key**.

## 2. Điền cấu hình

Trong kho mã GitHub, mở file `config.js`, bấm biểu tượng bút chì để sửa. Thay `https://YOUR-PROJECT.supabase.co` và `YOUR-ANON-KEY` bằng hai giá trị vừa chép, rồi bấm **Commit changes**.

Khoá "anon" được thiết kế để công khai. Dữ liệu vẫn an toàn vì mọi quyền truy cập đã được khoá ở cơ sở dữ liệu: người học chỉ thấy lớp mình đã vào, review và điểm danh của chính mình. **Tuyệt đối không** dán khoá `service_role` vào đây.

## 3. Đưa website lên mạng bằng GitHub Pages

1. Trong kho mã, mở **Settings → General**, kéo xuống **Danger Zone → Change visibility** và chọn **Public**. Tài khoản GitHub miễn phí chỉ bật được Pages cho kho công khai. Mã nguồn không chứa mật khẩu hay dữ liệu sinh viên nào.
2. Mở **Settings → Pages**. Ở mục Source chọn **Deploy from a branch**, rồi chọn branch **main** và thư mục **/ (root)**, bấm **Save**.
3. Sau 1 đến 2 phút, trang sẽ có địa chỉ dạng `https://namnp-tech.github.io/lop-hoc-thay-nam/`.
4. Trong Supabase, mở **Authentication → URL Configuration** và đặt **Site URL** là địa chỉ trên.

Nếu muốn dùng tên miền riêng (ví dụ `lop.dapxe.info`), thầy vào **Settings → Pages → Custom domain** rồi làm theo hướng dẫn của GitHub.

## 4. Nhận quyền giảng viên (một lần)

Mở website, bấm **Tạo tài khoản người học** bằng email của thầy, rồi đăng nhập. Vì cổng chưa có giảng viên, trang sẽ hiện nút **Tôi là giảng viên**. Thầy bấm nút đó. Chỉ người đầu tiên nhận được quyền này, nên thầy hãy làm ngay sau khi website chạy.

## 5. Dùng hằng ngày

- **Đầu học kỳ:** đăng nhập, bấm **Tạo lớp mới**, vào tab **Danh sách lớp**, chép hai cột Mã SV và Họ tên từ Excel rồi dán vào. Sau đó bấm **Gửi link mời lớp** và gửi đoạn tin nhắn đó cho lớp một lần qua email trường.
- **Người học:** bấm **Tạo tài khoản người học**, rồi **Vào lớp** bằng mã lớp và mã số sinh viên. Một tài khoản dùng được cho nhiều lớp.
- **Mỗi buổi học:**
  1. Ở tab **Buổi học**, thêm buổi mới (link dapxe.info/tailieu đã có sẵn).
  2. Bấm **Điểm danh → Mở điểm danh bằng mã** và chiếu mã 4 ký tự lên màn hình. Người học bấm **Điểm danh** và nhập mã. Thầy có thể sửa tay từng người (Có mặt, Đi trễ, Vắng có phép, Vắng), rồi bấm **Đóng điểm danh** khi xong.
  3. Cuối buổi, bấm **Mở review**.
- **Tổng hợp điểm danh:** tab **Điểm danh** hiện bảng cả lớp theo từng buổi. Bấm **Sao chép sang Excel** rồi dán vào file điểm chuyên cần.
- **Thông báo có ảnh:** ở Bảng tin, bấm nút **Ảnh** để chọn ảnh (tối đa 10 ảnh mỗi tin), hoặc dán hay kéo thả ảnh vào ô soạn tin. Ảnh được tự thu nhỏ trước khi tải lên và chỉ người trong lớp xem được.
- **Fanpage:** ở tab **Review**, bấm **Chọn lên Fanpage** cho những cảm nhận người học đã đồng ý chia sẻ. Sau đó vào tab **Fanpage**, sửa lại bài nếu cần, bấm **Sao chép bài đăng** và dán lên Fanpage.
- **Người học quên mật khẩu:** vào **Danh sách lớp**, bấm **Mở lại** ở dòng của bạn đó. Bạn ấy tạo tài khoản mới rồi vào lớp lại, review và điểm danh cũ vẫn còn nguyên.
- **Hết học kỳ:** bấm **Lưu trữ lớp** để danh sách lớp gọn lại. Dữ liệu vẫn được giữ.

## Lưu ý

- Gói miễn phí của Supabase sẽ tạm dừng dự án nếu không có ai truy cập trong khoảng một tuần. Khi đó thầy vào supabase.com và bấm **Restore**. Trong học kỳ có lớp học hằng tuần thì gần như không gặp chuyện này.
- Bản demo (dữ liệu mẫu, chạy ngay trên trình duyệt) nằm ở `demo/index.html`. Nếu sửa `app.js`, chạy `python3 tools/build_demo.py` để cập nhật bản demo.
