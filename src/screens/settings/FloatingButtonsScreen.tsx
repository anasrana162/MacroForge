import React, { useState } from 'react';
import {
  FlatList,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { TrashIcon } from '../../assets/icons';
import { AppHeader } from '../../components/AppHeader';
import { ColorTheme } from '../../constants/color';
import { LayoutMetrics, useStyles } from '../../hooks/useStyles';
import { MacroEngineBridge } from '../../native/MacroEngineBridge';
import { MacroPickerModal } from '../macros/components/MacroPickerModal';
import { useMacroStore } from '../../store/macroStore';
import { useNavigationStore } from '../../store/navigationStore';
import { useToastStore } from '../../store/toastStore';

const SWATCH_COLORS = ['#EF233C', '#18181D', '#2563EB', '#16A34A', '#D97706'];

export const FloatingButtonsScreen: React.FC = () => {
  const { styles, colors } = useStyles(themeStyles);
  const floatingButtons = useMacroStore((s) => s.floatingButtons);
  const macros = useMacroStore((s) => s.macros);
  const overlayGranted = useMacroStore((s) => s.permissions.overlay);
  const saveFloatingButton = useMacroStore((s) => s.saveFloatingButton);
  const deleteFloatingButton = useMacroStore((s) => s.deleteFloatingButton);
  const goBack = useNavigationStore((s) => s.goBack);
  const showToast = useToastStore((s) => s.showToast);

  const [label, setLabel] = useState('');
  const [macroId, setMacroId] = useState('');
  const [macroName, setMacroName] = useState('');
  const [color, setColor] = useState(SWATCH_COLORS[0]);
  const [pickerOpen, setPickerOpen] = useState(false);

  const handleAdd = async () => {
    const cleanLabel = label.trim().slice(0, 4).toUpperCase();
    if (!cleanLabel) {
      showToast('Enter a short 1-4 char label (e.g. BANK)', 'warning');
      return;
    }
    if (!macroId) {
      showToast('Select a macro to trigger', 'warning');
      return;
    }
    await saveFloatingButton({
      id: `fab_${Date.now().toString(36)}`,
      label: cleanLabel,
      macroId,
      color,
      enabled: true,
      x: 40,
      y: 280,
    });
    setLabel('');
    setMacroId('');
    setMacroName('');
  };

  return (
    <View style={styles.root}>
      <AppHeader
        title="Floating Buttons"
        subtitle="Draggable overlay triggers over any app"
        onBack={goBack}
      />

      {!overlayGranted ? (
        <TouchableOpacity
          style={styles.banner}
          onPress={() => MacroEngineBridge.openPermissionSettings('overlay')}>
          <Text style={styles.bannerText}>
            Display Over Other Apps permission is OFF — Tap here to enable
          </Text>
        </TouchableOpacity>
      ) : null}

      <View style={styles.formCard}>
        <TextInput
          value={label}
          onChangeText={setLabel}
          placeholder="Short button text (1-4 chars, e.g. BANK, MUTE)"
          placeholderTextColor={colors.textMuted}
          maxLength={4}
          style={styles.input}
        />

        <TouchableOpacity style={styles.pickerBtn} onPress={() => setPickerOpen(true)}>
          <Text style={macroId ? styles.pickerVal : styles.pickerPlaceholder}>
            {macroName || 'Select Macro to Run'}
          </Text>
          <Text style={styles.pickerAction}>Choose</Text>
        </TouchableOpacity>

        <View style={styles.swatchRow}>
          {SWATCH_COLORS.map((hex) => {
            const active = color === hex;
            return (
              <TouchableOpacity
                key={hex}
                onPress={() => setColor(hex)}
                style={[
                  styles.swatch,
                  { backgroundColor: hex },
                  active && styles.swatchActive,
                ]}
              />
            );
          })}
        </View>

        <TouchableOpacity style={styles.addBtn} onPress={handleAdd}>
          <Text style={styles.addBtnText}>Add Floating Button</Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={floatingButtons}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => {
          const linked = macros.find((m) => m.id === item.macroId);
          return (
            <View style={styles.row}>
              <View style={[styles.previewCircle, { backgroundColor: item.color }]}>
                <Text style={styles.previewText}>{item.label}</Text>
              </View>
              <View style={styles.rowInfo}>
                <Text style={styles.rowTitle}>{linked?.name ?? 'Unknown Macro'}</Text>
                <Text style={styles.rowSub}>Tap floating pill to run • Drag to move</Text>
              </View>
              <Switch
                value={item.enabled}
                onValueChange={(enabled) => saveFloatingButton({ ...item, enabled })}
                trackColor={{ false: colors.border, true: colors.primary }}
                thumbColor={colors.textInverse}
              />
              <TouchableOpacity onPress={() => deleteFloatingButton(item.id)} hitSlop={8}>
                <TrashIcon color={colors.error} size={18} />
              </TouchableOpacity>
            </View>
          );
        }}
        ListEmptyComponent={
          <Text style={styles.empty}>No floating trigger buttons added yet.</Text>
        }
      />

      <MacroPickerModal
        visible={pickerOpen}
        onlyActionBlocks={false}
        selectedId={macroId}
        onCancel={() => setPickerOpen(false)}
        onSelect={(m) => {
          setMacroId(m.id);
          setMacroName(m.name);
          setPickerOpen(false);
        }}
      />
    </View>
  );
};

const themeStyles = (colors: ColorTheme, _layout: LayoutMetrics) =>
  ({
    root: {
      flex: 1,
      backgroundColor: colors.background,
    },
    banner: {
      marginHorizontal: 16,
      marginTop: 12,
      backgroundColor: colors.primarySoft,
      borderWidth: 1,
      borderColor: colors.primary,
      borderRadius: 12,
      padding: 12,
    },
    bannerText: {
      color: colors.primary,
      fontSize: 12,
      fontWeight: '700',
    },
    formCard: {
      margin: 16,
      backgroundColor: colors.card,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 14,
      gap: 10,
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
    },
    pickerVal: {
      color: colors.text,
      fontSize: 14,
      fontWeight: '600',
    },
    pickerPlaceholder: {
      color: colors.textMuted,
      fontSize: 14,
    },
    pickerAction: {
      color: colors.primary,
      fontWeight: '700',
      fontSize: 13,
    },
    swatchRow: {
      flexDirection: 'row',
      gap: 12,
      paddingVertical: 4,
    },
    swatch: {
      width: 30,
      height: 30,
      borderRadius: 15,
      borderWidth: 2,
      borderColor: 'transparent',
    },
    swatchActive: {
      borderColor: colors.text,
    },
    addBtn: {
      backgroundColor: colors.primary,
      borderRadius: 10,
      paddingVertical: 11,
      alignItems: 'center',
    },
    addBtnText: {
      color: colors.textInverse,
      fontWeight: '700',
      fontSize: 14,
    },
    list: {
      paddingHorizontal: 16,
      paddingBottom: 28,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: colors.card,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 12,
      marginBottom: 8,
    },
    previewCircle: {
      width: 40,
      height: 40,
      borderRadius: 20,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1.5,
      borderColor: colors.textInverse,
    },
    previewText: {
      color: colors.textInverse,
      fontSize: 10,
      fontWeight: '800',
    },
    rowInfo: {
      flex: 1,
    },
    rowTitle: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.text,
    },
    rowSub: {
      fontSize: 11,
      color: colors.textMuted,
      marginTop: 2,
    },
    empty: {
      textAlign: 'center',
      color: colors.textMuted,
      marginTop: 24,
    },
  }) as const;
