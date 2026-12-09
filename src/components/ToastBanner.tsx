import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ColorTheme } from '../constants/color';
import { LayoutMetrics, useStyles } from '../hooks/useStyles';
import { useToastStore } from '../store/toastStore';

export const ToastBanner: React.FC = () => {
  const { styles, colors } = useStyles(themeStyles);
  const insets = useSafeAreaInsets();
  const { visible, message, type, hideToast } = useToastStore();

  if (!visible || !message) return null;

  const accentColor =
    type === 'success'
      ? colors.success
      : type === 'error'
      ? colors.error
      : type === 'warning'
      ? colors.warning
      : colors.primary;

  return (
    <View style={[styles.wrapper, { top: insets.top + 8 }]} pointerEvents="box-none">
      <TouchableOpacity
        activeOpacity={0.9}
        onPress={hideToast}
        style={[styles.banner, { borderLeftColor: accentColor }]}>
        <Text style={styles.text} numberOfLines={3}>
          {message}
        </Text>
      </TouchableOpacity>
    </View>
  );
};

const themeStyles = (colors: ColorTheme, _layout: LayoutMetrics) =>
  ({
    wrapper: {
      position: 'absolute',
      top: 12,
      left: 16,
      right: 16,
      zIndex: 999,
      elevation: 12,
    },
    banner: {
      backgroundColor: colors.cardElevated,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      borderLeftWidth: 4,
      paddingHorizontal: 14,
      paddingVertical: 12,
    },
    text: {
      color: colors.text,
      fontSize: 13,
      fontWeight: '600',
    },
  }) as const;
