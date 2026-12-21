import React from 'react';
import {
  ActivityIndicator,
  FlatList,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { AppHeader } from '../../components/AppHeader';
import { ConfirmModal } from '../../components/ConfirmModal';
import { PatternBackdrop } from '../../components/PatternBackdrop';
import { ColorTheme } from '../../constants/color';
import { useFileManager } from '../../hooks/files/useFileManager';
import { LayoutMetrics, useStyles } from '../../hooks/useStyles';
import { FileEntry, FileSortBy } from '../../native/FileManagerBridge';
import { useNavigationStore } from '../../store/navigationStore';
import { FileActionSheetModal } from './components/FileActionSheetModal';
import { FileInputModal } from './components/FileInputModal';
import { FileViewerModal } from './components/FileViewerModal';

interface FileManagerScreenProps {
  initialPath?: string;
}

const SORT_OPTIONS: { key: FileSortBy; label: string }[] = [
  { key: 'name', label: 'Name' },
  { key: 'date', label: 'Date' },
  { key: 'size', label: 'Size' },
  { key: 'type', label: 'Type' },
];

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function getBadgeLabel(entry: FileEntry): string {
  if (entry.isDirectory) return 'DIR';
  const ext = entry.extension.toUpperCase();
  return ext ? ext.slice(0, 4) : 'FILE';
}

export const FileManagerScreen: React.FC<FileManagerScreenProps> = ({ initialPath }) => {
  const { styles, colors } = useStyles(themeStyles);
  const {
    roots,
    currentPath,
    setCurrentPath,
    entries,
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
    reload,
    goBack,
  } = useFileManager(initialPath);

  const inputModalProps = React.useMemo(() => {
    if (!inputModal) return null;
    if (inputModal.mode === 'newFolder') {
      return {
        title: 'New Folder',
        placeholder: 'Folder name (e.g., Projects)',
        initialValue: '',
        confirmLabel: 'Create',
      };
    }
    if (inputModal.mode === 'newFile') {
      return {
        title: 'New File',
        placeholder: 'File name (e.g., notes.txt)',
        initialValue: '',
        confirmLabel: 'Create',
      };
    }
    if (inputModal.mode === 'rename') {
      return {
        title: 'Rename',
        placeholder: 'New name',
        initialValue: inputModal.entry.name,
        confirmLabel: 'Rename',
      };
    }
    return {
      title: 'Compress to ZIP',
      placeholder: 'Archive name (e.g., archive.zip)',
      initialValue:
        inputModal.paths.length === 1
          ? `${inputModal.paths[0].split('/').pop() || 'archive'}.zip`
          : 'archive.zip',
      confirmLabel: 'Create ZIP',
    };
  }, [inputModal]);

  return (
    <View style={styles.root}>
      <PatternBackdrop variant="grid" />
      <AppHeader
        title="File Manager"
        subtitle={currentPath}
        onBack={goBack}
        rightElement={
          <View style={styles.headerActions}>
            <TouchableOpacity
              style={styles.smallBtn}
              onPress={() => setInputModal({ mode: 'newFolder' })}>
              <Text style={styles.smallBtnText}>+ Dir</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.smallBtn}
              onPress={() => setInputModal({ mode: 'newFile' })}>
              <Text style={styles.smallBtnText}>+ File</Text>
            </TouchableOpacity>
          </View>
        }
      />

      {!allFilesGranted ? (
        <TouchableOpacity style={styles.permBanner} onPress={requestAllFilesAccess}>
          <Text style={styles.permBannerText}>
            Grant All Files Access to browse, edit, zip & manage storage files (Tap to allow)
          </Text>
        </TouchableOpacity>
      ) : null}

      <View style={styles.rootsWrap}>
        <PatternBackdrop variant="dots" />
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.rootsContent}>
          {roots.map((r) => {
            const active = currentPath === r.path;
            return (
              <TouchableOpacity
                key={r.path}
                style={[styles.rootChip, active && styles.rootChipActive]}
                onPress={() => setCurrentPath(r.path)}>
                <Text style={[styles.rootChipText, active && styles.rootChipTextActive]}>
                  {r.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      <View style={styles.toolbarCard}>
        <PatternBackdrop variant="diagonal" accentCorner />
        <View style={styles.searchRow}>
          {currentPath !== '/' ? (
            <TouchableOpacity style={styles.upBtn} onPress={navigateUp}>
              <Text style={styles.upBtnText}>↑ Up</Text>
            </TouchableOpacity>
          ) : null}
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Filter files in folder..."
            placeholderTextColor={colors.textMuted}
            style={styles.searchInput}
          />
          <TouchableOpacity
            style={[styles.hiddenChip, showHidden && styles.hiddenChipActive]}
            onPress={() => setShowHidden((v) => !v)}>
            <Text style={[styles.hiddenText, showHidden && styles.hiddenTextActive]}>
              .Hidden
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.sortRow}>
          {SORT_OPTIONS.map((opt) => {
            const active = sortBy === opt.key;
            return (
              <TouchableOpacity
                key={opt.key}
                style={[styles.sortChip, active && styles.sortChipActive]}
                onPress={() => cycleSort(opt.key)}>
                <Text style={[styles.sortText, active && styles.sortTextActive]}>
                  {opt.label}
                  {active ? (sortAsc ? ' ↑' : ' ↓') : ''}
                </Text>
              </TouchableOpacity>
            );
          })}
          <Text style={styles.hintText}>Long-press folder to pin</Text>
        </View>
      </View>

      {selectedPaths.length > 0 ? (
        <View style={styles.selectionBar}>
          <Text style={styles.selectionLabel}>{selectedPaths.length} selected</Text>
          <View style={styles.selectionBtns}>
            <TouchableOpacity
              style={styles.selBtn}
              onPress={() => setInputModal({ mode: 'zip', paths: selectedPaths })}>
              <Text style={styles.selBtnText}>ZIP</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.selBtn}
              onPress={() => {
                setClipboard({ paths: selectedPaths, mode: 'copy' });
                setSelectedPaths([]);
              }}>
              <Text style={styles.selBtnText}>Copy</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.selBtn}
              onPress={() => {
                setClipboard({ paths: selectedPaths, mode: 'move' });
                setSelectedPaths([]);
              }}>
              <Text style={styles.selBtnText}>Move</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.selDelBtn}
              onPress={() => setPendingDeletePaths(selectedPaths)}>
              <Text style={styles.selDelText}>Del</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.selBtn} onPress={() => setSelectedPaths([])}>
              <Text style={styles.selBtnText}>✕</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : null}

      {clipboard ? (
        <View style={styles.pasteBar}>
          <Text style={styles.pasteText}>
            {clipboard.mode === 'move' ? 'Move' : 'Copy'} {clipboard.paths.length} item(s) here?
          </Text>
          <View style={styles.selectionBtns}>
            <TouchableOpacity style={styles.pasteBtn} onPress={handlePaste}>
              <Text style={styles.pasteBtnText}>Paste Here</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.selBtn} onPress={() => setClipboard(null)}>
              <Text style={styles.selBtnText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : null}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : errorMsg ? (
        <View style={styles.center}>
          <Text style={styles.errorText}>{errorMsg}</Text>
          <TouchableOpacity style={styles.upBtn} onPress={navigateUp}>
            <Text style={styles.upBtnText}>Go Back Up</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={entries}
          keyExtractor={(item) => item.path}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => {
            const selected = selectedPaths.includes(item.path);
            const dateStr = item.lastModified
              ? new Date(item.lastModified).toLocaleDateString()
              : '';
            return (
              <TouchableOpacity
                style={[styles.row, selected && styles.rowSelected]}
                activeOpacity={0.75}
                onPress={() => handleOpenEntry(item)}
                onLongPress={() => setActionEntry(item)}>
                <View
                  style={[
                    styles.rowAccentEdge,
                    { backgroundColor: item.isDirectory ? colors.primary : colors.borderStrong },
                  ]}
                />
                <View
                  style={[
                    styles.badge,
                    item.isDirectory ? styles.dirBadge : styles.fileBadge,
                  ]}>
                  <Text
                    style={[
                      styles.badgeText,
                      item.isDirectory ? styles.dirBadgeText : styles.fileBadgeText,
                    ]}>
                    {getBadgeLabel(item)}
                  </Text>
                </View>

                <View style={styles.rowBody}>
                  <Text
                    style={[styles.fileName, item.isHidden && styles.hiddenFileName]}
                    numberOfLines={1}>
                    {item.name}
                  </Text>
                  <Text style={styles.fileMeta} numberOfLines={1}>
                    {item.isDirectory
                      ? `${item.childCount} items`
                      : formatSize(item.size)}
                    {dateStr ? ` • ${dateStr}` : ''}
                    {item.isHidden ? ' • Hidden' : ''}
                  </Text>
                </View>

                <TouchableOpacity
                  style={styles.moreBtn}
                  onPress={() => setActionEntry(item)}
                  hitSlop={8}>
                  <Text style={styles.moreText}>⋮</Text>
                </TouchableOpacity>
              </TouchableOpacity>
            );
          }}
          ListEmptyComponent={
            <View style={styles.center}>
              <Text style={styles.emptyText}>This folder is empty.</Text>
            </View>
          }
        />
      )}

      <FileActionSheetModal
        entry={actionEntry}
        onClose={() => setActionEntry(null)}
        onPinFolder={handlePinFolderShortcut}
        onOpenInTerminal={(entry) => {
          setActionEntry(null);
          useNavigationStore
            .getState()
            .navigate({ name: 'LinuxTerminal', params: { initialWorkDir: entry.path } });
        }}
        onExtract={handleExtractArchive}
        onZip={(entry) => {
          setActionEntry(null);
          setInputModal({ mode: 'zip', paths: [entry.path] });
        }}
        onCopy={(entry) => {
          setActionEntry(null);
          setClipboard({ paths: [entry.path], mode: 'copy' });
        }}
        onMove={(entry) => {
          setActionEntry(null);
          setClipboard({ paths: [entry.path], mode: 'move' });
        }}
        onRename={(entry) => {
          setActionEntry(null);
          setInputModal({ mode: 'rename', entry });
        }}
        onOpenWith={handleOpenWithSystem}
        onDelete={(entry) => {
          setActionEntry(null);
          setPendingDeletePaths([entry.path]);
        }}
        onSelect={(entry) => {
          setActionEntry(null);
          toggleSelect(entry.path);
        }}
      />

      <FileInputModal
        visible={Boolean(inputModalProps)}
        title={inputModalProps?.title ?? ''}
        placeholder={inputModalProps?.placeholder ?? ''}
        initialValue={inputModalProps?.initialValue ?? ''}
        confirmLabel={inputModalProps?.confirmLabel ?? 'Save'}
        onCancel={() => setInputModal(null)}
        onConfirm={handleInputSubmit}
      />

      <FileViewerModal
        entry={viewerEntry}
        onClose={() => setViewerEntry(null)}
        onSaved={reload}
      />

      <ConfirmModal
        visible={Boolean(pendingDeletePaths && pendingDeletePaths.length > 0)}
        title="Delete Permanently?"
        message={`Delete ${pendingDeletePaths?.length ?? 0} selected item(s)? This cannot be undone.`}
        confirmLabel="Delete"
        destructive
        onCancel={() => setPendingDeletePaths(null)}
        onConfirm={confirmDelete}
      />
    </View>
  );
};

const themeStyles = (colors: ColorTheme, _layout: LayoutMetrics) =>
  ({
    root: {
      flex: 1,
      backgroundColor: colors.background,
    },
    headerActions: {
      flexDirection: 'row',
      gap: 6,
    },
    smallBtn: {
      backgroundColor: colors.primary,
      paddingHorizontal: 9,
      paddingVertical: 6,
      borderRadius: 8,
    },
    smallBtnText: {
      color: colors.textInverse,
      fontSize: 11,
      fontWeight: '800',
    },
    permBanner: {
      backgroundColor: colors.warningSoft,
      borderBottomWidth: 1,
      borderColor: colors.warning,
      paddingHorizontal: 14,
      paddingVertical: 9,
    },
    permBannerText: {
      color: colors.warning,
      fontSize: 12,
      fontWeight: '700',
    },
    rootsWrap: {
      flexShrink: 0,
      backgroundColor: colors.surface,
      borderBottomWidth: 1,
      borderColor: colors.border,
      overflow: 'hidden',
    },
    rootsContent: {
      paddingHorizontal: 12,
      paddingVertical: 10,
      gap: 8,
      alignItems: 'center',
    },
    rootChip: {
      paddingHorizontal: 13,
      paddingVertical: 8,
      borderRadius: 16,
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
    },
    rootChipActive: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    rootChipText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.textSecondary,
    },
    rootChipTextActive: {
      color: colors.textInverse,
    },
    toolbarCard: {
      marginHorizontal: 12,
      marginTop: 10,
      marginBottom: 4,
      padding: 12,
      gap: 9,
      borderRadius: 14,
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      overflow: 'hidden',
      flexShrink: 0,
    },
    searchRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    upBtn: {
      backgroundColor: colors.cardElevated,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      borderRadius: 9,
      paddingHorizontal: 10,
      paddingVertical: 8,
    },
    upBtnText: {
      color: colors.text,
      fontSize: 12,
      fontWeight: '800',
    },
    searchInput: {
      flex: 1,
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 9,
      paddingHorizontal: 10,
      paddingVertical: 7,
      color: colors.text,
      fontSize: 13,
    },
    hiddenChip: {
      paddingHorizontal: 9,
      paddingVertical: 8,
      borderRadius: 9,
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
    },
    hiddenChipActive: {
      backgroundColor: colors.primarySoft,
      borderColor: colors.primary,
    },
    hiddenText: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.textMuted,
    },
    hiddenTextActive: {
      color: colors.primary,
    },
    sortRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    sortChip: {
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 7,
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
    },
    sortChipActive: {
      backgroundColor: colors.cardElevated,
      borderColor: colors.primary,
    },
    sortText: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.textMuted,
    },
    sortTextActive: {
      color: colors.primary,
    },
    hintText: {
      marginLeft: 'auto',
      fontSize: 10,
      color: colors.textMuted,
    },
    selectionBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: colors.cardElevated,
      borderBottomWidth: 1,
      borderColor: colors.primary,
      paddingHorizontal: 12,
      paddingVertical: 8,
    },
    selectionLabel: {
      color: colors.text,
      fontSize: 12,
      fontWeight: '800',
    },
    selectionBtns: {
      flexDirection: 'row',
      gap: 6,
    },
    selBtn: {
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 7,
      paddingHorizontal: 9,
      paddingVertical: 5,
    },
    selBtnText: {
      color: colors.text,
      fontSize: 11,
      fontWeight: '700',
    },
    selDelBtn: {
      backgroundColor: colors.errorSoft,
      borderWidth: 1,
      borderColor: colors.error,
      borderRadius: 7,
      paddingHorizontal: 9,
      paddingVertical: 5,
    },
    selDelText: {
      color: colors.error,
      fontSize: 11,
      fontWeight: '800',
    },
    pasteBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: colors.primarySoft,
      borderBottomWidth: 1,
      borderColor: colors.primary,
      paddingHorizontal: 12,
      paddingVertical: 8,
    },
    pasteText: {
      color: colors.text,
      fontSize: 12,
      fontWeight: '700',
    },
    pasteBtn: {
      backgroundColor: colors.primary,
      borderRadius: 7,
      paddingHorizontal: 10,
      paddingVertical: 5,
    },
    pasteBtnText: {
      color: colors.textInverse,
      fontSize: 11,
      fontWeight: '800',
    },
    listContent: {
      padding: 12,
      paddingBottom: 28,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.card,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 11,
      marginBottom: 7,
      overflow: 'hidden',
    },
    rowAccentEdge: {
      position: 'absolute',
      top: 0,
      right: 14,
      width: 24,
      height: 2,
      borderBottomLeftRadius: 2,
      borderBottomRightRadius: 2,
      opacity: 0.75,
    },
    rowSelected: {
      borderColor: colors.primary,
      backgroundColor: colors.primarySoft,
    },
    badge: {
      width: 42,
      height: 36,
      borderRadius: 9,
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: 10,
    },
    dirBadge: {
      backgroundColor: colors.primarySoft,
      borderWidth: 1,
      borderColor: colors.primary,
    },
    fileBadge: {
      backgroundColor: colors.cardElevated,
      borderWidth: 1,
      borderColor: colors.border,
    },
    badgeText: {
      fontSize: 10,
      fontWeight: '800',
      letterSpacing: 0.4,
    },
    dirBadgeText: {
      color: colors.primary,
    },
    fileBadgeText: {
      color: colors.textSecondary,
    },
    rowBody: {
      flex: 1,
      marginRight: 8,
    },
    fileName: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.text,
    },
    hiddenFileName: {
      color: colors.textSecondary,
    },
    fileMeta: {
      fontSize: 11,
      color: colors.textMuted,
      marginTop: 2,
    },
    moreBtn: {
      paddingHorizontal: 6,
      paddingVertical: 4,
    },
    moreText: {
      fontSize: 18,
      fontWeight: '800',
      color: colors.textMuted,
    },
    center: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: 28,
      gap: 12,
    },
    emptyText: {
      color: colors.textMuted,
      fontSize: 13,
    },
    errorText: {
      color: colors.error,
      fontSize: 13,
      textAlign: 'center',
    },
  }) as const;
