import React from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import {
  BoltIcon,
  BookIcon,
  FolderIcon,
  GridIcon,
  ListIcon,
  PinIcon,
  PlusIcon,
  ShieldIcon,
  SlidersIcon,
  SunMoonIcon,
  TerminalIcon,
  WifiRadarIcon,
} from '../../assets/icons';
import { AppHeader } from '../../components/AppHeader';
import { PatternBackdrop } from '../../components/PatternBackdrop';
import { ColorTheme } from '../../constants/color';
import { MODES, useDashboard } from '../../hooks/dashboard/useDashboard';
import { LayoutMetrics, useStyles } from '../../hooks/useStyles';
import { EngineStatusCard } from './components/EngineStatusCard';
import { QuickActionTile } from './components/QuickActionTile';

export const HomeScreen: React.FC = () => {
  const { styles, colors } = useStyles(themeStyles);
  const {
    status,
    deviceModes,
    actionBlocksCount,
    needsLocationServices,
    stopwatchesCount,
    variablesCount,
    protectedAppsCount,
    grantedCount,
    totalPermsCount,
    toggleEngine,
    setMode,
    toggleTheme,
    openLocationSettings,
    openNewMacro,
    openMacrosTab,
    openVariables,
    openBankingMode,
    openPermissions,
    openActionBlocks,
    openStopwatches,
    openGuide,
    openFileManager,
    openSettingsShortcuts,
    openWidgetStudio,
    openNetworkToolkit,
    openLinuxTerminal,
  } = useDashboard();

  return (
    <View style={styles.root}>
      <PatternBackdrop variant="grid" />
      <AppHeader
        title="MACROFORGE"
        subtitle="Automation Engine"
        showBrandMark
        rightElement={
          <TouchableOpacity onPress={toggleTheme} style={styles.themeBtn} hitSlop={8}>
            <SunMoonIcon color={colors.text} size={20} />
          </TouchableOpacity>
        }
      />

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <EngineStatusCard
          status={status}
          onToggleEngine={toggleEngine}
          showLocationWarning={needsLocationServices && status.locationServicesEnabled === false}
          onOpenLocationSettings={openLocationSettings}
        />

        <Text style={styles.sectionTitle}>Quick Modules</Text>
        <View style={styles.grid}>
          <QuickActionTile
            title="Add Macro"
            subtitle="Build Trigger → Action flow"
            accentColor={colors.primary}
            highlighted
            icon={<PlusIcon color={colors.primary} size={20} />}
            onPress={openNewMacro}
          />
          <QuickActionTile
            title="Macros"
            subtitle={`${status.activeMacroCount} active / ${status.totalMacroCount} total`}
            accentColor={colors.text}
            icon={<ListIcon color={colors.text} size={20} />}
            onPress={openMacrosTab}
          />
          <QuickActionTile
            title="Banking Mode"
            subtitle={
              status.bankingModeActive
                ? 'Active • A11y Paused'
                : `${protectedAppsCount} protected apps`
            }
            accentColor={colors.primary}
            icon={<ShieldIcon color={colors.primary} size={20} />}
            onPress={openBankingMode}
          />
          <QuickActionTile
            title="Action Blocks"
            subtitle={`${actionBlocksCount} reusable routines`}
            accentColor={colors.text}
            icon={<BoltIcon color={colors.text} size={20} />}
            onPress={openActionBlocks}
          />
          <QuickActionTile
            title="Stopwatches"
            subtitle={`${stopwatchesCount} timers & cooldowns`}
            accentColor={colors.textSecondary}
            icon={<TerminalIcon color={colors.textSecondary} size={20} />}
            onPress={openStopwatches}
          />
          <QuickActionTile
            title="Variables"
            subtitle={`${variablesCount} global variables`}
            accentColor={colors.textSecondary}
            icon={<SlidersIcon color={colors.textSecondary} size={20} />}
            onPress={openVariables}
          />
          <QuickActionTile
            title="Widget Studio"
            subtitle="Clocks, Panels & Live Cards"
            accentColor={colors.primary}
            highlighted
            icon={<GridIcon color={colors.primary} size={20} />}
            onPress={openWidgetStudio}
          />
          <QuickActionTile
            title="Network Toolkit"
            subtitle="Wi-Fi Signal, LAN & Ping"
            accentColor={colors.primary}
            highlighted
            icon={<WifiRadarIcon color={colors.primary} size={20} />}
            onPress={openNetworkToolkit}
          />
          <QuickActionTile
            title="Linux Terminal"
            subtitle="Alpine Linux • apk, Python, Git"
            accentColor={colors.primary}
            highlighted
            icon={<TerminalIcon color={colors.primary} size={20} />}
            onPress={openLinuxTerminal}
          />
          <QuickActionTile
            title="File Manager"
            subtitle="Files, hidden, PDF, ZIP & RAR"
            accentColor={colors.text}
            icon={<FolderIcon color={colors.text} size={20} />}
            onPress={openFileManager}
          />
          <QuickActionTile
            title="Settings Shortcuts"
            subtitle="Pin Dev Options, Nav Bar..."
            accentColor={colors.text}
            icon={<PinIcon color={colors.text} size={20} />}
            onPress={openSettingsShortcuts}
          />
          <QuickActionTile
            title="Permissions"
            subtitle={`${grantedCount}/${totalPermsCount} granted`}
            accentColor={colors.textSecondary}
            icon={<ShieldIcon color={colors.textSecondary} size={20} />}
            onPress={openPermissions}
          />
          <QuickActionTile
            title="Guide & Help"
            subtitle="Triggers, actions & tips"
            accentColor={colors.primary}
            icon={<BookIcon color={colors.primary} size={20} />}
            onPress={openGuide}
          />
        </View>

        <Text style={styles.sectionTitle}>Device Modes</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.modeRow}>
          {(deviceModes.length > 0
            ? deviceModes
            : MODES.map((m) => ({ id: m, name: m, source: 'MACROFORGE' as const, enabled: true, active: status.currentMode === m }))
          ).map((mode) => {
            const active =
              status.currentMode.toLowerCase() === mode.name.toLowerCase();
            return (
              <TouchableOpacity
                key={mode.id}
                style={[styles.modeChip, active && styles.modeChipActive]}
                onPress={() => setMode(mode.name)}>
                <View style={styles.modeChipInner}>
                  {mode.source === 'SYSTEM' ? (
                    <View
                      style={[
                        styles.sysDot,
                        { backgroundColor: active ? colors.textInverse : colors.primary },
                      ]}
                    />
                  ) : null}
                  <Text style={[styles.modeChipText, active && styles.modeChipTextActive]}>
                    {mode.name}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </ScrollView>
    </View>
  );
};

const themeStyles = (colors: ColorTheme, _layout: LayoutMetrics) =>
  ({
    root: {
      flex: 1,
      backgroundColor: colors.background,
    },
    content: {
      padding: 16,
      paddingBottom: 28,
    },
    themeBtn: {
      padding: 8,
      borderRadius: 10,
      backgroundColor: colors.cardElevated,
      borderWidth: 1,
      borderColor: colors.border,
    },
    sectionTitle: {
      fontSize: 11,
      fontWeight: '800',
      letterSpacing: 1.1,
      textTransform: 'uppercase',
      color: colors.textMuted,
      marginBottom: 10,
      marginTop: 4,
    },
    grid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
    },
    modeRow: {
      flexDirection: 'row',
      marginTop: 2,
    },
    modeChip: {
      paddingHorizontal: 14,
      paddingVertical: 9,
      borderRadius: 10,
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
      marginRight: 8,
    },
    modeChipActive: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    modeChipText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.textSecondary,
    },
    modeChipTextActive: {
      color: colors.textInverse,
    },
    modeChipInner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    sysDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
    },
  }) as const;
