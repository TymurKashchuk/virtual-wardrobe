using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Wardrobe.Domain.Entities;

namespace Wardrobe.Infrastructure.Persistence.Configurations;

public class GarmentTypeConfiguration : IEntityTypeConfiguration<GarmentType>
{
    public void Configure(EntityTypeBuilder<GarmentType> builder)
    {
        builder.ToTable("garment_types");

        builder.HasKey(g => g.Id);

        builder.Property(g => g.Code)
            .HasMaxLength(50)
            .IsRequired();

        builder.HasIndex(g => g.Code)
            .IsUnique();

        builder.Property(g => g.NameUk)
            .HasMaxLength(100)
            .IsRequired();

        builder.Property(g => g.MeshKey)
            .HasMaxLength(100)
            .IsRequired();

        builder.Property(g => g.SortOrder)
            .IsRequired();

        builder.HasOne(g => g.Category)
            .WithMany()
            .HasForeignKey(g => g.CategoryId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasData(
            new GarmentType { Id = 1, CategoryId = 1, Code = "jacket", NameUk = "Куртка", MeshKey = "meshes/jacket.glb", SortOrder = 1 },
            new GarmentType { Id = 2, CategoryId = 1, Code = "coat", NameUk = "Пальто / тренч", MeshKey = "meshes/coat.glb", SortOrder = 2 },
            new GarmentType { Id = 3, CategoryId = 2, Code = "dress", NameUk = "Сукня", MeshKey = "meshes/dress.glb", SortOrder = 3 },
            new GarmentType { Id = 4, CategoryId = 3, Code = "tshirt", NameUk = "Футболка", MeshKey = "meshes/tshirt.glb", SortOrder = 4 },
            new GarmentType { Id = 5, CategoryId = 3, Code = "sweater", NameUk = "Светр / лонгслів", MeshKey = "meshes/sweater.glb", SortOrder = 5 },
            new GarmentType { Id = 6, CategoryId = 3, Code = "hoodie", NameUk = "Худі", MeshKey = "meshes/hoodie.glb", SortOrder = 6 },
            new GarmentType { Id = 7, CategoryId = 3, Code = "shirt", NameUk = "Сорочка", MeshKey = "meshes/shirt.glb", SortOrder = 7 },
            new GarmentType { Id = 8, CategoryId = 4, Code = "pants", NameUk = "Штани / джинси", MeshKey = "meshes/pants.glb", SortOrder = 8 },
            new GarmentType { Id = 9, CategoryId = 4, Code = "shorts", NameUk = "Шорти", MeshKey = "meshes/shorts.glb", SortOrder = 9 },
            new GarmentType { Id = 10, CategoryId = 4, Code = "skirt", NameUk = "Спідниця", MeshKey = "meshes/skirt.glb", SortOrder = 10 },
            new GarmentType { Id = 11, CategoryId = 5, Code = "sneakers", NameUk = "Кросівки", MeshKey = "meshes/sneakers.glb", SortOrder = 11 },
            new GarmentType { Id = 12, CategoryId = 5, Code = "shoes", NameUk = "Туфлі / черевики", MeshKey = "meshes/shoes.glb", SortOrder = 12 },
            new GarmentType { Id = 13, CategoryId = 6, Code = "headwear", NameUk = "Головний убір", MeshKey = "meshes/headwear.glb", SortOrder = 13 },
            new GarmentType { Id = 14, CategoryId = 6, Code = "eyewear", NameUk = "Окуляри", MeshKey = "meshes/eyewear.glb", SortOrder = 14 },
            new GarmentType { Id = 15, CategoryId = 6, Code = "bag", NameUk = "Сумка / рюкзак", MeshKey = "meshes/bag.glb", SortOrder = 15 }
        );
    }
}
