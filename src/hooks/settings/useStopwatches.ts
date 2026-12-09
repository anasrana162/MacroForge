import { useCallback, useEffect, useState } from 'react';
import { useMacroStore } from '../../store/macroStore';
import { useNavigationStore } from '../../store/navigationStore';
import { useToastStore } from '../../store/toastStore';

export function formatStopwatchDuration(ms: number): string {
  const totalSecs = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(totalSecs / 3600);
  const mins = Math.floor((totalSecs % 3600) / 60);
  const secs = totalSecs % 60;
  return [hrs, mins, secs].map((v) => String(v).padStart(2, '0')).join(':');
}

export const useStopwatches = () => {
  const stopwatches = useMacroStore((s) => s.stopwatches);
  const applyStopwatchAction = useMacroStore((s) => s.applyStopwatchAction);
  const deleteStopwatch = useMacroStore((s) => s.deleteStopwatch);
  const goBack = useNavigationStore((s) => s.goBack);
  const showToast = useToastStore((s) => s.showToast);

  const [newName, setNewName] = useState('');
  const [nowMs, setNowMs] = useState(Date.now());

  useEffect(() => {
    const hasRunning = stopwatches.some((sw) => sw.isRunning);
    if (!hasRunning) return;
    const timer = setInterval(() => setNowMs(Date.now()), 500);
    return () => clearInterval(timer);
  }, [stopwatches]);

  const handleCreate = useCallback(async () => {
    const clean = newName.trim();
    if (!clean) {
      showToast('Enter a stopwatch name', 'warning');
      return;
    }
    await applyStopwatchAction(clean, 'reset');
    setNewName('');
    showToast(`Stopwatch "${clean}" created`, 'success');
  }, [newName, applyStopwatchAction, showToast]);

  return {
    stopwatches,
    nowMs,
    newName,
    setNewName,
    handleCreate,
    applyStopwatchAction,
    deleteStopwatch,
    goBack,
  };
};
