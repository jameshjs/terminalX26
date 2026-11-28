// Offline merch suggestions. The Merch ideas owner replaces this with Gemini,
// keeping the same shape. Cost is a rough band only: real prices come from suppliers.
export const CATALOG = [
  { id: "tshirt", name: "T-shirt", group: "Standard", shape: "tee", cost: "Medium",
    reason: "Everyone wears it during the event, and it keeps showing your logo afterwards.",
    areas: ["Front", "Left chest", "Back", "Sleeve"] },
  { id: "hoodie", name: "Hoodie", group: "Standard", shape: "hoodie", cost: "High",
    reason: "Feels premium and gets worn for years. Good for organisers and volunteers.",
    areas: ["Front", "Left chest", "Back", "Sleeve"] },
  { id: "tote", name: "Tote bag", group: "Standard", shape: "tote", cost: "Low",
    reason: "Holds the rest of the swag, and people reuse it on campus.",
    areas: ["Front"] },
  { id: "sticker", name: "Laptop sticker", group: "Standard", shape: "sticker", cost: "Low",
    reason: "Cheap at volume and very popular with developers.",
    areas: ["Full"] },
  { id: "mug", name: "Mug", group: "Standard", shape: "mug", cost: "Medium",
    reason: "Sits on desks long after the event. Better for smaller groups.",
    areas: ["Side"] },
  { id: "cap", name: "Cap", group: "Standard", shape: "cap", cost: "Medium",
    reason: "Easy to wear all day, and it shows the logo in every photo.",
    areas: ["Front", "Side"] },
  { id: "sunglasses", name: "Sunglasses", group: "Creative", shape: "sunglasses", cost: "Low",
    reason: "Unexpected and fun, and great in event photos.",
    areas: ["Arm"] },
  { id: "pin", name: "Enamel pin", group: "Creative", shape: "pin", cost: "Low",
    reason: "Collectable. Different pins can mark winners or volunteers.",
    areas: ["Full"] },
  { id: "socks", name: "Socks", group: "Creative", shape: "socks", cost: "Medium",
    reason: "A favourite at hackathons, and a nice surprise in the bag.",
    areas: ["Side"] },
  { id: "bottle", name: "Water bottle", group: "Creative", shape: "bottle", cost: "Medium",
    reason: "Useful through a long event, and it cuts down on plastic cups.",
    areas: ["Side"] },
  { id: "poster", name: "Art poster", group: "Creative", shape: "poster", cost: "Low",
    reason: "A keepsake print people can put on their wall after the event.",
    areas: ["Full"] },
];

export const GARMENT_COLORS = [
  { id: "black", name: "Black", hex: "#1b1c1f" },
  { id: "white", name: "White", hex: "#f6f6f4" },
  { id: "sand", name: "Sand", hex: "#d8c9ac" },
  { id: "navy", name: "Navy", hex: "#22304f" },
];

export function itemById(project, id) {
  return CATALOG.find((c) => c.id === id) || project.ideas.custom.find((c) => c.id === id) || null;
}

export function selectedItems(project) {
  return [...project.ideas.selected, ...project.ideas.custom.map((c) => c.id)]
    .map((id) => itemById(project, id))
    .filter(Boolean);
}

export function makeCustomItem(name, notes, id) {
  return { id, name, notes, group: "Custom", shape: "generic", cost: "Unknown",
    reason: notes || "Your own idea.", areas: ["Front"] };
}
