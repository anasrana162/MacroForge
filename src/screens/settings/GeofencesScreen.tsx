import React, { useState } from 'react';
import {
  FlatList,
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
import { useMacroStore } from '../../store/macroStore';
import { useNavigationStore } from '../../store/navigationStore';
import { useToastStore } from '../../store/toastStore';

const RADIUS_PRESETS = [100, 200, 500, 1000];

export const GeofencesScreen: React.FC = () => {
  const { styles, colors } = useStyles(themeStyles);
  const geofences = useMacroStore((s) => s.geofences);
  const saveGeofence = useMacroStore((s) => s.saveGeofence);
  const deleteGeofence = useMacroStore((s) => s.deleteGeofence);
  const goBack = useNavigationStore((s) => s.goBack);
  const showToast = useToastStore((s) => s.showToast);

  const [name, setName] = useState('');
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');
  const [radius, setRadius] = useState(200);

  const fillCurrentLocation = async () => {
    const fix = await MacroEngineBridge.getCurrentLocation();
    if (!fix) {
      showToast('Location unavailable — grant Location permission & turn on GPS', 'warning');
      return;
    }
    setLat(fix.latitude.toFixed(6));
    setLng(fix.longitude.toFixed(6));
    showToast(`Captured GPS (±${Math.round(fix.accuracy)}m)`, 'success');
  };

  const handleSave = async () => {
    const cleanName = name.trim();
    const latNum = parseFloat(lat);
    const lngNum = parseFloat(lng);
    if (!cleanName) {
      showToast('Enter a zone name (e.g. Office, Home)', 'warning');
      return;
    }
    if (!Number.isFinite(latNum) || !Number.isFinite(lngNum)) {
      showToast('Tap "Use Current GPS" or enter valid coordinates', 'warning');
      return;
    }
    await saveGeofence({
      id: `geo_${Date.now().toString(36)}`,
      name: cleanName,
      latitude: latNum,
      longitude: lngNum,
      radiusMeters: radius,
    });
    setName('');
    setLat('');
    setLng('');
  };

  return (
    <View style={styles.root}>
      <AppHeader
        title="Geofence Zones"
        subtitle="Trigger macros on entering or leaving a location"
        onBack={goBack}
      />

      <View style={styles.formCard}>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Zone name (e.g. Office, Home, Gym)"
          placeholderTextColor={colors.textMuted}
          style={styles.input}
        />

        <TouchableOpacity style={styles.gpsBtn} onPress={fillCurrentLocation}>
          <Text style={styles.gpsBtnText}>Use Current GPS Location</Text>
        </TouchableOpacity>

        <View style={styles.coordRow}>
          <TextInput
            value={lat}
            onChangeText={setLat}
            placeholder="Latitude"
            placeholderTextColor={colors.textMuted}
            keyboardType="decimal-pad"
            style={[styles.input, styles.halfInput]}
          />
          <TextInput
            value={lng}
            onChangeText={setLng}
            placeholder="Longitude"
            placeholderTextColor={colors.textMuted}
            keyboardType="decimal-pad"
            style={[styles.input, styles.halfInput]}
          />
        </View>

        <View style={styles.radiusRow}>
          {RADIUS_PRESETS.map((r) => {
            const active = radius === r;
            return (
              <TouchableOpacity
                key={r}
                style={[styles.radiusChip, active && styles.radiusChipActive]}
                onPress={() => setRadius(r)}>
                <Text style={[styles.radiusText, active && styles.radiusTextActive]}>
                  {r}m
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <TouchableOpacity style={styles.saveBtn} onPress={handleSave}>
          <Text style={styles.saveBtnText}>Save Geofence Zone</Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={geofences}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <View style={styles.row}>
            <View style={styles.rowInfo}>
              <Text style={styles.zoneName}>{item.name}</Text>
              <Text style={styles.zoneCoords}>
                {item.latitude.toFixed(5)}, {item.longitude.toFixed(5)} •{' '}
                {Math.round(item.radiusMeters)}m
              </Text>
            </View>
            <TouchableOpacity onPress={() => deleteGeofence(item.id)} hitSlop={8}>
              <TrashIcon color={colors.error} size={18} />
            </TouchableOpacity>
          </View>
        )}
        ListEmptyComponent={
          <Text style={styles.empty}>No geofence zones saved yet.</Text>
        }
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
    gpsBtn: {
      backgroundColor: colors.primarySoft,
      borderWidth: 1,
      borderColor: colors.primary,
      borderRadius: 10,
      paddingVertical: 10,
      alignItems: 'center',
    },
    gpsBtnText: {
      color: colors.primary,
      fontWeight: '700',
      fontSize: 13,
    },
    coordRow: {
      flexDirection: 'row',
      gap: 8,
    },
    halfInput: {
      flex: 1,
    },
    radiusRow: {
      flexDirection: 'row',
      gap: 8,
    },
    radiusChip: {
      flex: 1,
      paddingVertical: 8,
      borderRadius: 8,
      backgroundColor: colors.input,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
    },
    radiusChipActive: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    radiusText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.textSecondary,
    },
    radiusTextActive: {
      color: colors.textInverse,
    },
    saveBtn: {
      backgroundColor: colors.primary,
      borderRadius: 10,
      paddingVertical: 11,
      alignItems: 'center',
    },
    saveBtnText: {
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
      justifyContent: 'space-between',
      backgroundColor: colors.card,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 14,
      marginBottom: 8,
    },
    rowInfo: {
      flex: 1,
      marginRight: 10,
    },
    zoneName: {
      fontSize: 15,
      fontWeight: '700',
      color: colors.text,
    },
    zoneCoords: {
      fontSize: 12,
      color: colors.textMuted,
      marginTop: 2,
    },
    empty: {
      textAlign: 'center',
      color: colors.textMuted,
      marginTop: 24,
    },
  }) as const;
