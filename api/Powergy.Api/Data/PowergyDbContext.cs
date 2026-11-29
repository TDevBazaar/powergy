using Microsoft.EntityFrameworkCore;
using Powergy.Api.Models;

namespace Powergy.Api.Data;

public sealed class PowergyDbContext(DbContextOptions<PowergyDbContext> options)
    : DbContext(options)
{
    public DbSet<Category> Categories => Set<Category>();
    public DbSet<Product> Products => Set<Product>();
    public DbSet<AdminUser> AdminUsers => Set<AdminUser>();
    public DbSet<CustomerOrder> CustomerOrders => Set<CustomerOrder>();
    public DbSet<CustomerOrderLine> CustomerOrderLines => Set<CustomerOrderLine>();
    public DbSet<CustomerOrderStatusHistory> CustomerOrderStatusHistory =>
        Set<CustomerOrderStatusHistory>();
    public DbSet<AdminAuditLog> AdminAuditLogs => Set<AdminAuditLog>();
    public DbSet<ProductAffiliation> ProductAffiliations => Set<ProductAffiliation>();
    public DbSet<UserNotification> UserNotifications => Set<UserNotification>();
    public DbSet<SellerReview> SellerReviews => Set<SellerReview>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<Category>(entity =>
        {
            entity.ToTable("categories");
            entity.HasKey(category => category.Id);
            entity.Property(category => category.Id).HasColumnName("id");
            entity.Property(category => category.Name)
                .HasColumnName("name").HasMaxLength(100).IsRequired();
            entity.Property(category => category.Slug)
                .HasColumnName("slug").HasMaxLength(120).IsRequired();
            entity.Property(category => category.Store)
                .HasColumnName("store").HasMaxLength(40).IsRequired();
            entity.Property(category => category.SortOrder).HasColumnName("sort_order");
            entity.Property(category => category.IsActive).HasColumnName("is_active");
            entity.HasIndex(category => new { category.Store, category.Slug }).IsUnique();
            entity.Property(category => category.CreatedAt)
                .HasColumnName("created_at").HasDefaultValueSql("CURRENT_TIMESTAMP");
            entity.Property(category => category.UpdatedAt)
                .HasColumnName("updated_at").HasDefaultValueSql("CURRENT_TIMESTAMP");
            entity.HasData(
                new Category
                {
                    Id = Guid.Parse("8db8a34e-0709-4f7a-b2a4-a226fc359570"),
                    Name = "Estaciones de energía",
                    Slug = "estaciones-de-energia",
                    SortOrder = 1,
                    CreatedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc),
                    UpdatedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc)
                },
                new Category
                {
                    Id = Guid.Parse("aa60039f-e0e0-4561-9b72-111fa7638575"),
                    Name = "Plantas eléctricas",
                    Slug = "plantas-electricas",
                    SortOrder = 2,
                    CreatedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc),
                    UpdatedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc)
                },
                new Category
                {
                    Id = Guid.Parse("f74535c2-37c1-401c-b67b-665818f36a2d"),
                    Name = "Paneles solares",
                    Slug = "paneles-solares",
                    SortOrder = 3,
                    CreatedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc),
                    UpdatedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc)
                });
        });

        modelBuilder.Entity<Product>(entity =>
        {
            entity.ToTable("products");
            entity.HasKey(product => product.Id);
            entity.Property(product => product.Id).HasColumnName("id").HasMaxLength(100);
            entity.Property(product => product.Slug)
                .HasColumnName("slug").HasMaxLength(180).IsRequired();
            entity.Property(product => product.Store)
                .HasColumnName("store").HasMaxLength(40).IsRequired();
            entity.HasIndex(product => new { product.Store, product.Slug }).IsUnique();
            entity.Property(product => product.CategoryId).HasColumnName("category_id");
            entity.Property(product => product.OwnerAdminUserId).HasColumnName("owner_admin_user_id");
            entity.Property(product => product.Subcategory)
                .HasColumnName("subcategory").HasMaxLength(120).IsRequired();
            entity.Property(product => product.Brand)
                .HasColumnName("brand").HasMaxLength(120).IsRequired();
            entity.Property(product => product.Model)
                .HasColumnName("model").HasMaxLength(180).IsRequired();
            entity.Property(product => product.Name)
                .HasColumnName("name").HasMaxLength(240).IsRequired();
            entity.Property(product => product.PriceUsd)
                .HasColumnName("price_usd").HasPrecision(12, 2);
            entity.Property(product => product.Specifications)
                .HasColumnName("specifications").IsRequired();
            entity.Property(product => product.PrimaryImage)
                .HasColumnName("primary_image").HasMaxLength(1000).IsRequired();
            entity.Property(product => product.OnSale).HasColumnName("on_sale");
            entity.Property(product => product.DiscountPercent).HasColumnName("discount_percent");
            entity.Property(product => product.Warranty).HasColumnName("warranty");
            entity.Property(product => product.Transport).HasColumnName("transport");
            entity.Property(product => product.Invoice).HasColumnName("invoice");
            entity.Property(product => product.TopRank).HasColumnName("top_rank");
            entity.Property(product => product.IsActive).HasColumnName("is_active");
            entity.Property(product => product.BumpedAt)
                .HasColumnName("bumped_at").HasDefaultValueSql("CURRENT_TIMESTAMP");
            entity.Property(product => product.RenewCount)
                .HasColumnName("renew_count").HasDefaultValue(0);
            entity.Property(product => product.AllowAffiliates)
                .HasColumnName("allow_affiliates").HasDefaultValue(false);
            entity.Property(product => product.AffiliateCommissionType)
                .HasColumnName("affiliate_commission_type").HasMaxLength(16);
            entity.Property(product => product.AffiliateCommissionValue)
                .HasColumnName("affiliate_commission_value").HasPrecision(10, 2);
            entity.Property(product => product.ModeratedAt).HasColumnName("moderated_at");
            entity.Property(product => product.ModeratedByAdminUserId)
                .HasColumnName("moderated_by_admin_user_id");
            entity.Property(product => product.ModerationReason)
                .HasColumnName("moderation_reason").HasMaxLength(500);
            entity.Property(product => product.CreatedAt)
                .HasColumnName("created_at").HasDefaultValueSql("CURRENT_TIMESTAMP");
            entity.Property(product => product.UpdatedAt)
                .HasColumnName("updated_at").HasDefaultValueSql("CURRENT_TIMESTAMP");
            entity.HasOne(product => product.Category)
                .WithMany(category => category.Products)
                .HasForeignKey(product => product.CategoryId)
                .OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(product => product.OwnerAdminUser)
                .WithMany(admin => admin.OwnedProducts)
                .HasForeignKey(product => product.OwnerAdminUserId)
                .OnDelete(DeleteBehavior.SetNull);
            entity.HasOne(product => product.ModeratedByAdminUser)
                .WithMany()
                .HasForeignKey(product => product.ModeratedByAdminUserId)
                .OnDelete(DeleteBehavior.SetNull);
            entity.HasIndex(product => new { product.Store, product.CategoryId, product.IsActive });
            entity.HasIndex(product => new { product.Store, product.IsActive, product.TopRank, product.Name, product.Id });
            entity.HasIndex(product => new { product.Store, product.TopRank, product.Name, product.Id });
            entity.HasIndex(product => new { product.Store, product.IsActive, product.BumpedAt, product.Id })
                .IsDescending(false, false, true, true);
            entity.HasIndex(product => new { product.Store, product.OwnerAdminUserId, product.BumpedAt })
                .IsDescending(false, false, true);
            entity.HasIndex(product => new { product.Store, product.CreatedAt })
                .IsDescending(false, true);
            entity.HasIndex(product => product.OnSale);
        });

        modelBuilder.Entity<AdminUser>(entity =>
        {
            entity.ToTable("admin_users");
            entity.HasKey(admin => admin.Id);
            entity.Property(admin => admin.Id).HasColumnName("id");
            entity.Property(admin => admin.SupabaseUserId).HasColumnName("supabase_user_id");
            entity.Property(admin => admin.Email).HasColumnName("email").HasMaxLength(320);
            entity.Property(admin => admin.DisplayName).HasColumnName("display_name").HasMaxLength(100);
            entity.Property(admin => admin.ReferralCode).HasColumnName("referral_code").HasMaxLength(40);
            entity.Property(admin => admin.WhatsAppPhone).HasColumnName("whatsapp_phone").HasMaxLength(20);
            entity.Property(admin => admin.Role)
                .HasColumnName("role").HasMaxLength(40).IsRequired();
            entity.Property(admin => admin.AllowedStore)
                .HasColumnName("allowed_store").HasMaxLength(40);
            entity.Property(admin => admin.Handle)
                .HasColumnName("handle").HasMaxLength(60);
            entity.Property(admin => admin.AvatarUrl)
                .HasColumnName("avatar_url").HasMaxLength(1000);
            entity.Property(admin => admin.Bio)
                .HasColumnName("bio").HasMaxLength(400);
            entity.Property(admin => admin.AffiliateOrderRouting)
                .HasColumnName("affiliate_order_routing").HasMaxLength(20)
                .HasDefaultValue(AffiliateOrderRoutings.Owner).IsRequired();
            entity.Property(admin => admin.WarningCount)
                .HasColumnName("warning_count").HasDefaultValue(0);
            entity.Property(admin => admin.SuspendedUntil).HasColumnName("suspended_until");
            entity.Property(admin => admin.SuspensionReason)
                .HasColumnName("suspension_reason").HasMaxLength(500);
            entity.Property(admin => admin.IsActive).HasColumnName("is_active");
            entity.HasIndex(admin => admin.SupabaseUserId).IsUnique();
            entity.HasIndex(admin => admin.ReferralCode)
                .IsUnique()
                .HasFilter("\"referral_code\" IS NOT NULL");
            entity.HasIndex(admin => admin.Handle)
                .IsUnique()
                .HasFilter("\"handle\" IS NOT NULL");
            entity.HasIndex(admin => new { admin.Role, admin.IsActive, admin.CreatedAt });
            entity.Property(admin => admin.CreatedAt)
                .HasColumnName("created_at").HasDefaultValueSql("CURRENT_TIMESTAMP");
        });

        modelBuilder.Entity<ProductAffiliation>(entity =>
        {
            entity.ToTable("product_affiliations");
            entity.HasKey(item => item.Id);
            entity.Property(item => item.Id).HasColumnName("id");
            entity.Property(item => item.Store)
                .HasColumnName("store").HasMaxLength(40).IsRequired();
            entity.Property(item => item.AffiliateUserId).HasColumnName("affiliate_user_id");
            entity.Property(item => item.ProductId)
                .HasColumnName("product_id").HasMaxLength(100).IsRequired();
            entity.Property(item => item.OwnerUserId).HasColumnName("owner_user_id");
            entity.Property(item => item.Status)
                .HasColumnName("status").HasMaxLength(20)
                .HasDefaultValue(AffiliationStatuses.Active).IsRequired();
            entity.Property(item => item.CreatedAt)
                .HasColumnName("created_at").HasDefaultValueSql("CURRENT_TIMESTAMP");
            entity.HasIndex(item => new { item.AffiliateUserId, item.ProductId }).IsUnique();
            entity.HasIndex(item => new { item.Store, item.AffiliateUserId, item.Status, item.CreatedAt });
            entity.HasIndex(item => new { item.ProductId, item.Status });
            entity.HasIndex(item => item.OwnerUserId);
            entity.HasOne(item => item.AffiliateUser)
                .WithMany(admin => admin.Affiliations)
                .HasForeignKey(item => item.AffiliateUserId)
                .OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(item => item.Product)
                .WithMany(product => product.Affiliations)
                .HasForeignKey(item => item.ProductId)
                .OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(item => item.OwnerUser)
                .WithMany()
                .HasForeignKey(item => item.OwnerUserId)
                .OnDelete(DeleteBehavior.SetNull);
        });

        modelBuilder.Entity<UserNotification>(entity =>
        {
            entity.ToTable("user_notifications");
            entity.HasKey(item => item.Id);
            entity.Property(item => item.Id).HasColumnName("id");
            entity.Property(item => item.RecipientAdminUserId).HasColumnName("recipient_admin_user_id");
            entity.Property(item => item.Store)
                .HasColumnName("store").HasMaxLength(40).IsRequired();
            entity.Property(item => item.Type)
                .HasColumnName("type").HasMaxLength(50).IsRequired();
            entity.Property(item => item.Title)
                .HasColumnName("title").HasMaxLength(180).IsRequired();
            entity.Property(item => item.Message)
                .HasColumnName("message").HasMaxLength(1000).IsRequired();
            entity.Property(item => item.EntityType)
                .HasColumnName("entity_type").HasMaxLength(40);
            entity.Property(item => item.EntityId)
                .HasColumnName("entity_id").HasMaxLength(100);
            entity.Property(item => item.MetadataJson)
                .HasColumnName("metadata_json").HasColumnType("jsonb");
            entity.Property(item => item.IsRead)
                .HasColumnName("is_read").HasDefaultValue(false);
            entity.Property(item => item.ReadAt).HasColumnName("read_at");
            entity.Property(item => item.CreatedAt)
                .HasColumnName("created_at").HasDefaultValueSql("CURRENT_TIMESTAMP");
            entity.HasIndex(item => new { item.RecipientAdminUserId, item.IsRead, item.CreatedAt });
            entity.HasIndex(item => new { item.RecipientAdminUserId, item.CreatedAt });
            entity.HasOne(item => item.RecipientAdminUser)
                .WithMany(admin => admin.Notifications)
                .HasForeignKey(item => item.RecipientAdminUserId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<CustomerOrder>(entity =>
        {
            entity.ToTable("customer_orders");
            entity.HasKey(order => order.Id);
            entity.Property(order => order.Id).HasColumnName("id");
            entity.Property(order => order.IdempotencyKey).HasColumnName("idempotency_key");
            entity.HasIndex(order => order.IdempotencyKey).IsUnique();
            entity.Property(order => order.Store).HasColumnName("store")
                .HasMaxLength(40).IsRequired();
            entity.Property(order => order.Status).HasColumnName("status")
                .HasMaxLength(20).IsRequired();
            entity.Property(order => order.EstimatedTotalUsd)
                .HasColumnName("estimated_total_usd").HasPrecision(12, 2);
            entity.Property(order => order.OriginalEstimatedTotalUsd)
                .HasColumnName("original_estimated_total_usd").HasPrecision(12, 2);
            entity.Property(order => order.CreatedAt)
                .HasColumnName("created_at").HasDefaultValueSql("CURRENT_TIMESTAMP");
            entity.Property(order => order.ClosedAt).HasColumnName("closed_at");
            entity.Property(order => order.ClosedByAdminUserId)
                .HasColumnName("closed_by_admin_user_id");
            entity.Property(order => order.ReferralCode)
                .HasColumnName("referral_code").HasMaxLength(40);
            entity.Property(order => order.ReferredByAdminUserId)
                .HasColumnName("referred_by_admin_user_id");
            entity.Property(order => order.OwnerAdminUserId)
                .HasColumnName("owner_admin_user_id");
            entity.Property(order => order.BuyerAdminUserId)
                .HasColumnName("buyer_admin_user_id");
            entity.Property(order => order.BuyerDisplayName)
                .HasColumnName("buyer_display_name").HasMaxLength(100);
            entity.Property(order => order.BuyerWhatsAppPhone)
                .HasColumnName("buyer_whatsapp_phone").HasMaxLength(20);
            entity.Property(order => order.AffiliateHandle)
                .HasColumnName("affiliate_handle").HasMaxLength(60);
            entity.Property(order => order.WhatsAppRouting)
                .HasColumnName("whatsapp_routing").HasMaxLength(20);
            entity.Property(order => order.WhatsAppRecipientPhone)
                .HasColumnName("whatsapp_recipient_phone").HasMaxLength(20);
            entity.Property(order => order.WhatsAppRecipientName)
                .HasColumnName("whatsapp_recipient_name").HasMaxLength(100);
            entity.Property(order => order.TotalAffiliateCommissionUsd)
                .HasColumnName("total_affiliate_commission_usd").HasPrecision(12, 2);
            entity.Property(order => order.CommissionStatus)
                .HasColumnName("commission_status").HasMaxLength(20);
            entity.Property(order => order.CommissionPaidAt)
                .HasColumnName("commission_paid_at");
            entity.Property(order => order.CommissionPaidByAdminUserId)
                .HasColumnName("commission_paid_by_admin_user_id");
            entity.Property(order => order.CommissionPaymentNote)
                .HasColumnName("commission_payment_note").HasMaxLength(500);
            entity.Property(order => order.CommissionConfirmedAt)
                .HasColumnName("commission_confirmed_at");
            entity.Property(order => order.CommissionDisputeNote)
                .HasColumnName("commission_dispute_note").HasMaxLength(500);
            entity.Property(order => order.CancellationReason)
                .HasColumnName("cancellation_reason").HasMaxLength(40);
            entity.Property(order => order.CancellationNote)
                .HasColumnName("cancellation_note").HasMaxLength(500);
            entity.HasIndex(order => new { order.Store, order.Status, order.CreatedAt, order.Id });
            entity.HasIndex(order => new { order.Store, order.CreatedAt, order.Id });
            entity.HasIndex(order => new { order.Store, order.ClosedAt });
            entity.HasIndex(order => order.ReferredByAdminUserId);
            entity.HasIndex(order => order.OwnerAdminUserId);
            entity.HasIndex(order => order.BuyerAdminUserId);
            entity.HasIndex(order => new { order.Store, order.CommissionStatus });
            entity.HasOne(order => order.ClosedByAdminUser)
                .WithMany(admin => admin.ClosedOrders)
                .HasForeignKey(order => order.ClosedByAdminUserId)
                .OnDelete(DeleteBehavior.SetNull);
            entity.HasOne(order => order.ReferredByAdminUser)
                .WithMany(admin => admin.ReferredOrders)
                .HasForeignKey(order => order.ReferredByAdminUserId)
                .OnDelete(DeleteBehavior.SetNull);
            entity.HasOne(order => order.OwnerAdminUser)
                .WithMany(admin => admin.OwnedOrders)
                .HasForeignKey(order => order.OwnerAdminUserId)
                .OnDelete(DeleteBehavior.SetNull);
            entity.HasOne(order => order.BuyerAdminUser)
                .WithMany(admin => admin.PurchasedOrders)
                .HasForeignKey(order => order.BuyerAdminUserId)
                .OnDelete(DeleteBehavior.SetNull);
            entity.HasOne(order => order.CommissionPaidByAdminUser)
                .WithMany()
                .HasForeignKey(order => order.CommissionPaidByAdminUserId)
                .OnDelete(DeleteBehavior.SetNull);
        });

        modelBuilder.Entity<CustomerOrderLine>(entity =>
        {
            entity.ToTable("customer_order_lines");
            entity.HasKey(line => line.Id);
            entity.Property(line => line.Id).HasColumnName("id");
            entity.Property(line => line.OrderId).HasColumnName("order_id");
            entity.Property(line => line.ProductId).HasColumnName("product_id")
                .HasMaxLength(100).IsRequired();
            entity.Property(line => line.ProductName).HasColumnName("product_name")
                .HasMaxLength(240).IsRequired();
            entity.Property(line => line.ProductSlug).HasColumnName("product_slug")
                .HasMaxLength(180).IsRequired();
            entity.Property(line => line.CategoryName).HasColumnName("category_name")
                .HasMaxLength(100).IsRequired();
            entity.Property(line => line.Quantity).HasColumnName("quantity");
            entity.Property(line => line.OriginalQuantity).HasColumnName("original_quantity");
            entity.Property(line => line.UnitPriceUsd).HasColumnName("unit_price_usd")
                .HasPrecision(12, 2);
            entity.Property(line => line.OwnerAdminUserId).HasColumnName("owner_admin_user_id");
            entity.Property(line => line.AffiliateUserId).HasColumnName("affiliate_user_id");
            entity.Property(line => line.AffiliateCommissionType)
                .HasColumnName("affiliate_commission_type").HasMaxLength(16);
            entity.Property(line => line.AffiliateCommissionValue)
                .HasColumnName("affiliate_commission_value").HasPrecision(10, 2);
            entity.Property(line => line.AffiliateCommissionUsd)
                .HasColumnName("affiliate_commission_usd").HasPrecision(12, 2);
            entity.Property(line => line.RemovedAt).HasColumnName("removed_at");
            entity.Property(line => line.RemovedByAdminUserId)
                .HasColumnName("removed_by_admin_user_id");
            entity.HasIndex(line => line.OrderId);
            entity.HasIndex(line => new { line.OrderId, line.RemovedAt });
            entity.HasIndex(line => line.OwnerAdminUserId);
            entity.HasIndex(line => line.AffiliateUserId);
            entity.HasOne(line => line.Order)
                .WithMany(order => order.Lines)
                .HasForeignKey(line => line.OrderId)
                .OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(line => line.RemovedByAdminUser)
                .WithMany(admin => admin.RemovedOrderLines)
                .HasForeignKey(line => line.RemovedByAdminUserId)
                .OnDelete(DeleteBehavior.SetNull);
            entity.HasOne(line => line.OwnerAdminUser)
                .WithMany()
                .HasForeignKey(line => line.OwnerAdminUserId)
                .OnDelete(DeleteBehavior.SetNull);
            entity.HasOne(line => line.AffiliateUser)
                .WithMany()
                .HasForeignKey(line => line.AffiliateUserId)
                .OnDelete(DeleteBehavior.SetNull);
        });

        modelBuilder.Entity<AdminAuditLog>(entity =>
        {
            entity.ToTable("admin_audit_log");
            entity.HasKey(log => log.Id);
            entity.Property(log => log.Id).HasColumnName("id");
            entity.Property(log => log.AdminUserId).HasColumnName("admin_user_id");
            entity.Property(log => log.EntityType).HasColumnName("entity_type")
                .HasMaxLength(40).IsRequired();
            entity.Property(log => log.EntityId).HasColumnName("entity_id")
                .HasMaxLength(100).IsRequired();
            entity.Property(log => log.Action).HasColumnName("action")
                .HasMaxLength(20).IsRequired();
            entity.Property(log => log.Changes).HasColumnName("changes")
                .HasColumnType("jsonb").IsRequired();
            entity.Property(log => log.CreatedAt)
                .HasColumnName("created_at").HasDefaultValueSql("CURRENT_TIMESTAMP");
            entity.HasIndex(log => new { log.EntityType, log.EntityId, log.CreatedAt });
            entity.HasIndex(log => log.CreatedAt);
            entity.HasOne(log => log.AdminUser)
                .WithMany(admin => admin.AuditLogs)
                .HasForeignKey(log => log.AdminUserId)
                .OnDelete(DeleteBehavior.SetNull);
        });

        modelBuilder.Entity<CustomerOrderStatusHistory>(entity =>
        {
            entity.ToTable("customer_order_status_history");
            entity.HasKey(history => history.Id);
            entity.Property(history => history.Id).HasColumnName("id");
            entity.Property(history => history.OrderId).HasColumnName("order_id");
            entity.Property(history => history.PreviousStatus).HasColumnName("previous_status")
                .HasMaxLength(20);
            entity.Property(history => history.Status).HasColumnName("status")
                .HasMaxLength(20).IsRequired();
            entity.Property(history => history.ChangedByAdminUserId)
                .HasColumnName("changed_by_admin_user_id");
            entity.Property(history => history.ChangedAt)
                .HasColumnName("changed_at").HasDefaultValueSql("CURRENT_TIMESTAMP");
            entity.HasIndex(history => new { history.OrderId, history.ChangedAt });
            entity.HasOne(history => history.Order)
                .WithMany(order => order.StatusHistory)
                .HasForeignKey(history => history.OrderId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<SellerReview>(entity =>
        {
            entity.ToTable("seller_reviews");
            entity.HasKey(review => review.Id);
            entity.Property(review => review.Id).HasColumnName("id");
            entity.Property(review => review.SellerAdminUserId).HasColumnName("seller_admin_user_id");
            entity.Property(review => review.ReviewerAdminUserId).HasColumnName("reviewer_admin_user_id");
            entity.Property(review => review.Store)
                .HasColumnName("store").HasMaxLength(40).IsRequired();
            entity.Property(review => review.OrderId).HasColumnName("order_id");
            entity.Property(review => review.IsVerifiedPurchase)
                .HasColumnName("is_verified_purchase").HasDefaultValue(false);
            entity.Property(review => review.Rating).HasColumnName("rating");
            entity.Property(review => review.Comment).HasColumnName("comment").HasMaxLength(500);
            entity.Property(review => review.CreatedAt)
                .HasColumnName("created_at").HasDefaultValueSql("CURRENT_TIMESTAMP");
            entity.Property(review => review.UpdatedAt)
                .HasColumnName("updated_at").HasDefaultValueSql("CURRENT_TIMESTAMP");
            entity.HasIndex(review => new { review.SellerAdminUserId, review.ReviewerAdminUserId }).IsUnique();
            entity.HasIndex(review => new { review.SellerAdminUserId, review.UpdatedAt });
            entity.HasIndex(review => review.ReviewerAdminUserId);
            entity.HasOne(review => review.SellerAdminUser)
                .WithMany(admin => admin.ReceivedReviews)
                .HasForeignKey(review => review.SellerAdminUserId)
                .OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(review => review.ReviewerAdminUser)
                .WithMany(admin => admin.WrittenReviews)
                .HasForeignKey(review => review.ReviewerAdminUserId)
                .OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(review => review.Order)
                .WithMany()
                .HasForeignKey(review => review.OrderId)
                .OnDelete(DeleteBehavior.SetNull);
        });
    }

    public override Task<int> SaveChangesAsync(
        CancellationToken cancellationToken = default)
    {
        var now = DateTime.UtcNow;
        foreach (var entry in ChangeTracker.Entries())
        {
            if (entry.Entity is Category or Product)
            {
                if (entry.State == EntityState.Added)
                {
                    entry.Property("CreatedAt").CurrentValue = now;
                    if (entry.Entity is Product product && product.BumpedAt == default)
                    {
                        product.BumpedAt = now;
                    }
                }

                if (entry.State is EntityState.Added or EntityState.Modified)
                {
                    entry.Property("UpdatedAt").CurrentValue = now;
                }
            }
        }

        return base.SaveChangesAsync(cancellationToken);
    }
}
