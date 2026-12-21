import React from 'react';
import { Modal, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ColorTheme } from '../../../constants/color';
import { LayoutMetrics, useStyles } from '../../../hooks/useStyles';
import { FileEntry } from '../../../native/FileManagerBridge';

interface FileActionSheetModalProps {
  entry: FileEntry | null;
  onClose: () => void;
  onPinFolder: (entry: FileEntry) => void;
  onOpenInTerminal?: (entry: FileEntry) => void;
  onExtract: (entry: FileEntry) => void;
  onZip: (entry: FileEntry) => void;
  onCopy: (entry: FileEntry) => void;
  onMove: (entry: FileEntry) => void;
  onRename: (entry: FileEntry) => void;
  onOpenWith: (entry: FileEntry) => void;
  onDelete: (entry: FileEntry) => void;
  onSelect: (entry: FileEntry) => void;
}

export const FileActionSheetModal: React.FC<FileActionSheetModalProps> = ({
  entry,
  onClose,
  onPinFolder,
  onOpenInTerminal,
  onExtract,
  onZip,
  onCopy,
  onMove,
  onRename,
  onOpenWith,
  onDelete,
  onSelect,
}) => {
  const { styles } = useStyles(themeStyles);
  const insets = useSafeAreaInsets();

  if (!entry) return null;

  const isArchive =
    !entry.isDirectory &&
    (entry.extension === 'zip' || entry.extension === 'rar' || entry.extension === 'jar');

  return (
    <Modal visible={Boolean(entry)} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={[styles.sheet, { paddingBottom: Math.max(20, insets.bottom + 12) }]}>
          <Text style={styles.title} numberOfLines={1}>
            {entry.name}
          </Text>
          <Text style={styles.path} numberOfLines={2}>
            {entry.path}
          </Text>

          {entry.isDirectory ? (
            <>
              <TouchableOpacity style={styles.primaryAction} onPress={() => onPinFolder(entry)}>
                <Text style={styles.primaryActionText}>Add Folder Shortcut to Home Screen</Text>
              </TouchableOpacity>
              {onOpenInTerminal ? (
                <TouchableOpacity
                  style={styles.actionRow}
                  onPress={() => onOpenInTerminal(entry)}>
                  <Text style={styles.actionText}>Open in Linux Terminal</Text>
                </TouchableOpacity>
              ) : null}
            </>
          ) : null}

          {isArchive ? (
            <TouchableOpacity style={styles.primaryAction} onPress={() => onExtract(entry)}>
              <Text style={styles.primaryActionText}>
                Extract {entry.extension.toUpperCase()} Here
              </Text>
            </TouchableOpacity>
          ) : null}

          {!entry.isDirectory ? (
            <TouchableOpacity style={styles.actionRow} onPress={() => onOpenWith(entry)}>
              <Text style={styles.actionText}>Open With External App</Text>
            </TouchableOpacity>
          ) : null}

          <TouchableOpacity style={styles.actionRow} onPress={() => onZip(entry)}>
            <Text style={styles.actionText}>Compress to ZIP</Text>
          </TouchableOpacity>

          <View style={styles.dualRow}>
            <TouchableOpacity style={styles.halfBtn} onPress={() => onCopy(entry)}>
              <Text style={styles.actionText}>Copy</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.halfBtn} onPress={() => onMove(entry)}>
              <Text style={styles.actionText}>Move</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.dualRow}>
            <TouchableOpacity style={styles.halfBtn} onPress={() => onRename(entry)}>
              <Text style={styles.actionText}>Rename</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.halfBtn} onPress={() => onSelect(entry)}>
              <Text style={styles.actionText}>Multi-Select</Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity style={styles.deleteBtn} onPress={() => onDelete(entry)}>
            <Text style={styles.deleteText}>Delete Permanently</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.cancelBtn} onPress={onClose}>
            <Text style={styles.cancelText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

const themeStyles = (colors: ColorTheme, _layout: LayoutMetrics) =>
  ({
    backdrop: {
      flex: 1,
      backgroundColor: colors.overlay,
      justifyContent: 'flex-end',
    },
    sheet: {
      backgroundColor: colors.cardElevated,
      borderTopLeftRadius: 20,
      borderTopRightRadius: 20,
      borderTopWidth: 1,
      borderColor: colors.borderStrong,
      padding: 18,
      gap: 8,
    },
    title: {
      fontSize: 16,
      fontWeight: '800',
      color: colors.text,
    },
    path: {
      fontSize: 11,
      color: colors.textMuted,
      marginBottom: 4,
    },
    primaryAction: {
      backgroundColor: colors.primary,
      borderRadius: 12,
      paddingVertical: 12,
      alignItems: 'center',
    },
    primaryActionText: {
      color: colors.textInverse,
      fontSize: 13,
      fontWeight: '800',
    },
    actionRow: {
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 11,
      paddingVertical: 11,
      alignItems: 'center',
    },
    dualRow: {
      flexDirection: 'row',
      gap: 8,
    },
    halfBtn: {
      flex: 1,
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 11,
      paddingVertical: 11,
      alignItems: 'center',
    },
    actionText: {
      color: colors.text,
      fontSize: 13,
      fontWeight: '700',
    },
    deleteBtn: {
      backgroundColor: colors.errorSoft,
      borderWidth: 1,
      borderColor: colors.error,
      borderRadius: 11,
      paddingVertical: 11,
      alignItems: 'center',
    },
    deleteText: {
      color: colors.error,
      fontSize: 13,
      fontWeight: '800',
    },
    cancelBtn: {
      paddingVertical: 10,
      alignItems: 'center',
    },
    cancelText: {
      color: colors.textMuted,
      fontSize: 13,
      fontWeight: '700',
    },
  }) as const;
