-- Políticas RLS de Storage actualizadas para soportar vendedores marketplace
-- en Deve Tienda (`deve`) y NOVA MODA (`nova-moda`).
-- Mantiene acceso completo de superadmin (role = 'admin') y restringe a cada
-- vendedor (role = 'seller') exclusivamente a sus propias carpetas:
--   `deve/{auth.uid()}/...` y `nova-moda/{auth.uid()}/...`
-- siempre que su cuenta esté activa y no suspendida.

create or replace function public.is_marketplace_seller()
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
          and (
              admin.allowed_store is null
              or admin.allowed_store in ('deve', 'nova-moda')
          )
          and (admin.suspended_until is null or admin.suspended_until <= now())
    );
$$;

revoke all on function public.is_marketplace_seller() from public;
grant execute on function public.is_marketplace_seller() to authenticated;

drop policy if exists "Deve sellers can upload own product images" on storage.objects;
create policy "Deve sellers can upload own product images"
on storage.objects for insert
to authenticated
with check (
    bucket_id = 'powergy-product-images'
    and public.is_marketplace_seller()
    and (
        name like ('deve/' || (select auth.uid())::text || '/%')
        or name like ('nova-moda/' || (select auth.uid())::text || '/%')
    )
);

drop policy if exists "Deve sellers can update own product images" on storage.objects;
create policy "Deve sellers can update own product images"
on storage.objects for update
to authenticated
using (
    bucket_id = 'powergy-product-images'
    and public.is_marketplace_seller()
    and (
        name like ('deve/' || (select auth.uid())::text || '/%')
        or name like ('nova-moda/' || (select auth.uid())::text || '/%')
    )
)
with check (
    bucket_id = 'powergy-product-images'
    and public.is_marketplace_seller()
    and (
        name like ('deve/' || (select auth.uid())::text || '/%')
        or name like ('nova-moda/' || (select auth.uid())::text || '/%')
    )
);

drop policy if exists "Deve sellers can delete own product images" on storage.objects;
create policy "Deve sellers can delete own product images"
on storage.objects for delete
to authenticated
using (
    bucket_id = 'powergy-product-images'
    and public.is_marketplace_seller()
    and (
        name like ('deve/' || (select auth.uid())::text || '/%')
        or name like ('nova-moda/' || (select auth.uid())::text || '/%')
    )
);
