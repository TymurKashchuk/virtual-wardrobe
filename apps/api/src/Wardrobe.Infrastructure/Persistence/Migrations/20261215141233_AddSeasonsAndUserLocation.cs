using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Wardrobe.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddSeasonsAndUserLocation : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<double>(
                name: "CityLat",
                table: "users",
                type: "double precision",
                nullable: true);

            migrationBuilder.AddColumn<double>(
                name: "CityLon",
                table: "users",
                type: "double precision",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "CityName",
                table: "users",
                type: "character varying(150)",
                maxLength: 150,
                nullable: true);

            migrationBuilder.AddColumn<short>(
                name: "Seasons",
                table: "items",
                type: "smallint",
                nullable: false,
                defaultValue: (short)15);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "CityLat",
                table: "users");

            migrationBuilder.DropColumn(
                name: "CityLon",
                table: "users");

            migrationBuilder.DropColumn(
                name: "CityName",
                table: "users");

            migrationBuilder.DropColumn(
                name: "Seasons",
                table: "items");
        }
    }
}
