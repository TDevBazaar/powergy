-- Bloquea el acceso directo desde el navegador (PostgREST: roles anon y authenticated)
-- en TODAS las tablas del esquema public mediante RLS sin políticas permisivas + REVOKE.
--
-- Por qué es seguro para powergy, nova-moda y deve:
--   1. Ningún frontend consulta tablas directamente con supabase.from(...);
--      solo usan Supabase Auth y Supabase Storage.
--   2. Powergy.Api se conecta directo a PostgreSQL (rol postgres, que omite RLS).
--   3. Las políticas de Storage usan is_powergy_admin() e is_deve_seller() con
--      SECURITY DEFINER, por lo que siguen leyendo admin_users sin problemas.

DO $$
DECLARE
    tbl text;
    tables text[] := ARRAY[
        'admin_users',
        'categories',
        'products',
        'customer_orders',
        'customer_order_lines',
        'customer_order_status_history',
        'admin_audit_log',
        'product_affiliations',
        'user_notifications',
        '__EFMigrationsHistory'
    ];
BEGIN
    FOREACH tbl IN ARRAY tables LOOP
        IF to_regclass(format('public.%I', tbl)) IS NOT NULL THEN
            EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
            EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon, authenticated', tbl);
        END IF;
    END LOOP;
END $$;
