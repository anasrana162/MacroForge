import { useCallback, useMemo } from 'react';
import { MacroEngineBridge } from '../../native/MacroEngineBridge';
import { useMacroStore } from '../../store/macroStore';
import { useNavigationStore } from '../../store/navigationStore';
import { useThemeStore } from '../../store/themeStore';

export const MODES = ['Standard', 'Home', 'Office', 'Night', 'Driving'];

export const useDashboard = () => {
  const status = useMacroStore((s) => s.status);
  const macros = useMacroStore((s) => s.macros);
  const variables = useMacroStore((s) => s.variables);
  const stopwatches = useMacroStore((s) => s.stopwatches);
  const deviceModes = useMacroStore((s) => s.deviceModes);
  const permissions = useMacroStore((s) => s.permissions);
  const protectedBankingApps = useMacroStore((s) => s.protectedBankingApps);
  const toggleEngine = useMacroStore((s) => s.toggleEngine);
  const setMode = useMacroStore((s) => s.setMode);
  const toggleBankingMode = useMacroStore((s) => s.toggleBankingMode);
  const refreshAll = useMacroStore((s) => s.refreshAll);

  const navigate = useNavigationStore((s) => s.navigate);
  const setActiveTab = useNavigationStore((s) => s.setActiveTab);
  const toggleTheme = useThemeStore((s) => s.toggleTheme);

  const grantedCount = Object.values(permissions).filter(Boolean).length;
  const totalPermsCount = Object.keys(permissions).length;

  const openNewMacro = useCallback(() => {
    navigate({ name: 'MacroEditor' });
  }, [navigate]);

  const openMacrosTab = useCallback(() => {
    setActiveTab('Macros');
  }, [setActiveTab]);

  const openLogsTab = useCallback(() => {
    setActiveTab('Logs');
  }, [setActiveTab]);

  const openVariables = useCallback(() => {
    navigate({ name: 'Variables' });
  }, [navigate]);

  const openBankingMode = useCallback(() => {
    navigate({ name: 'BankingMode' });
  }, [navigate]);

  const openPermissions = useCallback(() => {
    navigate({ name: 'Permissions' });
  }, [navigate]);

  const openActionBlocks = useCallback(() => {
    navigate({ name: 'ActionBlocks' });
  }, [navigate]);

  const openStopwatches = useCallback(() => {
    navigate({ name: 'Stopwatches' });
  }, [navigate]);

  const openGuide = useCallback(() => {
    navigate({ name: 'Guide' });
  }, [navigate]);

  const openFileManager = useCallback(() => {
    navigate({ name: 'FileManager' });
  }, [navigate]);

  const openSettingsShortcuts = useCallback(() => {
    navigate({ name: 'SettingsShortcuts' });
  }, [navigate]);

  const openWidgetStudio = useCallback(() => {
    navigate({ name: 'WidgetStudio' });
  }, [navigate]);

  const openNetworkToolkit = useCallback(() => {
    navigate({ name: 'NetworkToolkit' });
  }, [navigate]);

  const openLinuxTerminal = useCallback(() => {
    navigate({ name: 'LinuxTerminal' });
  }, [navigate]);

  const actionBlocksCount = macros.filter((m) => m.isActionBlock).length;

  const needsLocationServices = useMemo(
    () =>
      macros.some(
        (m) =>
          m.enabled &&
          m.triggers.some(
            (t) =>
              t.enabled &&
              (t.type === 'trigger.geofence' ||
                (t.type === 'trigger.wifi_state' &&
                  typeof t.config.ssid === 'string' &&
                  t.config.ssid.trim().length > 0)),
          ),
      ),
    [macros],
  );

  const openLocationSettings = useCallback(() => {
    MacroEngineBridge.openPermissionSettings('locationServices').catch(() => {});
  }, []);

  return {
    status,
    deviceModes,
    actionBlocksCount,
    needsLocationServices,
    stopwatchesCount: stopwatches.length,
    variablesCount: variables.length,
    protectedAppsCount: protectedBankingApps.length,
    grantedCount,
    totalPermsCount,
    toggleEngine,
    setMode,
    toggleBankingMode,
    toggleTheme,
    refreshAll,
    openLocationSettings,
    openNewMacro,
    openMacrosTab,
    openLogsTab,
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
  };
};
