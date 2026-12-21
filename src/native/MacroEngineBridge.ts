import { NativeEventEmitter, NativeModules, Platform } from 'react-native';
import {
  DeviceModeInfo,
  EngineStatus,
  FloatingButtonConfig,
  GeofenceZone,
  InstalledApp,
  LocationFix,
  LogEntry,
  MacroDefinition,
  MacroStopwatch,
  MacroVariable,
  PermissionStatuses,
  QuickTilesConfig,
  WifiNetwork,
} from '../types/macro';

interface NativeMacroEngineSpec {
  getEngineStatus(): Promise<string>;
  setEngineEnabled(enabled: boolean): Promise<boolean>;
  setCurrentMode(mode: string): Promise<boolean>;
  getAllMacros(): Promise<string>;
  saveMacro(macroJson: string): Promise<string>;
  setMacroEnabled(macroId: string, enabled: boolean): Promise<boolean>;
  deleteMacro(macroId: string): Promise<boolean>;
  testRunMacro(macroId: string, triggerId: string): Promise<boolean>;
  pinMacroShortcut(macroId: string, mode: string): Promise<boolean>;
  consumePendingOpenMacroId(): Promise<string>;
  getAllVariables(): Promise<string>;
  saveVariable(name: string, type: string, value: string): Promise<boolean>;
  deleteVariable(name: string): Promise<boolean>;
  getAllStopwatches(): Promise<string>;
  applyStopwatchAction(name: string, action: string): Promise<string>;
  deleteStopwatch(name: string): Promise<boolean>;
  getLogs(limit: number): Promise<string>;
  clearLogs(): Promise<boolean>;
  getPermissionStatuses(): Promise<PermissionStatuses>;
  openPermissionSettings(key: string): Promise<boolean>;
  getProtectedBankingApps(): Promise<string>;
  setProtectedBankingApps(packages: string[]): Promise<boolean>;
  setBankingMode(active: boolean): Promise<boolean>;
  getInstalledApps(): Promise<string>;
  exportBackupJson(): Promise<string>;
  importBackupJson(json: string): Promise<number>;
  getAvailableWifiNetworks(): Promise<string>;
  getFloatingButtons(): Promise<string>;
  saveFloatingButton(btnJson: string): Promise<string>;
  deleteFloatingButton(id: string): Promise<boolean>;
  getQuickTiles(): Promise<string>;
  setQuickTile(slot: number, macroId: string): Promise<boolean>;
  getDeviceModes(): Promise<string>;
  getAllGeofences(): Promise<string>;
  saveGeofence(zoneJson: string): Promise<string>;
  deleteGeofence(id: string): Promise<boolean>;
  getCurrentLocation(): Promise<string>;
  addListener(eventName: string): void;
  removeListeners(count: number): void;
}

const nativeModule = NativeModules.MacroEngineModule as NativeMacroEngineSpec | undefined;

const emitter =
  Platform.OS === 'android' && nativeModule
    ? new NativeEventEmitter(nativeModule as never)
    : null;

function requireNative(): NativeMacroEngineSpec {
  if (!nativeModule) {
    throw new Error('MacroEngineModule native module is unavailable on this platform');
  }
  return nativeModule;
}

export const MacroEngineBridge = {
  isAvailable(): boolean {
    return Platform.OS === 'android' && Boolean(nativeModule);
  },

  async getEngineStatus(): Promise<EngineStatus> {
    const raw = await requireNative().getEngineStatus();
    return JSON.parse(raw) as EngineStatus;
  },

  async setEngineEnabled(enabled: boolean): Promise<boolean> {
    return requireNative().setEngineEnabled(enabled);
  },

  async setCurrentMode(mode: string): Promise<boolean> {
    return requireNative().setCurrentMode(mode);
  },

  async getAllMacros(): Promise<MacroDefinition[]> {
    const raw = await requireNative().getAllMacros();
    return JSON.parse(raw) as MacroDefinition[];
  },

  async saveMacro(macro: MacroDefinition): Promise<MacroDefinition> {
    const raw = await requireNative().saveMacro(JSON.stringify(macro));
    return JSON.parse(raw) as MacroDefinition;
  },

  async setMacroEnabled(macroId: string, enabled: boolean): Promise<boolean> {
    return requireNative().setMacroEnabled(macroId, enabled);
  },

  async deleteMacro(macroId: string): Promise<boolean> {
    return requireNative().deleteMacro(macroId);
  },

  async testRunMacro(macroId: string, triggerId = ''): Promise<boolean> {
    return requireNative().testRunMacro(macroId, triggerId);
  },

  async pinMacroShortcut(macroId: string, mode: 'run' | 'open' = 'run'): Promise<boolean> {
    return requireNative().pinMacroShortcut(macroId, mode);
  },

  async consumePendingOpenMacroId(): Promise<string> {
    if (!nativeModule?.consumePendingOpenMacroId) return '';
    return nativeModule.consumePendingOpenMacroId();
  },

  async getAllVariables(): Promise<MacroVariable[]> {
    const raw = await requireNative().getAllVariables();
    return JSON.parse(raw) as MacroVariable[];
  },

  async saveVariable(name: string, type: string, value: string): Promise<boolean> {
    return requireNative().saveVariable(name, type, value);
  },

  async deleteVariable(name: string): Promise<boolean> {
    return requireNative().deleteVariable(name);
  },

  async getAllStopwatches(): Promise<MacroStopwatch[]> {
    const raw = await requireNative().getAllStopwatches();
    return JSON.parse(raw) as MacroStopwatch[];
  },

  async applyStopwatchAction(
    name: string,
    action: 'start' | 'pause' | 'reset' | 'restart',
  ): Promise<MacroStopwatch> {
    const raw = await requireNative().applyStopwatchAction(name, action);
    return JSON.parse(raw) as MacroStopwatch;
  },

  async deleteStopwatch(name: string): Promise<boolean> {
    return requireNative().deleteStopwatch(name);
  },

  async getLogs(limit = 200): Promise<LogEntry[]> {
    const raw = await requireNative().getLogs(limit);
    return JSON.parse(raw) as LogEntry[];
  },

  async clearLogs(): Promise<boolean> {
    return requireNative().clearLogs();
  },

  async getPermissionStatuses(): Promise<PermissionStatuses> {
    return requireNative().getPermissionStatuses();
  },

  async openPermissionSettings(key: keyof PermissionStatuses | 'locationServices'): Promise<boolean> {
    return requireNative().openPermissionSettings(key);
  },

  async getProtectedBankingApps(): Promise<string[]> {
    const raw = await requireNative().getProtectedBankingApps();
    return JSON.parse(raw) as string[];
  },

  async setProtectedBankingApps(packages: string[]): Promise<boolean> {
    return requireNative().setProtectedBankingApps(packages);
  },

  async setBankingMode(active: boolean): Promise<boolean> {
    return requireNative().setBankingMode(active);
  },

  async getInstalledApps(): Promise<InstalledApp[]> {
    const raw = await requireNative().getInstalledApps();
    return JSON.parse(raw) as InstalledApp[];
  },

  async exportBackupJson(): Promise<string> {
    return requireNative().exportBackupJson();
  },

  async importBackupJson(json: string): Promise<number> {
    return requireNative().importBackupJson(json);
  },

  async getAvailableWifiNetworks(): Promise<WifiNetwork[]> {
    const raw = await requireNative().getAvailableWifiNetworks();
    return JSON.parse(raw) as WifiNetwork[];
  },

  async getFloatingButtons(): Promise<FloatingButtonConfig[]> {
    const raw = await requireNative().getFloatingButtons();
    return JSON.parse(raw) as FloatingButtonConfig[];
  },

  async saveFloatingButton(btn: FloatingButtonConfig): Promise<FloatingButtonConfig> {
    const raw = await requireNative().saveFloatingButton(JSON.stringify(btn));
    return JSON.parse(raw) as FloatingButtonConfig;
  },

  async deleteFloatingButton(id: string): Promise<boolean> {
    return requireNative().deleteFloatingButton(id);
  },

  async getQuickTiles(): Promise<QuickTilesConfig> {
    const raw = await requireNative().getQuickTiles();
    return JSON.parse(raw) as QuickTilesConfig;
  },

  async setQuickTile(slot: 1 | 2, macroId: string): Promise<boolean> {
    return requireNative().setQuickTile(slot, macroId);
  },

  async getDeviceModes(): Promise<DeviceModeInfo[]> {
    const raw = await requireNative().getDeviceModes();
    return JSON.parse(raw) as DeviceModeInfo[];
  },

  async getAllGeofences(): Promise<GeofenceZone[]> {
    const raw = await requireNative().getAllGeofences();
    return JSON.parse(raw) as GeofenceZone[];
  },

  async saveGeofence(zone: GeofenceZone): Promise<GeofenceZone> {
    const raw = await requireNative().saveGeofence(JSON.stringify(zone));
    return JSON.parse(raw) as GeofenceZone;
  },

  async deleteGeofence(id: string): Promise<boolean> {
    return requireNative().deleteGeofence(id);
  },

  async getCurrentLocation(): Promise<LocationFix | null> {
    const raw = await requireNative().getCurrentLocation();
    if (!raw) return null;
    return JSON.parse(raw) as LocationFix;
  },

  subscribeToLogs(callback: (entry: LogEntry) => void): () => void {
    if (!emitter) {
      return () => {};
    }
    const sub = emitter.addListener('MacroForgeLog', (raw: unknown) => {
      if (typeof raw !== 'string') return;
      try {
        callback(JSON.parse(raw) as LogEntry);
      } catch {
        // Ignore malformed payloads
      }
    });
    return () => sub.remove();
  },

  subscribeToMacroChanges(callback: () => void): () => void {
    if (!emitter) {
      return () => {};
    }
    const sub = emitter.addListener('MacroForgeMacrosChanged', callback);
    return () => sub.remove();
  },

  subscribeToOpenMacro(callback: (macroId: string) => void): () => void {
    if (!emitter) {
      return () => {};
    }
    const sub = emitter.addListener('MacroForgeOpenMacro', (raw: unknown) => {
      if (typeof raw === 'string' && raw.trim().length > 0) {
        callback(raw.trim());
      }
    });
    return () => sub.remove();
  },
};
