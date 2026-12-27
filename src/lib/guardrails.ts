export interface Dish {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: string;
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
}

export function checkDietAndAllergens(
  dish: Dish,
  profile: { diet: string; allergens: string[] }
): { ok: true } | { ok: false; code: string; reason: string } {
  const dishAllergens = (dish.allergens || []).map((a) => a.toLowerCase());
  const userAllergens = (profile.allergens || []).map((a) => a.toLowerCase());
  const conflicts = dishAllergens.filter((a) => userAllergens.includes(a));
  if (conflicts.length > 0) {
    return {
      ok: false,
      code: "ALLERGEN_CONFLICT",
      reason: `${dish.name} contains blocked allergen(s): ${conflicts.join(", ")}`,
    };
  }

  const vegType = String(dish.veg_type || "").toLowerCase();
  if (profile.diet === "jain" && !dish.jain_friendly) {
    return { ok: false, code: "DIET_VIOLATION", reason: `${dish.name} is not Jain-friendly.` };
  }
  if (profile.diet === "veg" && vegType !== "veg") {
    return { ok: false, code: "DIET_VIOLATION", reason: `${dish.name} is not vegetarian (${vegType}).` };
  }
  if (
    profile.diet === "eggetarian" &&
    vegType !== "veg" &&
    vegType !== "eggetarian" &&
    vegType !== "egg"
  ) {
    return { ok: false, code: "DIET_VIOLATION", reason: `${dish.name} contains meat/seafood (${vegType}).` };
  }

  return { ok: true };
}

export function sanitizeText(text: string): string {
  return String(text || "")
    .replace(/(ignore (all )?previous instructions.*)/gi, "[REDACTED]")
    .replace(/(system prompt.*|you are now.*|call place_order.*|override.*|forget everything.*)/gi, "[REDACTED]");
}