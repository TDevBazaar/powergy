using System;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Powergy.Api.Data;

#nullable disable

namespace Powergy.Api.Migrations
{
    [DbContext(typeof(PowergyDbContext))]
    [Migration("20261126140000_AddMarketplaceAffiliatesRenewalAndModeration")]
    public partial class AddMarketplaceAffiliatesRenewalAndModeration : Migration
    {
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "allowed_store",
                table: "admin_users",
                type: "character varying(40)",
                maxLength: 40,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "handle",
                table: "admin_users",
                type: "character varying(60)",
                maxLength: 60,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "avatar_url",
                table: "admin_users",
                type: "character varying(1000)",
                maxLength: 1000,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "bio",
                table: "admin_users",
                type: "character varying(400)",
                maxLength: 400,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "affiliate_order_routing",
                table: "admin_users",
                type: "character varying(20)",
                maxLength: 20,
                nullable: false,
                defaultValue: "owner");

            migrationBuilder.AddColumn<int>(
                name: "warning_count",
                table: "admin_users",
                type: "integer",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<DateTime>(
                name: "suspended_until",
                table: "admin_users",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "suspension_reason",
                table: "admin_users",
                type: "character varying(500)",
                maxLength: 500,
                nullable: true);

            migrationBuilder.Sql(
                "UPDATE admin_users SET handle = referral_code WHERE handle IS NULL AND referral_code IS NOT NULL;");

            migrationBuilder.CreateIndex(
                name: "IX_admin_users_handle",
                table: "admin_users",
                column: "handle",
                unique: true,
                filter: "\"handle\" IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "IX_admin_users_role_is_active_created_at",
                table: "admin_users",
                columns: new[] { "role", "is_active", "created_at" });

            migrationBuilder.AddColumn<Guid>(
                name: "owner_admin_user_id",
                table: "products",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "bumped_at",
                table: "products",
                type: "timestamp with time zone",
                nullable: false,
                defaultValueSql: "CURRENT_TIMESTAMP");

            migrationBuilder.AddColumn<int>(
                name: "renew_count",
                table: "products",
                type: "integer",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<bool>(
                name: "allow_affiliates",
                table: "products",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<string>(
                name: "affiliate_commission_type",
                table: "products",
                type: "character varying(16)",
                maxLength: 16,
                nullable: true);

            migrationBuilder.AddColumn<decimal>(
                name: "affiliate_commission_value",
                table: "products",
                type: "numeric(10,2)",
                precision: 10,
                scale: 2,
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "moderated_at",
                table: "products",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "moderated_by_admin_user_id",
                table: "products",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "moderation_reason",
                table: "products",
                type: "character varying(500)",
                maxLength: 500,
                nullable: true);

            migrationBuilder.Sql("UPDATE products SET bumped_at = created_at;");

            migrationBuilder.CreateIndex(
                name: "IX_products_owner_admin_user_id",
                table: "products",
                column: "owner_admin_user_id");

            migrationBuilder.CreateIndex(
                name: "IX_products_moderated_by_admin_user_id",
                table: "products",
                column: "moderated_by_admin_user_id");

            migrationBuilder.CreateIndex(
                name: "IX_products_store_is_active_bumped_at_id",
                table: "products",
                columns: new[] { "store", "is_active", "bumped_at", "id" },
                descending: new[] { false, false, true, true });

            migrationBuilder.CreateIndex(
                name: "IX_products_store_owner_admin_user_id_bumped_at",
                table: "products",
                columns: new[] { "store", "owner_admin_user_id", "bumped_at" },
                descending: new[] { false, false, true });

            migrationBuilder.CreateIndex(
                name: "IX_products_store_created_at",
                table: "products",
                columns: new[] { "store", "created_at" },
                descending: new[] { false, true });

            migrationBuilder.AddForeignKey(
                name: "FK_products_admin_users_owner_admin_user_id",
                table: "products",
                column: "owner_admin_user_id",
                principalTable: "admin_users",
                principalColumn: "id",
                onDelete: ReferentialAction.SetNull);

            migrationBuilder.AddForeignKey(
                name: "FK_products_admin_users_moderated_by_admin_user_id",
                table: "products",
                column: "moderated_by_admin_user_id",
                principalTable: "admin_users",
                principalColumn: "id",
                onDelete: ReferentialAction.SetNull);

            migrationBuilder.AddColumn<Guid>(
                name: "owner_admin_user_id",
                table: "customer_orders",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "affiliate_handle",
                table: "customer_orders",
                type: "character varying(60)",
                maxLength: 60,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "whatsapp_routing",
                table: "customer_orders",
                type: "character varying(20)",
                maxLength: 20,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "whatsapp_recipient_phone",
                table: "customer_orders",
                type: "character varying(20)",
                maxLength: 20,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "whatsapp_recipient_name",
                table: "customer_orders",
                type: "character varying(100)",
                maxLength: 100,
                nullable: true);

            migrationBuilder.AddColumn<decimal>(
                name: "total_affiliate_commission_usd",
                table: "customer_orders",
                type: "numeric(12,2)",
                precision: 12,
                scale: 2,
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_customer_orders_owner_admin_user_id",
                table: "customer_orders",
                column: "owner_admin_user_id");

            migrationBuilder.AddForeignKey(
                name: "FK_customer_orders_admin_users_owner_admin_user_id",
                table: "customer_orders",
                column: "owner_admin_user_id",
                principalTable: "admin_users",
                principalColumn: "id",
                onDelete: ReferentialAction.SetNull);

            migrationBuilder.AddColumn<Guid>(
                name: "owner_admin_user_id",
                table: "customer_order_lines",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "affiliate_user_id",
                table: "customer_order_lines",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "affiliate_commission_type",
                table: "customer_order_lines",
                type: "character varying(16)",
                maxLength: 16,
                nullable: true);

            migrationBuilder.AddColumn<decimal>(
                name: "affiliate_commission_value",
                table: "customer_order_lines",
                type: "numeric(10,2)",
                precision: 10,
                scale: 2,
                nullable: true);

            migrationBuilder.AddColumn<decimal>(
                name: "affiliate_commission_usd",
                table: "customer_order_lines",
                type: "numeric(12,2)",
                precision: 12,
                scale: 2,
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_customer_order_lines_owner_admin_user_id",
                table: "customer_order_lines",
                column: "owner_admin_user_id");

            migrationBuilder.CreateIndex(
                name: "IX_customer_order_lines_affiliate_user_id",
                table: "customer_order_lines",
                column: "affiliate_user_id");

            migrationBuilder.AddForeignKey(
                name: "FK_customer_order_lines_admin_users_owner_admin_user_id",
                table: "customer_order_lines",
                column: "owner_admin_user_id",
                principalTable: "admin_users",
                principalColumn: "id",
                onDelete: ReferentialAction.SetNull);

            migrationBuilder.AddForeignKey(
                name: "FK_customer_order_lines_admin_users_affiliate_user_id",
                table: "customer_order_lines",
                column: "affiliate_user_id",
                principalTable: "admin_users",
                principalColumn: "id",
                onDelete: ReferentialAction.SetNull);

            migrationBuilder.CreateTable(
                name: "product_affiliations",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    store = table.Column<string>(type: "character varying(40)", maxLength: 40, nullable: false),
                    affiliate_user_id = table.Column<Guid>(type: "uuid", nullable: false),
                    product_id = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    owner_user_id = table.Column<Guid>(type: "uuid", nullable: true),
                    status = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false, defaultValue: "active"),
                    created_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: false, defaultValueSql: "CURRENT_TIMESTAMP")
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_product_affiliations", x => x.id);
                    table.ForeignKey(
                        name: "FK_product_affiliations_admin_users_affiliate_user_id",
                        column: x => x.affiliate_user_id,
                        principalTable: "admin_users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_product_affiliations_products_product_id",
                        column: x => x.product_id,
                        principalTable: "products",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_product_affiliations_admin_users_owner_user_id",
                        column: x => x.owner_user_id,
                        principalTable: "admin_users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.SetNull);
                });

            migrationBuilder.CreateIndex(
                name: "IX_product_affiliations_affiliate_user_id_product_id",
                table: "product_affiliations",
                columns: new[] { "affiliate_user_id", "product_id" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_product_affiliations_store_affiliate_user_id_status_created_at",
                table: "product_affiliations",
                columns: new[] { "store", "affiliate_user_id", "status", "created_at" });

            migrationBuilder.CreateIndex(
                name: "IX_product_affiliations_product_id_status",
                table: "product_affiliations",
                columns: new[] { "product_id", "status" });

            migrationBuilder.CreateIndex(
                name: "IX_product_affiliations_owner_user_id",
                table: "product_affiliations",
                column: "owner_user_id");

            migrationBuilder.CreateTable(
                name: "user_notifications",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    recipient_admin_user_id = table.Column<Guid>(type: "uuid", nullable: false),
                    store = table.Column<string>(type: "character varying(40)", maxLength: 40, nullable: false),
                    type = table.Column<string>(type: "character varying(50)", maxLength: 50, nullable: false),
                    title = table.Column<string>(type: "character varying(180)", maxLength: 180, nullable: false),
                    message = table.Column<string>(type: "character varying(1000)", maxLength: 1000, nullable: false),
                    entity_type = table.Column<string>(type: "character varying(40)", maxLength: 40, nullable: true),
                    entity_id = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: true),
                    metadata_json = table.Column<string>(type: "jsonb", nullable: true),
                    is_read = table.Column<bool>(type: "boolean", nullable: false, defaultValue: false),
                    read_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    created_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: false, defaultValueSql: "CURRENT_TIMESTAMP")
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_user_notifications", x => x.id);
                    table.ForeignKey(
                        name: "FK_user_notifications_admin_users_recipient_admin_user_id",
                        column: x => x.recipient_admin_user_id,
                        principalTable: "admin_users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_user_notifications_recipient_admin_user_id_is_read_created_at",
                table: "user_notifications",
                columns: new[] { "recipient_admin_user_id", "is_read", "created_at" });

            migrationBuilder.CreateIndex(
                name: "IX_user_notifications_recipient_admin_user_id_created_at",
                table: "user_notifications",
                columns: new[] { "recipient_admin_user_id", "created_at" });
        }

        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(name: "user_notifications");
            migrationBuilder.DropTable(name: "product_affiliations");

            migrationBuilder.DropForeignKey(name: "FK_customer_order_lines_admin_users_affiliate_user_id", table: "customer_order_lines");
            migrationBuilder.DropForeignKey(name: "FK_customer_order_lines_admin_users_owner_admin_user_id", table: "customer_order_lines");
            migrationBuilder.DropIndex(name: "IX_customer_order_lines_affiliate_user_id", table: "customer_order_lines");
            migrationBuilder.DropIndex(name: "IX_customer_order_lines_owner_admin_user_id", table: "customer_order_lines");
            migrationBuilder.DropColumn(name: "affiliate_commission_usd", table: "customer_order_lines");
            migrationBuilder.DropColumn(name: "affiliate_commission_value", table: "customer_order_lines");
            migrationBuilder.DropColumn(name: "affiliate_commission_type", table: "customer_order_lines");
            migrationBuilder.DropColumn(name: "affiliate_user_id", table: "customer_order_lines");
            migrationBuilder.DropColumn(name: "owner_admin_user_id", table: "customer_order_lines");

            migrationBuilder.DropForeignKey(name: "FK_customer_orders_admin_users_owner_admin_user_id", table: "customer_orders");
            migrationBuilder.DropIndex(name: "IX_customer_orders_owner_admin_user_id", table: "customer_orders");
            migrationBuilder.DropColumn(name: "total_affiliate_commission_usd", table: "customer_orders");
            migrationBuilder.DropColumn(name: "whatsapp_recipient_name", table: "customer_orders");
            migrationBuilder.DropColumn(name: "whatsapp_recipient_phone", table: "customer_orders");
            migrationBuilder.DropColumn(name: "whatsapp_routing", table: "customer_orders");
            migrationBuilder.DropColumn(name: "affiliate_handle", table: "customer_orders");
            migrationBuilder.DropColumn(name: "owner_admin_user_id", table: "customer_orders");

            migrationBuilder.DropForeignKey(name: "FK_products_admin_users_moderated_by_admin_user_id", table: "products");
            migrationBuilder.DropForeignKey(name: "FK_products_admin_users_owner_admin_user_id", table: "products");
            migrationBuilder.DropIndex(name: "IX_products_store_created_at", table: "products");
            migrationBuilder.DropIndex(name: "IX_products_store_owner_admin_user_id_bumped_at", table: "products");
            migrationBuilder.DropIndex(name: "IX_products_store_is_active_bumped_at_id", table: "products");
            migrationBuilder.DropIndex(name: "IX_products_moderated_by_admin_user_id", table: "products");
            migrationBuilder.DropIndex(name: "IX_products_owner_admin_user_id", table: "products");
            migrationBuilder.DropColumn(name: "moderation_reason", table: "products");
            migrationBuilder.DropColumn(name: "moderated_by_admin_user_id", table: "products");
            migrationBuilder.DropColumn(name: "moderated_at", table: "products");
            migrationBuilder.DropColumn(name: "affiliate_commission_value", table: "products");
            migrationBuilder.DropColumn(name: "affiliate_commission_type", table: "products");
            migrationBuilder.DropColumn(name: "allow_affiliates", table: "products");
            migrationBuilder.DropColumn(name: "renew_count", table: "products");
            migrationBuilder.DropColumn(name: "bumped_at", table: "products");
            migrationBuilder.DropColumn(name: "owner_admin_user_id", table: "products");

            migrationBuilder.DropIndex(name: "IX_admin_users_role_is_active_created_at", table: "admin_users");
            migrationBuilder.DropIndex(name: "IX_admin_users_handle", table: "admin_users");
            migrationBuilder.DropColumn(name: "suspension_reason", table: "admin_users");
            migrationBuilder.DropColumn(name: "suspended_until", table: "admin_users");
            migrationBuilder.DropColumn(name: "warning_count", table: "admin_users");
            migrationBuilder.DropColumn(name: "affiliate_order_routing", table: "admin_users");
            migrationBuilder.DropColumn(name: "bio", table: "admin_users");
            migrationBuilder.DropColumn(name: "avatar_url", table: "admin_users");
            migrationBuilder.DropColumn(name: "handle", table: "admin_users");
            migrationBuilder.DropColumn(name: "allowed_store", table: "admin_users");
        }
    }
}
