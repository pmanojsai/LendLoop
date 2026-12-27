import type { ToolCategory } from "@convex/lib/validation";

/**
 * Resolves bespoke editorial studio tool illustrations in /public/tools/*.jpg.
 * Falls back by category for custom user-listed items.
 */
export function getToolImageSrc(name: string, category: ToolCategory): string {
  const n = name.toLowerCase();
  if (n.includes("drill")) return "/tools/drill.jpg";
  if (n.includes("trimmer") || n.includes("hedge")) return "/tools/trimmer.jpg";
  if (n.includes("tent") || n.includes("camp")) return "/tools/tent.jpg";
  if (n.includes("mixer") || n.includes("kitchen")) return "/tools/mixer.jpg";
  if (n.includes("obd") || n.includes("code reader") || n.includes("scanner")) {
    return "/tools/obd2.jpg";
  }
  if (n.includes("ladder")) return "/tools/ladder.jpg";

  switch (category) {
    case "power-tools":
      return "/tools/drill.jpg";
    case "garden":
      return "/tools/trimmer.jpg";
    case "camping":
      return "/tools/tent.jpg";
    case "kitchen":
      return "/tools/mixer.jpg";
    case "automotive":
      return "/tools/obd2.jpg";
    case "household":
      return "/tools/ladder.jpg";
    default:
      return "/tools/drill.jpg";
  }
}
