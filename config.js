// Điền 2 giá trị lấy ở Supabase > Project Settings > API.
// khoá publishable (sb_publishable_...) được phép công khai: quyền truy cập đã được khoá bằng RLS trong schema.sql.
window.APP_CONFIG = {
  SUPABASE_URL: 'https://cvikwvhodpkagojfsjno.supabase.co',
  SUPABASE_ANON_KEY: 'sb_publishable_VYQWsJiSqGfxWVaC-6NdrA_jP7QD5ZQ',
  // Link tài liệu mặc định gắn vào mỗi buổi học mới
  DEFAULT_MATERIALS: 'https://dapxe.info/tailieu',
  // Ứng dụng Facebook để đăng thẳng lên Fanpage (ID ứng dụng là công khai). Để trống thì chỉ có nút Sao chép.
  FB_APP_ID: '1472761501631544',
  FB_PAGE_ID: '',
  // Địa chỉ Web app Google Apps Script (drive/Code.gs) nhận file review. Để trống thì không có ô đính kèm file.
  DRIVE_UPLOAD_URL: 'https://script.google.com/macros/s/AKfycbznj6Jf0P9H3iimXuE-VD7RngvlFhItMC0-3v94NTjiqTQxEFMglz4_4TypIQPkZpeoSA/exec',
  // Tên hiển thị trong bài đăng Fanpage
  EMAIL_RESET: false, // bật true khi Supabase đã có SMTP riêng (gửi được email cho mọi người học)
  FANPAGE_TAG: '#CongDongHocThayNam'
};
