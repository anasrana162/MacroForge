import { useCallback, useMemo, useState } from 'react';
import { buildDefaultConfig, findDescriptor } from '../../constants/registry';
import { hasTriggerBoundActions } from '../../screens/macros/components/TestRunTriggerModal';
import { useMacroStore } from '../../store/macroStore';
import { useNavigationStore } from '../../store/navigationStore';
import { useToastStore } from '../../store/toastStore';
import { ComponentKind, ComponentNode, MacroDefinition } from '../../types/macro';

function makeId(): string {
  return `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
}

export const useMacroEditor = (macroId?: string, createAsActionBlock = false) => {
  const existing = useMacroStore((s) => s.macros.find((m) => m.id === macroId));
  const saveMacro = useMacroStore((s) => s.saveMacro);
  const testRunMacro = useMacroStore((s) => s.testRunMacro);
  const navigate = useNavigationStore((s) => s.navigate);
  const goBack = useNavigationStore((s) => s.goBack);
  const showToast = useToastStore((s) => s.showToast);

  const initial: MacroDefinition = useMemo(() => {
    if (existing) {
      return {
        ...existing,
        triggers: [...existing.triggers],
        actions: [...existing.actions],
        constraints: [...existing.constraints],
      };
    }
    const now = Date.now();
    return {
      id: makeId(),
      name: '',
      description: '',
      category: 'General',
      enabled: true,
      excludeFromLog: false,
      isActionBlock: createAsActionBlock,
      triggers: [],
      actions: [],
      constraints: [],
      constraintLogic: 'AND',
      localVariables: {},
      actionBlockInputs: [],
      actionBlockOutputs: [],
      lastTriggeredAt: 0,
      createdAt: now,
      updatedAt: now,
    };
  }, [existing, createAsActionBlock]);

  const [draft, setDraft] = useState<MacroDefinition>(initial);
  const [showTestTriggerPicker, setShowTestTriggerPicker] = useState(false);
  const [editingNode, setEditingNode] = useState<{
    kind: ComponentKind;
    node: ComponentNode;
    isNew: boolean;
  } | null>(null);

  const updateField = useCallback(
    <K extends keyof MacroDefinition>(key: K, value: MacroDefinition[K]) => {
      setDraft((prev) => ({ ...prev, [key]: value }));
    },
    [],
  );

  const openComponentPicker = useCallback(
    (kind: ComponentKind) => {
      navigate({
        name: 'ComponentPicker',
        params: {
          kind,
          onSelectType: (type: string) => {
            const desc = findDescriptor(type);
            if (!desc) return;
            const node: ComponentNode = {
              id: makeId(),
              type,
              enabled: true,
              config: buildDefaultConfig(desc),
            };
            goBack();
            if (desc.fields.length === 0) {
              setDraft((prev) => appendNode(prev, kind, node));
            } else {
              setEditingNode({ kind, node, isNew: true });
            }
          },
        },
      });
    },
    [navigate, goBack],
  );

  const openEditNode = useCallback((kind: ComponentKind, node: ComponentNode) => {
    setEditingNode({ kind, node, isNew: false });
  }, []);

  const saveEditingNode = useCallback((updatedConfig: Record<string, unknown>) => {
    setEditingNode((curr) => {
      if (!curr) return null;
      const updatedNode: ComponentNode = { ...curr.node, config: updatedConfig };
      setDraft((prev) => {
        if (!curr.isNew) {
          return replaceNode(prev, curr.kind, updatedNode);
        }
        let next = appendNode(prev, curr.kind, updatedNode);
        // Auto-append matching End If / End Loop so control-flow blocks stay balanced
        if (curr.kind === 'action' && updatedNode.type === 'action.if_clause') {
          next = appendNode(next, 'action', {
            id: makeId(),
            type: 'action.end_if',
            enabled: true,
            config: {},
          });
        } else if (
          curr.kind === 'action' &&
          (updatedNode.type === 'action.loop_repeat' ||
            updatedNode.type === 'action.loop_while')
        ) {
          next = appendNode(next, 'action', {
            id: makeId(),
            type: 'action.end_loop',
            enabled: true,
            config: {},
          });
        }
        return next;
      });
      return null;
    });
  }, []);

  const setLocalVariable = useCallback((key: string, value: string) => {
    setDraft((prev) => ({
      ...prev,
      localVariables: { ...prev.localVariables, [key]: value },
    }));
  }, []);

  const removeLocalVariable = useCallback((key: string) => {
    setDraft((prev) => {
      const copy = { ...prev.localVariables };
      delete copy[key];
      return { ...prev, localVariables: copy };
    });
  }, []);

  const removeNode = useCallback((kind: ComponentKind, nodeId: string) => {
    setDraft((prev) => {
      if (kind === 'trigger') {
        return { ...prev, triggers: prev.triggers.filter((n) => n.id !== nodeId) };
      }
      if (kind === 'action') {
        return { ...prev, actions: prev.actions.filter((n) => n.id !== nodeId) };
      }
      return { ...prev, constraints: prev.constraints.filter((n) => n.id !== nodeId) };
    });
  }, []);

  const reorderNode = useCallback(
    (kind: ComponentKind, fromIndex: number, toIndex: number) => {
      setDraft((prev) => {
        const move = (list: ComponentNode[]) => {
          if (
            fromIndex < 0 ||
            toIndex < 0 ||
            fromIndex >= list.length ||
            toIndex >= list.length
          ) {
            return list;
          }
          const copy = [...list];
          const [moved] = copy.splice(fromIndex, 1);
          copy.splice(toIndex, 0, moved);
          return copy;
        };
        if (kind === 'trigger') return { ...prev, triggers: move(prev.triggers) };
        if (kind === 'action') return { ...prev, actions: move(prev.actions) };
        return { ...prev, constraints: move(prev.constraints) };
      });
    },
    [],
  );

  const handleSave = useCallback(async () => {
    const trimmedName = draft.name.trim();
    if (!trimmedName) {
      showToast('Please enter a macro name', 'warning');
      return;
    }
    if (draft.actions.length === 0) {
      showToast('Add at least one action before saving', 'warning');
      return;
    }
    const saved = await saveMacro({ ...draft, name: trimmedName });
    if (saved) {
      goBack();
    }
  }, [draft, saveMacro, goBack, showToast]);

  const runTestWithTrigger = useCallback(
    async (triggerId = '') => {
      setShowTestTriggerPicker(false);
      if (draft.actions.length === 0) {
        showToast('Add at least one action to test', 'warning');
        return;
      }
      const name = draft.name.trim() || 'Untitled Macro';
      const saved = await saveMacro({ ...draft, name });
      if (saved) {
        await testRunMacro(saved.id, triggerId);
      }
    },
    [draft, saveMacro, testRunMacro, showToast],
  );

  const handleTestRun = useCallback(async () => {
    if (draft.actions.length === 0) {
      showToast('Add at least one action to test', 'warning');
      return;
    }
    if (hasTriggerBoundActions(draft)) {
      setShowTestTriggerPicker(true);
      return;
    }
    await runTestWithTrigger('');
  }, [draft, runTestWithTrigger, showToast]);

  return {
    draft,
    isEditingExisting: Boolean(existing),
    editingNode,
    setEditingNode,
    showTestTriggerPicker,
    setShowTestTriggerPicker,
    updateField,
    openComponentPicker,
    openEditNode,
    saveEditingNode,
    removeNode,
    reorderNode,
    setLocalVariable,
    removeLocalVariable,
    handleSave,
    handleTestRun,
    runTestWithTrigger,
    goBack,
  };
};

function appendNode(
  macro: MacroDefinition,
  kind: ComponentKind,
  node: ComponentNode,
): MacroDefinition {
  if (kind === 'trigger') return { ...macro, triggers: [...macro.triggers, node] };
  if (kind === 'action') return { ...macro, actions: [...macro.actions, node] };
  return { ...macro, constraints: [...macro.constraints, node] };
}

function replaceNode(
  macro: MacroDefinition,
  kind: ComponentKind,
  node: ComponentNode,
): MacroDefinition {
  const swap = (list: ComponentNode[]) => list.map((n) => (n.id === node.id ? node : n));
  if (kind === 'trigger') return { ...macro, triggers: swap(macro.triggers) };
  if (kind === 'action') return { ...macro, actions: swap(macro.actions) };
  return { ...macro, constraints: swap(macro.constraints) };
}
