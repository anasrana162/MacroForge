import React, { useEffect, useState } from 'react';
import {
  Modal,
  ScrollView,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { ColorTheme } from '../../../constants/color';
import { findDescriptor, MAGIC_TEXT_TOKENS } from '../../../constants/registry';
import { useKeyboardHeight } from '../../../hooks/useKeyboardHeight';
import { LayoutMetrics, useStyles } from '../../../hooks/useStyles';
import { ComponentNode } from '../../../types/macro';
import { AppPickerModal } from './AppPickerModal';
import { GeofencePickerModal } from './GeofencePickerModal';
import { MacroPickerModal } from './MacroPickerModal';
import { ModePickerModal } from './ModePickerModal';
import { SystemSettingPickerModal } from './SystemSettingPickerModal';
import { SystemSettingPresetField } from './SystemSettingPresetField';
import { WifiPickerModal } from './WifiPickerModal';

interface ConfigFormModalProps {
  visible: boolean;
  node: ComponentNode | null;
  macroTriggers?: ComponentNode[];
  onCancel: () => void;
  onSave: (config: Record<string, unknown>) => void;
}

const STRUCTURAL_ACTIONS = new Set([
  'action.if_clause',
  'action.else_if_clause',
  'action.else_clause',
  'action.end_if',
  'action.loop_repeat',
  'action.loop_while',
  'action.end_loop',
]);

export const ConfigFormModal: React.FC<ConfigFormModalProps> = ({
  visible,
  node,
  macroTriggers = [],
  onCancel,
  onSave,
}) => {
  const { styles, colors, height } = useStyles(themeStyles);
  const keyboardHeight = useKeyboardHeight();
  const [config, setConfig] = useState<Record<string, unknown>>({});
  const [appPickerField, setAppPickerField] = useState<{
    key: string;
    allowEmpty?: boolean;
    multiSelect?: boolean;
  } | null>(null);
  const [settingPickerOpen, setSettingPickerOpen] = useState(false);
  const [macroPickerField, setMacroPickerField] = useState<{
    key: string;
    onlyActionBlocks: boolean;
  } | null>(null);
  const [wifiPickerKey, setWifiPickerKey] = useState<string | null>(null);
  const [modePickerField, setModePickerField] = useState<{
    key: string;
    allowEmpty?: boolean;
  } | null>(null);
  const [geofencePickerKey, setGeofencePickerKey] = useState<string | null>(null);

  useEffect(() => {
    if (node) {
      setConfig({ ...node.config });
    }
  }, [node]);

  if (!node) return null;
  const descriptor = findDescriptor(node.type);
  if (!descriptor) return null;

  const setField = (key: string, val: unknown) => {
    setConfig((prev) => ({ ...prev, [key]: val }));
  };

  const appendMagicToken = (key: string, token: string) => {
    setConfig((prev) => ({ ...prev, [key]: `${String(prev[key] ?? '')}${token}` }));
  };

  const handleDone = () => {
    const normalized: Record<string, unknown> = { ...config };
    for (const field of descriptor.fields) {
      if (field.type === 'number') {
        const raw = normalized[field.key];
        const parsed = typeof raw === 'number' ? raw : parseFloat(String(raw ?? ''));
        normalized[field.key] = Number.isFinite(parsed) ? parsed : field.defaultValue;
      }
    }
    onSave(normalized);
  };

  const selectedPickerPackages: string[] = (() => {
    if (!appPickerField) return [];
    const val = config[appPickerField.key];
    if (appPickerField.multiSelect) {
      if (Array.isArray(val)) return val as string[];
      return config.packageName ? [String(config.packageName)] : [];
    }
    return val ? [String(val)] : [];
  })();

  const sheetMaxHeight = Math.max(240, height - keyboardHeight - 48);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onCancel}>
      <View style={[styles.backdrop, { paddingBottom: keyboardHeight }]}>
        <View style={[styles.sheet, { maxHeight: sheetMaxHeight }]}>
          <Text style={styles.title}>{descriptor.title}</Text>
          <Text style={styles.subtitle}>{descriptor.subtitle}</Text>

          <ScrollView
            style={styles.scroll}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}>
            {descriptor.kind === 'action' &&
            macroTriggers.length >= 2 &&
            !STRUCTURAL_ACTIONS.has(descriptor.type) ? (
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Run Only When Triggered By</Text>
                <View style={styles.optionWrap}>
                  <TouchableOpacity
                    style={[
                      styles.optionChip,
                      !config.onlyForTriggerId && styles.optionChipActive,
                    ]}
                    onPress={() => setField('onlyForTriggerId', '')}>
                    <Text
                      style={[
                        styles.optionText,
                        !config.onlyForTriggerId && styles.optionTextActive,
                      ]}>
                      Any Trigger
                    </Text>
                  </TouchableOpacity>
                  {macroTriggers.map((trig, idx) => {
                    const trigDesc = findDescriptor(trig.type);
                    const trigLabel = trigDesc
                      ? `${idx + 1}. ${trigDesc.summarize(trig.config)}`
                      : `Trigger ${idx + 1}`;
                    const selected = String(config.onlyForTriggerId ?? '') === trig.id;
                    return (
                      <TouchableOpacity
                        key={trig.id}
                        style={[styles.optionChip, selected && styles.optionChipActive]}
                        onPress={() => setField('onlyForTriggerId', trig.id)}>
                        <Text
                          style={[
                            styles.optionText,
                            selected && styles.optionTextActive,
                          ]}
                          numberOfLines={1}>
                          {trigLabel}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            ) : null}

            {descriptor.fields.map((field) => {
              const current = config[field.key] ?? field.defaultValue;

              if (field.type === 'boolean') {
                return (
                  <View key={field.key} style={styles.switchRow}>
                    <Text style={styles.label}>{field.label}</Text>
                    <Switch
                      value={Boolean(current)}
                      onValueChange={(v) => setField(field.key, v)}
                      trackColor={{ false: colors.border, true: colors.primary }}
                      thumbColor={colors.textInverse}
                    />
                  </View>
                );
              }

              if (field.type === 'modePicker') {
                const selected = String(current ?? '');
                return (
                  <View key={field.key} style={styles.fieldGroup}>
                    <Text style={styles.label}>{field.label}</Text>
                    <TouchableOpacity
                      style={styles.pickerBtn}
                      onPress={() =>
                        setModePickerField({
                          key: field.key,
                          allowEmpty: field.allowEmpty,
                        })
                      }>
                      <View style={styles.pickerInfo}>
                        <Text
                          style={selected ? styles.pickerValue : styles.pickerPlaceholder}
                          numberOfLines={1}>
                          {selected || field.placeholder || 'Tap to select mode'}
                        </Text>
                      </View>
                      <Text style={styles.pickerChange}>Choose</Text>
                    </TouchableOpacity>
                  </View>
                );
              }

              if (field.type === 'geofencePicker') {
                const selectedId = String(current ?? '');
                const selectedName = String(config.geofenceName ?? '');
                return (
                  <View key={field.key} style={styles.fieldGroup}>
                    <Text style={styles.label}>{field.label}</Text>
                    <TouchableOpacity
                      style={styles.pickerBtn}
                      onPress={() => setGeofencePickerKey(field.key)}>
                      <View style={styles.pickerInfo}>
                        <Text
                          style={selectedId ? styles.pickerValue : styles.pickerPlaceholder}
                          numberOfLines={1}>
                          {selectedId
                            ? selectedName || selectedId
                            : field.placeholder || 'Tap to choose Geofence Zone'}
                        </Text>
                      </View>
                      <Text style={styles.pickerChange}>Choose</Text>
                    </TouchableOpacity>
                  </View>
                );
              }

              if (field.type === 'wifiPicker') {
                const raw = String(current ?? '').trim();
                const list = raw
                  ? raw
                      .split(',')
                      .map((s) => s.trim())
                      .filter(Boolean)
                  : [];
                const summary =
                  list.length === 0
                    ? field.placeholder || 'Any Wi-Fi (tap to pick)'
                    : list.length <= 2
                    ? list.join(', ')
                    : `${list.slice(0, 2).join(', ')} +${list.length - 2}`;
                return (
                  <View key={field.key} style={styles.fieldGroup}>
                    <Text style={styles.label}>{field.label}</Text>
                    <TouchableOpacity
                      style={styles.pickerBtn}
                      onPress={() => setWifiPickerKey(field.key)}>
                      <View style={styles.pickerInfo}>
                        <Text
                          style={
                            list.length > 0 ? styles.pickerValue : styles.pickerPlaceholder
                          }
                          numberOfLines={2}>
                          {summary}
                        </Text>
                        {list.length > 1 ? (
                          <Text style={styles.pickerPkg}>
                            {list.length} Wi-Fi networks selected
                          </Text>
                        ) : null}
                      </View>
                      <Text style={styles.pickerChange}>Choose</Text>
                    </TouchableOpacity>
                    {field.helperText ? (
                      <Text style={styles.helper}>{field.helperText}</Text>
                    ) : null}
                  </View>
                );
              }

              if (field.type === 'macroPicker' || field.type === 'actionBlockPicker') {
                const isBlock = field.type === 'actionBlockPicker';
                const nameKey = isBlock ? 'actionBlockName' : 'targetMacroName';
                const selectedName = String(config[nameKey] ?? '');
                const selectedId = String(current ?? '');
                return (
                  <View key={field.key} style={styles.fieldGroup}>
                    <Text style={styles.label}>{field.label}</Text>
                    <TouchableOpacity
                      style={styles.pickerBtn}
                      onPress={() =>
                        setMacroPickerField({ key: field.key, onlyActionBlocks: isBlock })
                      }>
                      <View style={styles.pickerInfo}>
                        <Text
                          style={
                            selectedId ? styles.pickerValue : styles.pickerPlaceholder
                          }
                          numberOfLines={1}>
                          {selectedId
                            ? selectedName || selectedId
                            : field.placeholder || 'Tap to choose'}
                        </Text>
                      </View>
                      <Text style={styles.pickerChange}>Choose</Text>
                    </TouchableOpacity>
                  </View>
                );
              }

              if (field.type === 'systemSettingPicker') {
                return (
                  <SystemSettingPresetField
                    key={field.key}
                    label={field.label}
                    placeholder={field.placeholder}
                    table={String(config.table ?? 'global')}
                    settingKey={String(config.key ?? '')}
                    currentValue={String(config.value ?? '')}
                    onOpenPicker={() => setSettingPickerOpen(true)}
                    onQuickValuePress={(val) => setField('value', val)}
                  />
                );
              }

              if (field.type === 'appPicker') {
                const isMulti = Boolean(field.multiSelect);
                const selectedPkgs: string[] = isMulti
                  ? Array.isArray(current)
                    ? (current as string[])
                    : config.packageName
                    ? [String(config.packageName)]
                    : []
                  : current
                  ? [String(current)]
                  : [];
                const selectedLabels: string[] = isMulti
                  ? Array.isArray(config.appLabels)
                    ? (config.appLabels as string[])
                    : config.appLabel
                    ? [String(config.appLabel)]
                    : []
                  : config.appLabel
                  ? [String(config.appLabel)]
                  : [];
                const displayNames =
                  selectedLabels.length > 0 ? selectedLabels : selectedPkgs;
                const summaryValue =
                  displayNames.length === 0
                    ? field.placeholder || 'Tap to choose an app'
                    : displayNames.length <= 2
                    ? displayNames.join(', ')
                    : `${displayNames.slice(0, 2).join(', ')} +${displayNames.length - 2}`;

                return (
                  <View key={field.key} style={styles.fieldGroup}>
                    <Text style={styles.label}>{field.label}</Text>
                    <TouchableOpacity
                      style={styles.pickerBtn}
                      onPress={() =>
                        setAppPickerField({
                          key: field.key,
                          allowEmpty: field.allowEmpty,
                          multiSelect: isMulti,
                        })
                      }>
                      <View style={styles.pickerInfo}>
                        <Text
                          style={
                            selectedPkgs.length > 0
                              ? styles.pickerValue
                              : styles.pickerPlaceholder
                          }
                          numberOfLines={2}>
                          {summaryValue}
                        </Text>
                        {selectedPkgs.length === 1 && selectedLabels.length === 1 ? (
                          <Text style={styles.pickerPkg} numberOfLines={1}>
                            {selectedPkgs[0]}
                          </Text>
                        ) : selectedPkgs.length > 1 ? (
                          <Text style={styles.pickerPkg}>
                            {selectedPkgs.length} apps selected
                          </Text>
                        ) : null}
                      </View>
                      <Text style={styles.pickerChange}>Choose</Text>
                    </TouchableOpacity>
                    {field.helperText ? (
                      <Text style={styles.helper}>{field.helperText}</Text>
                    ) : null}
                  </View>
                );
              }

              if (field.type === 'select' && field.options) {
                return (
                  <View key={field.key} style={styles.fieldGroup}>
                    <Text style={styles.label}>{field.label}</Text>
                    <View style={styles.optionWrap}>
                      {field.options.map((opt) => {
                        const selected = String(current) === opt.value;
                        return (
                          <TouchableOpacity
                            key={opt.value}
                            style={[styles.optionChip, selected && styles.optionChipActive]}
                            onPress={() => setField(field.key, opt.value)}>
                            <Text
                              style={[
                                styles.optionText,
                                selected && styles.optionTextActive,
                              ]}>
                              {opt.label}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>
                );
              }

              return (
                <View key={field.key} style={styles.fieldGroup}>
                  <Text style={styles.label}>{field.label}</Text>
                  <TextInput
                    value={String(current ?? '')}
                    onChangeText={(txt) =>
                      setField(
                        field.key,
                        field.type === 'number' ? txt.replace(/[^0-9.-]/g, '') : txt,
                      )
                    }
                    placeholder={field.placeholder}
                    placeholderTextColor={colors.textMuted}
                    keyboardType={field.type === 'number' ? 'decimal-pad' : 'default'}
                    multiline={field.type === 'multiline'}
                    style={[
                      styles.input,
                      field.type === 'multiline' && styles.multilineInput,
                    ]}
                  />
                  {field.helperText ? (
                    <Text style={styles.helper}>{field.helperText}</Text>
                  ) : null}
                  {field.supportsMagicText ? (
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      style={styles.magicRow}>
                      {MAGIC_TEXT_TOKENS.map((t) => (
                        <TouchableOpacity
                          key={t.token}
                          style={styles.magicChip}
                          onPress={() => appendMagicToken(field.key, t.token)}>
                          <Text style={styles.magicChipText}>{t.token}</Text>
                        </TouchableOpacity>
                      ))}
                    </ScrollView>
                  ) : null}
                </View>
              );
            })}
          </ScrollView>

          <View style={styles.footer}>
            <TouchableOpacity style={styles.cancelBtn} onPress={onCancel}>
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.saveBtn} onPress={handleDone}>
              <Text style={styles.saveText}>Done</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>

      <AppPickerModal
        visible={Boolean(appPickerField)}
        multiSelect={appPickerField?.multiSelect}
        selectedPackages={selectedPickerPackages}
        allowEmpty={appPickerField?.allowEmpty}
        onCancel={() => setAppPickerField(null)}
        onSelect={(selectedApps) => {
          if (appPickerField) {
            if (appPickerField.multiSelect) {
              setConfig((prev) => ({
                ...prev,
                [appPickerField.key]: selectedApps.map((a) => a.packageName),
                appLabels: selectedApps.map((a) => a.label),
                packageName: '',
                appLabel: '',
              }));
            } else {
              const first = selectedApps[0];
              setConfig((prev) => ({
                ...prev,
                [appPickerField.key]: first ? first.packageName : '',
                appLabel: first ? first.label : '',
              }));
            }
          }
          setAppPickerField(null);
        }}
      />

      <SystemSettingPickerModal
        visible={settingPickerOpen}
        selectedKey={String(config.key ?? '')}
        onCancel={() => setSettingPickerOpen(false)}
        onSelect={(preset) => {
          setConfig((prev) => ({
            ...prev,
            presetTitle: preset.title,
            table: preset.table,
            key: preset.key,
            valueType: preset.valueType,
            value: preset.defaultValue,
          }));
          setSettingPickerOpen(false);
        }}
      />
      <MacroPickerModal
        visible={Boolean(macroPickerField)}
        onlyActionBlocks={Boolean(macroPickerField?.onlyActionBlocks)}
        selectedId={
          macroPickerField ? String(config[macroPickerField.key] ?? '') : ''
        }
        onCancel={() => setMacroPickerField(null)}
        onSelect={(macro) => {
          if (macroPickerField) {
            const nameKey = macroPickerField.onlyActionBlocks
              ? 'actionBlockName'
              : 'targetMacroName';
            setConfig((prev) => ({
              ...prev,
              [macroPickerField.key]: macro.id,
              [nameKey]: macro.name,
            }));
          }
          setMacroPickerField(null);
        }}
      />
      <WifiPickerModal
        visible={Boolean(wifiPickerKey)}
        selectedSsids={
          wifiPickerKey
            ? String(config[wifiPickerKey] ?? '')
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean)
            : []
        }
        onCancel={() => setWifiPickerKey(null)}
        onSelect={(ssids) => {
          if (wifiPickerKey) {
            setField(wifiPickerKey, ssids.join(', '));
          }
          setWifiPickerKey(null);
        }}
      />
      <ModePickerModal
        visible={Boolean(modePickerField)}
        selectedMode={
          modePickerField ? String(config[modePickerField.key] ?? '') : ''
        }
        allowEmpty={modePickerField?.allowEmpty}
        onCancel={() => setModePickerField(null)}
        onSelect={(modeName) => {
          if (modePickerField) setField(modePickerField.key, modeName);
          setModePickerField(null);
        }}
      />

      <GeofencePickerModal
        visible={Boolean(geofencePickerKey)}
        selectedId={geofencePickerKey ? String(config[geofencePickerKey] ?? '') : ''}
        onCancel={() => setGeofencePickerKey(null)}
        onSelect={(zone) => {
          if (geofencePickerKey) {
            setConfig((prev) => ({
              ...prev,
              [geofencePickerKey]: zone.id,
              geofenceName: zone.name,
            }));
          }
          setGeofencePickerKey(null);
        }}
      />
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
      padding: 20,
    },
    title: {
      fontSize: 18,
      fontWeight: '700',
      color: colors.text,
    },
    subtitle: {
      fontSize: 13,
      color: colors.textMuted,
      marginTop: 4,
      marginBottom: 14,
    },
    scroll: {
      marginBottom: 14,
    },
    fieldGroup: {
      marginBottom: 14,
    },
    label: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.textSecondary,
      marginBottom: 6,
    },
    input: {
      backgroundColor: colors.input,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 10,
      color: colors.text,
      fontSize: 14,
    },
    multilineInput: {
      minHeight: 74,
      textAlignVertical: 'top',
    },
    helper: {
      fontSize: 11,
      color: colors.textMuted,
      marginTop: 4,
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
    pickerInfo: {
      flex: 1,
    },
    pickerValue: {
      color: colors.text,
      fontSize: 14,
      fontWeight: '600',
    },
    pickerPlaceholder: {
      color: colors.textMuted,
      fontSize: 14,
    },
    pickerPkg: {
      color: colors.textMuted,
      fontSize: 11,
      marginTop: 2,
    },
    pickerChange: {
      color: colors.primary,
      fontSize: 13,
      fontWeight: '700',
    },
    switchRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 14,
      paddingVertical: 4,
    },
    optionWrap: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    optionChip: {
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 10,
      backgroundColor: colors.input,
      borderWidth: 1,
      borderColor: colors.border,
    },
    optionChipActive: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    optionText: {
      fontSize: 13,
      color: colors.textSecondary,
      fontWeight: '600',
    },
    optionTextActive: {
      color: colors.textInverse,
    },
    magicRow: {
      marginTop: 8,
    },
    magicChip: {
      paddingHorizontal: 9,
      paddingVertical: 5,
      borderRadius: 8,
      backgroundColor: colors.primarySoft,
      marginRight: 6,
    },
    magicChipText: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.primary,
    },
    footer: {
      flexDirection: 'row',
      justifyContent: 'flex-end',
      gap: 10,
    },
    cancelBtn: {
      paddingHorizontal: 18,
      paddingVertical: 11,
      borderRadius: 10,
      backgroundColor: colors.input,
    },
    cancelText: {
      color: colors.text,
      fontWeight: '600',
      fontSize: 14,
    },
    saveBtn: {
      paddingHorizontal: 22,
      paddingVertical: 11,
      borderRadius: 10,
      backgroundColor: colors.primary,
    },
    saveText: {
      color: colors.textInverse,
      fontWeight: '700',
      fontSize: 14,
    },
  }) as const;
