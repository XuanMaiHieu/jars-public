// Sinh từ packages/ui/assets/fonts/fonts.json. Metro cần `require` tĩnh nên phải liệt kê từng file.
// Test font-sources.test.ts kiểm map này khớp fonts.json và file có thật.
import type { FontWeight } from "@jars/ui";

export type FontSource = number;

export const fontSources: Record<string, Record<FontWeight, FontSource>> = {
  nunito: {
    400: require("../../../../packages/ui/assets/fonts/nunito/400.ttf"),
    600: require("../../../../packages/ui/assets/fonts/nunito/600.ttf"),
    700: require("../../../../packages/ui/assets/fonts/nunito/700.ttf"),
  },
  "be-vietnam-pro": {
    400: require("../../../../packages/ui/assets/fonts/be-vietnam-pro/400.ttf"),
    600: require("../../../../packages/ui/assets/fonts/be-vietnam-pro/600.ttf"),
    700: require("../../../../packages/ui/assets/fonts/be-vietnam-pro/700.ttf"),
  },
  inter: {
    400: require("../../../../packages/ui/assets/fonts/inter/400.ttf"),
    600: require("../../../../packages/ui/assets/fonts/inter/600.ttf"),
    700: require("../../../../packages/ui/assets/fonts/inter/700.ttf"),
  },
  roboto: {
    400: require("../../../../packages/ui/assets/fonts/roboto/400.ttf"),
    600: require("../../../../packages/ui/assets/fonts/roboto/600.ttf"),
    700: require("../../../../packages/ui/assets/fonts/roboto/700.ttf"),
  },
  "open-sans": {
    400: require("../../../../packages/ui/assets/fonts/open-sans/400.ttf"),
    600: require("../../../../packages/ui/assets/fonts/open-sans/600.ttf"),
    700: require("../../../../packages/ui/assets/fonts/open-sans/700.ttf"),
  },
  montserrat: {
    400: require("../../../../packages/ui/assets/fonts/montserrat/400.ttf"),
    600: require("../../../../packages/ui/assets/fonts/montserrat/600.ttf"),
    700: require("../../../../packages/ui/assets/fonts/montserrat/700.ttf"),
  },
  lexend: {
    400: require("../../../../packages/ui/assets/fonts/lexend/400.ttf"),
    600: require("../../../../packages/ui/assets/fonts/lexend/600.ttf"),
    700: require("../../../../packages/ui/assets/fonts/lexend/700.ttf"),
  },
  quicksand: {
    400: require("../../../../packages/ui/assets/fonts/quicksand/400.ttf"),
    600: require("../../../../packages/ui/assets/fonts/quicksand/600.ttf"),
    700: require("../../../../packages/ui/assets/fonts/quicksand/700.ttf"),
  },
  mulish: {
    400: require("../../../../packages/ui/assets/fonts/mulish/400.ttf"),
    600: require("../../../../packages/ui/assets/fonts/mulish/600.ttf"),
    700: require("../../../../packages/ui/assets/fonts/mulish/700.ttf"),
  },
  "plus-jakarta-sans": {
    400: require("../../../../packages/ui/assets/fonts/plus-jakarta-sans/400.ttf"),
    600: require("../../../../packages/ui/assets/fonts/plus-jakarta-sans/600.ttf"),
    700: require("../../../../packages/ui/assets/fonts/plus-jakarta-sans/700.ttf"),
  },
  "work-sans": {
    400: require("../../../../packages/ui/assets/fonts/work-sans/400.ttf"),
    600: require("../../../../packages/ui/assets/fonts/work-sans/600.ttf"),
    700: require("../../../../packages/ui/assets/fonts/work-sans/700.ttf"),
  },
  manrope: {
    400: require("../../../../packages/ui/assets/fonts/manrope/400.ttf"),
    600: require("../../../../packages/ui/assets/fonts/manrope/600.ttf"),
    700: require("../../../../packages/ui/assets/fonts/manrope/700.ttf"),
  },
  "josefin-sans": {
    400: require("../../../../packages/ui/assets/fonts/josefin-sans/400.ttf"),
    600: require("../../../../packages/ui/assets/fonts/josefin-sans/600.ttf"),
    700: require("../../../../packages/ui/assets/fonts/josefin-sans/700.ttf"),
  },
  comfortaa: {
    400: require("../../../../packages/ui/assets/fonts/comfortaa/400.ttf"),
    600: require("../../../../packages/ui/assets/fonts/comfortaa/600.ttf"),
    700: require("../../../../packages/ui/assets/fonts/comfortaa/700.ttf"),
  },
  "baloo-2": {
    400: require("../../../../packages/ui/assets/fonts/baloo-2/400.ttf"),
    600: require("../../../../packages/ui/assets/fonts/baloo-2/600.ttf"),
    700: require("../../../../packages/ui/assets/fonts/baloo-2/700.ttf"),
  },
  "maven-pro": {
    400: require("../../../../packages/ui/assets/fonts/maven-pro/400.ttf"),
    600: require("../../../../packages/ui/assets/fonts/maven-pro/600.ttf"),
    700: require("../../../../packages/ui/assets/fonts/maven-pro/700.ttf"),
  },
  "exo-2": {
    400: require("../../../../packages/ui/assets/fonts/exo-2/400.ttf"),
    600: require("../../../../packages/ui/assets/fonts/exo-2/600.ttf"),
    700: require("../../../../packages/ui/assets/fonts/exo-2/700.ttf"),
  },
  "ibm-plex-sans": {
    400: require("../../../../packages/ui/assets/fonts/ibm-plex-sans/400.ttf"),
    600: require("../../../../packages/ui/assets/fonts/ibm-plex-sans/600.ttf"),
    700: require("../../../../packages/ui/assets/fonts/ibm-plex-sans/700.ttf"),
  },
  "space-grotesk": {
    400: require("../../../../packages/ui/assets/fonts/space-grotesk/400.ttf"),
    600: require("../../../../packages/ui/assets/fonts/space-grotesk/600.ttf"),
    700: require("../../../../packages/ui/assets/fonts/space-grotesk/700.ttf"),
  },
  merriweather: {
    400: require("../../../../packages/ui/assets/fonts/merriweather/400.ttf"),
    600: require("../../../../packages/ui/assets/fonts/merriweather/600.ttf"),
    700: require("../../../../packages/ui/assets/fonts/merriweather/700.ttf"),
  },
  "jetbrains-mono": {
    400: require("../../../../packages/ui/assets/fonts/jetbrains-mono/400.ttf"),
    600: require("../../../../packages/ui/assets/fonts/jetbrains-mono/600.ttf"),
    700: require("../../../../packages/ui/assets/fonts/jetbrains-mono/700.ttf"),
  },
};
