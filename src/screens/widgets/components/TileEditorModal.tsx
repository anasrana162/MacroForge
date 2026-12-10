import React, { useEffect, useMemo, useState } from 'react';
import {
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { ColorTheme } from '../../../constants/color';
import { SETTINGS_SHORTCUT_PRESETS } from '../../../constants/settingsShortcuts';
import { QUICK_FOLDER_PATHS, TILE_TYPE_OPTIONS } from '../../../constants/widgetTemplates';
import { useKeyboardHeight } from '../../../hooks/useKeyboardHeight';
import { LayoutMetrics, useStyles } from '../../../hooks/useStyles';
import { WidgetTile, WidgetTileType } from '../../../native/WidgetStudioBridge';
import { useMacroStore } from '../../../store/macroStore';

interface TileEditorModalProps {
  visible: boolean;
  initialTile: WidgetTile | null;
  onCancel: () => void;
  onSave: (tile: WidgetTile) => void;
}

export const TileEditorModal: React.FC<TileEditorModalProps> = ({
  visible,
  initialTile,
  onCancel,
  onSave,
}) => {
  const { styles, colors } = useStyles(themeStyles);
  const keyboardHeight = useKeyboardHeight();

  const allMacros = useMacroStore((s) => s.macros);
  const macros = useMemo(() => allMacros.filter((m) => !m.isActionBlock), [allMacros]);
  const variables = useMacroStore((s) => s.variables);
  const deviceModes = useMacroStore((s) => s.deviceModes);

  const [type, setType] = useState<WidgetTileType>('macro');
  const [label, setLabel] = useState('');
  const [target, setTarget] = useState('');
  const [extra, setExtra] = useState('');
  const [span, setSpan] = useState<1 | 2 | 4>(1);

  useEffect(() => {
    if (!visible) return;
    if (initialTile) {
      setType(initialTile.type);
      setLabel(initialTile.label);
      setTarget(initialTile.target);
      setExtra(initialTile.extra ?? '');
      setSpan(initialTile.span ?? 1);
    } else {
      setType('macro');
      setLabel('');
      setTarget('');
      setExtra('');
      setSpan(1);
    }
  }, [visible, initialTile]);

  const handleSelectType = (next: WidgetTileType) => {
    setType(next);
    setTarget('');
    setExtra('');
    if (next === 'file_manager') {
      setLabel('File Manager');
      setTarget('/storage/emulated/0');
    } else if (next === 'banking') {
      setLabel('Banking Mode');
    } else if (next === 'mode') {
      setLabel('Office Mode');
      setTarget('Office');
    } else if (next === 'lock_screen') {
      setLabel('Lock Screen');
    } else if (next === 'ringer_cycle') {
      setLabel('Sound Mode');
      setTarget('cycle');
    } else if (next === 'system_volume') {
      setLabel('System Vol');
      setTarget('cycle');
    } else if (next === 'music_volume') {
      setLabel('Music Vol');
      setTarget('cycle');
    } else if (next === 'brightness') {
      setLabel('Brightness');
      setTarget('cycle');
    }
  };

  const handleDone = () => {
    const cleanLabel = label.trim() || 'Action';
    onSave({
      id: initialTile?.id ?? `tile_${Date.now().toString(36)}`,
      label: cleanLabel,
      type,
      target: target.trim(),
      extra: extra.trim() || undefined,
      span,
    });
  };

  const modeNames =
    deviceModes.length > 0
      ? deviceModes.map((m) => m.name)
      : ['Standard', 'Office', 'Home', 'Night', 'Driving'];

  if (!visible) return null;

  return (
    <View style={[styles.backdrop, { paddingBottom: keyboardHeight }]}>
        <View style={styles.sheet}>
          <Text style={styles.title}>{initialTile ? 'Edit Widget Tile' : 'Add Widget Tile'}</Text>

          <ScrollView style={styles.scroll} keyboardShouldPersistTaps="handled">
            <Text style={styles.label}>Tile Action Type</Text>
            <View style={styles.chipWrap}>
              {TILE_TYPE_OPTIONS.map((opt) => {
                const active = type === opt.type;
                return (
                  <TouchableOpacity
                    key={opt.type}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => handleSelectType(opt.type)}>
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={styles.label}>Button Label</Text>
            <TextInput
              value={label}
              onChangeText={setLabel}
              placeholder="Short label on widget (e.g., Office, Downloads)"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
            />

            <Text style={styles.label}>Tile Size Inside Widget</Text>
            <View style={styles.chipWrap}>
              {(
                [
                  { value: 1, label: '1× Normal' },
                  { value: 2, label: '2× Wide' },
                  { value: 4, label: 'Full Row' },
                ] as { value: 1 | 2 | 4; label: string }[]
              ).map((opt) => {
                const active = span === opt.value;
                return (
                  <TouchableOpacity
                    key={opt.value}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => setSpan(opt.value)}>
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {type === 'macro' ? (
              <>
                <Text style={styles.label}>Pick Macro</Text>
                <View style={styles.chipWrap}>
                  {macros.length === 0 ? (
                    <Text style={styles.muted}>No macros created yet.</Text>
                  ) : (
                    macros.map((m) => {
                      const active = target === m.id;
                      return (
                        <TouchableOpacity
                          key={m.id}
                          style={[styles.chip, active && styles.chipActive]}
                          onPress={() => {
                            setTarget(m.id);
                            if (!label.trim()) setLabel(m.name.slice(0, 16));
                          }}>
                          <Text style={[styles.chipText, active && styles.chipTextActive]}>
                            {m.name}
                          </Text>
                        </TouchableOpacity>
                      );
                    })
                  )}
                </View>
              </>
            ) : null}

            {type === 'folder' ? (
              <>
                <Text style={styles.label}>Quick Folder or Custom Path</Text>
                <View style={styles.chipWrap}>
                  {QUICK_FOLDER_PATHS.map((f) => {
                    const active = target === f.path;
                    return (
                      <TouchableOpacity
                        key={f.path}
                        style={[styles.chip, active && styles.chipActive]}
                        onPress={() => {
                          setTarget(f.path);
                          setLabel(f.label);
                        }}>
                        <Text style={[styles.chipText, active && styles.chipTextActive]}>
                          {f.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
                <TextInput
                  value={target}
                  onChangeText={setTarget}
                  placeholder="/storage/emulated/0/Download"
                  placeholderTextColor={colors.textMuted}
                  autoCapitalize="none"
                  style={styles.input}
                />
              </>
            ) : null}

            {type === 'settings' ? (
              <>
                <Text style={styles.label}>Pick Buried Android Setting</Text>
                <View style={styles.chipWrap}>
                  {SETTINGS_SHORTCUT_PRESETS.slice(0, 12).map((s) => {
                    const active = target === s.action && (extra || '') === (s.component || '');
                    return (
                      <TouchableOpacity
                        key={s.id}
                        style={[styles.chip, active && styles.chipActive]}
                        onPress={() => {
                          setTarget(s.action);
                          setExtra(s.component ?? '');
                          setLabel(s.title.slice(0, 16));
                        }}>
                        <Text style={[styles.chipText, active && styles.chipTextActive]}>
                          {s.title}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </>
            ) : null}

            {type === 'mode' ? (
              <>
                <Text style={styles.label}>Target Mode</Text>
                <View style={styles.chipWrap}>
                  {modeNames.map((m) => {
                    const active = target.toLowerCase() === m.toLowerCase();
                    return (
                      <TouchableOpacity
                        key={m}
                        style={[styles.chip, active && styles.chipActive]}
                        onPress={() => {
                          setTarget(m);
                          setLabel(m);
                        }}>
                        <Text style={[styles.chipText, active && styles.chipTextActive]}>{m}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </>
            ) : null}

            {type === 'var_toggle' || type === 'var_inc' ? (
              <>
                <Text style={styles.label}>Global Variable Name</Text>
                <View style={styles.chipWrap}>
                  {variables.map((v) => {
                    const active = target === v.name;
                    return (
                      <TouchableOpacity
                        key={v.name}
                        style={[styles.chip, active && styles.chipActive]}
                        onPress={() => {
                          setTarget(v.name);
                          if (!label.trim()) setLabel(v.name);
                        }}>
                        <Text style={[styles.chipText, active && styles.chipTextActive]}>
                          {v.name} ({v.type})
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
                <TextInput
                  value={target}
                  onChangeText={setTarget}
                  placeholder="Variable name (e.g., isAtOffice)"
                  placeholderTextColor={colors.textMuted}
                  autoCapitalize="none"
                  style={styles.input}
                />
              </>
            ) : null}

            {type === 'app' ? (
              <>
                <Text style={styles.label}>App Package Name</Text>
                <TextInput
                  value={target}
                  onChangeText={setTarget}
                  placeholder="com.whatsapp / com.google.android.youtube"
                  placeholderTextColor={colors.textMuted}
                  autoCapitalize="none"
                  style={styles.input}
                />
              </>
            ) : null}

            {type === 'ringer_cycle' ? (
              <>
                <Text style={styles.label}>Bell Action</Text>
                <View style={styles.chipWrap}>
                  {[
                    { value: 'cycle', label: 'Cycle (Sound → Vibrate → Silent)' },
                    { value: 'full', label: 'Full Volume (100%)' },
                    { value: 'vibrate', label: 'Vibrate Only' },
                    { value: 'silent', label: 'Silent' },
                  ].map((opt) => {
                    const active = (target || 'cycle') === opt.value;
                    return (
                      <TouchableOpacity
                        key={opt.value}
                        style={[styles.chip, active && styles.chipActive]}
                        onPress={() => setTarget(opt.value)}>
                        <Text style={[styles.chipText, active && styles.chipTextActive]}>
                          {opt.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </>
            ) : null}

            {type === 'system_volume' || type === 'music_volume' ? (
              <>
                <Text style={styles.label}>Tap Behavior</Text>
                <View style={styles.chipWrap}>
                  {[
                    { value: 'cycle', label: 'Step Levels + Show Slider' },
                    { value: 'slider', label: 'Open Android Volume Slider' },
                  ].map((opt) => {
                    const active = (target || 'cycle') === opt.value;
                    return (
                      <TouchableOpacity
                        key={opt.value}
                        style={[styles.chip, active && styles.chipActive]}
                        onPress={() => setTarget(opt.value)}>
                        <Text style={[styles.chipText, active && styles.chipTextActive]}>
                          {opt.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </>
            ) : null}

            {type === 'brightness' ? (
              <>
                <Text style={styles.label}>Tap Behavior</Text>
                <View style={styles.chipWrap}>
                  {[
                    { value: 'cycle', label: 'Cycle 15% → 45% → 75% → 100% → Auto' },
                    { value: 'auto', label: 'Toggle Auto Brightness' },
                  ].map((opt) => {
                    const active = (target || 'cycle') === opt.value;
                    return (
                      <TouchableOpacity
                        key={opt.value}
                        style={[styles.chip, active && styles.chipActive]}
                        onPress={() => setTarget(opt.value)}>
                        <Text style={[styles.chipText, active && styles.chipTextActive]}>
                          {opt.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </>
            ) : null}
          </ScrollView>

          <View style={styles.btnRow}>
            <TouchableOpacity style={styles.cancelBtn} onPress={onCancel}>
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.saveBtn} onPress={handleDone}>
              <Text style={styles.saveText}>Save Tile</Text>
            </TouchableOpacity>
          </View>
        </View>
    </View>
  );
};

const themeStyles = (colors: ColorTheme, _layout: LayoutMetrics) =>
  ({
    backdrop: {
      position: 'absolute',
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      zIndex: 60,
      elevation: 24,
      backgroundColor: colors.overlay,
      justifyContent: 'flex-end',
    },
    sheet: {
      backgroundColor: colors.cardElevated,
      borderTopLeftRadius: 20,
      borderTopRightRadius: 20,
      borderTopWidth: 1,
      borderColor: colors.borderStrong,
      padding: 18,
      maxHeight: '82%',
    },
    title: {
      fontSize: 16,
      fontWeight: '800',
      color: colors.text,
      marginBottom: 10,
    },
    scroll: {
      marginBottom: 12,
    },
    label: {
      fontSize: 11,
      fontWeight: '800',
      letterSpacing: 0.7,
      textTransform: 'uppercase',
      color: colors.textMuted,
      marginTop: 10,
      marginBottom: 6,
    },
    chipWrap: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
      marginBottom: 6,
    },
    chip: {
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 9,
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
    },
    chipActive: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    chipText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.textSecondary,
    },
    chipTextActive: {
      color: colors.textInverse,
    },
    input: {
      backgroundColor: colors.input,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 9,
      color: colors.text,
      fontSize: 13,
      marginTop: 4,
    },
    muted: {
      fontSize: 12,
      color: colors.textMuted,
    },
    btnRow: {
      flexDirection: 'row',
      gap: 10,
    },
    cancelBtn: {
      flex: 1,
      paddingVertical: 11,
      borderRadius: 10,
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
    },
    cancelText: {
      color: colors.textSecondary,
      fontWeight: '700',
      fontSize: 13,
    },
    saveBtn: {
      flex: 1,
      paddingVertical: 11,
      borderRadius: 10,
      backgroundColor: colors.primary,
      alignItems: 'center',
    },
    saveText: {
      color: colors.textInverse,
      fontWeight: '700',
      fontSize: 13,
    },
  }) as const;
