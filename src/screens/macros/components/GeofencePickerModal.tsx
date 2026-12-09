import React from 'react';
import {
  FlatList,
  Modal,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { CheckIcon } from '../../../assets/icons';
import { ColorTheme } from '../../../constants/color';
import { LayoutMetrics, useStyles } from '../../../hooks/useStyles';
import { useMacroStore } from '../../../store/macroStore';
import { GeofenceZone } from '../../../types/macro';

interface GeofencePickerModalProps {
  visible: boolean;
  selectedId: string;
  onCancel: () => void;
  onSelect: (zone: GeofenceZone) => void;
}

export const GeofencePickerModal: React.FC<GeofencePickerModalProps> = ({
  visible,
  selectedId,
  onCancel,
  onSelect,
}) => {
  const { styles, colors, height } = useStyles(themeStyles);
  const geofences = useMacroStore((s) => s.geofences);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <View style={[styles.sheet, { maxHeight: height * 0.72 }]}>
          <View style={styles.header}>
            <Text style={styles.title}>Select Geofence Zone</Text>
            <TouchableOpacity onPress={onCancel} style={styles.closeBtn}>
              <Text style={styles.closeText}>Close</Text>
            </TouchableOpacity>
          </View>

          <FlatList
            data={geofences}
            keyExtractor={(item) => item.id}
            renderItem={({ item }) => {
              const selected = item.id === selectedId;
              return (
                <TouchableOpacity
                  style={[styles.row, selected && styles.rowSelected]}
                  onPress={() => onSelect(item)}>
                  <View style={styles.info}>
                    <Text style={styles.name}>{item.name}</Text>
                    <Text style={styles.sub}>
                      {item.latitude.toFixed(5)}, {item.longitude.toFixed(5)} •{' '}
                      {Math.round(item.radiusMeters)}m radius
                    </Text>
                  </View>
                  {selected ? <CheckIcon color={colors.primary} size={18} /> : null}
                </TouchableOpacity>
              );
            }}
            ListEmptyComponent={
              <Text style={styles.empty}>
                No Geofence Zones yet. Add one under Settings → Geofence Zones.
              </Text>
            }
          />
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
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: colors.surface,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 12,
      marginBottom: 8,
    },
    rowSelected: {
      borderColor: colors.primary,
      backgroundColor: colors.primarySoft,
    },
    info: {
      flex: 1,
      marginRight: 10,
    },
    name: {
      fontSize: 15,
      fontWeight: '700',
      color: colors.text,
    },
    sub: {
      fontSize: 11,
      color: colors.textMuted,
      marginTop: 2,
    },
    empty: {
      textAlign: 'center',
      color: colors.textMuted,
      marginVertical: 28,
      paddingHorizontal: 16,
      fontSize: 13,
    },
  }) as const;
