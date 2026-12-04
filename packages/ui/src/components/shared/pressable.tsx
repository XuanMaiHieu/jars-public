import { type ReactNode, useState } from "react";
import {
  Pressable as RNPressable,
  type PressableProps as RNPressableProps,
  type StyleProp,
  type ViewStyle,
} from "react-native";

export interface PressState {
  pressed: boolean;
  hovered: boolean;
}

export interface PressableProps
  extends Omit<RNPressableProps, "style" | "children"> {
  style?: StyleProp<ViewStyle> | ((s: PressState) => StyleProp<ViewStyle>);
  children?: ReactNode;
}

/**
 * Pressable whose function-style is resolved here, so the native view always
 * gets a plain style object. On Android the RN function-style form lost
 * layout props (row wrapped, FAB mispositioned, background missing).
 */
export function Pressable({
  style,
  onPressIn,
  onPressOut,
  onHoverIn,
  onHoverOut,
  ...rest
}: PressableProps) {
  const [pressed, setPressed] = useState(false);
  const [hovered, setHovered] = useState(false);
  const resolved =
    typeof style === "function" ? style({ pressed, hovered }) : style;
  return (
    <RNPressable
      {...rest}
      style={resolved}
      onPressIn={(e) => {
        setPressed(true);
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        setPressed(false);
        onPressOut?.(e);
      }}
      onHoverIn={(e) => {
        setHovered(true);
        onHoverIn?.(e);
      }}
      onHoverOut={(e) => {
        setHovered(false);
        onHoverOut?.(e);
      }}
    />
  );
}
