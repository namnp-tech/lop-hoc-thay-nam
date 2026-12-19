-- Cập nhật 002: ảnh trong thông báo lớp (chạy một lần trong SQL Editor; chạy lại cũng không sao)

alter table posts add column if not exists images jsonb not null default '[]';
alter table posts drop constraint if exists posts_text_check;
alter table posts drop constraint if exists posts_text_or_image;
alter table posts add constraint posts_text_or_image
  check (length(text) <= 4000 and (length(text) > 0 or jsonb_array_length(images) > 0));

-- Người học không được gắn ảnh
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
    new.is_teacher := false; new.pinned := false; new.images := '[]';
    new.student_id := s.id; new.author_name := s.name;
  end if;
  return new;
end $$;

-- Kho ảnh riêng tư, tối đa 5 MB mỗi ảnh. Đường dẫn: <class_id>/<tên file>
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('post-images', 'post-images', false, 5242880, array['image/jpeg','image/png','image/webp','image/gif'])
on conflict (id) do nothing;

drop policy if exists post_images_teacher on storage.objects;
create policy post_images_teacher on storage.objects for all to authenticated
  using (bucket_id = 'post-images' and public.is_teacher())
  with check (bucket_id = 'post-images' and public.is_teacher());

drop policy if exists post_images_member on storage.objects;
create policy post_images_member on storage.objects for select to authenticated
  using (bucket_id = 'post-images' and (storage.foldername(name))[1] in
         (select class_id::text from public.students where user_id = auth.uid()));
