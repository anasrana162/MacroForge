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
import { useKeyboardHeight } from '../../../hooks/useKeyboardHeight';
import { LayoutMetrics, useStyles } from '../../../hooks/useStyles';
import { useMacroStore } from '../../../store/macroStore';
import { MacroDefinition } from '../../../types/macro';

interface MacroPickerModalProps {
  visible: boolean;
  onlyActionBlocks: boolean;
  selectedId: string;
  onCancel: () => void;
  onSelect: (macro: MacroDefinition) => void;
}

export const MacroPickerModal: React.FC<MacroPickerModalProps> = ({
  visible,
  onlyActionBlocks,
  selectedId,
  onCancel,
  onSelect,
}) => {
  const { styles, colors, height } = useStyles(themeStyles);
  const keyboardHeight = useKeyboardHeight();
  const macros = useMacroStore((s) => s.macros);
  const [query, setQuery] = useState('');

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    return macros.filter((m) => {
      if (Boolean(m.isActionBlock) !== onlyActionBlocks) return false;
      return !q || m.name.toLowerCase().includes(q) || m.category.toLowerCase().includes(q);
    });
  }, [macros, onlyActionBlocks, query]);

  const sheetHeight = Math.max(260, Math.min(height * 0.78, height - keyboardHeight - 48));

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onCancel}>
      <View style={[styles.backdrop, { paddingBottom: keyboardHeight }]}>
        <View style={[styles.sheet, { height: sheetHeight }]}>
          <View style={styles.header}>
            <Text style={styles.title}>
              {onlyActionBlocks ? 'Select Action Block' : 'Select Macro'}
            </Text>
            <TouchableOpacity onPress={onCancel} style={styles.closeBtn}>
              <Text style={styles.closeText}>Close</Text>
            </TouchableOpacity>
          </View>

          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={onlyActionBlocks ? 'Search action blocks...' : 'Search macros...'}
            placeholderTextColor={colors.textMuted}
            style={styles.searchInput}
          />

          <FlatList
            data={items}
            keyExtractor={(item) => item.id}
            style={styles.list}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => {
              const selected = item.id === selectedId;
              return (
                <TouchableOpacity
                  style={[styles.row, selected && styles.rowSelected]}
                  onPress={() => onSelect(item)}>
                  <View style={styles.rowInfo}>
                    <Text style={styles.name}>{item.name}</Text>
                    <Text style={styles.sub}>
                      {item.category} • {item.actions.length} actions
                    </Text>
                  </View>
                  {selected ? <CheckIcon color={colors.primary} size={18} /> : null}
                </TouchableOpacity>
              );
            }}
            ListEmptyComponent={
              <Text style={styles.empty}>
                {onlyActionBlocks
                  ? 'No Action Blocks created yet. Create one from Home -> Action Blocks.'
                  : 'No saved macros found.'}
              </Text>
            }
          />
        </View>
      </View>
    </Modal>
  );
};

const themeStyles = (colors: ColorTheme, _layout: LayoutMetrics) =>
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
      marginBottom: 10,
    },
    list: {
      flex: 1,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: colors.surface,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 12,
      marginBottom: 8,
    },
    rowSelected: {
      borderColor: colors.primary,
      backgroundColor: colors.primarySoft,
    },
    rowInfo: {
      flex: 1,
      marginRight: 10,
    },
    name: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.text,
    },
    sub: {
      fontSize: 12,
      color: colors.textMuted,
      marginTop: 2,
    },
    empty: {
      textAlign: 'center',
      color: colors.textMuted,
      marginTop: 28,
      paddingHorizontal: 16,
      fontSize: 13,
    },
  }) as const;
