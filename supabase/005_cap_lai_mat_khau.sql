-- 005: Giảng viên cấp lại mật khẩu tạm cho người học đã vào lớp (không cần email).
-- Chỉ giảng viên gọi được; chỉ áp dụng cho tài khoản người học đang gắn với một dòng trong danh sách lớp,
-- không áp dụng cho tài khoản giảng viên.
create or replace function teacher_reset_password(p_student uuid) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare uid uuid; pw text; abc text := 'abcdefghjkmnpqrstuvwxyz23456789'; i int;
begin
  if not is_teacher() then raise exception 'Chỉ giảng viên được cấp lại mật khẩu'; end if;
  select user_id into uid from students where id = p_student;
  if uid is null then raise exception 'Người học này chưa vào lớp trên cổng'; end if;
  if exists (select 1 from teachers where user_id = uid) then raise exception 'Không áp dụng cho tài khoản giảng viên'; end if;
  pw := '';
  for i in 1..8 loop pw := pw || substr(abc, 1 + floor(random() * length(abc))::int, 1); end loop;
  update auth.users set encrypted_password = crypt(pw, gen_salt('bf')), updated_at = now() where id = uid;
  return pw;
end $$;
revoke all on function teacher_reset_password(uuid) from public, anon;
grant execute on function teacher_reset_password(uuid) to authenticated;
select 'ok' as ket_qua;
