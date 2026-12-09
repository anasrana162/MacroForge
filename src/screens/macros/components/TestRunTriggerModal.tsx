import React from 'react';
import { Modal, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PlayIcon } from '../../../assets/icons';
import { ColorTheme } from '../../../constants/color';
import { findDescriptor } from '../../../constants/registry';
import { LayoutMetrics, useStyles } from '../../../hooks/useStyles';
import { MacroDefinition } from '../../../types/macro';

interface TestRunTriggerModalProps {
  visible: boolean;
  macro: MacroDefinition | null;
  onCancel: () => void;
  onSelectTrigger: (triggerId: string) => void;
}

export function hasTriggerBoundActions(macro: MacroDefinition): boolean {
  if (macro.triggers.length < 2) return false;
  return macro.actions.some((a) => {
    const bound = typeof a.config.onlyForTriggerId === 'string' ? a.config.onlyForTriggerId.trim() : '';
    return bound.length > 0;
  });
}

export const TestRunTriggerModal: React.FC<TestRunTriggerModalProps> = ({
  visible,
  macro,
  onCancel,
  onSelectTrigger,
}) => {
  const { styles, colors } = useStyles(themeStyles);
  const insets = useSafeAreaInsets();

  if (!macro) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <View style={[styles.sheet, { paddingBottom: Math.max(20, insets.bottom + 12) }]}>
          <Text style={styles.title}>Simulate Which Trigger?</Text>
          <Text style={styles.subtitle} numberOfLines={2}>
            &ldquo;{macro.name || 'Untitled Macro'}&rdquo; has actions bound to specific triggers.
            Pick one to test it accurately:
          </Text>

          <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
            {macro.triggers.map((trig, idx) => {
              const desc = findDescriptor(trig.type);
              const title = desc?.title ?? trig.type;
              const summary = desc ? desc.summarize(trig.config) : '';
              const boundCount = macro.actions.filter((a) => {
                const b =
                  typeof a.config.onlyForTriggerId === 'string'
                    ? a.config.onlyForTriggerId.trim()
                    : '';
                return b === '' || b === trig.id;
              }).length;

              return (
                <TouchableOpacity
                  key={trig.id}
                  style={styles.optionCard}
                  activeOpacity={0.75}
                  onPress={() => onSelectTrigger(trig.id)}>
                  <View style={styles.optionBody}>
                    <Text style={styles.optionTitle}>
                      {idx + 1}. {title}
                    </Text>
                    {summary ? (
                      <Text style={styles.optionSummary} numberOfLines={2}>
                        {summary}
                      </Text>
                    ) : null}
                    <Text style={styles.optionMeta}>
                      Runs {boundCount} action{boundCount === 1 ? '' : 's'}
                    </Text>
                  </View>
                  <View style={styles.playBadge}>
                    <PlayIcon color={colors.success} size={15} />
                  </View>
                </TouchableOpacity>
              );
            })}

            <TouchableOpacity
              style={styles.allOptionCard}
              activeOpacity={0.75}
              onPress={() => onSelectTrigger('')}>
              <View style={styles.optionBody}>
                <Text style={styles.allOptionTitle}>Run All Actions Unfiltered</Text>
                <Text style={styles.optionMeta}>
                  Executes all {macro.actions.length} actions in order
                </Text>
              </View>
            </TouchableOpacity>
          </ScrollView>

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
      justifyContent: 'flex-end',
    },
    sheet: {
      backgroundColor: colors.cardElevated,
      borderTopLeftRadius: 20,
      borderTopRightRadius: 20,
      borderTopWidth: 1,
      borderColor: colors.borderStrong,
      padding: 20,
      maxHeight: '75%',
    },
    title: {
      fontSize: 17,
      fontWeight: '800',
      color: colors.text,
      marginBottom: 4,
    },
    subtitle: {
      fontSize: 13,
      color: colors.textSecondary,
      marginBottom: 14,
      lineHeight: 18,
    },
    list: {
      marginBottom: 12,
    },
    optionCard: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.card,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 13,
      marginBottom: 8,
    },
    allOptionCard: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 13,
      marginTop: 4,
    },
    optionBody: {
      flex: 1,
      marginRight: 10,
    },
    optionTitle: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.text,
    },
    allOptionTitle: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.textSecondary,
    },
    optionSummary: {
      fontSize: 12,
      color: colors.textSecondary,
      marginTop: 2,
    },
    optionMeta: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.textMuted,
      marginTop: 4,
    },
    playBadge: {
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: colors.successSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    cancelBtn: {
      paddingVertical: 12,
      borderRadius: 12,
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
    },
    cancelText: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.textSecondary,
    },
  }) as const;
