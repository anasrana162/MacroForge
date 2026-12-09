import { useMemo, useState, useCallback } from 'react';
import { hasTriggerBoundActions } from '../../screens/macros/components/TestRunTriggerModal';
import { useMacroStore } from '../../store/macroStore';
import { useNavigationStore } from '../../store/navigationStore';
import { MacroDefinition } from '../../types/macro';

export const useMacroList = () => {
  const macros = useMacroStore((s) => s.macros);
  const toggleMacroEnabled = useMacroStore((s) => s.toggleMacroEnabled);
  const deleteMacro = useMacroStore((s) => s.deleteMacro);
  const testRunMacro = useMacroStore((s) => s.testRunMacro);
  const pinMacroShortcut = useMacroStore((s) => s.pinMacroShortcut);
  const refreshAll = useMacroStore((s) => s.refreshAll);
  const navigate = useNavigationStore((s) => s.navigate);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [pendingTestMacro, setPendingTestMacro] = useState<MacroDefinition | null>(null);

  const regularMacros = useMemo(
    () => macros.filter((m) => !m.isActionBlock),
    [macros],
  );

  const categories = useMemo(() => {
    const set = new Set<string>(['All']);
    regularMacros.forEach((m) => set.add(m.category || 'General'));
    return Array.from(set);
  }, [regularMacros]);

  const filteredMacros = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return regularMacros.filter((m) => {
      const catMatch = selectedCategory === 'All' || (m.category || 'General') === selectedCategory;
      const qMatch =
        !q ||
        m.name.toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q);
      return catMatch && qMatch;
    });
  }, [regularMacros, searchQuery, selectedCategory]);

  const openCreateMacro = useCallback(() => {
    navigate({ name: 'MacroEditor' });
  }, [navigate]);

  const openEditMacro = useCallback(
    (macroId: string) => {
      navigate({ name: 'MacroEditor', params: { macroId } });
    },
    [navigate],
  );

  const confirmDelete = useCallback(async () => {
    if (!pendingDeleteId) return;
    await deleteMacro(pendingDeleteId);
    setPendingDeleteId(null);
  }, [pendingDeleteId, deleteMacro]);

  const requestTestRun = useCallback(
    (macro: MacroDefinition) => {
      if (hasTriggerBoundActions(macro)) {
        setPendingTestMacro(macro);
      } else {
        testRunMacro(macro.id);
      }
    },
    [testRunMacro],
  );

  const confirmTestRunTrigger = useCallback(
    async (triggerId: string) => {
      if (!pendingTestMacro) return;
      const id = pendingTestMacro.id;
      setPendingTestMacro(null);
      await testRunMacro(id, triggerId);
    },
    [pendingTestMacro, testRunMacro],
  );

  return {
    searchQuery,
    setSearchQuery,
    selectedCategory,
    setSelectedCategory,
    categories,
    filteredMacros,
    pendingDeleteId,
    setPendingDeleteId,
    confirmDelete,
    pendingTestMacro,
    setPendingTestMacro,
    requestTestRun,
    confirmTestRunTrigger,
    toggleMacroEnabled,
    testRunMacro,
    pinMacroShortcut,
    refreshAll,
    openCreateMacro,
    openEditMacro,
  };
};
