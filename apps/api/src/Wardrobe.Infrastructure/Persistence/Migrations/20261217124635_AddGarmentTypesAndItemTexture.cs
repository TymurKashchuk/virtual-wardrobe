using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

#pragma warning disable CA1814 // Prefer jagged arrays over multidimensional

namespace Wardrobe.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddGarmentTypesAndItemTexture : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<short>(
                name: "GarmentTypeId",
                table: "items",
                type: "smallint",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "TextureKey",
                table: "items",
                type: "character varying(500)",
                maxLength: 500,
                nullable: true);

            migrationBuilder.CreateTable(
                name: "garment_types",
                columns: table => new
                {
                    Id = table.Column<short>(type: "smallint", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    CategoryId = table.Column<short>(type: "smallint", nullable: false),
                    Code = table.Column<string>(type: "character varying(50)", maxLength: 50, nullable: false),
                    NameUk = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    MeshKey = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    SortOrder = table.Column<short>(type: "smallint", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_garment_types", x => x.Id);
                    table.ForeignKey(
                        name: "FK_garment_types_categories_CategoryId",
                        column: x => x.CategoryId,
                        principalTable: "categories",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.InsertData(
                table: "garment_types",
                columns: new[] { "Id", "CategoryId", "Code", "MeshKey", "NameUk", "SortOrder" },
                values: new object[,]
                {
                    { (short)1, (short)1, "jacket", "meshes/jacket.glb", "Куртка", (short)1 },
                    { (short)2, (short)1, "coat", "meshes/coat.glb", "Пальто / тренч", (short)2 },
                    { (short)3, (short)2, "dress", "meshes/dress.glb", "Сукня", (short)3 },
                    { (short)4, (short)3, "tshirt", "meshes/tshirt.glb", "Футболка", (short)4 },
                    { (short)5, (short)3, "sweater", "meshes/sweater.glb", "Светр / лонгслів", (short)5 },
                    { (short)6, (short)3, "hoodie", "meshes/hoodie.glb", "Худі", (short)6 },
                    { (short)7, (short)3, "shirt", "meshes/shirt.glb", "Сорочка", (short)7 },
                    { (short)8, (short)4, "pants", "meshes/pants.glb", "Штани / джинси", (short)8 },
                    { (short)9, (short)4, "shorts", "meshes/shorts.glb", "Шорти", (short)9 },
                    { (short)10, (short)4, "skirt", "meshes/skirt.glb", "Спідниця", (short)10 },
                    { (short)11, (short)5, "sneakers", "meshes/sneakers.glb", "Кросівки", (short)11 },
                    { (short)12, (short)5, "shoes", "meshes/shoes.glb", "Туфлі / черевики", (short)12 },
                    { (short)13, (short)6, "headwear", "meshes/headwear.glb", "Головний убір", (short)13 },
                    { (short)14, (short)6, "eyewear", "meshes/eyewear.glb", "Окуляри", (short)14 },
                    { (short)15, (short)6, "bag", "meshes/bag.glb", "Сумка / рюкзак", (short)15 }
                });

            migrationBuilder.CreateIndex(
                name: "IX_items_GarmentTypeId",
                table: "items",
                column: "GarmentTypeId");

            migrationBuilder.CreateIndex(
                name: "IX_garment_types_CategoryId",
                table: "garment_types",
                column: "CategoryId");

            migrationBuilder.CreateIndex(
                name: "IX_garment_types_Code",
                table: "garment_types",
                column: "Code",
                unique: true);

            migrationBuilder.AddForeignKey(
                name: "FK_items_garment_types_GarmentTypeId",
                table: "items",
                column: "GarmentTypeId",
                principalTable: "garment_types",
                principalColumn: "Id",
                onDelete: ReferentialAction.SetNull);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_items_garment_types_GarmentTypeId",
                table: "items");

            migrationBuilder.DropTable(
                name: "garment_types");

            migrationBuilder.DropIndex(
                name: "IX_items_GarmentTypeId",
                table: "items");

            migrationBuilder.DropColumn(
                name: "GarmentTypeId",
                table: "items");

            migrationBuilder.DropColumn(
                name: "TextureKey",
                table: "items");
        }
    }
}
