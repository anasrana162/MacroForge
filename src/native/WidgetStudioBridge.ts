import { NativeEventEmitter, NativeModules, Platform } from 'react-native';

export type WidgetKind = 'control_panel' | 'clock' | 'status';

export type WidgetTheme =
  | 'wallpaper_tint'
  | 'nothing_dots'
  | 'crimson_grid'
  | 'obsidian'
  | 'dark_glass'
  | 'clean_light'
  | 'transparent';

export type ClockStyle =
  | 'nothing_dot'
  | 'oneplus_stack'
  | 'retro_flip'
  | 'cyber_split'
  | 'editorial_serif'
  | 'ring_chrono'
  | 'pixel_stacked'
  | 'pixel_minimal'
  | 'analog_minimal';

export type WidgetTileType =
  | 'macro'
  | 'folder'
  | 'file_manager'
  | 'settings'
  | 'mode'
  | 'banking'
  | 'var_toggle'
  | 'var_inc'
  | 'app'
  | 'lock_screen'
  | 'ringer_cycle'
  | 'system_volume'
  | 'music_volume'
  | 'brightness';

export interface WidgetTile {
  id: string;
  label: string;
  type: WidgetTileType;
  target: string;
  extra?: string;
  span?: 1 | 2 | 4;
}

export interface WidgetDesign {
  id: string;
  name: string;
  kind: WidgetKind;
  theme: WidgetTheme;
  accentColor: string;
  cornerRadius?: number;
  showHeader?: boolean;
  showTitle?: boolean;
  showEditButton?: boolean;
  showTileLabels?: boolean;
  showTileSubLabels?: boolean;
  showBackdropPattern?: boolean;
  columns?: number; // 0 = Auto (dynamic by widget width), or 2..5
  autoFitRows?: boolean;
  // Clock & Status fields
  clockStyle?: ClockStyle;
  showUnlitDots?: boolean;
  use24h?: boolean;
  showDate?: boolean;
  showBattery?: boolean;
  showMode?: boolean;
  showWifi?: boolean;
  tapActionType?: 'clock_app' | 'file_manager' | 'open_app';
  magicTemplate?: string;
  // Tiles (up to 8 for control_panel, up to 4 for hybrid clock/status)
  tiles: WidgetTile[];
  updatedAt?: number;
}

export interface PlacedWidgetSlot {
  appWidgetId: number;
  providerKind: 'control_panel' | 'clock';
  designId: string;
  designKind?: WidgetKind;
  designName: string;
  isSharedDesign?: boolean;
  widthDp: number;
  heightDp: number;
}

interface NativeWidgetStudioSpec {
  getWidgetDesigns(): Promise<string>;
  saveWidgetDesign(designJson: string): Promise<string>;
  deleteWidgetDesign(id: string): Promise<boolean>;
  pinWidgetDesign(designId: string): Promise<boolean>;
  refreshAllWidgets(): Promise<boolean>;
  getPlacedWidgets(): Promise<string>;
  assignDesignToWidget(appWidgetId: number, designId: string): Promise<boolean>;
  removePlacedWidget(appWidgetId: number): Promise<boolean>;
  getLauncherPackage(): Promise<string>;
  getWallpaperAccentHex(): Promise<string>;
  renderPreviewBase64(designJson: string): Promise<string>;
  consumePendingEditWidgetId(): Promise<string>;
  consumePendingResetHome(): Promise<boolean>;
  addListener(eventName: string): void;
  removeListeners(count: number): void;
}

const nativeMod = NativeModules.WidgetStudioModule as NativeWidgetStudioSpec | undefined;

const emitter =
  Platform.OS === 'android' && nativeMod ? new NativeEventEmitter(nativeMod as never) : null;

function requireNative(): NativeWidgetStudioSpec {
  if (!nativeMod) {
    throw new Error('WidgetStudioModule is unavailable on this platform');
  }
  return nativeMod;
}

export const WidgetStudioBridge = {
  isAvailable(): boolean {
    return Platform.OS === 'android' && Boolean(nativeMod);
  },

  async getWidgetDesigns(): Promise<WidgetDesign[]> {
    const raw = await requireNative().getWidgetDesigns();
    return JSON.parse(raw) as WidgetDesign[];
  },

  async saveWidgetDesign(design: WidgetDesign): Promise<WidgetDesign> {
    const raw = await requireNative().saveWidgetDesign(JSON.stringify(design));
    return JSON.parse(raw) as WidgetDesign;
  },

  async deleteWidgetDesign(id: string): Promise<boolean> {
    return requireNative().deleteWidgetDesign(id);
  },

  async pinWidgetDesign(designId: string): Promise<boolean> {
    return requireNative().pinWidgetDesign(designId);
  },

  async refreshAllWidgets(): Promise<boolean> {
    return requireNative().refreshAllWidgets();
  },

  async getPlacedWidgets(): Promise<PlacedWidgetSlot[]> {
    const raw = await requireNative().getPlacedWidgets();
    return JSON.parse(raw) as PlacedWidgetSlot[];
  },

  async assignDesignToWidget(appWidgetId: number, designId: string): Promise<boolean> {
    return requireNative().assignDesignToWidget(appWidgetId, designId);
  },

  async removePlacedWidget(appWidgetId: number): Promise<boolean> {
    return requireNative().removePlacedWidget(appWidgetId);
  },

  async getLauncherPackage(): Promise<string> {
    if (!nativeMod) return '';
    return nativeMod.getLauncherPackage();
  },

  async getWallpaperAccentHex(): Promise<string> {
    if (!nativeMod) return '#EF233C';
    return nativeMod.getWallpaperAccentHex();
  },

  async renderPreviewBase64(design: WidgetDesign): Promise<string> {
    return requireNative().renderPreviewBase64(JSON.stringify(design));
  },

  async consumePendingEditWidgetId(): Promise<string> {
    if (!nativeMod) return '';
    return nativeMod.consumePendingEditWidgetId();
  },

  async consumePendingResetHome(): Promise<boolean> {
    if (!nativeMod) return false;
    return nativeMod.consumePendingResetHome();
  },

  subscribeToEditWidget(callback: (designId: string) => void): () => void {
    if (!emitter) return () => {};
    const sub = emitter.addListener('MacroForgeEditWidget', (raw: unknown) => {
      if (typeof raw === 'string' && raw.trim()) {
        callback(raw.trim());
      }
    });
    return () => sub.remove();
  },

  subscribeToResetHome(callback: () => void): () => void {
    if (!emitter) return () => {};
    const sub = emitter.addListener('MacroForgeResetHome', () => {
      callback();
    });
    return () => sub.remove();
  },
};
