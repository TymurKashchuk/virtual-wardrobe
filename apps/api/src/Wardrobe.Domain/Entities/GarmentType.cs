namespace Wardrobe.Domain.Entities;

public class GarmentType
{
    public short Id { get; set; }
    public short CategoryId { get; set; }
    public Category? Category { get; set; }
    public string Code { get; set; } = string.Empty;
    public string NameUk { get; set; } = string.Empty;
    public string MeshKey { get; set; } = string.Empty;
    public short SortOrder { get; set; }

    public ICollection<Item> Items { get; set; } = new List<Item>();
}
