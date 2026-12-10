-- Public bucket for event images. Same shape as booking-receipts, but public so
-- the image URLs work in <img> tags and in link previews. Uploads still happen
-- only from the server with the service-role key, so no write policy is added.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'event-images',
  'event-images',
  true,
  5242880,
  array['image/webp', 'image/png', 'image/jpeg']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "event images are publicly readable" on storage.objects;
create policy "event images are publicly readable"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'event-images');
