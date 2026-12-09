import { useCallback, useMemo, useState } from 'react';
import { COMMON_VARIABLE_PRESETS, VariablePreset } from '../../constants/variablePresets';
import { useMacroStore } from '../../store/macroStore';
import { useNavigationStore } from '../../store/navigationStore';
import { useToastStore } from '../../store/toastStore';
import { MacroVariable, VariableType } from '../../types/macro';

export const useVariables = () => {
  const variables = useMacroStore((s) => s.variables);
  const saveVariable = useMacroStore((s) => s.saveVariable);
  const deleteVariable = useMacroStore((s) => s.deleteVariable);
  const goBack = useNavigationStore((s) => s.goBack);
  const showToast = useToastStore((s) => s.showToast);

  const [name, setName] = useState('');
  const [type, setType] = useState<VariableType>('STRING');
  const [value, setValue] = useState('');
  const [activeTab, setActiveTab] = useState<'my' | 'presets'>('my');

  const existingNames = useMemo(
    () => new Set(variables.map((v) => v.name.toLowerCase())),
    [variables],
  );

  const handleAdd = useCallback(async () => {
    const clean = name.trim();
    if (!clean) {
      showToast('Enter a variable name', 'warning');
      return;
    }
    await saveVariable(clean, type, value);
    setName('');
    setValue('');
  }, [name, type, value, saveVariable, showToast]);

  const handleQuickAddPreset = useCallback(
    async (preset: VariablePreset) => {
      await saveVariable(preset.name, preset.type, preset.defaultValue);
    },
    [saveVariable],
  );

  const handleToggleBoolean = useCallback(
    async (variable: MacroVariable) => {
      const next = variable.value.toLowerCase() === 'true' ? 'false' : 'true';
      await saveVariable(variable.name, 'BOOLEAN', next);
    },
    [saveVariable],
  );

  const handleStepNumber = useCallback(
    async (variable: MacroVariable, delta: number) => {
      const current = Number(variable.value) || 0;
      const next =
        variable.type === 'INTEGER' ? String(Math.round(current + delta)) : String(current + delta);
      await saveVariable(variable.name, variable.type, next);
    },
    [saveVariable],
  );

  const handleLoadIntoForm = useCallback((variable: MacroVariable) => {
    setName(variable.name);
    setType(variable.type);
    setValue(variable.value);
    setActiveTab('my');
  }, []);

  return {
    variables,
    presets: COMMON_VARIABLE_PRESETS,
    existingNames,
    activeTab,
    setActiveTab,
    name,
    setName,
    type,
    setType,
    value,
    setValue,
    handleAdd,
    handleQuickAddPreset,
    handleToggleBoolean,
    handleStepNumber,
    handleLoadIntoForm,
    deleteVariable,
    goBack,
  };
};
