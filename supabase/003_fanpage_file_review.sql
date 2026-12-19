-- Cập nhật 003: ảnh trong hàng chờ Fanpage, file đính kèm trong review (lưu ở Google Drive của thầy)

alter table fan_items add column if not exists images jsonb not null default '[]';
alter table reviews add column if not exists files jsonb not null default '[]';
alter table reviews drop constraint if exists reviews_files_array;
alter table reviews add constraint reviews_files_array check (jsonb_typeof(files) = 'array' and jsonb_array_length(files) <= 5);

-- Máy chủ Google Apps Script gọi hàm này bằng phiên đăng nhập của người học
-- để biết người học có được nộp file cho buổi này không, và đặt tên thư mục.
create or replace function review_upload_info(p_session uuid) returns json
language plpgsql stable security definer set search_path = public as $$
declare ses sessions; s students; c classes;
begin
  select * into ses from sessions where id = p_session;
  if ses.id is null or not ses.review_open then raise exception 'Buổi này chưa mở nhận review'; end if;
  select * into s from students where class_id = ses.class_id and user_id = auth.uid() limit 1;
  if s.id is null then raise exception 'Bạn chưa vào lớp này'; end if;
  select * into c from classes where id = ses.class_id;
  return json_build_object('school', c.school, 'class_name', c.name, 'term', c.term, 'class_id', c.id,
                           'session_no', ses.no, 'session_title', ses.title, 'mssv', s.mssv, 'name', s.name);
end $$;
revoke all on function review_upload_info(uuid) from public, anon;
grant execute on function review_upload_info(uuid) to authenticated;

select 'ok' as ket_qua;
