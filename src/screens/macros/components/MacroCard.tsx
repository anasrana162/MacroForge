import React from 'react';
import { Switch, Text, TouchableOpacity, View } from 'react-native';
import { PinIcon, PlayIcon, TrashIcon } from '../../../assets/icons';
import { ColorTheme } from '../../../constants/color';
import { findDescriptor } from '../../../constants/registry';
import { LayoutMetrics, useStyles } from '../../../hooks/useStyles';
import { MacroDefinition } from '../../../types/macro';

interface MacroCardProps {
  macro: MacroDefinition;
  onPress: () => void;
  onToggle: (enabled: boolean) => void;
  onTestRun: () => void;
  onPinShortcut: () => void;
  onDeletePress: () => void;
}

export const MacroCard: React.FC<MacroCardProps> = ({
  macro,
  onPress,
  onToggle,
  onTestRun,
  onPinShortcut,
  onDeletePress,
}) => {
  const { styles, colors } = useStyles(themeStyles);

  const triggerText =
    macro.triggers
      .map((t) => findDescriptor(t.type)?.title ?? t.type)
      .slice(0, 2)
      .join(', ') || 'No trigger (manual only)';

  const actionText =
    macro.actions
      .map((a) => findDescriptor(a.type)?.title ?? a.type)
      .slice(0, 2)
      .join(', ') || 'No actions';

  return (
    <TouchableOpacity style={styles.card} onPress={onPress} activeOpacity={0.8}>
      <View style={styles.topRow}>
        <View style={styles.titleWrap}>
          <Text style={styles.name} numberOfLines={1}>
            {macro.name}
          </Text>
          <Text style={styles.category}>{macro.category || 'General'}</Text>
        </View>
        <Switch
          value={macro.enabled}
          onValueChange={onToggle}
          trackColor={{ false: colors.border, true: colors.primary }}
          thumbColor={colors.textInverse}
        />
      </View>

      <View style={styles.metaRow}>
        <View style={[styles.dot, { backgroundColor: colors.trigger }]} />
        <Text style={styles.metaText} numberOfLines={1}>
          {triggerText}
        </Text>
      </View>

      <View style={styles.metaRow}>
        <View style={[styles.dot, { backgroundColor: colors.action }]} />
        <Text style={styles.metaText} numberOfLines={1}>
          {actionText}
        </Text>
      </View>

      <View style={styles.footer}>
        <Text style={styles.countText}>
          {macro.triggers.length}T • {macro.actions.length}A • {macro.constraints.length}C
        </Text>
        <View style={styles.iconActions}>
          <TouchableOpacity style={styles.iconBtn} onPress={onPinShortcut} hitSlop={8}>
            <PinIcon color={colors.primary} size={18} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.iconBtn} onPress={onTestRun} hitSlop={8}>
            <PlayIcon color={colors.success} size={18} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.iconBtn} onPress={onDeletePress} hitSlop={8}>
            <TrashIcon color={colors.error} size={18} />
          </TouchableOpacity>
        </View>
      </View>
    </TouchableOpacity>
  );
};

const themeStyles = (colors: ColorTheme, _layout: LayoutMetrics) =>
  ({
    card: {
      backgroundColor: colors.card,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 14,
      marginBottom: 12,
    },
    topRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 8,
    },
    titleWrap: {
      flex: 1,
      marginRight: 10,
    },
    name: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.text,
    },
    category: {
      fontSize: 11,
      color: colors.textMuted,
      marginTop: 2,
    },
    metaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: 4,
      gap: 8,
    },
    dot: {
      width: 7,
      height: 7,
      borderRadius: 4,
    },
    metaText: {
      fontSize: 13,
      color: colors.textSecondary,
      flex: 1,
    },
    footer: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: 10,
      paddingTop: 10,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    countText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textMuted,
    },
    iconActions: {
      flexDirection: 'row',
      gap: 14,
    },
    iconBtn: {
      padding: 4,
    },
  }) as const;
