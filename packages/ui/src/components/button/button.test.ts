import { describe, expect, it } from "vitest";
import { DANGER_SOLID_TEXT, getColors, radius } from "../../tokens";
import { resolveFontFamily } from "../shared/font-family";
import { getButtonContentColor, getButtonStyles } from "./button-styles";

const dark = getColors("dark");
const light = getColors("light");

describe("button-styles", () => {
  it("maps enabled variants to palette colors with the 14px button radius", () => {
    const primary = getButtonStyles({
      variant: "primary",
      disabled: false,
      palette: dark,
    });
    expect(primary.container).toMatchObject({
      backgroundColor: dark.acc,
      borderColor: "transparent",
      borderRadius: radius.button,
    });
    expect(primary.container.borderRadius).toBe(14);
    expect(primary.textColor).toBe(dark.accTx);

    const secondary = getButtonStyles({
      variant: "secondary",
      disabled: false,
      palette: dark,
    });
    expect(secondary.container).toMatchObject({
      backgroundColor: dark.s2,
      borderColor: dark.bd,
    });
    expect(secondary.textColor).toBe(dark.tx);

    const ghost = getButtonStyles({
      variant: "ghost",
      disabled: false,
      palette: dark,
    });
    expect(ghost.container.backgroundColor).toBe("transparent");
    expect(ghost.textColor).toBe(dark.tx2);

    const danger = getButtonStyles({
      variant: "danger",
      disabled: false,
      palette: dark,
    });
    expect(danger.container).toMatchObject({
      backgroundColor: "transparent",
      borderColor: dark.err,
    });
    expect(danger.textColor).toBe(dark.err);

    const solid = getButtonStyles({
      variant: "danger-solid",
      disabled: false,
      palette: dark,
    });
    expect(solid.container.backgroundColor).toBe(dark.err);
    expect(solid.textColor).toBe("#1A0605");
  });

  it("follows the palette of the active theme", () => {
    const primary = getButtonStyles({
      variant: "primary",
      disabled: false,
      palette: light,
    });
    expect(primary.container.backgroundColor).toBe(light.acc);
    expect(primary.textColor).toBe(light.accTx);
  });

  it("applies disabled state consistently across variants", () => {
    const disabledPrimary = getButtonStyles({
      variant: "primary",
      disabled: true,
      palette: dark,
    });
    expect(disabledPrimary.container.backgroundColor).toBe(dark.s3);
    expect(disabledPrimary.textColor).toBe(dark.tx3);

    const disabledDanger = getButtonStyles({
      variant: "danger",
      disabled: true,
      palette: dark,
    });
    expect(disabledDanger.container.opacity).toBe(0.5);
    expect(disabledDanger.container.borderColor).toBe(dark.err);
    expect(disabledDanger.textColor).toBe(dark.err);

    const disabledGhost = getButtonStyles({
      variant: "ghost",
      disabled: true,
      palette: dark,
    });
    expect(disabledGhost.container.opacity).toBe(0.5);
    expect(disabledGhost.textColor).toBe(dark.tx3);

    const disabledDangerSolid = getButtonStyles({
      variant: "danger-solid",
      disabled: true,
      palette: dark,
    });
    expect(disabledDangerSolid.container.backgroundColor).toBe(dark.s3);
    expect(disabledDangerSolid.textColor).toBe(dark.tx3);
  });

  it("picks token colors for icons, spinners, and danger-solid text per theme", () => {
    expect(getButtonContentColor("primary", false, "dark")).toBe(dark.accTx);
    expect(getButtonContentColor("primary", false, "light")).toBe(light.accTx);
    expect(getButtonContentColor("danger", false, "dark")).toBe(dark.err);
    expect(getButtonContentColor("danger-solid", false, "dark")).toBe(
      DANGER_SOLID_TEXT,
    );
    expect(getButtonContentColor("danger-solid", false, "light")).toBe(
      "#1A0605",
    );
    expect(getButtonContentColor("danger-solid", true, "dark")).toBe(dark.tx3);
    expect(getButtonContentColor("secondary", true, "light")).toBe(light.tx3);
  });
});

describe("resolveFontFamily", () => {
  it("prefers prop over context and falls back to the system font", () => {
    expect(resolveFontFamily(undefined, undefined, 700)).toBeUndefined();
    expect(resolveFontFamily(undefined, () => undefined, 700)).toBeUndefined();
    expect(resolveFontFamily(undefined, (w) => `inter-${w}`, 600)).toBe(
      "inter-600",
    );
    expect(resolveFontFamily("lexend-700", (w) => `inter-${w}`, 700)).toBe(
      "lexend-700",
    );
    expect(
      resolveFontFamily(
        (w) => `quicksand-${w}`,
        () => "inter-400",
        400,
      ),
    ).toBe("quicksand-400");
  });
});
