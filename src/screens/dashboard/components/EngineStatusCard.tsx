import React from 'react';
import { Switch, Text, TouchableOpacity, View } from 'react-native';
import { PatternBackdrop } from '../../../components/PatternBackdrop';
import { ColorTheme } from '../../../constants/color';
import { LayoutMetrics, useStyles } from '../../../hooks/useStyles';
import { EngineStatus } from '../../../types/macro';

interface EngineStatusCardProps {
  status: EngineStatus;
  onToggleEngine: (enabled: boolean) => void;
  showLocationWarning?: boolean;
  onOpenLocationSettings?: () => void;
}

export const EngineStatusCard: React.FC<EngineStatusCardProps> = ({
  status,
  onToggleEngine,
  showLocationWarning = false,
  onOpenLocationSettings,
}) => {
  const { styles, colors } = useStyles(themeStyles);

  return (
    <View style={styles.card}>
      <PatternBackdrop variant="diagonal" accentCorner />
      <View style={styles.row}>
        <View style={styles.info}>
          <View style={styles.badgeRow}>
            <View
              style={[
                styles.dot,
                { backgroundColor: status.engineEnabled ? colors.primary : colors.textMuted },
              ]}
            />
            <Text style={styles.statusLabel}>
              {status.engineEnabled ? 'ENGINE // LIVE' : 'ENGINE // PAUSED'}
            </Text>
          </View>
          <Text style={styles.title}>MacroForge Core</Text>
        </View>
        <Switch
          value={status.engineEnabled}
          onValueChange={onToggleEngine}
          trackColor={{ false: colors.borderStrong, true: colors.primary }}
          thumbColor={colors.textInverse}
        />
      </View>

      <View style={styles.statsStrip}>
        <View style={styles.statBox}>
          <Text style={styles.statValue}>{status.activeMacroCount}</Text>
          <Text style={styles.statLabel}>ACTIVE</Text>
        </View>
        <View style={styles.statDivider} />
        <View style={styles.statBox}>
          <Text style={styles.statValue}>{status.totalMacroCount}</Text>
          <Text style={styles.statLabel}>TOTAL</Text>
        </View>
        <View style={styles.statDivider} />
        <View style={styles.statBox}>
          <Text style={styles.statValueMode} numberOfLines={1}>
            {status.currentMode.toUpperCase()}
          </Text>
          <Text style={styles.statLabel}>MODE</Text>
        </View>
      </View>

      {status.bankingModeActive ? (
        <View style={styles.bankingPill}>
          <Text style={styles.bankingText}>
            BANKING MODE ON — Accessibility paused
          </Text>
        </View>
      ) : null}

      {showLocationWarning ? (
        <TouchableOpacity
          style={styles.locationPill}
          activeOpacity={0.8}
          onPress={onOpenLocationSettings}>
          <Text style={styles.locationText}>
            LOCATION IS OFF — Android hides Wi-Fi SSIDs until Location is turned ON (Tap to open)
          </Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
};

const themeStyles = (colors: ColorTheme, _layout: LayoutMetrics) =>
  ({
    card: {
      backgroundColor: colors.card,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      padding: 16,
      marginBottom: 18,
      overflow: 'hidden',
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    info: {
      flex: 1,
      marginRight: 12,
    },
    badgeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
      marginBottom: 4,
    },
    dot: {
      width: 8,
      height: 8,
      borderRadius: 4,
    },
    statusLabel: {
      fontSize: 11,
      fontWeight: '800',
      letterSpacing: 1.1,
      color: colors.primary,
    },
    title: {
      fontSize: 20,
      fontWeight: '800',
      color: colors.text,
      letterSpacing: 0.2,
    },
    statsStrip: {
      flexDirection: 'row',
      alignItems: 'center',
      marginTop: 14,
      paddingTop: 12,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    statBox: {
      flex: 1,
      alignItems: 'center',
    },
    statDivider: {
      width: 1,
      height: 24,
      backgroundColor: colors.border,
    },
    statValue: {
      fontSize: 17,
      fontWeight: '800',
      color: colors.text,
    },
    statValueMode: {
      fontSize: 13,
      fontWeight: '800',
      color: colors.text,
      letterSpacing: 0.4,
    },
    statLabel: {
      fontSize: 10,
      fontWeight: '700',
      letterSpacing: 0.8,
      color: colors.textMuted,
      marginTop: 2,
    },
    bankingPill: {
      marginTop: 12,
      backgroundColor: colors.primarySoft,
      borderWidth: 1,
      borderColor: colors.primary,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 8,
    },
    bankingText: {
      color: colors.primary,
      fontSize: 11,
      fontWeight: '800',
      letterSpacing: 0.5,
    },
    locationPill: {
      marginTop: 10,
      backgroundColor: colors.warningSoft,
      borderWidth: 1,
      borderColor: colors.warning,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 8,
    },
    locationText: {
      color: colors.warning,
      fontSize: 11,
      fontWeight: '700',
      lineHeight: 15,
    },
  }) as const;
