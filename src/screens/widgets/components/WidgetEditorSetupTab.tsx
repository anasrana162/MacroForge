import React from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import { ColorTheme } from '../../../constants/color';
import { CLOCK_STYLES } from '../../../constants/widgetTemplates';
import { LayoutMetrics, useStyles } from '../../../hooks/useStyles';
import { WidgetDesign, WidgetKind } from '../../../native/WidgetStudioBridge';

interface WidgetEditorSetupTabProps {
  draft: WidgetDesign;
  onUpdate: <K extends keyof WidgetDesign>(key: K, val: WidgetDesign[K]) => void;
}

const MODE_OPTIONS: { id: WidgetKind; title: string; subtitle: string }[] = [
  { id: 'control_panel', title: 'Control Panel', subtitle: 'Interactive buttons & toggles' },
  { id: 'clock', title: 'Custom Clock', subtitle: 'Nothing, OnePlus, Flip & more' },
  { id: 'status', title: 'Live Telemetry', subtitle: 'Bento HUD + battery gauge' },
];

const MAGIC_SHORTCUT_TOKENS = [
  '[mode]',
  '[battery]%',
  '[wifi_ssid]',
  '[storage_free]',
  '[hour]:[minute]',
  '[date]',
];

export const WidgetEditorSetupTab: React.FC<WidgetEditorSetupTabProps> = ({ draft, onUpdate }) => {
  const { styles, colors } = useStyles(themeStyles);

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Widget Name</Text>
        <TextInput
          value={draft.name}
          onChangeText={(txt) => onUpdate('name', txt)}
          placeholder="e.g., Office Deck, Nothing Clock"
          placeholderTextColor={colors.textMuted}
          style={styles.input}
        />
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Widget Type</Text>
        <View style={styles.modeList}>
          {MODE_OPTIONS.map((opt) => {
            const active = draft.kind === opt.id;
            return (
              <TouchableOpacity
                key={opt.id}
                style={[styles.modeRow, active && styles.modeRowActive]}
                activeOpacity={0.8}
                onPress={() => onUpdate('kind', opt.id)}>
                <View style={[styles.radioOuter, active && styles.radioOuterActive]}>
                  {active ? <View style={styles.radioInner} /> : null}
                </View>
                <View style={styles.modeTextCol}>
                  <Text style={[styles.modeTitle, active && styles.modeTitleActive]}>
                    {opt.title}
                  </Text>
                  <Text style={styles.modeSub}>{opt.subtitle}</Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {draft.kind === 'clock' ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Clock Face</Text>
          <View style={styles.styleGrid}>
            {CLOCK_STYLES.map((c) => {
              const active = (draft.clockStyle ?? 'nothing_dot') === c.id;
              return (
                <TouchableOpacity
                  key={c.id}
                  style={[styles.styleCard, active && styles.styleCardActive]}
                  activeOpacity={0.8}
                  onPress={() => onUpdate('clockStyle', c.id)}>
                  <Text style={[styles.styleName, active && styles.styleNameActive]}>
                    {c.label}
                  </Text>
                  <Text style={styles.styleDesc} numberOfLines={2}>
                    {c.desc}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      ) : null}

      {draft.kind === 'status' ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Telemetry Metrics (Magic Text)</Text>
          <Text style={styles.cardHint}>
            Use &ldquo;Label: Value&rdquo; on each line (up to 3 lines) to auto-build Bento HUD
            cards.
          </Text>
          <TextInput
            value={draft.magicTemplate ?? ''}
            onChangeText={(txt) => onUpdate('magicTemplate', txt)}
            multiline
            placeholder={'Mode: [mode] • [battery]%\nWi-Fi: [wifi_ssid]\nStorage Free: [storage_free]'}
            placeholderTextColor={colors.textMuted}
            style={[styles.input, styles.multiline]}
          />
          <View style={styles.tokenRow}>
            {MAGIC_SHORTCUT_TOKENS.map((tok) => (
              <TouchableOpacity
                key={tok}
                style={styles.tokenChip}
                onPress={() => onUpdate('magicTemplate', `${draft.magicTemplate ?? ''}${tok}`)}>
                <Text style={styles.tokenText}>{tok}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
};

const themeStyles = (colors: ColorTheme, _layout: LayoutMetrics) =>
  ({
    container: {
      gap: 14,
    },
    card: {
      backgroundColor: colors.card,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      padding: 14,
      gap: 10,
    },
    cardTitle: {
      fontSize: 11,
      fontWeight: '800',
      letterSpacing: 0.9,
      textTransform: 'uppercase',
      color: colors.textMuted,
    },
    cardHint: {
      fontSize: 12,
      color: colors.textSecondary,
      lineHeight: 17,
      marginTop: -4,
    },
    input: {
      backgroundColor: colors.input,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 11,
      paddingHorizontal: 13,
      paddingVertical: 11,
      color: colors.text,
      fontSize: 14,
      fontWeight: '600',
    },
    multiline: {
      minHeight: 84,
      textAlignVertical: 'top',
      fontWeight: '500',
    },
    modeList: {
      gap: 8,
    },
    modeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      backgroundColor: colors.surface,
      borderRadius: 11,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: 12,
      paddingVertical: 11,
    },
    modeRowActive: {
      borderColor: colors.primary,
      backgroundColor: colors.primarySoft,
    },
    radioOuter: {
      width: 18,
      height: 18,
      borderRadius: 9,
      borderWidth: 2,
      borderColor: colors.borderStrong,
      alignItems: 'center',
      justifyContent: 'center',
    },
    radioOuterActive: {
      borderColor: colors.primary,
    },
    radioInner: {
      width: 9,
      height: 9,
      borderRadius: 5,
      backgroundColor: colors.primary,
    },
    modeTextCol: {
      flex: 1,
    },
    modeTitle: {
      fontSize: 14,
      fontWeight: '800',
      color: colors.text,
    },
    modeTitleActive: {
      color: colors.text,
    },
    modeSub: {
      fontSize: 11,
      color: colors.textSecondary,
      marginTop: 2,
    },
    styleGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      rowGap: 9,
    },
    styleCard: {
      width: '48.5%',
      backgroundColor: colors.surface,
      borderRadius: 11,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 11,
      gap: 3,
    },
    styleCardActive: {
      borderColor: colors.primary,
      backgroundColor: colors.primarySoft,
    },
    styleName: {
      fontSize: 13,
      fontWeight: '800',
      color: colors.text,
    },
    styleNameActive: {
      color: colors.primary,
    },
    styleDesc: {
      fontSize: 11,
      color: colors.textSecondary,
      lineHeight: 15,
    },
    tokenRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 7,
    },
    tokenChip: {
      paddingHorizontal: 9,
      paddingVertical: 6,
      borderRadius: 8,
      backgroundColor: colors.primarySoft,
    },
    tokenText: {
      fontSize: 11,
      fontWeight: '800',
      color: colors.primary,
    },
  }) as const;
