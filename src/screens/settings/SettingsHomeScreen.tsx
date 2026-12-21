import React from 'react';
import { ScrollView, Switch, Text, TouchableOpacity, View } from 'react-native';
import { AppHeader } from '../../components/AppHeader';
import { ColorTheme } from '../../constants/color';
import { LayoutMetrics, useStyles } from '../../hooks/useStyles';
import { useMacroStore } from '../../store/macroStore';
import { useNavigationStore } from '../../store/navigationStore';
import { useThemeStore } from '../../store/themeStore';

export const SettingsHomeScreen: React.FC = () => {
  const { styles, colors, isDarkTheme } = useStyles(themeStyles);
  const toggleTheme = useThemeStore((s) => s.toggleTheme);
  const navigate = useNavigationStore((s) => s.navigate);
  const status = useMacroStore((s) => s.status);
  const permissions = useMacroStore((s) => s.permissions);
  const protectedCount = useMacroStore((s) => s.protectedBankingApps.length);
  const variablesCount = useMacroStore((s) => s.variables.length);
  const stopwatchesCount = useMacroStore((s) => s.stopwatches.length);
  const floatingCount = useMacroStore((s) => s.floatingButtons.length);
  const geofencesCount = useMacroStore((s) => s.geofences.length);
  const actionBlocksCount = useMacroStore(
    (s) => s.macros.filter((m) => m.isActionBlock).length,
  );

  const grantedCount = Object.values(permissions).filter(Boolean).length;
  const totalPerms = Object.keys(permissions).length;

  return (
    <View style={styles.root}>
      <AppHeader title="Settings" subtitle="Engine, Security & Appearance" />
      <ScrollView contentContainerStyle={styles.content}>
        <TouchableOpacity
          style={styles.row}
          onPress={() => navigate({ name: 'Guide' })}>
          <View style={styles.rowText}>
            <Text style={styles.rowTitle}>Guide & Component Reference</Text>
            <Text style={styles.rowSub}>
              Learn every trigger, action, constraint, variable & Magic Text
            </Text>
          </View>
          <Text style={styles.chevron}>›</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.row}
          onPress={() => navigate({ name: 'WidgetStudio' })}>
          <View style={styles.rowText}>
            <Text style={styles.rowTitle}>Widget Studio (Home Screen Maker)</Text>
            <Text style={styles.rowSub}>
              Design Control Panels, Nothing &amp; Pixel Clocks, and Live Magic Text widgets
            </Text>
          </View>
          <Text style={styles.chevron}>›</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.row}
          onPress={() => navigate({ name: 'SettingsShortcuts' })}>
          <View style={styles.rowText}>
            <Text style={styles.rowTitle}>Hidden Settings Shortcuts</Text>
            <Text style={styles.rowSub}>
              Open or pin Developer Options, System Navigation, DNS & more
            </Text>
          </View>
          <Text style={styles.chevron}>›</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.row}
          onPress={() => navigate({ name: 'LinuxTerminal' })}>
          <View style={styles.rowText}>
            <Text style={styles.rowTitle}>Linux Terminal (Alpine ARM64)</Text>
            <Text style={styles.rowSub}>
              Built-in standalone Linux shell with apk, Python, Git, Node &amp; /sdcard access
            </Text>
          </View>
          <Text style={styles.chevron}>›</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.row}
          onPress={() => navigate({ name: 'FileManager' })}>
          <View style={styles.rowText}>
            <Text style={styles.rowTitle}>File Manager</Text>
            <Text style={styles.rowSub}>
              Browse storage & system files, PDF/Office/Media viewer, ZIP/UnRAR & folder shortcuts
            </Text>
          </View>
          <Text style={styles.chevron}>›</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.row}
          onPress={() => navigate({ name: 'Permissions' })}>
          <View style={styles.rowText}>
            <Text style={styles.rowTitle}>Permissions & Setup</Text>
            <Text style={styles.rowSub}>
              {grantedCount}/{totalPerms} granted • Optional ADB Secure Settings
            </Text>
          </View>
          <Text style={styles.chevron}>›</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.row}
          onPress={() => navigate({ name: 'BankingMode' })}>
          <View style={styles.rowText}>
            <Text style={styles.rowTitle}>Banking Mode & Protected Apps</Text>
            <Text style={styles.rowSub}>
              {status.bankingModeActive ? 'Currently ON' : 'Currently OFF'} •{' '}
              {protectedCount} protected apps
            </Text>
          </View>
          <Text style={styles.chevron}>›</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.row}
          onPress={() => navigate({ name: 'ActionBlocks' })}>
          <View style={styles.rowText}>
            <Text style={styles.rowTitle}>Action Blocks</Text>
            <Text style={styles.rowSub}>{actionBlocksCount} reusable subroutines</Text>
          </View>
          <Text style={styles.chevron}>›</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.row}
          onPress={() => navigate({ name: 'Stopwatches' })}>
          <View style={styles.rowText}>
            <Text style={styles.rowTitle}>Stopwatches</Text>
            <Text style={styles.rowSub}>{stopwatchesCount} timers & cooldowns</Text>
          </View>
          <Text style={styles.chevron}>›</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.row}
          onPress={() => navigate({ name: 'Variables' })}>
          <View style={styles.rowText}>
            <Text style={styles.rowTitle}>Global Variables</Text>
            <Text style={styles.rowSub}>{variablesCount} stored variables</Text>
          </View>
          <Text style={styles.chevron}>›</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.row}
          onPress={() => navigate({ name: 'FloatingButtons' })}>
          <View style={styles.rowText}>
            <Text style={styles.rowTitle}>Floating Trigger Buttons</Text>
            <Text style={styles.rowSub}>{floatingCount} overlay shortcuts</Text>
          </View>
          <Text style={styles.chevron}>›</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.row}
          onPress={() => navigate({ name: 'QuickTiles' })}>
          <View style={styles.rowText}>
            <Text style={styles.rowTitle}>Quick Settings Macro Tiles</Text>
            <Text style={styles.rowSub}>Assign macros to Android notification shade tiles</Text>
          </View>
          <Text style={styles.chevron}>›</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.row}
          onPress={() => navigate({ name: 'Geofences' })}>
          <View style={styles.rowText}>
            <Text style={styles.rowTitle}>Geofence Zones</Text>
            <Text style={styles.rowSub}>{geofencesCount} saved GPS location zones</Text>
          </View>
          <Text style={styles.chevron}>›</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.row}
          onPress={() => navigate({ name: 'NetworkToolkit' })}>
          <View style={styles.rowText}>
            <Text style={styles.rowTitle}>Network Toolkit</Text>
            <Text style={styles.rowSub}>Wi-Fi Signal Meter, LAN Devices, Channels & Wake-on-LAN</Text>
          </View>
          <Text style={styles.chevron}>›</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.row}
          onPress={() => navigate({ name: 'Backup' })}>
          <View style={styles.rowText}>
            <Text style={styles.rowTitle}>Backup & Restore</Text>
            <Text style={styles.rowSub}>Export / import JSON snapshot</Text>
          </View>
          <Text style={styles.chevron}>›</Text>
        </TouchableOpacity>

        <View style={styles.row}>
          <View style={styles.rowText}>
            <Text style={styles.rowTitle}>Dark Theme</Text>
            <Text style={styles.rowSub}>Switch between Dark and Light mode</Text>
          </View>
          <Switch
            value={isDarkTheme}
            onValueChange={toggleTheme}
            trackColor={{ false: colors.border, true: colors.primary }}
            thumbColor={colors.textInverse}
          />
        </View>

        <View style={styles.infoBox}>
          <Text style={styles.infoTitle}>MacroForge Engine v5.0 (Phase 5)</Text>
          <Text style={styles.infoBody}>
            Full MacroDroid-class personal automation engine: Control Flow, Action Blocks,
            Device Modes, Wi-Fi SSID, Geofences, NFC, Sensors, UI Automation, Floating Buttons, and Banking Mode.
          </Text>
        </View>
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
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: colors.card,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 16,
      marginBottom: 10,
    },
    rowText: {
      flex: 1,
      marginRight: 12,
    },
    rowTitle: {
      fontSize: 15,
      fontWeight: '700',
      color: colors.text,
    },
    rowSub: {
      fontSize: 12,
      color: colors.textMuted,
      marginTop: 3,
    },
    chevron: {
      fontSize: 22,
      color: colors.textMuted,
    },
    infoBox: {
      marginTop: 12,
      backgroundColor: colors.surface,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 16,
    },
    infoTitle: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.text,
      marginBottom: 4,
    },
    infoBody: {
      fontSize: 12,
      color: colors.textSecondary,
      lineHeight: 18,
    },
  }) as const;
