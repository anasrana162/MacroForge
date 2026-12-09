import React, { useMemo, useState } from 'react';
import {
  Modal,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { PinIcon, PlusIcon } from '../../assets/icons';
import { AppHeader } from '../../components/AppHeader';
import { PatternBackdrop } from '../../components/PatternBackdrop';
import { ColorTheme } from '../../constants/color';
import {
  SETTINGS_SHORTCUT_PRESETS,
  SettingsShortcutPreset,
} from '../../constants/settingsShortcuts';
import { useKeyboardHeight } from '../../hooks/useKeyboardHeight';
import { LayoutMetrics, useStyles } from '../../hooks/useStyles';
import { FileManagerBridge } from '../../native/FileManagerBridge';
import { useNavigationStore } from '../../store/navigationStore';
import { useToastStore } from '../../store/toastStore';

export const SettingsShortcutsScreen: React.FC = () => {
  const { styles, colors } = useStyles(themeStyles);
  const goBack = useNavigationStore((s) => s.goBack);
  const showToast = useToastStore((s) => s.showToast);
  const keyboardHeight = useKeyboardHeight();

  const [query, setQuery] = useState('');
  const [showCustomModal, setShowCustomModal] = useState(false);
  const [customLabel, setCustomLabel] = useState('');
  const [customAction, setCustomAction] = useState('');
  const [customComponent, setCustomComponent] = useState('');

  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = SETTINGS_SHORTCUT_PRESETS.filter(
      (item) =>
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q),
    );
    const map = new Map<string, SettingsShortcutPreset[]>();
    filtered.forEach((item) => {
      const list = map.get(item.category) ?? [];
      list.push(item);
      map.set(item.category, list);
    });
    return Array.from(map.entries());
  }, [query]);

  const handleOpen = async (item: SettingsShortcutPreset) => {
    try {
      const ok = await FileManagerBridge.openSettingsTarget(item.action, item.component ?? '');
      if (!ok) {
        showToast('Screen unavailable on this Android build — opened main Settings', 'warning');
      }
    } catch (e) {
      showToast(`Failed to open: ${String(e)}`, 'error');
    }
  };

  const handlePin = async (item: SettingsShortcutPreset) => {
    try {
      const ok = await FileManagerBridge.pinSettingsShortcut(
        item.id,
        item.title,
        item.action,
        item.component ?? '',
      );
      if (ok) {
        showToast(`Shortcut prompt sent for "${item.title}"`, 'success');
      } else {
        showToast('Launcher does not support pinned shortcuts', 'warning');
      }
    } catch (e) {
      showToast(`Pin failed: ${String(e)}`, 'error');
    }
  };

  const handlePinCustom = async () => {
    const label = customLabel.trim();
    const action = customAction.trim();
    const comp = customComponent.trim();
    if (!label || (!action && !comp)) {
      showToast('Enter a label and an Intent Action or Component', 'warning');
      return;
    }
    try {
      const id = `custom_${Date.now().toString(36)}`;
      const ok = await FileManagerBridge.pinSettingsShortcut(id, label, action, comp);
      setShowCustomModal(false);
      setCustomLabel('');
      setCustomAction('');
      setCustomComponent('');
      showToast(
        ok ? `Pinned "${label}" shortcut prompt sent` : 'Launcher declined shortcut',
        ok ? 'success' : 'warning',
      );
    } catch (e) {
      showToast(`Custom pin failed: ${String(e)}`, 'error');
    }
  };

  return (
    <View style={styles.root}>
      <PatternBackdrop variant="grid" />
      <AppHeader
        title="Settings Shortcuts"
        subtitle="Open or pin buried Android settings to your Home Screen"
        onBack={goBack}
        rightElement={
          <TouchableOpacity style={styles.customBtn} onPress={() => setShowCustomModal(true)}>
            <PlusIcon color={colors.textInverse} size={15} />
            <Text style={styles.customBtnText}>Custom</Text>
          </TouchableOpacity>
        }
      />

      <View style={styles.searchWrap}>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search Developer, Navigation, DNS, History..."
          placeholderTextColor={colors.textMuted}
          style={styles.searchInput}
        />
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {grouped.map(([category, items]) => (
          <View key={category} style={styles.group}>
            <Text style={styles.groupTitle}>{category}</Text>
            {items.map((item) => (
              <View key={item.id} style={styles.card}>
                <TouchableOpacity
                  style={styles.cardBody}
                  activeOpacity={0.75}
                  onPress={() => handleOpen(item)}>
                  <Text style={styles.cardTitle}>{item.title}</Text>
                  <Text style={styles.cardSub}>{item.subtitle}</Text>
                </TouchableOpacity>

                <View style={styles.actions}>
                  <TouchableOpacity
                    style={styles.openBtn}
                    onPress={() => handleOpen(item)}>
                    <Text style={styles.openBtnText}>Open</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.pinBtn}
                    onPress={() => handlePin(item)}
                    hitSlop={6}>
                    <PinIcon color={colors.primary} size={16} />
                  </TouchableOpacity>
                </View>
              </View>
            ))}
          </View>
        ))}
      </ScrollView>

      <Modal
        visible={showCustomModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowCustomModal(false)}>
        <View style={[styles.backdrop, { paddingBottom: keyboardHeight }]}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>Pin Custom Android Settings</Text>
            <Text style={styles.sheetSub}>
              Enter an Android Settings Intent action or Activity component (e.g.,
              com.android.settings/.Settings$...)
            </Text>
            <TextInput
              value={customLabel}
              onChangeText={setCustomLabel}
              placeholder="Shortcut label (e.g., Nav Bar)"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
            />
            <TextInput
              value={customAction}
              onChangeText={setCustomAction}
              placeholder="Intent Action (e.g., android.settings.DISPLAY_SETTINGS)"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
              style={styles.input}
            />
            <TextInput
              value={customComponent}
              onChangeText={setCustomComponent}
              placeholder="Component optional (pkg/.Activity)"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
              style={styles.input}
            />
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setShowCustomModal(false)}>
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.saveBtn} onPress={handlePinCustom}>
                <Text style={styles.saveText}>Pin to Home</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const themeStyles = (colors: ColorTheme, _layout: LayoutMetrics) =>
  ({
    root: {
      flex: 1,
      backgroundColor: colors.background,
    },
    customBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: colors.primary,
      paddingHorizontal: 10,
      paddingVertical: 7,
      borderRadius: 10,
    },
    customBtnText: {
      color: colors.textInverse,
      fontSize: 12,
      fontWeight: '700',
    },
    searchWrap: {
      paddingHorizontal: 16,
      paddingTop: 10,
      paddingBottom: 6,
    },
    searchInput: {
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      paddingHorizontal: 14,
      paddingVertical: 9,
      color: colors.text,
      fontSize: 13,
    },
    content: {
      padding: 16,
      paddingTop: 8,
      paddingBottom: 32,
    },
    group: {
      marginBottom: 14,
    },
    groupTitle: {
      fontSize: 11,
      fontWeight: '800',
      letterSpacing: 1,
      textTransform: 'uppercase',
      color: colors.textMuted,
      marginBottom: 8,
    },
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.card,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 12,
      marginBottom: 8,
    },
    cardBody: {
      flex: 1,
      marginRight: 10,
    },
    cardTitle: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.text,
    },
    cardSub: {
      fontSize: 12,
      color: colors.textSecondary,
      marginTop: 2,
      lineHeight: 16,
    },
    actions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    openBtn: {
      backgroundColor: colors.cardElevated,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 8,
    },
    openBtnText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.text,
    },
    pinBtn: {
      width: 32,
      height: 32,
      borderRadius: 8,
      backgroundColor: colors.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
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
      gap: 10,
    },
    sheetTitle: {
      fontSize: 16,
      fontWeight: '800',
      color: colors.text,
    },
    sheetSub: {
      fontSize: 12,
      color: colors.textSecondary,
      lineHeight: 17,
    },
    input: {
      backgroundColor: colors.input,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 10,
      color: colors.text,
      fontSize: 13,
    },
    modalActions: {
      flexDirection: 'row',
      gap: 10,
      marginTop: 4,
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
