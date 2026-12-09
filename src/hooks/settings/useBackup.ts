import { useCallback, useState } from 'react';
import { Share } from 'react-native';
import { MacroEngineBridge } from '../../native/MacroEngineBridge';
import { useMacroStore } from '../../store/macroStore';
import { useNavigationStore } from '../../store/navigationStore';
import { useToastStore } from '../../store/toastStore';

export const useBackup = () => {
  const refreshAll = useMacroStore((s) => s.refreshAll);
  const goBack = useNavigationStore((s) => s.goBack);
  const showToast = useToastStore((s) => s.showToast);

  const [exportedJson, setExportedJson] = useState('');
  const [importText, setImportText] = useState('');

  const handleExport = useCallback(async () => {
    try {
      const json = await MacroEngineBridge.exportBackupJson();
      setExportedJson(json);
      showToast('Backup JSON generated', 'success');
    } catch (e) {
      showToast(`Export failed: ${String(e)}`, 'error');
    }
  }, [showToast]);

  const handleShare = useCallback(async () => {
    try {
      const json = exportedJson || (await MacroEngineBridge.exportBackupJson());
      setExportedJson(json);
      await Share.share({
        title: 'MacroForge Backup',
        message: json,
      });
    } catch (e) {
      showToast(`Share failed: ${String(e)}`, 'error');
    }
  }, [exportedJson, showToast]);

  const handleImport = useCallback(async () => {
    const clean = importText.trim();
    if (!clean) {
      showToast('Paste a backup JSON payload first', 'warning');
      return;
    }
    try {
      const count = await MacroEngineBridge.importBackupJson(clean);
      await refreshAll();
      setImportText('');
      showToast(`Imported ${count} macro(s) / block(s)`, 'success');
    } catch (e) {
      showToast(`Import failed: ${String(e)}`, 'error');
    }
  }, [importText, refreshAll, showToast]);

  return {
    exportedJson,
    importText,
    setImportText,
    handleExport,
    handleShare,
    handleImport,
    goBack,
  };
};
