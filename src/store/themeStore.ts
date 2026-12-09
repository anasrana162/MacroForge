import { create } from 'zustand';

interface ThemeState {
  isDarkTheme: boolean;
  toggleTheme: () => void;
  setDarkTheme: (isDark: boolean) => void;
}

export const useThemeStore = create<ThemeState>((set) => ({
  isDarkTheme: true,
  toggleTheme: () => set((state) => ({ isDarkTheme: !state.isDarkTheme })),
  setDarkTheme: (isDarkTheme) => set({ isDarkTheme }),
}));
