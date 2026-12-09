import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Modal,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { CheckIcon, PlusIcon } from '../../../assets/icons';
import { ColorTheme } from '../../../constants/color';
import { useKeyboardHeight } from '../../../hooks/useKeyboardHeight';
import { LayoutMetrics, useStyles } from '../../../hooks/useStyles';
import { useMacroStore } from '../../../store/macroStore';

interface ModePickerModalProps {
  visible: boolean;
  selectedMode: string;
  allowEmpty?: boolean;
  onCancel: () => void;
  onSelect: (modeName: string) => void;
}

export const ModePickerModal: React.FC<ModePickerModalProps> = ({
  visible,
  selectedMode,
  allowEmpty = false,
  onCancel,
  onSelect,
}) => {
  const { styles, colors, height } = useStyles(themeStyles);
  const keyboardHeight = useKeyboardHeight();
  const deviceModes = useMacroStore((s) => s.deviceModes);
  const [custom, setCustom] = useState('');

  const items = useMemo(() => {
    const q = custom.trim().toLowerCase();
    return deviceModes.filter((m) => !q || m.name.toLowerCase().includes(q));
  }, [deviceModes, custom]);

  const handleAddCustom = () => {
    const clean = custom.trim();
    if (!clean) return;
    setCustom('');
    onSelect(clean);
  };

  const sheetHeight = Math.max(260, Math.min(height * 0.78, height - keyboardHeight - 48));

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onCancel}>
      <View style={[styles.backdrop, { paddingBottom: keyboardHeight }]}>
        <View style={[styles.sheet, { height: sheetHeight }]}>
          <View style={styles.header}>
            <Text style={styles.title}>Select Device Mode</Text>
            <TouchableOpacity onPress={onCancel} style={styles.closeBtn}>
              <Text style={styles.closeText}>Close</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.inputRow}>
            <TextInput
              value={custom}
              onChangeText={setCustom}
              placeholder="Search or enter custom mode (e.g. Gym)..."
              placeholderTextColor={colors.textMuted}
              style={styles.searchInput}
              onSubmitEditing={handleAddCustom}
            />
            <TouchableOpacity style={styles.addBtn} onPress={handleAddCustom}>
              <PlusIcon color={colors.textInverse} size={18} />
            </TouchableOpacity>
          </View>

          {allowEmpty ? (
            <TouchableOpacity
              style={[styles.row, !selectedMode && styles.rowSelected]}
              onPress={() => onSelect('')}>
              <Text style={styles.name}>Any Mode Change</Text>
              {!selectedMode ? <CheckIcon color={colors.primary} size={18} /> : null}
            </TouchableOpacity>
          ) : null}

          <FlatList
            data={items}
            keyExtractor={(item) => item.id}
            style={styles.list}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => {
              const selected =
                item.name.toLowerCase() === selectedMode.trim().toLowerCase();
              return (
                <TouchableOpacity
                  style={[styles.row, selected && styles.rowSelected]}
                  onPress={() => onSelect(item.name)}>
                  <View style={styles.rowLeft}>
                    <Text style={styles.name}>{item.name}</Text>
                    <Text
                      style={[
                        styles.sourceTag,
                        item.source === 'SYSTEM' && styles.systemTag,
                      ]}>
                      {item.source === 'SYSTEM' ? 'DEVICE MODE' : 'MACROFORGE'}
                    </Text>
                  </View>
                  {selected ? <CheckIcon color={colors.primary} size={18} /> : null}
                </TouchableOpacity>
              );
            }}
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
    inputRow: {
      flexDirection: 'row',
      gap: 8,
      marginBottom: 10,
    },
    searchInput: {
      flex: 1,
      backgroundColor: colors.input,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: 10,
      color: colors.text,
      fontSize: 14,
    },
    addBtn: {
      width: 42,
      borderRadius: 12,
      backgroundColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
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
      paddingHorizontal: 12,
      paddingVertical: 12,
      marginBottom: 8,
    },
    rowSelected: {
      borderColor: colors.primary,
      backgroundColor: colors.primarySoft,
    },
    rowLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      flex: 1,
    },
    name: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.text,
    },
    sourceTag: {
      fontSize: 9,
      fontWeight: '800',
      color: colors.textMuted,
      backgroundColor: colors.input,
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: 5,
    },
    systemTag: {
      color: colors.primary,
      backgroundColor: colors.primarySoft,
    },
  }) as const;
