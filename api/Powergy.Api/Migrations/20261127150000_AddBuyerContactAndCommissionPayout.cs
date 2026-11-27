using System;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Powergy.Api.Data;

#nullable disable

namespace Powergy.Api.Migrations
{
    [DbContext(typeof(PowergyDbContext))]
    [Migration("20261127150000_AddBuyerContactAndCommissionPayout")]
    public partial class AddBuyerContactAndCommissionPayout : Migration
    {
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "buyer_admin_user_id",
                table: "customer_orders",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "buyer_display_name",
                table: "customer_orders",
                type: "character varying(100)",
                maxLength: 100,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "buyer_whatsapp_phone",
                table: "customer_orders",
                type: "character varying(20)",
                maxLength: 20,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "commission_status",
                table: "customer_orders",
                type: "character varying(20)",
                maxLength: 20,
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "commission_paid_at",
                table: "customer_orders",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "commission_paid_by_admin_user_id",
                table: "customer_orders",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "commission_payment_note",
                table: "customer_orders",
                type: "character varying(500)",
                maxLength: 500,
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "commission_confirmed_at",
                table: "customer_orders",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "commission_dispute_note",
                table: "customer_orders",
                type: "character varying(500)",
                maxLength: 500,
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_customer_orders_buyer_admin_user_id",
                table: "customer_orders",
                column: "buyer_admin_user_id");

            migrationBuilder.CreateIndex(
                name: "IX_customer_orders_store_commission_status",
                table: "customer_orders",
                columns: new[] { "store", "commission_status" });

            migrationBuilder.CreateIndex(
                name: "IX_customer_orders_commission_paid_by_admin_user_id",
                table: "customer_orders",
                column: "commission_paid_by_admin_user_id");

            migrationBuilder.AddForeignKey(
                name: "FK_customer_orders_admin_users_buyer_admin_user_id",
                table: "customer_orders",
                column: "buyer_admin_user_id",
                principalTable: "admin_users",
                principalColumn: "id",
                onDelete: ReferentialAction.SetNull);

            migrationBuilder.AddForeignKey(
                name: "FK_customer_orders_admin_users_commission_paid_by_admin_user_id",
                table: "customer_orders",
                column: "commission_paid_by_admin_user_id",
                principalTable: "admin_users",
                principalColumn: "id",
                onDelete: ReferentialAction.SetNull);

            migrationBuilder.Sql(
                """
                UPDATE customer_orders
                SET commission_status = 'pending'
                WHERE status = 'closed'
                  AND total_affiliate_commission_usd IS NOT NULL
                  AND total_affiliate_commission_usd > 0
                  AND commission_status IS NULL;
                """);
        }

        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_customer_orders_admin_users_buyer_admin_user_id",
                table: "customer_orders");

            migrationBuilder.DropForeignKey(
                name: "FK_customer_orders_admin_users_commission_paid_by_admin_user_id",
                table: "customer_orders");

            migrationBuilder.DropIndex(
                name: "IX_customer_orders_buyer_admin_user_id",
                table: "customer_orders");

            migrationBuilder.DropIndex(
                name: "IX_customer_orders_store_commission_status",
                table: "customer_orders");

            migrationBuilder.DropIndex(
                name: "IX_customer_orders_commission_paid_by_admin_user_id",
                table: "customer_orders");

            migrationBuilder.DropColumn(name: "buyer_admin_user_id", table: "customer_orders");
            migrationBuilder.DropColumn(name: "buyer_display_name", table: "customer_orders");
            migrationBuilder.DropColumn(name: "buyer_whatsapp_phone", table: "customer_orders");
            migrationBuilder.DropColumn(name: "commission_status", table: "customer_orders");
            migrationBuilder.DropColumn(name: "commission_paid_at", table: "customer_orders");
            migrationBuilder.DropColumn(name: "commission_paid_by_admin_user_id", table: "customer_orders");
            migrationBuilder.DropColumn(name: "commission_payment_note", table: "customer_orders");
            migrationBuilder.DropColumn(name: "commission_confirmed_at", table: "customer_orders");
            migrationBuilder.DropColumn(name: "commission_dispute_note", table: "customer_orders");
        }
    }
}
