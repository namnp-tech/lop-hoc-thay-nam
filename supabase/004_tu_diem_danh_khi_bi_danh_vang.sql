-- 004: Người học tự điểm danh được cả khi thầy đã đánh "Vắng" trước cho cả lớp.
-- Mã đúng thì "Vắng" đổi thành "Có mặt"; "Đi trễ", "Vắng có phép", "Có mặt" giữ nguyên.
create or replace function self_checkin(p_session uuid, p_code text) returns text
language plpgsql security definer set search_path = public as $$
declare ses sessions; s students; k text;
begin
  select * into ses from sessions where id = p_session;
  if ses.id is null or not ses.checkin_open then raise exception 'Buổi này chưa mở điểm danh'; end if;
  select code into k from checkin_codes where session_id = ses.id;
  if k is null or upper(trim(p_code)) <> upper(k) then raise exception 'Mã điểm danh không đúng'; end if;
  select * into s from students where class_id = ses.class_id and user_id = auth.uid() limit 1;
  if s.id is null then raise exception 'Bạn chưa vào lớp này'; end if;
  insert into attendance(session_id, student_id, class_id, status, self_checkin)
    values (ses.id, s.id, ses.class_id, 'present', true)
    on conflict (session_id, student_id) do update
      set status = 'present', self_checkin = true, at = now()
      where attendance.status = 'absent';
  return 'ok';
end $$;
revoke all on function self_checkin(uuid, text) from public, anon;
grant execute on function self_checkin(uuid, text) to authenticated;
select 'ok' as ket_qua;
