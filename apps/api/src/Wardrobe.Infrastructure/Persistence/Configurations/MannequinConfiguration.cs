using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Wardrobe.Domain.Entities;

namespace Wardrobe.Infrastructure.Persistence.Configurations;

public class MannequinConfiguration : IEntityTypeConfiguration<Mannequin>
{
    public void Configure(EntityTypeBuilder<Mannequin> builder)
    {
        builder.ToTable("mannequins");

        builder.HasKey(m => m.Id);

        builder.Property(m => m.Name)
            .HasMaxLength(60)
            .IsRequired();

        builder.Property(m => m.BodyType)
            .HasConversion<string>()
            .HasMaxLength(20)
            .IsRequired();

        builder.Property(m => m.Appearance)
            .HasConversion<string>()
            .HasMaxLength(20)
            .IsRequired();

        builder.Property(m => m.Height)
            .IsRequired();

        builder.Property(m => m.Weight)
            .IsRequired();

        builder.Property(m => m.Shoulders)
            .IsRequired();

        builder.Property(m => m.Waist)
            .IsRequired();

        builder.Property(m => m.Hips)
            .IsRequired();

        builder.Property(m => m.IsDefault)
            .HasDefaultValue(false)
            .IsRequired();

        builder.Property(m => m.CreatedAt)
            .IsRequired();

        builder.Property(m => m.UpdatedAt)
            .IsRequired();

        builder.HasIndex(m => new { m.UserId, m.IsDefault });
        builder.HasIndex(m => new { m.UserId, m.CreatedAt });

        builder.HasOne(m => m.User)
            .WithMany(u => u.Mannequins)
            .HasForeignKey(m => m.UserId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
