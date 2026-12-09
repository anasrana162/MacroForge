import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { ColorTheme } from '../../../constants/color';
import {
  findSystemSettingPreset,
  SystemSettingPreset,
} from '../../../constants/systemSettingsPresets';
import { LayoutMetrics, useStyles } from '../../../hooks/useStyles';

interface SystemSettingPresetFieldProps {
  label: string;
  placeholder?: string;
  table: string;
  settingKey: string;
  currentValue: string;
  onOpenPicker: () => void;
  onQuickValuePress: (value: string) => void;
}

export const SystemSettingPresetField: React.FC<SystemSettingPresetFieldProps> = ({
  label,
  placeholder,
  table,
  settingKey,
  currentValue,
  onOpenPicker,
  onQuickValuePress,
}) => {
  const { styles } = useStyles(themeStyles);
  const preset: SystemSettingPreset | undefined = findSystemSettingPreset(table, settingKey);

  return (
    <View style={styles.group}>
      <Text style={styles.label}>{label}</Text>
      <TouchableOpacity style={styles.pickerBtn} onPress={onOpenPicker}>
        <View style={styles.info}>
          <Text style={preset ? styles.value : styles.placeholder} numberOfLines={1}>
            {preset ? preset.title : placeholder || 'Browse popular Android settings...'}
          </Text>
          {preset ? (
            <Text style={styles.sub} numberOfLines={1}>
              {preset.table.toUpperCase()} • {preset.key}
            </Text>
          ) : null}
        </View>
        <Text style={styles.action}>Browse</Text>
      </TouchableOpacity>

      {preset ? (
        <View style={styles.tooltipCard}>
          <Text style={styles.tooltipHeader}>How it works</Text>
          <Text style={styles.tooltipBody}>{preset.tooltip}</Text>
          <View style={styles.quickRow}>
            {preset.quickValues.map((qv) => {
              const active = currentValue === qv.value;
              return (
                <TouchableOpacity
                  key={qv.value}
                  style={[styles.quickChip, active && styles.quickChipActive]}
                  onPress={() => onQuickValuePress(qv.value)}>
                  <Text style={[styles.quickText, active && styles.quickTextActive]}>
                    {qv.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      ) : null}
    </View>
  );
};

const themeStyles = (colors: ColorTheme, _layout: LayoutMetrics) =>
  ({
    group: {
      marginBottom: 14,
    },
    label: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.textSecondary,
      marginBottom: 6,
    },
    pickerBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: colors.input,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 11,
      gap: 10,
    },
    info: {
      flex: 1,
    },
    value: {
      color: colors.text,
      fontSize: 14,
      fontWeight: '700',
    },
    placeholder: {
      color: colors.textMuted,
      fontSize: 14,
    },
    sub: {
      color: colors.primary,
      fontSize: 11,
      fontWeight: '600',
      marginTop: 2,
    },
    action: {
      color: colors.primary,
      fontSize: 13,
      fontWeight: '700',
    },
    tooltipCard: {
      marginTop: 10,
      backgroundColor: colors.primarySoft,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 11,
    },
    tooltipHeader: {
      fontSize: 11,
      fontWeight: '800',
      textTransform: 'uppercase',
      color: colors.primary,
      marginBottom: 4,
    },
    tooltipBody: {
      fontSize: 12,
      color: colors.textSecondary,
      lineHeight: 17,
    },
    quickRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
      marginTop: 10,
    },
    quickChip: {
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 8,
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
    },
    quickChipActive: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    quickText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    quickTextActive: {
      color: colors.textInverse,
    },
  }) as const;
