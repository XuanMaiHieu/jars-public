import { useId } from "react";
import Svg, {
  ClipPath,
  Defs,
  G,
  Path,
  Rect,
  Text as SvgText,
} from "react-native-svg";
import {
  BRAND_COLORS,
  DEV_RIBBON,
  LOGO_CORNER_RADIUS,
  LOGO_JAR_STROKE_WIDTH,
  LOGO_PATHS,
  LOGO_VIEWBOX,
  type LogoRibbon,
} from "../../brand";

export interface JarsLogoProps {
  /** Cạnh vuông (px). */
  size: number;
  /** `dev` = dải chéo "DEV" ở góc trên phải (chỉ bản dev). */
  ribbon?: LogoRibbon | undefined;
}

/**
 * Logo Jars (app icon bo góc), vẽ từ nguồn chung `brand.ts`. Màu không đổi theo theme.
 * Chỉ để trang trí — nơi dùng luôn có chữ "Jars" bên cạnh nên không cần nhãn riêng.
 * Không truyền `accessible`/props accessibility cho <Svg>: trên web react-native-svg đẩy
 * thẳng xuống thẻ <svg> và React báo "Received `false` for a non-boolean attribute
 * `accessible`" (LogBox đỏ khi chạy dev, 18/11).
 */
export function JarsLogo({ size, ribbon }: JarsLogoProps) {
  // Mỗi logo một id riêng để nhiều logo trên cùng trang web không dùng nhầm clipPath của nhau.
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const clipId = `jars-logo-water-${uid}`;
  const frameId = `jars-logo-frame-${uid}`;
  return (
    <Svg
      width={size}
      height={size}
      viewBox={`0 0 ${LOGO_VIEWBOX} ${LOGO_VIEWBOX}`}
    >
      <Defs>
        <ClipPath id={clipId}>
          <Path d={LOGO_PATHS.waterClip} />
        </ClipPath>
        {ribbon === "dev" ? (
          <ClipPath id={frameId}>
            <Rect
              width={LOGO_VIEWBOX}
              height={LOGO_VIEWBOX}
              rx={LOGO_CORNER_RADIUS}
            />
          </ClipPath>
        ) : null}
      </Defs>
      <Rect
        width={LOGO_VIEWBOX}
        height={LOGO_VIEWBOX}
        rx={LOGO_CORNER_RADIUS}
        fill={BRAND_COLORS.navy}
      />
      <Path
        d={LOGO_PATHS.water}
        fill={BRAND_COLORS.water}
        clipPath={`url(#${clipId})`}
      />
      <Path d={LOGO_PATHS.drop} fill={BRAND_COLORS.gold} />
      <Path
        d={LOGO_PATHS.jar}
        fill="none"
        stroke={BRAND_COLORS.silver}
        strokeWidth={LOGO_JAR_STROKE_WIDTH}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {ribbon === "dev" ? (
        <G clipPath={`url(#${frameId})`}>
          <Path d={DEV_RIBBON.path} fill={BRAND_COLORS.devRibbon} />
          {/* Xoay bằng chuỗi `transform` của SVG trên <G>: prop `rotation`/`origin`
              sinh thuộc tính DOM không hợp lệ trên web (LogBox "Invalid DOM property"). */}
          <G
            transform={`rotate(${DEV_RIBBON.rotate} ${DEV_RIBBON.textX} ${DEV_RIBBON.textY})`}
          >
            <SvgText
              x={DEV_RIBBON.textX}
              y={DEV_RIBBON.baselineY}
              fill={BRAND_COLORS.devRibbonText}
              fontFamily="Arial, Helvetica, sans-serif"
              fontSize={DEV_RIBBON.fontSize}
              fontWeight="bold"
              textAnchor="middle"
            >
              {DEV_RIBBON.text}
            </SvgText>
          </G>
        </G>
      ) : null}
    </Svg>
  );
}
