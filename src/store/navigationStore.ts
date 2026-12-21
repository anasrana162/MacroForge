import { create } from 'zustand';
import { ComponentKind } from '../types/macro';

export type RootTab = 'Home' | 'Macros' | 'Logs' | 'Settings';

export type RouteEntry =
  | { name: 'Tabs' }
  | { name: 'MacroEditor'; params?: { macroId?: string; isActionBlock?: boolean } }
  | {
      name: 'ComponentPicker';
      params: {
        kind: ComponentKind;
        onSelectType: (type: string) => void;
      };
    }
  | { name: 'ActionBlocks' }
  | { name: 'Stopwatches' }
  | { name: 'FloatingButtons' }
  | { name: 'QuickTiles' }
  | { name: 'Geofences' }
  | { name: 'Backup' }
  | { name: 'BankingMode' }
  | { name: 'Variables' }
  | { name: 'Permissions' }
  | { name: 'Guide' }
  | { name: 'SettingsShortcuts' }
  | { name: 'FileManager'; params?: { initialPath?: string } }
  | { name: 'WidgetStudio'; params?: { editDesignId?: string } }
  | { name: 'NetworkToolkit' }
  | { name: 'LinuxTerminal'; params?: { initialWorkDir?: string } };

interface NavigationState {
  activeTab: RootTab;
  stack: RouteEntry[];
  setActiveTab: (tab: RootTab) => void;
  navigate: (entry: RouteEntry) => void;
  goBack: () => boolean;
  resetToTab: (tab: RootTab) => void;
}

export const useNavigationStore = create<NavigationState>((set, get) => ({
  activeTab: 'Home',
  stack: [{ name: 'Tabs' }],
  setActiveTab: (activeTab) => set({ activeTab, stack: [{ name: 'Tabs' }] }),
  navigate: (entry) => set((state) => ({ stack: [...state.stack, entry] })),
  goBack: () => {
    const current = get().stack;
    if (current.length <= 1) {
      return false;
    }
    set({ stack: current.slice(0, -1) });
    return true;
  },
  resetToTab: (activeTab) => set({ activeTab, stack: [{ name: 'Tabs' }] }),
}));
