-- Políticas RLS de Storage para el marketplace multi-vendedor de Deve Tienda.
-- Mantiene acceso completo de los superadmin (role = 'admin') sobre todo el bucket
-- y restringe a los vendedores (role = 'seller', allowed_store = 'deve') únicamente
-- a su propia carpeta `deve/{auth.uid()}/...` siempre que no estén suspendidos.

create or replace function public.is_powergy_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select exists (
        select 1
        from public.admin_users as admin
        where admin.supabase_user_id = (select auth.uid())
          and admin.is_active = true
          and admin.role = 'admin'
    );
$$;

revoke all on function public.is_powergy_admin() from public;
grant execute on function public.is_powergy_admin() to authenticated;

create or replace function public.is_deve_seller()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select exists (
        select 1
        from public.admin_users as admin
        where admin.supabase_user_id = (select auth.uid())
          and admin.is_active = true
          and admin.role = 'seller'
          and admin.allowed_store = 'deve'
          and (admin.suspended_until is null or admin.suspended_until <= now())
    );
$$;

revoke all on function public.is_deve_seller() from public;
grant execute on function public.is_deve_seller() to authenticated;

drop policy if exists "Deve sellers can upload own product images" on storage.objects;
create policy "Deve sellers can upload own product images"
on storage.objects for insert
to authenticated
with check (
    bucket_id = 'powergy-product-images'
    and public.is_deve_seller()
    and name like ('deve/' || (select auth.uid())::text || '/%')
);

drop policy if exists "Deve sellers can update own product images" on storage.objects;
create policy "Deve sellers can update own product images"
on storage.objects for update
to authenticated
using (
    bucket_id = 'powergy-product-images'
    and public.is_deve_seller()
    and name like ('deve/' || (select auth.uid())::text || '/%')
)
with check (
    bucket_id = 'powergy-product-images'
    and public.is_deve_seller()
    and name like ('deve/' || (select auth.uid())::text || '/%')
);

drop policy if exists "Deve sellers can delete own product images" on storage.objects;
create policy "Deve sellers can delete own product images"
on storage.objects for delete
to authenticated
using (
    bucket_id = 'powergy-product-images'
    and public.is_deve_seller()
    and name like ('deve/' || (select auth.uid())::text || '/%')
);
