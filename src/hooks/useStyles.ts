import { useMemo } from 'react';
import {
  ImageStyle,
  StyleSheet,
  TextStyle,
  useWindowDimensions,
  ViewStyle,
} from 'react-native';
import { Colors, ColorTheme } from '../constants/color';
import { useThemeStore } from '../store/themeStore';

type NamedStyles<T> = { [P in keyof T]: ViewStyle | TextStyle | ImageStyle };

export interface LayoutMetrics {
  width: number;
  height: number;
  scale: number;
}

export function useStyles<T extends NamedStyles<T>>(
  styleCreator: (colors: ColorTheme, layout: LayoutMetrics) => T,
) {
  const isDarkTheme = useThemeStore((state) => state.isDarkTheme);
  const { width, height } = useWindowDimensions();
  const colors = isDarkTheme ? Colors.dark : Colors.light;

  const styles = useMemo(() => {
    const layout: LayoutMetrics = {
      width,
      height,
      scale: Math.min(width / 375, 1.25),
    };
    return StyleSheet.create(styleCreator(colors, layout));
  }, [colors, width, height, styleCreator]);

  return {
    styles,
    colors,
    isDarkTheme,
    width,
    height,
  };
}
