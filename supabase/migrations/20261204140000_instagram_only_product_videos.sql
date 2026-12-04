-- Experiment: support public Instagram Reel/post URLs without an uploaded MP4.
-- Existing uploaded product videos and their storage policies are unchanged.
-- Reversible: restore the original body from 20261111092146_product_videos.sql.
create or replace function public.save_product_with_media(payload jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  result jsonb;
  video_path text := nullif(btrim(payload->>'product_video_path'), '');
  instagram_url text := nullif(btrim(payload->>'product_instagram_url'), '');
begin
  if not coalesce(public.is_admin(), false) then
    raise exception 'Only administrators can save product media' using errcode = '42501';
  end if;

  if video_path is not null and (
    video_path !~ '^catalog/[0-9a-f-]{36}[.]mp4$' or not exists (
      select 1 from storage.objects where bucket_id = 'product-videos' and name = video_path
    )
  ) then
    raise exception 'Upload a valid product video before saving';
  end if;

  if instagram_url is not null and
    instagram_url !~ '^https://www[.]instagram[.]com/(reel|p|tv)/[A-Za-z0-9_-]+/$'
  then
    raise exception 'Add a valid public Instagram Reel or post URL';
  end if;

  result := public.save_product_with_variants(
    payload - 'product_video_path' - 'product_instagram_url'
  );
  if not coalesce((result->>'success')::boolean, false) then
    raise exception 'Product could not be saved';
  end if;

  update public.products
    set product_video_path = video_path, product_instagram_url = instagram_url
    where id = result->>'product_id';
  if not found then
    raise exception 'Product media could not be saved';
  end if;
  return result;
end;
$$;

revoke all on function public.save_product_with_media(jsonb) from public, anon;
grant execute on function public.save_product_with_media(jsonb) to authenticated;
