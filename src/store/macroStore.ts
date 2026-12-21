import { create } from 'zustand';
import { MacroEngineBridge } from '../native/MacroEngineBridge';
import {
  DeviceModeInfo,
  EngineStatus,
  FloatingButtonConfig,
  GeofenceZone,
  LogEntry,
  MacroDefinition,
  MacroStopwatch,
  MacroVariable,
  PermissionStatuses,
  QuickTilesConfig,
} from '../types/macro';
import { useToastStore } from './toastStore';

const DEFAULT_STATUS: EngineStatus = {
  engineEnabled: true,
  serviceRunning: false,
  currentMode: 'Standard',
  bankingModeActive: false,
  activeMacroCount: 0,
  totalMacroCount: 0,
};

const DEFAULT_PERMS: PermissionStatuses = {
  notifications: false,
  batteryOptimization: false,
  dndAccess: false,
  writeSettings: false,
  usageStats: false,
  notificationListener: false,
  accessibility: false,
  exactAlarm: false,
  location: false,
  backgroundLocation: false,
  bluetooth: false,
  overlay: false,
  microphone: false,
  allFiles: false,
  writeSecureSettings: false,
};

interface MacroStoreState {
  status: EngineStatus;
  macros: MacroDefinition[];
  variables: MacroVariable[];
  stopwatches: MacroStopwatch[];
  floatingButtons: FloatingButtonConfig[];
  quickTiles: QuickTilesConfig;
  deviceModes: DeviceModeInfo[];
  geofences: GeofenceZone[];
  logs: LogEntry[];
  permissions: PermissionStatuses;
  protectedBankingApps: string[];
  isLoading: boolean;

  refreshAll: () => Promise<void>;
  refreshLogs: () => Promise<void>;
  refreshPermissions: () => Promise<void>;
  toggleEngine: (enabled: boolean) => Promise<void>;
  setMode: (mode: string) => Promise<void>;
  saveMacro: (macro: MacroDefinition) => Promise<MacroDefinition | null>;
  toggleMacroEnabled: (macroId: string, enabled: boolean) => Promise<void>;
  deleteMacro: (macroId: string) => Promise<void>;
  testRunMacro: (macroId: string, triggerId?: string) => Promise<void>;
  pinMacroShortcut: (macroId: string, mode?: 'run' | 'open') => Promise<void>;
  saveVariable: (name: string, type: string, value: string) => Promise<void>;
  deleteVariable: (name: string) => Promise<void>;
  applyStopwatchAction: (
    name: string,
    action: 'start' | 'pause' | 'reset' | 'restart',
  ) => Promise<void>;
  deleteStopwatch: (name: string) => Promise<void>;
  saveFloatingButton: (btn: FloatingButtonConfig) => Promise<void>;
  deleteFloatingButton: (id: string) => Promise<void>;
  setQuickTile: (slot: 1 | 2, macroId: string) => Promise<void>;
  saveGeofence: (zone: GeofenceZone) => Promise<void>;
  deleteGeofence: (id: string) => Promise<void>;
  clearLogs: () => Promise<void>;
  toggleBankingMode: (active: boolean) => Promise<void>;
  setProtectedBankingApps: (packages: string[]) => Promise<void>;
  prependLog: (entry: LogEntry) => void;
}

export const useMacroStore = create<MacroStoreState>((set, get) => ({
  status: DEFAULT_STATUS,
  macros: [],
  variables: [],
  stopwatches: [],
  floatingButtons: [],
  quickTiles: { tile1: '', tile2: '' },
  deviceModes: [],
  geofences: [],
  logs: [],
  permissions: DEFAULT_PERMS,
  protectedBankingApps: [],
  isLoading: false,

  refreshAll: async () => {
    if (!MacroEngineBridge.isAvailable()) return;
    set({ isLoading: true });
    try {
      const [
        status,
        macros,
        variables,
        stopwatches,
        floatingButtons,
        quickTiles,
        deviceModes,
        geofences,
        logs,
        permissions,
        protectedBankingApps,
      ] = await Promise.all([
        MacroEngineBridge.getEngineStatus(),
        MacroEngineBridge.getAllMacros(),
        MacroEngineBridge.getAllVariables(),
        MacroEngineBridge.getAllStopwatches(),
        MacroEngineBridge.getFloatingButtons(),
        MacroEngineBridge.getQuickTiles(),
        MacroEngineBridge.getDeviceModes(),
        MacroEngineBridge.getAllGeofences(),
        MacroEngineBridge.getLogs(250),
        MacroEngineBridge.getPermissionStatuses(),
        MacroEngineBridge.getProtectedBankingApps(),
      ]);
      set({
        status,
        macros,
        variables,
        stopwatches,
        floatingButtons,
        quickTiles,
        deviceModes,
        geofences,
        logs,
        permissions,
        protectedBankingApps,
      });
    } catch (e) {
      useToastStore.getState().showToast(`Failed to sync engine: ${String(e)}`, 'error');
    } finally {
      set({ isLoading: false });
    }
  },

  refreshLogs: async () => {
    if (!MacroEngineBridge.isAvailable()) return;
    try {
      const logs = await MacroEngineBridge.getLogs(200);
      set({ logs });
    } catch {
      // Ignore transient errors
    }
  },

  refreshPermissions: async () => {
    if (!MacroEngineBridge.isAvailable()) return;
    try {
      const [permissions, status] = await Promise.all([
        MacroEngineBridge.getPermissionStatuses(),
        MacroEngineBridge.getEngineStatus(),
      ]);
      set({ permissions, status });
    } catch {
      // Ignore transient errors
    }
  },

  toggleEngine: async (enabled) => {
    try {
      await MacroEngineBridge.setEngineEnabled(enabled);
      await get().refreshAll();
      useToastStore
        .getState()
        .showToast(enabled ? 'Automation engine started' : 'Automation engine paused', 'success');
    } catch (e) {
      useToastStore.getState().showToast(`Engine toggle failed: ${String(e)}`, 'error');
    }
  },

  setMode: async (mode) => {
    try {
      await MacroEngineBridge.setCurrentMode(mode);
      await get().refreshAll();
      useToastStore.getState().showToast(`Mode set to ${mode}`, 'success');
    } catch (e) {
      useToastStore.getState().showToast(`Failed to set mode: ${String(e)}`, 'error');
    }
  },

  saveMacro: async (macro) => {
    try {
      const saved = await MacroEngineBridge.saveMacro(macro);
      await get().refreshAll();
      useToastStore.getState().showToast(`Saved "${saved.name}"`, 'success');
      return saved;
    } catch (e) {
      useToastStore.getState().showToast(`Save failed: ${String(e)}`, 'error');
      return null;
    }
  },

  toggleMacroEnabled: async (macroId, enabled) => {
    try {
      await MacroEngineBridge.setMacroEnabled(macroId, enabled);
      await get().refreshAll();
    } catch (e) {
      useToastStore.getState().showToast(`Update failed: ${String(e)}`, 'error');
    }
  },

  deleteMacro: async (macroId) => {
    try {
      await MacroEngineBridge.deleteMacro(macroId);
      await get().refreshAll();
      useToastStore.getState().showToast('Macro deleted', 'info');
    } catch (e) {
      useToastStore.getState().showToast(`Delete failed: ${String(e)}`, 'error');
    }
  },

  testRunMacro: async (macroId, triggerId = '') => {
    try {
      const ok = await MacroEngineBridge.testRunMacro(macroId, triggerId);
      if (ok) {
        useToastStore.getState().showToast('Test run dispatched', 'success');
      }
    } catch (e) {
      useToastStore.getState().showToast(`Test run failed: ${String(e)}`, 'error');
    }
  },

  pinMacroShortcut: async (macroId, mode = 'run') => {
    try {
      const ok = await MacroEngineBridge.pinMacroShortcut(macroId, mode);
      if (ok) {
        useToastStore
          .getState()
          .showToast(
            mode === 'open'
              ? 'Open-in-App shortcut prompt sent'
              : 'Silent Run shortcut prompt sent',
            'success',
          );
      } else {
        useToastStore
          .getState()
          .showToast('Launcher does not support pinned shortcuts', 'warning');
      }
    } catch (e) {
      useToastStore.getState().showToast(`Pin failed: ${String(e)}`, 'error');
    }
  },

  saveVariable: async (name, type, value) => {
    try {
      await MacroEngineBridge.saveVariable(name, type, value);
      const variables = await MacroEngineBridge.getAllVariables();
      set({ variables });
      useToastStore.getState().showToast(`Variable "${name}" saved`, 'success');
    } catch (e) {
      useToastStore.getState().showToast(`Save variable failed: ${String(e)}`, 'error');
    }
  },

  deleteVariable: async (name) => {
    try {
      await MacroEngineBridge.deleteVariable(name);
      const variables = await MacroEngineBridge.getAllVariables();
      set({ variables });
      useToastStore.getState().showToast(`Variable "${name}" removed`, 'info');
    } catch (e) {
      useToastStore.getState().showToast(`Delete failed: ${String(e)}`, 'error');
    }
  },

  applyStopwatchAction: async (name, action) => {
    try {
      await MacroEngineBridge.applyStopwatchAction(name, action);
      const stopwatches = await MacroEngineBridge.getAllStopwatches();
      set({ stopwatches });
    } catch (e) {
      useToastStore.getState().showToast(`Stopwatch error: ${String(e)}`, 'error');
    }
  },

  deleteStopwatch: async (name) => {
    try {
      await MacroEngineBridge.deleteStopwatch(name);
      const stopwatches = await MacroEngineBridge.getAllStopwatches();
      set({ stopwatches });
      useToastStore.getState().showToast(`Stopwatch "${name}" removed`, 'info');
    } catch (e) {
      useToastStore.getState().showToast(`Delete failed: ${String(e)}`, 'error');
    }
  },

  saveFloatingButton: async (btn) => {
    try {
      await MacroEngineBridge.saveFloatingButton(btn);
      const floatingButtons = await MacroEngineBridge.getFloatingButtons();
      set({ floatingButtons });
      useToastStore.getState().showToast(`Floating button "${btn.label}" saved`, 'success');
    } catch (e) {
      useToastStore.getState().showToast(`Floating button error: ${String(e)}`, 'error');
    }
  },

  deleteFloatingButton: async (id) => {
    try {
      await MacroEngineBridge.deleteFloatingButton(id);
      const floatingButtons = await MacroEngineBridge.getFloatingButtons();
      set({ floatingButtons });
      useToastStore.getState().showToast('Floating button removed', 'info');
    } catch (e) {
      useToastStore.getState().showToast(`Delete failed: ${String(e)}`, 'error');
    }
  },

  setQuickTile: async (slot, macroId) => {
    try {
      await MacroEngineBridge.setQuickTile(slot, macroId);
      const quickTiles = await MacroEngineBridge.getQuickTiles();
      set({ quickTiles });
      useToastStore.getState().showToast(`Quick Tile ${slot} updated`, 'success');
    } catch (e) {
      useToastStore.getState().showToast(`Quick Tile error: ${String(e)}`, 'error');
    }
  },

  saveGeofence: async (zone) => {
    try {
      await MacroEngineBridge.saveGeofence(zone);
      const geofences = await MacroEngineBridge.getAllGeofences();
      set({ geofences });
      useToastStore.getState().showToast(`Geofence "${zone.name}" saved`, 'success');
    } catch (e) {
      useToastStore.getState().showToast(`Geofence error: ${String(e)}`, 'error');
    }
  },

  deleteGeofence: async (id) => {
    try {
      await MacroEngineBridge.deleteGeofence(id);
      const geofences = await MacroEngineBridge.getAllGeofences();
      set({ geofences });
      useToastStore.getState().showToast('Geofence removed', 'info');
    } catch (e) {
      useToastStore.getState().showToast(`Delete failed: ${String(e)}`, 'error');
    }
  },

  clearLogs: async () => {
    try {
      await MacroEngineBridge.clearLogs();
      set({ logs: [] });
      useToastStore.getState().showToast('Logs cleared', 'info');
    } catch (e) {
      useToastStore.getState().showToast(`Failed to clear logs: ${String(e)}`, 'error');
    }
  },

  toggleBankingMode: async (active) => {
    try {
      await MacroEngineBridge.setBankingMode(active);
      await get().refreshAll();
      useToastStore
        .getState()
        .showToast(
          active ? 'Banking Mode ON — Accessibility paused' : 'Banking Mode OFF',
          active ? 'warning' : 'success',
        );
    } catch (e) {
      useToastStore.getState().showToast(`Banking mode error: ${String(e)}`, 'error');
    }
  },

  setProtectedBankingApps: async (packages) => {
    try {
      await MacroEngineBridge.setProtectedBankingApps(packages);
      set({ protectedBankingApps: packages });
      useToastStore.getState().showToast('Protected banking apps updated', 'success');
    } catch (e) {
      useToastStore.getState().showToast(`Failed to save banking apps: ${String(e)}`, 'error');
    }
  },

  prependLog: (entry) => {
    set((state) => ({ logs: [entry, ...state.logs].slice(0, 300) }));
  },
}));
