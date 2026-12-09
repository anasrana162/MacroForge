import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Modal,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { CheckIcon } from '../../../assets/icons';
import { ColorTheme } from '../../../constants/color';
import {
  POPULAR_SYSTEM_SETTINGS,
  SystemSettingPreset,
} from '../../../constants/systemSettingsPresets';
import { useKeyboardHeight } from '../../../hooks/useKeyboardHeight';
import { LayoutMetrics, useStyles } from '../../../hooks/useStyles';

interface SystemSettingPickerModalProps {
  visible: boolean;
  selectedKey: string;
  onCancel: () => void;
  onSelect: (preset: SystemSettingPreset) => void;
}

export const SystemSettingPickerModal: React.FC<SystemSettingPickerModalProps> = ({
  visible,
  selectedKey,
  onCancel,
  onSelect,
}) => {
  const { styles, colors, height } = useStyles(themeStyles);
  const keyboardHeight = useKeyboardHeight();
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return POPULAR_SYSTEM_SETTINGS;
    return POPULAR_SYSTEM_SETTINGS.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.key.toLowerCase().includes(q) ||
        p.table.toLowerCase().includes(q) ||
        p.tooltip.toLowerCase().includes(q),
    );
  }, [query]);

  const sheetHeight = Math.max(260, Math.min(height * 0.85, height - keyboardHeight - 48));

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onCancel}>
      <View style={[styles.backdrop, { paddingBottom: keyboardHeight }]}>
        <View style={[styles.sheet, { height: sheetHeight }]}>
          <View style={styles.header}>
            <Text style={styles.title}>Popular System Settings</Text>
            <TouchableOpacity onPress={onCancel} style={styles.closeBtn}>
              <Text style={styles.closeText}>Close</Text>
            </TouchableOpacity>
          </View>

          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search setting (e.g., developer, dark, timeout)..."
            placeholderTextColor={colors.textMuted}
            style={styles.searchInput}
          />

          <FlatList
            data={filtered}
            keyExtractor={(item) => item.id}
            style={styles.list}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => {
              const isSelected = item.key === selectedKey;
              return (
                <TouchableOpacity
                  style={[styles.card, isSelected && styles.cardSelected]}
                  onPress={() => onSelect(item)}
                  activeOpacity={0.8}>
                  <View style={styles.cardTop}>
                    <View style={styles.titleWrap}>
                      <Text style={styles.itemTitle}>{item.title}</Text>
                      <Text style={styles.keyTag}>
                        {item.table.toUpperCase()} • {item.key}
                      </Text>
                    </View>
                    {isSelected ? <CheckIcon color={colors.primary} size={18} /> : null}
                  </View>
                  <View style={styles.tooltipBox}>
                    <Text style={styles.tooltipText}>{item.tooltip}</Text>
                  </View>
                </TouchableOpacity>
              );
            }}
          />
        </View>
      </View>
    </Modal>
  );
};

const themeStyles = (colors: ColorTheme, layout: LayoutMetrics) =>
  ({
    backdrop: {
      flex: 1,
      backgroundColor: colors.overlay,
      justifyContent: 'flex-end',
    },
    sheet: {
      backgroundColor: colors.card,
      borderTopLeftRadius: 20,
      borderTopRightRadius: 20,
      borderTopWidth: 1,
      borderColor: colors.border,
      padding: 16,
      height: layout.height * 0.85,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 12,
    },
    title: {
      fontSize: 18,
      fontWeight: '700',
      color: colors.text,
    },
    closeBtn: {
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 8,
      backgroundColor: colors.input,
    },
    closeText: {
      color: colors.textSecondary,
      fontWeight: '600',
      fontSize: 13,
    },
    searchInput: {
      backgroundColor: colors.input,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      paddingHorizontal: 14,
      paddingVertical: 10,
      color: colors.text,
      fontSize: 14,
      marginBottom: 12,
    },
    list: {
      flex: 1,
    },
    card: {
      backgroundColor: colors.surface,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 12,
      marginBottom: 10,
    },
    cardSelected: {
      borderColor: colors.primary,
      backgroundColor: colors.primarySoft,
    },
    cardTop: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      marginBottom: 8,
    },
    titleWrap: {
      flex: 1,
      marginRight: 8,
    },
    itemTitle: {
      fontSize: 15,
      fontWeight: '700',
      color: colors.text,
    },
    keyTag: {
      fontSize: 11,
      color: colors.primary,
      fontWeight: '600',
      marginTop: 2,
    },
    tooltipBox: {
      backgroundColor: colors.input,
      borderRadius: 8,
      paddingHorizontal: 10,
      paddingVertical: 8,
    },
    tooltipText: {
      fontSize: 12,
      color: colors.textSecondary,
      lineHeight: 17,
    },
  }) as const;
