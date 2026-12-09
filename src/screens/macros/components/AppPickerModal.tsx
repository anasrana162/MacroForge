import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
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
import { MacroEngineBridge } from '../../../native/MacroEngineBridge';
import { InstalledApp } from '../../../types/macro';

interface AppPickerModalProps {
  visible: boolean;
  selectedPackages: string[];
  multiSelect?: boolean;
  allowEmpty?: boolean;
  onCancel: () => void;
  onSelect: (apps: InstalledApp[]) => void;
}

export const AppPickerModal: React.FC<AppPickerModalProps> = ({
  visible,
  selectedPackages,
  multiSelect = false,
  allowEmpty = false,
  onCancel,
  onSelect,
}) => {
  const { styles, colors, height } = useStyles(themeStyles);
  const keyboardHeight = useKeyboardHeight();
  const [apps, setApps] = useState<InstalledApp[]>([]);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState('');
  const [draftSelected, setDraftSelected] = useState<string[]>([]);

  useEffect(() => {
    if (!visible) return;
    setQuery('');
    setDraftSelected(selectedPackages);

    if (apps.length > 0) return;
    let active = true;
    const load = async () => {
      if (!MacroEngineBridge.isAvailable()) return;
      setLoading(true);
      try {
        const list = await MacroEngineBridge.getInstalledApps();
        if (active) setApps(list);
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [visible, selectedPackages, apps.length]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = !q
      ? [...apps]
      : apps.filter(
          (a) =>
            a.label.toLowerCase().includes(q) || a.packageName.toLowerCase().includes(q),
        );
    // Keep initially selected apps near top when not searching
    if (!q && selectedPackages.length > 0) {
      const selSet = new Set(selectedPackages);
      list.sort((a, b) => {
        const aSel = selSet.has(a.packageName) ? 0 : 1;
        const bSel = selSet.has(b.packageName) ? 0 : 1;
        if (aSel !== bSel) return aSel - bSel;
        return a.label.localeCompare(b.label);
      });
    }
    return list;
  }, [apps, query, selectedPackages]);

  const handleRowPress = (app: InstalledApp) => {
    if (!multiSelect) {
      onSelect([app]);
      return;
    }
    setDraftSelected((prev) =>
      prev.includes(app.packageName)
        ? prev.filter((p) => p !== app.packageName)
        : [...prev, app.packageName],
    );
  };

  const handleConfirmMulti = () => {
    const selSet = new Set(draftSelected);
    const chosen = apps.filter((a) => selSet.has(a.packageName));
    // Preserve any pre-selected packages even if not in loaded apps list
    const chosenSet = new Set(chosen.map((c) => c.packageName));
    for (const pkg of draftSelected) {
      if (!chosenSet.has(pkg)) {
        chosen.push({ label: pkg, packageName: pkg, isSystem: false });
      }
    }
    onSelect(chosen);
  };

  const sheetHeight = Math.max(260, Math.min(height * 0.84, height - keyboardHeight - 48));

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onCancel}>
      <View style={[styles.backdrop, { paddingBottom: keyboardHeight }]}>
        <View style={[styles.sheet, { height: sheetHeight }]}>
          <View style={styles.header}>
            <Text style={styles.title}>
              {multiSelect
                ? `Select Apps (${draftSelected.length})`
                : 'Select Application'}
            </Text>
            <TouchableOpacity onPress={onCancel} style={styles.closeBtn}>
              <Text style={styles.closeText}>Close</Text>
            </TouchableOpacity>
          </View>

          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search apps by name or package..."
            placeholderTextColor={colors.textMuted}
            style={styles.searchInput}
          />

          {allowEmpty ? (
            <TouchableOpacity
              style={[styles.row, draftSelected.length === 0 && styles.rowSelected]}
              onPress={() => {
                if (multiSelect) {
                  setDraftSelected([]);
                } else {
                  onSelect([]);
                }
              }}>
              <View style={styles.rowInfo}>
                <Text style={styles.appName}>Any App (No Filter)</Text>
                <Text style={styles.appPkg}>Match notifications from all apps</Text>
              </View>
              {draftSelected.length === 0 ? (
                <CheckIcon color={colors.primary} size={18} />
              ) : null}
            </TouchableOpacity>
          ) : null}

          {loading ? (
            <View style={styles.loadingBox}>
              <ActivityIndicator color={colors.primary} />
              <Text style={styles.loadingText}>Loading installed apps...</Text>
            </View>
          ) : (
            <FlatList
              data={filtered}
              keyExtractor={(item) => item.packageName}
              style={styles.list}
              keyboardShouldPersistTaps="handled"
              renderItem={({ item }) => {
                const isSelected = draftSelected.includes(item.packageName);
                return (
                  <TouchableOpacity
                    style={[styles.row, isSelected && styles.rowSelected]}
                    onPress={() => handleRowPress(item)}>
                    <View style={styles.rowInfo}>
                      <Text style={styles.appName} numberOfLines={1}>
                        {item.label}
                      </Text>
                      <Text style={styles.appPkg} numberOfLines={1}>
                        {item.packageName}
                      </Text>
                    </View>
                    {isSelected ? <CheckIcon color={colors.primary} size={18} /> : null}
                  </TouchableOpacity>
                );
              }}
              ListEmptyComponent={
                <Text style={styles.emptyText}>No apps match "{query}".</Text>
              }
            />
          )}

          {multiSelect ? (
            <View style={styles.footer}>
              <TouchableOpacity
                style={styles.clearBtn}
                onPress={() => setDraftSelected([])}>
                <Text style={styles.clearText}>Clear</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.doneBtn} onPress={handleConfirmMulti}>
                <Text style={styles.doneText}>
                  Done ({draftSelected.length})
                </Text>
              </TouchableOpacity>
            </View>
          ) : null}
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
      paddingHorizontal: 12,
      paddingVertical: 11,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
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
    appName: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.text,
    },
    appPkg: {
      fontSize: 11,
      color: colors.textMuted,
      marginTop: 2,
    },
    loadingBox: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 10,
    },
    loadingText: {
      color: colors.textMuted,
      fontSize: 13,
    },
    emptyText: {
      textAlign: 'center',
      color: colors.textMuted,
      marginTop: 32,
      fontSize: 13,
    },
    footer: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      gap: 10,
      paddingTop: 10,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    clearBtn: {
      paddingHorizontal: 16,
      paddingVertical: 11,
      borderRadius: 10,
      backgroundColor: colors.input,
    },
    clearText: {
      color: colors.textSecondary,
      fontWeight: '600',
      fontSize: 14,
    },
    doneBtn: {
      flex: 1,
      paddingVertical: 11,
      borderRadius: 10,
      backgroundColor: colors.primary,
      alignItems: 'center',
    },
    doneText: {
      color: colors.textInverse,
      fontWeight: '700',
      fontSize: 14,
    },
  }) as const;
