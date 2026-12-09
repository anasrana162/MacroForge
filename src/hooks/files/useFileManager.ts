import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import {
  FileEntry,
  FileManagerBridge,
  FileSortBy,
  QuickRoot,
} from '../../native/FileManagerBridge';
import { useNavigationStore } from '../../store/navigationStore';
import { useToastStore } from '../../store/toastStore';

const AUDIO_EXTS = new Set(['mp3', 'm4a', 'wav', 'ogg', 'flac', 'aac', 'opus']);
const VIDEO_EXTS = new Set(['mp4', 'mkv', 'webm', 'mov', 'avi', '3gp', 'm4v']);
const IMAGE_EXTS = new Set(['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'heic']);
const DOC_EXTS = new Set(['pdf', 'docx', 'xlsx', 'csv', 'tsv']);
const ARCHIVE_EXTS = new Set(['zip', 'rar', 'jar']);
const TEXT_EXTS = new Set([
  'txt', 'md', 'json', 'xml', 'yml', 'yaml', 'log', 'conf', 'cfg', 'ini',
  'prop', 'sh', 'js', 'ts', 'tsx', 'kt', 'java', 'py', 'html', 'css', 'sql', 'env',
]);

export function getViewerCategory(ext: string): 'audio' | 'video' | 'image' | 'pdf' | 'doc' | 'archive' | 'text' | 'other' {
  const e = ext.toLowerCase();
  if (AUDIO_EXTS.has(e)) return 'audio';
  if (VIDEO_EXTS.has(e)) return 'video';
  if (IMAGE_EXTS.has(e)) return 'image';
  if (e === 'pdf') return 'pdf';
  if (DOC_EXTS.has(e)) return 'doc';
  if (ARCHIVE_EXTS.has(e)) return 'archive';
  if (TEXT_EXTS.has(e) || e === '') return 'text';
  return 'other';
}

export const useFileManager = (initialPath?: string) => {
  const goBack = useNavigationStore((s) => s.goBack);
  const showToast = useToastStore((s) => s.showToast);

  const [roots, setRoots] = useState<QuickRoot[]>([]);
  const [currentPath, setCurrentPath] = useState(initialPath || '/storage/emulated/0');
  const [entries, setEntries] = useState<FileEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [allFilesGranted, setAllFilesGranted] = useState(true);

  const [showHidden, setShowHidden] = useState(false);
  const [sortBy, setSortBy] = useState<FileSortBy>('name');
  const [sortAsc, setSortAsc] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  const [selectedPaths, setSelectedPaths] = useState<string[]>([]);
  const [clipboard, setClipboard] = useState<{ paths: string[]; mode: 'copy' | 'move' } | null>(
    null,
  );
  const [actionEntry, setActionEntry] = useState<FileEntry | null>(null);
  const [viewerEntry, setViewerEntry] = useState<FileEntry | null>(null);
  const [inputModal, setInputModal] = useState<
    | { mode: 'newFolder' }
    | { mode: 'newFile' }
    | { mode: 'rename'; entry: FileEntry }
    | { mode: 'zip'; paths: string[] }
    | null
  >(null);
  const [pendingDeletePaths, setPendingDeletePaths] = useState<string[] | null>(null);

  const refreshAccessAndRoots = useCallback(async () => {
    if (!FileManagerBridge.isAvailable()) return;
    try {
      const [granted, quickRoots] = await Promise.all([
        FileManagerBridge.hasAllFilesAccess(),
        FileManagerBridge.getQuickRoots(),
      ]);
      setAllFilesGranted(granted);
      setRoots(quickRoots);
    } catch {
      // ignore
    }
  }, []);

  const loadDirectory = useCallback(
    async (pathToLoad = currentPath) => {
      if (!FileManagerBridge.isAvailable()) return;
      setLoading(true);
      setErrorMsg(null);
      try {
        const list = await FileManagerBridge.listDirectory(
          pathToLoad,
          showHidden,
          sortBy,
          sortAsc,
        );
        setEntries(list);
      } catch (e) {
        setEntries([]);
        setErrorMsg(String(e).replace(/^Error:\s*/i, ''));
      } finally {
        setLoading(false);
      }
    },
    [currentPath, showHidden, sortBy, sortAsc],
  );

  useEffect(() => {
    if (initialPath) {
      setCurrentPath(initialPath);
    }
  }, [initialPath]);

  useEffect(() => {
    refreshAccessAndRoots();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        refreshAccessAndRoots();
        loadDirectory();
      }
    });
    return () => sub.remove();
  }, [refreshAccessAndRoots, loadDirectory]);

  useEffect(() => {
    setSelectedPaths([]);
    loadDirectory(currentPath);
  }, [currentPath, showHidden, sortBy, sortAsc, loadDirectory]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter((e) => e.name.toLowerCase().includes(q));
  }, [entries, searchQuery]);

  const navigateUp = useCallback(() => {
    if (currentPath === '/' || !currentPath) return false;
    const trimmed = currentPath.endsWith('/') ? currentPath.slice(0, -1) : currentPath;
    const idx = trimmed.lastIndexOf('/');
    const parent = idx <= 0 ? '/' : trimmed.slice(0, idx);
    setCurrentPath(parent);
    return true;
  }, [currentPath]);

  const toggleSelect = useCallback((path: string) => {
    setSelectedPaths((prev) =>
      prev.includes(path) ? prev.filter((p) => p !== path) : [...prev, path],
    );
  }, []);

  const handleOpenEntry = useCallback(
    async (entry: FileEntry) => {
      if (selectedPaths.length > 0) {
        toggleSelect(entry.path);
        return;
      }
      if (entry.isDirectory) {
        setSearchQuery('');
        setCurrentPath(entry.path);
        return;
      }
      const cat = getViewerCategory(entry.extension);
      if (cat === 'audio' || cat === 'video') {
        try {
          await FileManagerBridge.openMediaPlayer(entry.path, cat === 'video');
        } catch (e) {
          showToast(`Media player error: ${String(e)}`, 'error');
        }
        return;
      }
      if (cat === 'archive') {
        setActionEntry(entry);
        return;
      }
      if (cat === 'pdf' || cat === 'doc' || cat === 'image' || cat === 'text') {
        setViewerEntry(entry);
        return;
      }
      try {
        await FileManagerBridge.openWithSystem(entry.path);
      } catch (e) {
        showToast(`Cannot open file: ${String(e)}`, 'error');
      }
    },
    [selectedPaths.length, toggleSelect, showToast],
  );

  const handleInputSubmit = useCallback(
    async (value: string) => {
      const clean = value.trim();
      if (!clean || !inputModal) return;
      const modal = inputModal;
      setInputModal(null);
      try {
        if (modal.mode === 'newFolder') {
          await FileManagerBridge.createFolder(currentPath, clean);
          showToast(`Created folder "${clean}"`, 'success');
        } else if (modal.mode === 'newFile') {
          await FileManagerBridge.createFile(currentPath, clean, '');
          showToast(`Created file "${clean}"`, 'success');
        } else if (modal.mode === 'rename') {
          await FileManagerBridge.renameEntry(modal.entry.path, clean);
          showToast(`Renamed to "${clean}"`, 'success');
        } else if (modal.mode === 'zip') {
          const zipName = clean.toLowerCase().endsWith('.zip') ? clean : `${clean}.zip`;
          const outPath = `${currentPath.replace(/\/$/, '')}/${zipName}`;
          const count = await FileManagerBridge.zipFiles(modal.paths, outPath);
          setSelectedPaths([]);
          showToast(`Compressed ${count} file(s) into ${zipName}`, 'success');
        }
        await loadDirectory(currentPath);
      } catch (e) {
        showToast(String(e).replace(/^Error:\s*/i, ''), 'error');
      }
    },
    [inputModal, currentPath, loadDirectory, showToast],
  );

  const handleExtractArchive = useCallback(
    async (entry: FileEntry) => {
      setActionEntry(null);
      try {
        const baseName = entry.name.replace(/\.(zip|rar|jar)$/i, '') || 'extracted';
        const destDir = `${currentPath.replace(/\/$/, '')}/${baseName}`;
        const count = await FileManagerBridge.extractArchive(entry.path, destDir);
        showToast(`Extracted ${count} item(s) to "${baseName}"`, 'success');
        await loadDirectory(currentPath);
      } catch (e) {
        showToast(String(e).replace(/^Error:\s*/i, ''), 'error');
      }
    },
    [currentPath, loadDirectory, showToast],
  );

  const confirmDelete = useCallback(async () => {
    if (!pendingDeletePaths || pendingDeletePaths.length === 0) return;
    const targets = pendingDeletePaths;
    setPendingDeletePaths(null);
    try {
      const count = await FileManagerBridge.deleteEntries(targets);
      setSelectedPaths([]);
      showToast(`Deleted ${count} item(s)`, 'info');
      await loadDirectory(currentPath);
    } catch (e) {
      showToast(`Delete failed: ${String(e)}`, 'error');
    }
  }, [pendingDeletePaths, currentPath, loadDirectory, showToast]);

  const handlePaste = useCallback(async () => {
    if (!clipboard) return;
    try {
      const count = await FileManagerBridge.copyOrMoveEntries(
        clipboard.paths,
        currentPath,
        clipboard.mode === 'move',
      );
      showToast(
        `${clipboard.mode === 'move' ? 'Moved' : 'Copied'} ${count} item(s)`,
        'success',
      );
      setClipboard(null);
      await loadDirectory(currentPath);
    } catch (e) {
      showToast(`Operation failed: ${String(e)}`, 'error');
    }
  }, [clipboard, currentPath, loadDirectory, showToast]);

  const handlePinFolderShortcut = useCallback(
    async (entry: FileEntry) => {
      setActionEntry(null);
      try {
        const ok = await FileManagerBridge.pinFolderShortcut(entry.path, entry.name);
        showToast(
          ok
            ? `Home Screen shortcut prompt sent for "${entry.name}"`
            : 'Launcher does not support pinned shortcuts',
          ok ? 'success' : 'warning',
        );
      } catch (e) {
        showToast(`Shortcut error: ${String(e)}`, 'error');
      }
    },
    [showToast],
  );

  const handleOpenWithSystem = useCallback(
    async (entry: FileEntry) => {
      setActionEntry(null);
      try {
        await FileManagerBridge.openWithSystem(entry.path);
      } catch (e) {
        showToast(`Open With failed: ${String(e)}`, 'error');
      }
    },
    [showToast],
  );

  const requestAllFilesAccess = useCallback(async () => {
    await FileManagerBridge.requestAllFilesAccess();
  }, []);

  const cycleSort = useCallback((nextSort: FileSortBy) => {
    if (sortBy === nextSort) {
      setSortAsc((a) => !a);
    } else {
      setSortBy(nextSort);
      setSortAsc(nextSort === 'name' || nextSort === 'type');
    }
  }, [sortBy]);

  return {
    roots,
    currentPath,
    setCurrentPath,
    entries: filteredEntries,
    loading,
    errorMsg,
    allFilesGranted,
    requestAllFilesAccess,
    showHidden,
    setShowHidden,
    sortBy,
    sortAsc,
    cycleSort,
    searchQuery,
    setSearchQuery,
    selectedPaths,
    setSelectedPaths,
    toggleSelect,
    clipboard,
    setClipboard,
    actionEntry,
    setActionEntry,
    viewerEntry,
    setViewerEntry,
    inputModal,
    setInputModal,
    pendingDeletePaths,
    setPendingDeletePaths,
    navigateUp,
    handleOpenEntry,
    handleInputSubmit,
    handleExtractArchive,
    confirmDelete,
    handlePaste,
    handlePinFolderShortcut,
    handleOpenWithSystem,
    reload: () => loadDirectory(currentPath),
    goBack,
  };
};
