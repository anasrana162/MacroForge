import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { PatternBackdrop } from '../../../components/PatternBackdrop';
import { ColorTheme } from '../../../constants/color';
import { LayoutMetrics, useStyles } from '../../../hooks/useStyles';

interface QuickActionTileProps {
  title: string;
  subtitle: string;
  accentColor: string;
  highlighted?: boolean;
  icon: React.ReactNode;
  onPress: () => void;
}

export const QuickActionTile: React.FC<QuickActionTileProps> = ({
  title,
  subtitle,
  accentColor,
  highlighted = false,
  icon,
  onPress,
}) => {
  const { styles } = useStyles(themeStyles);

  return (
    <TouchableOpacity
      style={[styles.tile, highlighted && styles.tileHighlighted]}
      onPress={onPress}
      activeOpacity={0.75}>
      <PatternBackdrop variant="dots" />
      <View style={[styles.cornerTick, { backgroundColor: accentColor }]} />
      <View style={[styles.iconWrap, { borderColor: accentColor }]}>{icon}</View>
      <Text style={styles.title} numberOfLines={1}>
        {title}
      </Text>
      <Text style={styles.subtitle} numberOfLines={2}>
        {subtitle}
      </Text>
    </TouchableOpacity>
  );
};

const themeStyles = (colors: ColorTheme, _layout: LayoutMetrics) =>
  ({
    tile: {
      width: '48%',
      backgroundColor: colors.card,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 14,
      marginBottom: 12,
      overflow: 'hidden',
    },
    tileHighlighted: {
      borderColor: colors.primary,
    },
    cornerTick: {
      position: 'absolute',
      top: 0,
      right: 0,
      width: 22,
      height: 3,
    },
    iconWrap: {
      width: 38,
      height: 38,
      borderRadius: 10,
      borderWidth: 1.5,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 10,
    },
    title: {
      fontSize: 15,
      fontWeight: '800',
      color: colors.text,
      letterSpacing: 0.2,
    },
    subtitle: {
      fontSize: 12,
      color: colors.textMuted,
      marginTop: 4,
      lineHeight: 16,
    },
  }) as const;
