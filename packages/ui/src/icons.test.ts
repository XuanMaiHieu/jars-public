import { describe, expect, it } from "vitest";
import categoryStyle from "../assets/category-style.json";
import { toMaterialIconName } from "./icons";

describe("toMaterialIconName", () => {
  it("converts snake_case to kebab-case and maps missing symbol aliases", () => {
    expect(toMaterialIconName("local_gas_station")).toBe("local-gas-station");
    expect(toMaterialIconName("coffee")).toBe("coffee");
    expect(toMaterialIconName(" bakery_dining ")).toBe("bakery-dining");
    expect(toMaterialIconName("potted_plant")).toBe("yard");
    expect(toMaterialIconName("monitoring")).toBe("stacked-line-chart");
    expect(toMaterialIconName("stadia_controller")).toBe("sports-esports");
  });

  it("produces kebab names for all category icons", () => {
    for (const c of categoryStyle.categories) {
      expect(toMaterialIconName(c.icon)).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    }
  });
});
