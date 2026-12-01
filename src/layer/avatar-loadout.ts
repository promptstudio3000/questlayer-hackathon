// Only these catalogue wearables currently have locally authored voxel models.
export type AvatarLoadout = {
  hat: boolean;
  pants: boolean;
  field: "buckle" | "bell" | "clasp" | null;
};
export function avatarLoadout(gear?: {
  items: { id: number; equipped: boolean }[];
  fieldItem: string | null;
}): AvatarLoadout {
  return {
    hat: gear?.items.some((i) => i.id === 1 && i.equipped) ?? false,
    pants: gear?.items.some((i) => i.id === 5 && i.equipped) ?? false,
    field:
      gear?.fieldItem === "Tide Buckle"
        ? "buckle"
        : gear?.fieldItem === "Root Bell"
          ? "bell"
          : gear?.fieldItem === "Echo Clasp"
            ? "clasp"
            : null,
  };
}
