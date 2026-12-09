import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { BackIcon, BrandLogoIcon } from '../assets/icons';
import { ColorTheme } from '../constants/color';
import { LayoutMetrics, useStyles } from '../hooks/useStyles';
import { PatternBackdrop } from './PatternBackdrop';

interface AppHeaderProps {
  title: string;
  subtitle?: string;
  showBrandMark?: boolean;
  onBack?: () => void;
  rightElement?: React.ReactNode;
}

export const AppHeader: React.FC<AppHeaderProps> = ({
  title,
  subtitle,
  showBrandMark = false,
  onBack,
  rightElement,
}) => {
  const { styles, colors } = useStyles(themeStyles);

  return (
    <View style={styles.container}>
      <PatternBackdrop variant="dots" />
      <View style={styles.leftRow}>
        {onBack ? (
          <TouchableOpacity onPress={onBack} style={styles.backBtn} hitSlop={10}>
            <BackIcon color={colors.text} size={22} />
          </TouchableOpacity>
        ) : showBrandMark ? (
          <View style={styles.brandWrap}>
            <BrandLogoIcon
              color={colors.text}
              accentColor={colors.primary}
              size={28}
            />
          </View>
        ) : null}
        <View style={styles.titleBox}>
          <Text style={styles.title} numberOfLines={1}>
            {title}
          </Text>
          {subtitle ? (
            <Text style={styles.subtitle} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
      </View>
      {rightElement ? <View style={styles.rightBox}>{rightElement}</View> : null}
      <View style={styles.crimsonAccentLine} />
    </View>
  );
};

const themeStyles = (colors: ColorTheme, _layout: LayoutMetrics) =>
  ({
    container: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      paddingVertical: 14,
      backgroundColor: colors.surface,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      overflow: 'hidden',
    },
    leftRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flex: 1,
      marginRight: 12,
    },
    backBtn: {
      marginRight: 12,
      padding: 4,
    },
    brandWrap: {
      marginRight: 10,
      width: 36,
      height: 36,
      borderRadius: 10,
      backgroundColor: colors.cardElevated,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      alignItems: 'center',
      justifyContent: 'center',
    },
    titleBox: {
      flex: 1,
    },
    title: {
      fontSize: 19,
      fontWeight: '800',
      letterSpacing: 0.4,
      color: colors.text,
    },
    subtitle: {
      fontSize: 11,
      fontWeight: '600',
      letterSpacing: 0.5,
      textTransform: 'uppercase',
      color: colors.textMuted,
      marginTop: 2,
    },
    rightBox: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    crimsonAccentLine: {
      position: 'absolute',
      bottom: 0,
      left: 0,
      width: 56,
      height: 2,
      backgroundColor: colors.primary,
    },
  }) as const;
