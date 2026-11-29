-- Valoraciones de cuentas y reputación/fidelidad para Deve Tienda y NOVA MODA.
-- Script idempotente: se puede ejecutar de forma segura en Supabase SQL Editor.

create table if not exists public.seller_reviews (
    id uuid primary key,
    seller_admin_user_id uuid not null references public.admin_users(id) on delete cascade,
    reviewer_admin_user_id uuid not null references public.admin_users(id) on delete cascade,
    store varchar(40) not null default 'deve',
    order_id uuid null references public.customer_orders(id) on delete set null,
    is_verified_purchase boolean not null default false,
    rating integer not null check (rating >= 1 and rating <= 5),
    comment varchar(500) null,
    created_at timestamp with time zone not null default current_timestamp,
    updated_at timestamp with time zone not null default current_timestamp,
    constraint chk_seller_reviews_not_self check (seller_admin_user_id <> reviewer_admin_user_id)
);

-- Un usuario solo mantiene una valoración activa por cuenta (puede actualizarla sin duplicar)
create unique index if not exists ix_seller_reviews_seller_reviewer
    on public.seller_reviews (seller_admin_user_id, reviewer_admin_user_id);

create index if not exists ix_seller_reviews_seller_updated
    on public.seller_reviews (seller_admin_user_id, updated_at desc);

create index if not exists ix_seller_reviews_reviewer
    on public.seller_reviews (reviewer_admin_user_id);

-- Bloqueo RLS: el acceso se gestiona exclusivamente desde Powergy.Api (PostgreSQL)
alter table public.seller_reviews enable row level security;
revoke all on table public.seller_reviews from anon, authenticated;
