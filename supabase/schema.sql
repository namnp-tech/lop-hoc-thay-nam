-- ============================================================
-- Cổng học tập "Lớp học thầy Nam" — cơ sở dữ liệu Supabase
-- Chạy toàn bộ file này một lần trong Supabase > SQL Editor,
-- sau đó chạy tiếp các file cập nhật 002_..., 003_... theo thứ tự.
-- ============================================================

create extension if not exists pgcrypto;

-- Giảng viên: người đầu tiên bấm "Tôi là giảng viên" trên website (hàm claim_teacher)
create table if not exists teachers (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Thầy Nam'
);

create table if not exists classes (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  school text not null,
  level text not null default 'Đại học',
  term text not null default '',
  code text not null default '',
  join_code text not null unique,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);

-- Danh sách lớp. user_id được gắn khi người học "vào lớp" bằng mã tham gia + MSSV
create table if not exists students (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references classes(id) on delete cascade,
  mssv text not null,
  name text not null,
  email text not null default '',
  user_id uuid references auth.users(id) on delete set null,
  joined_at timestamptz,
  unique (class_id, mssv)
);
create index if not exists students_user_idx on students(user_id);

create table if not exists sessions (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references classes(id) on delete cascade,
  no int not null,
  title text not null,
  date date not null default current_date,
  links jsonb not null default '[]',
  note text not null default '',
  review_open boolean not null default false,
  checkin_open boolean not null default false
);

-- Mã điểm danh để riêng: chỉ giảng viên đọc được
create table if not exists checkin_codes (
  session_id uuid primary key references sessions(id) on delete cascade,
  code text not null
);

create table if not exists posts (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references classes(id) on delete cascade,
  author uuid not null default auth.uid(),
  author_name text not null,
  student_id uuid references students(id) on delete set null,
  is_teacher boolean not null default false,
  text text not null check (length(text) between 1 and 4000),
  pinned boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists reviews (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references sessions(id) on delete cascade,
  class_id uuid not null references classes(id) on delete cascade,
  student_id uuid not null references students(id) on delete cascade,
  learned text not null check (length(learned) between 1 and 5000),
  question text not null default '',
  stars int not null check (stars between 1 and 5),
  share boolean not null default false,
  featured boolean not null default false,
  created_at timestamptz not null default now(),
  unique (session_id, student_id)
);

-- Điểm danh: mỗi người học một dòng cho mỗi buổi
-- status: present (có mặt), late (đi trễ), excused (vắng có phép), absent (vắng)
create table if not exists attendance (
  session_id uuid not null references sessions(id) on delete cascade,
  student_id uuid not null references students(id) on delete cascade,
  class_id uuid not null references classes(id) on delete cascade,
  status text not null check (status in ('present','late','excused','absent')),
  self_checkin boolean not null default false,
  at timestamptz not null default now(),
  primary key (session_id, student_id)
);

create table if not exists fan_items (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references classes(id) on delete cascade,
  kind text not null,
  text text not null,
  created_at timestamptz not null default now()
);

-- ---------- Hàm trợ giúp ----------
create or replace function is_teacher() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from teachers where user_id = auth.uid());
$$;

create or replace function is_member(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from students where class_id = cid and user_id = auth.uid());
$$;

-- Nhận quyền giảng viên: chỉ người đầu tiên, khi chưa có giảng viên nào
create or replace function teacher_vacant() returns boolean
language sql stable security definer set search_path = public as $$
  select not exists (select 1 from teachers);
$$;
create or replace function claim_teacher(p_name text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Bạn cần đăng nhập trước'; end if;
  lock table teachers in exclusive mode;
  if exists (select 1 from teachers) then raise exception 'Cổng đã có giảng viên'; end if;
  insert into teachers(user_id, display_name) values (auth.uid(), coalesce(nullif(trim(p_name), ''), 'Thầy Nam'));
  return true;
end $$;
revoke all on function claim_teacher(text) from public, anon;
grant execute on function claim_teacher(text) to authenticated;
grant execute on function teacher_vacant() to authenticated;

-- Người học vào lớp: nhập mã tham gia + MSSV có trong danh sách lớp
create or replace function join_class(p_join text, p_mssv text) returns uuid
language plpgsql security definer set search_path = public as $$
declare c classes; s students;
begin
  if auth.uid() is null then raise exception 'Bạn cần đăng nhập trước'; end if;
  select * into c from classes where join_code = upper(trim(p_join)) and not archived;
  if c.id is null then raise exception 'Không tìm thấy lớp với mã này'; end if;
  select * into s from students where class_id = c.id and mssv = trim(p_mssv);
  if s.id is null then raise exception 'Mã số này không có trong danh sách lớp. Hãy nhắn thầy.'; end if;
  if s.user_id is not null and s.user_id <> auth.uid() then
    raise exception 'Mã số này đã được một tài khoản khác dùng. Hãy nhắn thầy để mở lại.';
  end if;
  update students set user_id = auth.uid(), joined_at = coalesce(joined_at, now()) where id = s.id;
  return c.id;
end $$;
revoke all on function join_class(text, text) from public, anon;
grant execute on function join_class(text, text) to authenticated;

-- Người học tự điểm danh bằng mã thầy chiếu trên lớp (chỉ khi thầy đang mở điểm danh)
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
    on conflict (session_id, student_id) do nothing;
  return 'ok';
end $$;
revoke all on function self_checkin(uuid, text) from public, anon;
grant execute on function self_checkin(uuid, text) to authenticated;

-- Tên và mã người học được gắn từ phía máy chủ, người học không tự khai được
create or replace function posts_fill() returns trigger
language plpgsql security definer set search_path = public as $$
declare s students;
begin
  new.author := auth.uid();
  if is_teacher() then
    new.is_teacher := true;
    new.student_id := null;
    select display_name into new.author_name from teachers where user_id = auth.uid();
  else
    select * into s from students where class_id = new.class_id and user_id = auth.uid() limit 1;
    if s.id is null then raise exception 'Bạn chưa vào lớp này'; end if;
    new.is_teacher := false; new.pinned := false;
    new.student_id := s.id; new.author_name := s.name;
  end if;
  return new;
end $$;
drop trigger if exists posts_fill on posts;
create trigger posts_fill before insert on posts for each row execute function posts_fill();

create or replace function reviews_fill() returns trigger
language plpgsql security definer set search_path = public as $$
declare s students; ses sessions;
begin
  if is_teacher() then return new; end if;
  select * into ses from sessions where id = new.session_id;
  if ses.id is null or not ses.review_open then raise exception 'Buổi này chưa mở nhận review'; end if;
  select * into s from students where class_id = ses.class_id and user_id = auth.uid() limit 1;
  if s.id is null then raise exception 'Bạn chưa vào lớp này'; end if;
  new.class_id := ses.class_id; new.student_id := s.id; new.featured := false;
  return new;
end $$;
drop trigger if exists reviews_fill on reviews;
create trigger reviews_fill before insert on reviews for each row execute function reviews_fill();

-- ---------- Quyền truy cập (RLS) ----------
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;

alter table teachers  enable row level security;
alter table classes   enable row level security;
alter table students  enable row level security;
alter table sessions  enable row level security;
alter table posts     enable row level security;
alter table reviews   enable row level security;
alter table fan_items enable row level security;
alter table attendance enable row level security;
alter table checkin_codes enable row level security;

drop policy if exists t_self on teachers;
create policy t_self on teachers for select using (user_id = auth.uid());

-- Giảng viên toàn quyền
do $$ declare t text; begin
  foreach t in array array['classes','students','sessions','posts','reviews','fan_items','attendance','checkin_codes'] loop
    execute format('drop policy if exists teacher_all on %I', t);
    execute format('create policy teacher_all on %I for all using (is_teacher()) with check (is_teacher())', t);
  end loop;
end $$;

-- Người học
drop policy if exists s_classes on classes;
create policy s_classes on classes for select using (is_member(id));

drop policy if exists s_students on students;
create policy s_students on students for select using (user_id = auth.uid());

drop policy if exists s_sessions on sessions;
create policy s_sessions on sessions for select using (is_member(class_id));

drop policy if exists s_att on attendance;
create policy s_att on attendance for select
  using (student_id in (select id from students where user_id = auth.uid()));

drop policy if exists s_posts_read on posts;
create policy s_posts_read on posts for select using (is_member(class_id));
drop policy if exists s_posts_write on posts;
create policy s_posts_write on posts for insert with check (is_member(class_id));

drop policy if exists s_reviews_read on reviews;
create policy s_reviews_read on reviews for select
  using (student_id in (select id from students where user_id = auth.uid()));
drop policy if exists s_reviews_write on reviews;
create policy s_reviews_write on reviews for insert with check (true); -- trigger reviews_fill kiểm tra

-- Bảng tin cập nhật tức thì
do $$ begin
  alter publication supabase_realtime add table posts;
exception when others then null; end $$;
