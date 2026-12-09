import React from 'react';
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
import {
  formatStopwatchDuration,
  useStopwatches,
} from '../../hooks/settings/useStopwatches';
import { LayoutMetrics, useStyles } from '../../hooks/useStyles';

export const StopwatchesScreen: React.FC = () => {
  const { styles, colors } = useStyles(themeStyles);
  const {
    stopwatches,
    nowMs,
    newName,
    setNewName,
    handleCreate,
    applyStopwatchAction,
    deleteStopwatch,
    goBack,
  } = useStopwatches();

  return (
    <View style={styles.root}>
      <AppHeader
        title="Stopwatches"
        subtitle="Use [stopwatch=name] & cooldown constraints"
        onBack={goBack}
      />

      <View style={styles.formCard}>
        <TextInput
          value={newName}
          onChangeText={setNewName}
          placeholder="Stopwatch name (e.g., cooldown, workSession)"
          placeholderTextColor={colors.textMuted}
          style={styles.input}
        />
        <TouchableOpacity style={styles.addBtn} onPress={handleCreate}>
          <Text style={styles.addBtnText}>Add Stopwatch</Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={stopwatches}
        keyExtractor={(item) => item.name}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => {
          const liveMs =
            item.isRunning && item.startedAt > 0
              ? item.accumulatedMs + Math.max(0, nowMs - item.startedAt)
              : item.accumulatedMs;
          return (
            <View style={styles.card}>
              <View style={styles.topRow}>
                <View>
                  <Text style={styles.name}>{item.name}</Text>
                  <Text style={styles.timer}>{formatStopwatchDuration(liveMs)}</Text>
                </View>
                <TouchableOpacity onPress={() => deleteStopwatch(item.name)} hitSlop={8}>
                  <TrashIcon color={colors.error} size={18} />
                </TouchableOpacity>
              </View>

              <View style={styles.btnRow}>
                <TouchableOpacity
                  style={[
                    styles.ctrlBtn,
                    item.isRunning ? styles.ctrlBtnMuted : styles.ctrlBtnPrimary,
                  ]}
                  onPress={() =>
                    applyStopwatchAction(item.name, item.isRunning ? 'pause' : 'start')
                  }>
                  <Text
                    style={[
                      styles.ctrlText,
                      !item.isRunning && styles.ctrlTextInverse,
                    ]}>
                    {item.isRunning ? 'Pause' : 'Start'}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.ctrlBtn, styles.ctrlBtnMuted]}
                  onPress={() => applyStopwatchAction(item.name, 'reset')}>
                  <Text style={styles.ctrlText}>Reset</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.ctrlBtn, styles.ctrlBtnMuted]}
                  onPress={() => applyStopwatchAction(item.name, 'restart')}>
                  <Text style={styles.ctrlText}>Restart</Text>
                </TouchableOpacity>
              </View>
            </View>
          );
        }}
        ListEmptyComponent={
          <Text style={styles.empty}>No stopwatches created yet.</Text>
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
    card: {
      backgroundColor: colors.card,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 14,
      marginBottom: 10,
    },
    topRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 12,
    },
    name: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.textMuted,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
    },
    timer: {
      fontSize: 26,
      fontWeight: '800',
      color: colors.text,
      marginTop: 2,
      fontVariant: ['tabular-nums'],
    },
    btnRow: {
      flexDirection: 'row',
      gap: 8,
    },
    ctrlBtn: {
      flex: 1,
      paddingVertical: 9,
      borderRadius: 10,
      alignItems: 'center',
    },
    ctrlBtnPrimary: {
      backgroundColor: colors.primary,
    },
    ctrlBtnMuted: {
      backgroundColor: colors.input,
      borderWidth: 1,
      borderColor: colors.border,
    },
    ctrlText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.text,
    },
    ctrlTextInverse: {
      color: colors.textInverse,
    },
    empty: {
      textAlign: 'center',
      color: colors.textMuted,
      marginTop: 24,
    },
  }) as const;
