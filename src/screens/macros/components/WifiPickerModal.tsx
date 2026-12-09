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
import { CheckIcon, PlusIcon } from '../../../assets/icons';
import { ColorTheme } from '../../../constants/color';
import { useKeyboardHeight } from '../../../hooks/useKeyboardHeight';
import { LayoutMetrics, useStyles } from '../../../hooks/useStyles';
import { MacroEngineBridge } from '../../../native/MacroEngineBridge';
import { WifiNetwork } from '../../../types/macro';

interface WifiPickerModalProps {
  visible: boolean;
  selectedSsids: string[];
  onCancel: () => void;
  onSelect: (ssids: string[]) => void;
}

export const WifiPickerModal: React.FC<WifiPickerModalProps> = ({
  visible,
  selectedSsids,
  onCancel,
  onSelect,
}) => {
  const { styles, colors, height } = useStyles(themeStyles);
  const keyboardHeight = useKeyboardHeight();
  const [networks, setNetworks] = useState<WifiNetwork[]>([]);
  const [loading, setLoading] = useState(false);
  const [customInput, setCustomInput] = useState('');
  const [draft, setDraft] = useState<string[]>([]);

  useEffect(() => {
    if (!visible) return;
    setCustomInput('');
    setDraft(selectedSsids);

    let active = true;
    const load = async () => {
      if (!MacroEngineBridge.isAvailable()) return;
      setLoading(true);
      try {
        const list = await MacroEngineBridge.getAvailableWifiNetworks();
        if (active) setNetworks(list);
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [visible, selectedSsids]);

  const combinedList = useMemo(() => {
    const map = new Map<string, WifiNetwork>();
    for (const net of networks) {
      map.set(net.ssid.toLowerCase(), net);
    }
    for (const s of draft) {
      if (!map.has(s.toLowerCase())) {
        map.set(s.toLowerCase(), { ssid: s, connected: false });
      }
    }
    const q = customInput.trim().toLowerCase();
    const list = Array.from(map.values());
    return !q ? list : list.filter((n) => n.ssid.toLowerCase().includes(q));
  }, [networks, draft, customInput]);

  const toggleSsid = (ssid: string) => {
    setDraft((prev) =>
      prev.some((s) => s.toLowerCase() === ssid.toLowerCase())
        ? prev.filter((s) => s.toLowerCase() !== ssid.toLowerCase())
        : [...prev, ssid],
    );
  };

  const addCustomSsid = () => {
    const clean = customInput.trim();
    if (!clean) return;
    if (!draft.some((s) => s.toLowerCase() === clean.toLowerCase())) {
      setDraft((prev) => [...prev, clean]);
    }
    setCustomInput('');
  };

  const sheetHeight = Math.max(260, Math.min(height * 0.82, height - keyboardHeight - 48));

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onCancel}>
      <View style={[styles.backdrop, { paddingBottom: keyboardHeight }]}>
        <View style={[styles.sheet, { height: sheetHeight }]}>
          <View style={styles.header}>
            <Text style={styles.title}>Select Wi-Fi Networks ({draft.length})</Text>
            <TouchableOpacity onPress={onCancel} style={styles.closeBtn}>
              <Text style={styles.closeText}>Close</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.inputRow}>
            <TextInput
              value={customInput}
              onChangeText={setCustomInput}
              placeholder="Search or add custom SSID (e.g. Office_WiFi)"
              placeholderTextColor={colors.textMuted}
              style={styles.searchInput}
              onSubmitEditing={addCustomSsid}
            />
            <TouchableOpacity style={styles.addBtn} onPress={addCustomSsid}>
              <PlusIcon color={colors.textInverse} size={18} />
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={[styles.row, draft.length === 0 && styles.rowSelected]}
            onPress={() => setDraft([])}>
            <View style={styles.rowInfo}>
              <Text style={styles.ssid}>Any Wi-Fi Network</Text>
              <Text style={styles.sub}>Leave empty to match any Wi-Fi SSID</Text>
            </View>
            {draft.length === 0 ? <CheckIcon color={colors.primary} size={18} /> : null}
          </TouchableOpacity>

          {loading ? (
            <View style={styles.loadingBox}>
              <ActivityIndicator color={colors.primary} />
              <Text style={styles.sub}>Scanning Wi-Fi networks...</Text>
            </View>
          ) : (
            <FlatList
              data={combinedList}
              keyExtractor={(item) => item.ssid}
              style={styles.list}
              keyboardShouldPersistTaps="handled"
              renderItem={({ item }) => {
                const selected = draft.some(
                  (s) => s.toLowerCase() === item.ssid.toLowerCase(),
                );
                return (
                  <TouchableOpacity
                    style={[styles.row, selected && styles.rowSelected]}
                    onPress={() => toggleSsid(item.ssid)}>
                    <View style={styles.rowInfo}>
                      <View style={styles.ssidRow}>
                        <Text style={styles.ssid} numberOfLines={1}>
                          {item.ssid}
                        </Text>
                        {item.connected ? (
                          <Text style={styles.connectedTag}>CONNECTED</Text>
                        ) : null}
                      </View>
                    </View>
                    {selected ? <CheckIcon color={colors.primary} size={18} /> : null}
                  </TouchableOpacity>
                );
              }}
              ListEmptyComponent={
                <Text style={styles.empty}>
                  No nearby SSIDs visible (grant Location in Permissions, or type an SSID and tap +).
                </Text>
              }
            />
          )}

          <View style={styles.footer}>
            <TouchableOpacity style={styles.clearBtn} onPress={() => setDraft([])}>
              <Text style={styles.clearText}>Any Wi-Fi</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.doneBtn} onPress={() => onSelect(draft)}>
              <Text style={styles.doneText}>Done ({draft.length})</Text>
            </TouchableOpacity>
          </View>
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
      fontSize: 17,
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
    rowInfo: {
      flex: 1,
      marginRight: 10,
    },
    ssidRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    ssid: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.text,
    },
    connectedTag: {
      fontSize: 10,
      fontWeight: '800',
      color: colors.primary,
      backgroundColor: colors.primarySoft,
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: 6,
    },
    sub: {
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
    empty: {
      textAlign: 'center',
      color: colors.textMuted,
      marginTop: 24,
      paddingHorizontal: 16,
      fontSize: 12,
      lineHeight: 18,
    },
    footer: {
      flexDirection: 'row',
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
      fontSize: 13,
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
