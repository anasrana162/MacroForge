import React from 'react';
import { ScrollView, Switch, Text, TouchableOpacity, View } from 'react-native';
import { ColorTheme } from '../../../constants/color';
import { WIDGET_ACCENTS, WIDGET_THEMES } from '../../../constants/widgetTemplates';
import { LayoutMetrics, useStyles } from '../../../hooks/useStyles';
import { WidgetDesign } from '../../../native/WidgetStudioBridge';

interface WidgetEditorStyleTabProps {
  draft: WidgetDesign;
  wallpaperHex: string;
  onUpdate: <K extends keyof WidgetDesign>(key: K, val: WidgetDesign[K]) => void;
}

const COLUMN_OPTIONS = [
  { val: 0, label: 'Auto' },
  { val: 2, label: '2' },
  { val: 3, label: '3' },
  { val: 4, label: '4' },
  { val: 5, label: '5' },
];

export const WidgetEditorStyleTab: React.FC<WidgetEditorStyleTabProps> = ({
  draft,
  wallpaperHex,
  onUpdate,
}) => {
  const { styles, colors } = useStyles(themeStyles);

  const hasPatternTheme =
    draft.theme === 'nothing_dots' ||
    draft.theme === 'crimson_grid' ||
    draft.theme === 'wallpaper_tint' ||
    draft.theme === 'obsidian';

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Card Theme</Text>
        <View style={styles.chipWrap}>
          {WIDGET_THEMES.map((t) => {
            const active = draft.theme === t.id;
            return (
              <TouchableOpacity
                key={t.id}
                style={[styles.pillChip, active && styles.pillChipActive]}
                activeOpacity={0.8}
                onPress={() => onUpdate('theme', t.id)}>
                <Text style={[styles.pillChipText, active && styles.pillChipTextActive]}>
                  {t.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {hasPatternTheme ? (
          <View style={styles.inlineDivider}>
            <ToggleRow
              label="Show Background Pattern"
              subtitle="Dots, grid lines, or diagonal stripes"
              value={draft.showBackdropPattern !== false}
              onChange={(v) => onUpdate('showBackdropPattern', v)}
              isLast
            />
          </View>
        ) : null}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Accent Color</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.swatchRow}>
          {WIDGET_ACCENTS.map((a) => {
            const active = draft.accentColor.toLowerCase() === a.hex.toLowerCase();
            const swatchColor = a.hex === 'wallpaper' ? wallpaperHex : a.hex;
            return (
              <TouchableOpacity
                key={a.hex}
                style={[styles.swatchItem, active && styles.swatchItemActive]}
                activeOpacity={0.8}
                onPress={() => onUpdate('accentColor', a.hex)}>
                <View
                  style={[
                    styles.swatchRing,
                    active && { borderColor: colors.primary },
                  ]}>
                  <View style={[styles.swatchCircle, { backgroundColor: swatchColor }]} />
                </View>
                <Text
                  style={[styles.swatchLabel, active && styles.swatchLabelActive]}
                  numberOfLines={1}>
                  {a.hex === 'wallpaper' ? 'Wallpaper' : a.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {draft.kind === 'control_panel' ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Grid & Layout</Text>
          <Text style={styles.subLabel}>Columns Per Row</Text>
          <View style={styles.segmentedRow}>
            {COLUMN_OPTIONS.map((opt) => {
              const active = (draft.columns ?? 0) === opt.val;
              return (
                <TouchableOpacity
                  key={opt.val}
                  style={[styles.segBtn, active && styles.segBtnActive]}
                  onPress={() => onUpdate('columns', opt.val)}>
                  <Text style={[styles.segText, active && styles.segTextActive]}>{opt.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={styles.inlineDivider}>
            <ToggleRow
              label="Dynamic Resize Rows"
              subtitle="Resizing taller reveals more tiles"
              value={draft.autoFitRows !== false}
              onChange={(v) => onUpdate('autoFitRows', v)}
              isLast
            />
          </View>
        </View>
      ) : null}

      {draft.kind === 'control_panel' ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Visibility (Show / Hide)</Text>
          <View style={styles.toggleGroup}>
            <ToggleRow
              label="Show Header Bar"
              subtitle="Hide entire top row for maximum tile space"
              value={draft.showHeader !== false}
              onChange={(v) => onUpdate('showHeader', v)}
            />
            {draft.showHeader !== false ? (
              <>
                <ToggleRow
                  label="Show Widget Title"
                  subtitle="Title label & status dot on top left"
                  value={draft.showTitle !== false}
                  onChange={(v) => onUpdate('showTitle', v)}
                />
                <ToggleRow
                  label="Show Mode Pill"
                  subtitle="Active mode badge (e.g. OFFICE / STANDARD)"
                  value={draft.showMode !== false}
                  onChange={(v) => onUpdate('showMode', v)}
                />
                <ToggleRow
                  label="Show EDIT Button"
                  subtitle="Quick-edit shortcut in top right"
                  value={draft.showEditButton !== false}
                  onChange={(v) => onUpdate('showEditButton', v)}
                />
              </>
            ) : null}
            <ToggleRow
              label="Show Tile Labels"
              subtitle="Main text label inside each button"
              value={draft.showTileLabels !== false}
              onChange={(v) => onUpdate('showTileLabels', v)}
            />
            <ToggleRow
              label="Show Tile Sub-Labels"
              subtitle="Secondary status/value below label"
              value={draft.showTileSubLabels !== false}
              onChange={(v) => onUpdate('showTileSubLabels', v)}
              isLast
            />
          </View>
        </View>
      ) : null}

      {draft.kind === 'status' ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Telemetry Display (Show / Hide)</Text>
          <View style={styles.toggleGroup}>
            <ToggleRow
              label="Show Header Bar"
              subtitle="Hide top bar so metric cards fill the widget"
              value={draft.showHeader !== false}
              onChange={(v) => onUpdate('showHeader', v)}
            />
            {draft.showHeader !== false ? (
              <>
                <ToggleRow
                  label="Show Widget Title"
                  value={draft.showTitle !== false}
                  onChange={(v) => onUpdate('showTitle', v)}
                />
                <ToggleRow
                  label="Show Active Mode Pill"
                  value={draft.showMode !== false}
                  onChange={(v) => onUpdate('showMode', v)}
                />
              </>
            ) : null}
            <ToggleRow
              label="Show Battery Ring Gauge"
              subtitle="Circular PWR ring on the right side"
              value={draft.showBattery !== false}
              onChange={(v) => onUpdate('showBattery', v)}
              isLast
            />
          </View>
        </View>
      ) : null}

      {draft.kind === 'clock' ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Clock Display</Text>
          <View style={styles.toggleGroup}>
            {(draft.clockStyle ?? 'nothing_dot') === 'nothing_dot' ? (
              <ToggleRow
                label="Unlit Grey Matrix Dots"
                subtitle="Hide for pure floating lit LEDs"
                value={draft.showUnlitDots !== false}
                onChange={(v) => onUpdate('showUnlitDots', v)}
              />
            ) : null}
            <ToggleRow
              label="24-Hour Clock"
              value={Boolean(draft.use24h)}
              onChange={(v) => onUpdate('use24h', v)}
            />
            <ToggleRow
              label="Show Date"
              value={draft.showDate !== false}
              onChange={(v) => onUpdate('showDate', v)}
            />
            <ToggleRow
              label="Show Battery %"
              value={draft.showBattery !== false}
              onChange={(v) => onUpdate('showBattery', v)}
            />
            <ToggleRow
              label="Show Active Mode"
              value={draft.showMode !== false}
              onChange={(v) => onUpdate('showMode', v)}
            />
            <ToggleRow
              label="Show Wi-Fi SSID"
              value={Boolean(draft.showWifi)}
              onChange={(v) => onUpdate('showWifi', v)}
              isLast
            />
          </View>
        </View>
      ) : null}
    </View>
  );
};

const ToggleRow: React.FC<{
  label: string;
  subtitle?: string;
  value: boolean;
  onChange: (v: boolean) => void;
  isLast?: boolean;
}> = ({ label, subtitle, value, onChange, isLast }) => {
  const { styles, colors } = useStyles(themeStyles);
  return (
    <View style={[styles.toggleRow, isLast && styles.toggleRowLast]}>
      <View style={styles.toggleTextCol}>
        <Text style={styles.toggleLabel}>{label}</Text>
        {subtitle ? <Text style={styles.toggleSub}>{subtitle}</Text> : null}
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ false: colors.border, true: colors.primary }}
        thumbColor={colors.textInverse}
      />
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
    subLabel: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.textSecondary,
      marginTop: -2,
    },
    chipWrap: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    pillChip: {
      paddingHorizontal: 13,
      paddingVertical: 8,
      borderRadius: 10,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    pillChipActive: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    pillChipText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.textSecondary,
    },
    pillChipTextActive: {
      color: colors.textInverse,
    },
    swatchRow: {
      gap: 10,
      paddingVertical: 2,
    },
    swatchItem: {
      alignItems: 'center',
      gap: 6,
      width: 64,
      paddingVertical: 6,
      borderRadius: 11,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    swatchItemActive: {
      borderColor: colors.primary,
      backgroundColor: colors.primarySoft,
    },
    swatchRing: {
      width: 30,
      height: 30,
      borderRadius: 15,
      borderWidth: 2,
      borderColor: colors.borderStrong,
      alignItems: 'center',
      justifyContent: 'center',
    },
    swatchCircle: {
      width: 22,
      height: 22,
      borderRadius: 11,
    },
    swatchLabel: {
      fontSize: 10,
      fontWeight: '700',
      color: colors.textSecondary,
    },
    swatchLabelActive: {
      color: colors.text,
      fontWeight: '800',
    },
    segmentedRow: {
      flexDirection: 'row',
      backgroundColor: colors.surface,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 3,
      gap: 3,
    },
    segBtn: {
      flex: 1,
      paddingVertical: 8,
      borderRadius: 8,
      alignItems: 'center',
    },
    segBtnActive: {
      backgroundColor: colors.primary,
    },
    segText: {
      fontSize: 12,
      fontWeight: '800',
      color: colors.textSecondary,
    },
    segTextActive: {
      color: colors.textInverse,
    },
    inlineDivider: {
      borderTopWidth: 1,
      borderColor: colors.border,
      paddingTop: 4,
      marginTop: 2,
    },
    toggleGroup: {
      marginTop: -4,
    },
    toggleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: 10,
      borderBottomWidth: 1,
      borderColor: colors.border,
      gap: 12,
    },
    toggleRowLast: {
      borderBottomWidth: 0,
      paddingBottom: 2,
    },
    toggleTextCol: {
      flex: 1,
    },
    toggleLabel: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.text,
    },
    toggleSub: {
      fontSize: 11,
      color: colors.textMuted,
      marginTop: 2,
    },
  }) as const;
