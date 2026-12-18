// Điền 2 giá trị lấy ở Supabase > Project Settings > API.
// "anon public key" được phép công khai: quyền truy cập đã được khoá bằng RLS trong schema.sql.
window.APP_CONFIG = {
  SUPABASE_URL: 'https://YOUR-PROJECT.supabase.co',
  SUPABASE_ANON_KEY: 'YOUR-ANON-KEY',
  // Link tài liệu mặc định gắn vào mỗi buổi học mới
  DEFAULT_MATERIALS: 'https://dapxe.info/tailieu',
  // Tên hiển thị trong bài đăng Fanpage
  FANPAGE_TAG: '#CongDongHocThayNam'
};
