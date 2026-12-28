-- ============================================================
-- Ratatoskar News - SQL Upgrade (Aman dijalankan berulang kali)
-- Jalankan di Supabase Dashboard -> SQL Editor -> Run
-- ============================================================

-- 1. RPC Atomic Visitor Counter (menggantikan SELECT + UPDATE manual)
create or replace function public.increment_visitor()
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  new_total bigint;
begin
  update public.visitors
  set total = total + 1
  where id = 1
  returning total into new_total;

  if new_total is null then
    insert into public.visitors (id, total)
    values (1, 1)
    on conflict (id) do update set total = public.visitors.total + 1
    returning total into new_total;
  end if;

  return new_total;
end;
$$;

grant execute on function public.increment_visitor() to anon, authenticated;

-- (Opsional & disarankan untuk keamanan produksi)
-- Setelah RPC di atas aktif, hapus izin UPDATE publik langsung agar angka
-- tidak bisa diubah manual lewat Console browser:
drop policy if exists "Allow public update visitors" on public.visitors;

-- Pastikan policy baca visitors tetap aktif
alter table public.visitors enable row level security;
drop policy if exists "Allow public read visitors" on public.visitors;
create policy "Allow public read visitors"
on public.visitors
for select
to anon, authenticated
using (true);

-- 2. Policy Admin CRUD pada tabel public.news (hanya user yang login via Supabase Auth)
alter table public.news enable row level security;

drop policy if exists "Allow public read news" on public.news;
create policy "Allow public read news"
on public.news
for select
to anon, authenticated
using (true);

drop policy if exists "Allow authenticated insert news" on public.news;
create policy "Allow authenticated insert news"
on public.news
for insert
to authenticated
with check (true);

drop policy if exists "Allow authenticated update news" on public.news;
create policy "Allow authenticated update news"
on public.news
for update
to authenticated
using (true)
with check (true);

drop policy if exists "Allow authenticated delete news" on public.news;
create policy "Allow authenticated delete news"
on public.news
for delete
to authenticated
using (true);

-- 3. Lengkapi 3 kategori berita yang belum ada di Supabase (tanpa duplikat)
insert into public.news (title, link, source, category, description, image, pub_date)
select
  'Festival Film & Musik Independen Nasional Resmi Dibuka',
  '#',
  'Ratatoskar News',
  'hiburan selebriti',
  'Sejumlah sineas dan musisi muda tanah air memeriahkan pembukaan festival seni tahunan dengan karya kolaborasi lintas daerah.',
  'https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=800&q=80',
  '2026-12-24T10:00:00+07:00'
where not exists (
  select 1 from public.news where category = 'hiburan selebriti'
);

insert into public.news (title, link, source, category, description, image, pub_date)
select
  'Peneliti Indonesia Kembangkan Sensor Kualitas Udara Berbiaya Rendah',
  '#',
  'Ratatoskar News',
  'sains kesehatan',
  'Inovasi perangkat pemantau udara portabel diharapkan membantu sekolah dan fasilitas kesehatan memantau kualitas udara secara waktu nyata.',
  'https://images.unsplash.com/photo-1532094349884-543559563c5b?w=800&q=80',
  '2026-12-25T09:00:00+07:00'
where not exists (
  select 1 from public.news where category = 'sains kesehatan'
);

insert into public.news (title, link, source, category, description, image, pub_date)
select
  'Program Literasi Digital Warga Desa Perluas Akses Layanan Publik',
  '#',
  'Ratatoskar News',
  'sosial indonesia',
  'Komunitas relawan bersama pemerintah daerah menggelar pelatihan literasi digital untuk mempermudah warga mengakses layanan administrasi dan kesehatan.',
  'https://images.unsplash.com/photo-1504711434969-e33886168f5c?w=800&q=80',
  '2026-12-26T08:00:00+07:00'
where not exists (
  select 1 from public.news where category = 'sosial indonesia'
);

-- 4. Lengkapi ringkasan untuk 5 berita awal yang deskripsinya masih kosong
update public.news
set description = 'Pemanfaatan kecerdasan buatan di berbagai sektor industri, pendidikan, dan layanan publik Indonesia terus berkembang pesat sepanjang tahun 2026.'
where title = 'Perkembangan Kecerdasan Buatan di Indonesia' and coalesce(description, '') = '';

update public.news
set description = 'Transaksi digital dan ekonomi kreatif mendorong pertumbuhan sektor usaha kecil serta menengah pada triwulan akhir tahun.'
where title = 'Pertumbuhan Ekonomi Digital Triwulan Akhir' and coalesce(description, '') = '';

update public.news
set description = 'Berbagai perguruan tinggi nasional memamerkan inovasi panel surya dan efisiensi energi terbarukan hasil riset mahasiswa.'
where title = 'Inovasi Riset Energi Terbarukan Kampus Nasional' and coalesce(description, '') = '';

update public.news
set description = 'Skuad tim nasional Indonesia menjalani pemusatan latihan intensif guna mematangkan strategi menghadapi turnamen tingkat Asia.'
where title = 'Timnas Indonesia Matangkan Persiapan Turnamen Asia' and coalesce(description, '') = '';

update public.news
set description = 'Pemerintah memperluas integrasi layanan publik digital untuk mempercepat birokrasi dan meningkatkan transparansi layanan masyarakat.'
where title = 'Kebijakan Transformasi Layanan Publik Digital' and coalesce(description, '') = '';

-- 5. Kolom views per artikel + RPC atomic increment_news_views(article_id)
alter table public.news
add column if not exists views bigint not null default 0;

create or replace function public.increment_news_views(article_id bigint)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  new_views bigint;
begin
  update public.news
  set views = coalesce(views, 0) + 1
  where id = article_id
  returning views into new_views;

  return new_views;
end;
$$;

grant execute on function public.increment_news_views(bigint) to anon, authenticated;
