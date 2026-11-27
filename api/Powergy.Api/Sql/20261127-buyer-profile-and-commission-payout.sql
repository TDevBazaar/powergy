-- Migración idempotente para Supabase SQL Editor:
-- 1) Datos de cuenta del comprador en cada solicitud (buyer_admin_user_id, buyer_display_name, buyer_whatsapp_phone)
-- 2) Seguimiento y liquidación de comisiones de afiliados (pending / paid / confirmed / disputed)

START TRANSACTION;

DO $EF$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM "__EFMigrationsHistory"
        WHERE "MigrationId" = '20261127150000_AddBuyerContactAndCommissionPayout'
    ) THEN
        ALTER TABLE customer_orders ADD COLUMN IF NOT EXISTS buyer_admin_user_id uuid;
        ALTER TABLE customer_orders ADD COLUMN IF NOT EXISTS buyer_display_name character varying(100);
        ALTER TABLE customer_orders ADD COLUMN IF NOT EXISTS buyer_whatsapp_phone character varying(20);
        ALTER TABLE customer_orders ADD COLUMN IF NOT EXISTS commission_status character varying(20);
        ALTER TABLE customer_orders ADD COLUMN IF NOT EXISTS commission_paid_at timestamp with time zone;
        ALTER TABLE customer_orders ADD COLUMN IF NOT EXISTS commission_paid_by_admin_user_id uuid;
        ALTER TABLE customer_orders ADD COLUMN IF NOT EXISTS commission_payment_note character varying(500);
        ALTER TABLE customer_orders ADD COLUMN IF NOT EXISTS commission_confirmed_at timestamp with time zone;
        ALTER TABLE customer_orders ADD COLUMN IF NOT EXISTS commission_dispute_note character varying(500);

        IF NOT EXISTS (
            SELECT 1 FROM pg_constraint WHERE conname = 'FK_customer_orders_admin_users_buyer_admin_user_id'
        ) THEN
            ALTER TABLE customer_orders
                ADD CONSTRAINT "FK_customer_orders_admin_users_buyer_admin_user_id"
                FOREIGN KEY (buyer_admin_user_id) REFERENCES admin_users (id) ON DELETE SET NULL;
        END IF;

        IF NOT EXISTS (
            SELECT 1 FROM pg_constraint WHERE conname = 'FK_customer_orders_admin_users_commission_paid_by_admin_user_id'
        ) THEN
            ALTER TABLE customer_orders
                ADD CONSTRAINT "FK_customer_orders_admin_users_commission_paid_by_admin_user_id"
                FOREIGN KEY (commission_paid_by_admin_user_id) REFERENCES admin_users (id) ON DELETE SET NULL;
        END IF;

        CREATE INDEX IF NOT EXISTS "IX_customer_orders_buyer_admin_user_id"
            ON customer_orders (buyer_admin_user_id);
        CREATE INDEX IF NOT EXISTS "IX_customer_orders_store_commission_status"
            ON customer_orders (store, commission_status);
        CREATE INDEX IF NOT EXISTS "IX_customer_orders_commission_paid_by_admin_user_id"
            ON customer_orders (commission_paid_by_admin_user_id);

        -- Marcar como pendientes las ventas cerradas anteriores que ya tengan comisión de afiliado > 0
        UPDATE customer_orders
        SET commission_status = 'pending'
        WHERE status = 'closed'
          AND total_affiliate_commission_usd IS NOT NULL
          AND total_affiliate_commission_usd > 0
          AND commission_status IS NULL;

        INSERT INTO "__EFMigrationsHistory" ("MigrationId", "ProductVersion")
        VALUES ('20261127150000_AddBuyerContactAndCommissionPayout', '10.0.0');
    END IF;
END $EF$;

COMMIT;
