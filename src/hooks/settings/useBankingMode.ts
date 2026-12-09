import { useCallback, useEffect, useMemo, useState } from 'react';
import { MacroEngineBridge } from '../../native/MacroEngineBridge';
import { useMacroStore } from '../../store/macroStore';
import { useNavigationStore } from '../../store/navigationStore';
import { InstalledApp } from '../../types/macro';

export const useBankingMode = () => {
  const status = useMacroStore((s) => s.status);
  const permissions = useMacroStore((s) => s.permissions);
  const protectedBankingApps = useMacroStore((s) => s.protectedBankingApps);
  const toggleBankingMode = useMacroStore((s) => s.toggleBankingMode);
  const setProtectedBankingApps = useMacroStore((s) => s.setProtectedBankingApps);
  const goBack = useNavigationStore((s) => s.goBack);

  const [installedApps, setInstalledApps] = useState<InstalledApp[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loadingApps, setLoadingApps] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!MacroEngineBridge.isAvailable()) return;
      setLoadingApps(true);
      try {
        const apps = await MacroEngineBridge.getInstalledApps();
        if (active) setInstalledApps(apps);
      } finally {
        if (active) setLoadingApps(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, []);

  const filteredApps = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = installedApps.filter(
      (app) =>
        !q ||
        app.label.toLowerCase().includes(q) ||
        app.packageName.toLowerCase().includes(q),
    );
    // Float selected banking apps to top
    return list.sort((a, b) => {
      const aSel = protectedBankingApps.includes(a.packageName) ? 0 : 1;
      const bSel = protectedBankingApps.includes(b.packageName) ? 0 : 1;
      if (aSel !== bSel) return aSel - bSel;
      return a.label.localeCompare(b.label);
    });
  }, [installedApps, searchQuery, protectedBankingApps]);

  const toggleAppProtected = useCallback(
    async (packageName: string) => {
      const next = protectedBankingApps.includes(packageName)
        ? protectedBankingApps.filter((p) => p !== packageName)
        : [...protectedBankingApps, packageName];
      await setProtectedBankingApps(next);
    },
    [protectedBankingApps, setProtectedBankingApps],
  );

  return {
    bankingModeActive: status.bankingModeActive,
    accessibilityEnabled: permissions.accessibility,
    hasAutoRestore: permissions.writeSecureSettings,
    protectedBankingApps,
    filteredApps,
    searchQuery,
    setSearchQuery,
    loadingApps,
    toggleBankingMode,
    toggleAppProtected,
    goBack,
  };
};
