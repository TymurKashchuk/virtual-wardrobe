using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Wardrobe.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddItemAvailabilityStatus : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<short>(
                name: "AvailabilityStatus",
                table: "items",
                type: "smallint",
                nullable: false,
                defaultValue: (short)1);

            migrationBuilder.CreateIndex(
                name: "IX_items_UserId_AvailabilityStatus",
                table: "items",
                columns: new[] { "UserId", "AvailabilityStatus" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_items_UserId_AvailabilityStatus",
                table: "items");

            migrationBuilder.DropColumn(
                name: "AvailabilityStatus",
                table: "items");
        }
    }
}
