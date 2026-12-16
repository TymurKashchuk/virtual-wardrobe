using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Wardrobe.Domain.Entities;

namespace Wardrobe.Infrastructure.Persistence.Configurations;

public class OutfitShareLinkConfiguration : IEntityTypeConfiguration<OutfitShareLink>
{
    public void Configure(EntityTypeBuilder<OutfitShareLink> builder)
    {
        builder.ToTable("outfit_share_links");

        builder.HasKey(sl => sl.Id);

        builder.Property(sl => sl.TokenHash)
            .HasMaxLength(64)
            .IsRequired();

        builder.Property(sl => sl.CreatedAt)
            .IsRequired();

        builder.HasIndex(sl => sl.OutfitId)
            .IsUnique();

        builder.HasIndex(sl => sl.TokenHash)
            .IsUnique();

        builder.HasIndex(sl => sl.UserId);

        builder.HasOne(sl => sl.Outfit)
            .WithOne(o => o.ShareLink)
            .HasForeignKey<OutfitShareLink>(sl => sl.OutfitId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(sl => sl.User)
            .WithMany(u => u.OutfitShareLinks)
            .HasForeignKey(sl => sl.UserId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
