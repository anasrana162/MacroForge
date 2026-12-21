import React from 'react';
import { Modal, Text, TouchableOpacity, View } from 'react-native';
import { ColorTheme } from '../../../constants/color';
import { LayoutMetrics, useStyles } from '../../../hooks/useStyles';
import { MacroDefinition } from '../../../types/macro';

interface PinShortcutModalProps {
  visible: boolean;
  macro: MacroDefinition | null;
  onCancel: () => void;
  onSelectMode: (mode: 'run' | 'open') => void;
}

export const PinShortcutModal: React.FC<PinShortcutModalProps> = ({
  visible,
  macro,
  onCancel,
  onSelectMode,
}) => {
  const { styles } = useStyles(themeStyles);
  if (!macro) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.title}>Pin &ldquo;{macro.name}&rdquo; to Home</Text>
          <Text style={styles.subtitle}>
            Choose what happens when you tap this icon on your home screen:
          </Text>

          <TouchableOpacity
            style={styles.primaryOption}
            activeOpacity={0.85}
            onPress={() => onSelectMode('run')}>
            <Text style={styles.primaryOptionTitle}>Run Macro Silently (Recommended)</Text>
            <Text style={styles.primaryOptionDesc}>
              Executes this macro&apos;s actions right away in the background without opening
              MacroForge.
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.secondaryOption}
            activeOpacity={0.85}
            onPress={() => onSelectMode('open')}>
            <Text style={styles.secondaryOptionTitle}>Open Macro in Editor</Text>
            <Text style={styles.secondaryOptionDesc}>
              Creates a shortcut that opens MacroForge directly to this macro&apos;s edit screen.
            </Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.cancelBtn} onPress={onCancel}>
            <Text style={styles.cancelText}>Cancel</Text>
          </TouchableOpacity>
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
      justifyContent: 'center',
      padding: 22,
    },
    card: {
      backgroundColor: colors.card,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      padding: 18,
      gap: 10,
    },
    title: {
      fontSize: 16,
      fontWeight: '800',
      color: colors.text,
    },
    subtitle: {
      fontSize: 12.5,
      color: colors.textSecondary,
      lineHeight: 18,
      marginBottom: 4,
    },
    primaryOption: {
      backgroundColor: colors.primary,
      borderRadius: 13,
      padding: 14,
      gap: 4,
    },
    primaryOptionTitle: {
      fontSize: 14,
      fontWeight: '800',
      color: colors.textInverse,
    },
    primaryOptionDesc: {
      fontSize: 12,
      color: colors.textInverse,
      opacity: 0.9,
      lineHeight: 16,
    },
    secondaryOption: {
      backgroundColor: colors.surface,
      borderRadius: 13,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      padding: 14,
      gap: 4,
    },
    secondaryOptionTitle: {
      fontSize: 14,
      fontWeight: '800',
      color: colors.text,
    },
    secondaryOptionDesc: {
      fontSize: 12,
      color: colors.textSecondary,
      lineHeight: 16,
    },
    cancelBtn: {
      paddingVertical: 10,
      alignItems: 'center',
      marginTop: 2,
    },
    cancelText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.textMuted,
    },
  }) as const;
