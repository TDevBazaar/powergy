-- Migración idempotente para Supabase SQL Editor:
-- Marketplace multi-vendedor, afiliados por producto, renovación 24h,
-- enrutamiento WhatsApp configurable, notificaciones y moderación/sanciones.

CREATE TABLE IF NOT EXISTS "__EFMigrationsHistory" (
    "MigrationId" character varying(150) NOT NULL,
    "ProductVersion" character varying(32) NOT NULL,
    CONSTRAINT "PK___EFMigrationsHistory" PRIMARY KEY ("MigrationId")
);

START TRANSACTION;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261126140000_AddMarketplaceAffiliatesRenewalAndModeration') THEN

        -- 1. Extensiones a admin_users (perfil de vendedor, enrutamiento y sanciones)
        ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS allowed_store character varying(40);
        ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS handle character varying(60);
        ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS avatar_url character varying(1000);
        ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS bio character varying(400);
        ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS affiliate_order_routing character varying(20) NOT NULL DEFAULT 'owner';
        ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS warning_count integer NOT NULL DEFAULT 0;
        ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS suspended_until timestamp with time zone;
        ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS suspension_reason character varying(500);

        UPDATE admin_users
        SET handle = referral_code
        WHERE handle IS NULL AND referral_code IS NOT NULL;

        CREATE UNIQUE INDEX IF NOT EXISTS "IX_admin_users_handle"
            ON admin_users (handle) WHERE "handle" IS NOT NULL;
        CREATE INDEX IF NOT EXISTS "IX_admin_users_role_is_active_created_at"
            ON admin_users (role, is_active, created_at);

        -- 2. Extensiones a products (propiedad, renovación 24h, afiliados y moderación)
        ALTER TABLE products ADD COLUMN IF NOT EXISTS owner_admin_user_id uuid;
        ALTER TABLE products ADD COLUMN IF NOT EXISTS bumped_at timestamp with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP;
        ALTER TABLE products ADD COLUMN IF NOT EXISTS renew_count integer NOT NULL DEFAULT 0;
        ALTER TABLE products ADD COLUMN IF NOT EXISTS allow_affiliates boolean NOT NULL DEFAULT false;
        ALTER TABLE products ADD COLUMN IF NOT EXISTS affiliate_commission_type character varying(16);
        ALTER TABLE products ADD COLUMN IF NOT EXISTS affiliate_commission_value numeric(10,2);
        ALTER TABLE products ADD COLUMN IF NOT EXISTS moderated_at timestamp with time zone;
        ALTER TABLE products ADD COLUMN IF NOT EXISTS moderated_by_admin_user_id uuid;
        ALTER TABLE products ADD COLUMN IF NOT EXISTS moderation_reason character varying(500);

        UPDATE products SET bumped_at = created_at;

        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'FK_products_admin_users_owner_admin_user_id') THEN
            ALTER TABLE products
                ADD CONSTRAINT "FK_products_admin_users_owner_admin_user_id"
                FOREIGN KEY (owner_admin_user_id) REFERENCES admin_users (id) ON DELETE SET NULL;
        END IF;

        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'FK_products_admin_users_moderated_by_admin_user_id') THEN
            ALTER TABLE products
                ADD CONSTRAINT "FK_products_admin_users_moderated_by_admin_user_id"
                FOREIGN KEY (moderated_by_admin_user_id) REFERENCES admin_users (id) ON DELETE SET NULL;
        END IF;

        CREATE INDEX IF NOT EXISTS "IX_products_owner_admin_user_id"
            ON products (owner_admin_user_id);
        CREATE INDEX IF NOT EXISTS "IX_products_moderated_by_admin_user_id"
            ON products (moderated_by_admin_user_id);
        CREATE INDEX IF NOT EXISTS "IX_products_store_is_active_bumped_at_id"
            ON products (store, is_active, bumped_at DESC, id DESC);
        CREATE INDEX IF NOT EXISTS "IX_products_store_owner_admin_user_id_bumped_at"
            ON products (store, owner_admin_user_id, bumped_at DESC);
        CREATE INDEX IF NOT EXISTS "IX_products_store_created_at"
            ON products (store, created_at DESC);

        -- 3. Extensiones a customer_orders y customer_order_lines
        ALTER TABLE customer_orders ADD COLUMN IF NOT EXISTS owner_admin_user_id uuid;
        ALTER TABLE customer_orders ADD COLUMN IF NOT EXISTS affiliate_handle character varying(60);
        ALTER TABLE customer_orders ADD COLUMN IF NOT EXISTS whatsapp_routing character varying(20);
        ALTER TABLE customer_orders ADD COLUMN IF NOT EXISTS whatsapp_recipient_phone character varying(20);
        ALTER TABLE customer_orders ADD COLUMN IF NOT EXISTS whatsapp_recipient_name character varying(100);
        ALTER TABLE customer_orders ADD COLUMN IF NOT EXISTS total_affiliate_commission_usd numeric(12,2);

        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'FK_customer_orders_admin_users_owner_admin_user_id') THEN
            ALTER TABLE customer_orders
                ADD CONSTRAINT "FK_customer_orders_admin_users_owner_admin_user_id"
                FOREIGN KEY (owner_admin_user_id) REFERENCES admin_users (id) ON DELETE SET NULL;
        END IF;

        CREATE INDEX IF NOT EXISTS "IX_customer_orders_owner_admin_user_id"
            ON customer_orders (owner_admin_user_id);

        ALTER TABLE customer_order_lines ADD COLUMN IF NOT EXISTS owner_admin_user_id uuid;
        ALTER TABLE customer_order_lines ADD COLUMN IF NOT EXISTS affiliate_user_id uuid;
        ALTER TABLE customer_order_lines ADD COLUMN IF NOT EXISTS affiliate_commission_type character varying(16);
        ALTER TABLE customer_order_lines ADD COLUMN IF NOT EXISTS affiliate_commission_value numeric(10,2);
        ALTER TABLE customer_order_lines ADD COLUMN IF NOT EXISTS affiliate_commission_usd numeric(12,2);

        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'FK_customer_order_lines_admin_users_owner_admin_user_id') THEN
            ALTER TABLE customer_order_lines
                ADD CONSTRAINT "FK_customer_order_lines_admin_users_owner_admin_user_id"
                FOREIGN KEY (owner_admin_user_id) REFERENCES admin_users (id) ON DELETE SET NULL;
        END IF;

        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'FK_customer_order_lines_admin_users_affiliate_user_id') THEN
            ALTER TABLE customer_order_lines
                ADD CONSTRAINT "FK_customer_order_lines_admin_users_affiliate_user_id"
                FOREIGN KEY (affiliate_user_id) REFERENCES admin_users (id) ON DELETE SET NULL;
        END IF;

        CREATE INDEX IF NOT EXISTS "IX_customer_order_lines_owner_admin_user_id"
            ON customer_order_lines (owner_admin_user_id);
        CREATE INDEX IF NOT EXISTS "IX_customer_order_lines_affiliate_user_id"
            ON customer_order_lines (affiliate_user_id);

        -- 4. Tabla de afiliaciones por producto
        CREATE TABLE IF NOT EXISTS product_affiliations (
            id uuid NOT NULL,
            store character varying(40) NOT NULL,
            affiliate_user_id uuid NOT NULL,
            product_id character varying(100) NOT NULL,
            owner_user_id uuid,
            status character varying(20) NOT NULL DEFAULT 'active',
            created_at timestamp with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
            CONSTRAINT "PK_product_affiliations" PRIMARY KEY (id),
            CONSTRAINT "FK_product_affiliations_admin_users_affiliate_user_id"
                FOREIGN KEY (affiliate_user_id) REFERENCES admin_users (id) ON DELETE CASCADE,
            CONSTRAINT "FK_product_affiliations_products_product_id"
                FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE,
            CONSTRAINT "FK_product_affiliations_admin_users_owner_user_id"
                FOREIGN KEY (owner_user_id) REFERENCES admin_users (id) ON DELETE SET NULL
        );

        CREATE UNIQUE INDEX IF NOT EXISTS "IX_product_affiliations_affiliate_user_id_product_id"
            ON product_affiliations (affiliate_user_id, product_id);
        CREATE INDEX IF NOT EXISTS "IX_product_affiliations_store_affiliate_user_id_status_created_at"
            ON product_affiliations (store, affiliate_user_id, status, created_at);
        CREATE INDEX IF NOT EXISTS "IX_product_affiliations_product_id_status"
            ON product_affiliations (product_id, status);
        CREATE INDEX IF NOT EXISTS "IX_product_affiliations_owner_user_id"
            ON product_affiliations (owner_user_id);

        -- 5. Tabla de notificaciones (afiliados, vendedores y moderación superadmin)
        CREATE TABLE IF NOT EXISTS user_notifications (
            id uuid NOT NULL,
            recipient_admin_user_id uuid NOT NULL,
            store character varying(40) NOT NULL,
            type character varying(50) NOT NULL,
            title character varying(180) NOT NULL,
            message character varying(1000) NOT NULL,
            entity_type character varying(40),
            entity_id character varying(100),
            metadata_json jsonb,
            is_read boolean NOT NULL DEFAULT false,
            read_at timestamp with time zone,
            created_at timestamp with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
            CONSTRAINT "PK_user_notifications" PRIMARY KEY (id),
            CONSTRAINT "FK_user_notifications_admin_users_recipient_admin_user_id"
                FOREIGN KEY (recipient_admin_user_id) REFERENCES admin_users (id) ON DELETE CASCADE
        );

        CREATE INDEX IF NOT EXISTS "IX_user_notifications_recipient_admin_user_id_is_read_created_at"
            ON user_notifications (recipient_admin_user_id, is_read, created_at);
        CREATE INDEX IF NOT EXISTS "IX_user_notifications_recipient_admin_user_id_created_at"
            ON user_notifications (recipient_admin_user_id, created_at);

        INSERT INTO "__EFMigrationsHistory" ("MigrationId", "ProductVersion")
        VALUES ('20261126140000_AddMarketplaceAffiliatesRenewalAndModeration', '10.0.0');
    END IF;
END $EF$;

COMMIT;
