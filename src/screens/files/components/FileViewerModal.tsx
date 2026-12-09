import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ColorTheme } from '../../../constants/color';
import { getViewerCategory } from '../../../hooks/files/useFileManager';
import { LayoutMetrics, useStyles } from '../../../hooks/useStyles';
import {
  FileEntry,
  FileManagerBridge,
  ParsedDocumentResult,
  RenderedPdfPage,
} from '../../../native/FileManagerBridge';
import { useToastStore } from '../../../store/toastStore';

interface FileViewerModalProps {
  entry: FileEntry | null;
  onClose: () => void;
  onSaved?: () => void;
}

export const FileViewerModal: React.FC<FileViewerModalProps> = ({
  entry,
  onClose,
  onSaved,
}) => {
  const { styles, colors } = useStyles(themeStyles);
  const showToast = useToastStore((s) => s.showToast);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [textContent, setTextContent] = useState('');
  const [textTruncated, setTextTruncated] = useState(false);
  const [isEditing, setIsEditing] = useState(false);

  const [docData, setDocData] = useState<ParsedDocumentResult | null>(null);
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);

  const [pdfPage, setPdfPage] = useState<RenderedPdfPage | null>(null);
  const [pdfIndex, setPdfIndex] = useState(0);

  const category = entry ? getViewerCategory(entry.extension) : 'other';

  useEffect(() => {
    if (!entry) return;
    let cancelled = false;
    setError(null);
    setIsEditing(false);
    setDocData(null);
    setPdfPage(null);
    setPdfIndex(0);
    setActiveSheetIdx(0);

    const load = async () => {
      if (category === 'image') return;
      setLoading(true);
      try {
        if (category === 'pdf') {
          const page = await FileManagerBridge.renderPdfPage(entry.path, 0);
          if (!cancelled) setPdfPage(page);
        } else if (category === 'doc') {
          const parsed = await FileManagerBridge.parseDocument(entry.path);
          if (!cancelled) setDocData(parsed);
        } else {
          const res = await FileManagerBridge.readTextFile(entry.path);
          if (!cancelled) {
            setTextContent(res.content);
            setTextTruncated(res.truncated);
          }
        }
      } catch (e) {
        if (!cancelled) setError(String(e).replace(/^Error:\s*/i, ''));
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();
    return () => {
      cancelled = true;
    };
  }, [entry, category]);

  const loadPdfPage = async (nextIdx: number) => {
    if (!entry) return;
    setLoading(true);
    try {
      const page = await FileManagerBridge.renderPdfPage(entry.path, nextIdx);
      setPdfPage(page);
      setPdfIndex(page.pageIndex);
    } catch (e) {
      showToast(`PDF page error: ${String(e)}`, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveText = async () => {
    if (!entry) return;
    try {
      await FileManagerBridge.writeTextFile(entry.path, textContent);
      setIsEditing(false);
      showToast('File saved', 'success');
      onSaved?.();
    } catch (e) {
      showToast(`Save failed: ${String(e)}`, 'error');
    }
  };

  const handleOpenExternal = async () => {
    if (!entry) return;
    try {
      await FileManagerBridge.openWithSystem(entry.path);
    } catch (e) {
      showToast(`Open With failed: ${String(e)}`, 'error');
    }
  };

  if (!entry) return null;

  const activeSheet = docData?.sheets?.[activeSheetIdx];

  return (
    <Modal visible={Boolean(entry)} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.headerBtn} onPress={onClose}>
            <Text style={styles.headerBtnText}>Close</Text>
          </TouchableOpacity>
          <Text style={styles.title} numberOfLines={1}>
            {entry.name}
          </Text>
          <View style={styles.headerRight}>
            {category === 'text' && entry.canWrite && !textTruncated ? (
              <TouchableOpacity
                style={styles.headerBtn}
                onPress={isEditing ? handleSaveText : () => setIsEditing(true)}>
                <Text style={styles.headerBtnText}>{isEditing ? 'Save' : 'Edit'}</Text>
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity style={styles.primaryBtn} onPress={handleOpenExternal}>
              <Text style={styles.primaryBtnText}>Open With</Text>
            </TouchableOpacity>
          </View>
        </View>

        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={styles.loadingText}>Loading {entry.name}...</Text>
          </View>
        ) : error ? (
          <View style={styles.center}>
            <Text style={styles.errorText}>{error}</Text>
            <TouchableOpacity style={styles.primaryBtn} onPress={handleOpenExternal}>
              <Text style={styles.primaryBtnText}>Try Open With External App</Text>
            </TouchableOpacity>
          </View>
        ) : category === 'image' ? (
          <View style={styles.imageWrap}>
            <Image
              source={{ uri: `file://${entry.path}` }}
              style={styles.image}
              resizeMode="contain"
            />
          </View>
        ) : category === 'pdf' && pdfPage ? (
          <View style={styles.pdfWrap}>
            <ScrollView contentContainerStyle={styles.pdfScroll}>
              <Image
                source={{ uri: `${pdfPage.imagePath}?t=${pdfIndex}` }}
                style={[
                  styles.pdfImage,
                  { aspectRatio: pdfPage.width / Math.max(1, pdfPage.height) },
                ]}
                resizeMode="contain"
              />
            </ScrollView>
            <View style={styles.pdfFooter}>
              <TouchableOpacity
                style={[styles.pageBtn, pdfIndex <= 0 && styles.pageBtnDisabled]}
                disabled={pdfIndex <= 0}
                onPress={() => loadPdfPage(pdfIndex - 1)}>
                <Text style={styles.pageBtnText}>‹ Prev</Text>
              </TouchableOpacity>
              <Text style={styles.pageCounter}>
                Page {pdfPage.pageIndex + 1} / {pdfPage.pageCount}
              </Text>
              <TouchableOpacity
                style={[
                  styles.pageBtn,
                  pdfIndex >= pdfPage.pageCount - 1 && styles.pageBtnDisabled,
                ]}
                disabled={pdfIndex >= pdfPage.pageCount - 1}
                onPress={() => loadPdfPage(pdfIndex + 1)}>
                <Text style={styles.pageBtnText}>Next ›</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : category === 'doc' && docData?.kind === 'document' ? (
          <ScrollView contentContainerStyle={styles.docScroll}>
            <Text style={styles.docMeta}>
              DOCX Reader • {docData.paragraphCount ?? 0} paragraphs
            </Text>
            <Text style={styles.docText} selectable>
              {docData.text || '(Document has no text content)'}
            </Text>
          </ScrollView>
        ) : category === 'doc' && docData?.kind === 'table' && docData.sheets ? (
          <View style={styles.tableRoot}>
            {docData.sheets.length > 1 ? (
              <View style={styles.sheetBarWrap}>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.sheetBarContent}>
                  {docData.sheets.map((s, idx) => (
                    <TouchableOpacity
                      key={`${s.name}_${idx}`}
                      style={[styles.sheetChip, activeSheetIdx === idx && styles.sheetChipActive]}
                      onPress={() => setActiveSheetIdx(idx)}>
                      <Text
                        style={[
                          styles.sheetChipText,
                          activeSheetIdx === idx && styles.sheetChipTextActive,
                        ]}>
                        {s.name}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>
            ) : null}
            <ScrollView horizontal>
              <ScrollView contentContainerStyle={styles.tableScroll}>
                {(activeSheet?.rows ?? []).length === 0 ? (
                  <Text style={styles.loadingText}>Empty sheet</Text>
                ) : (
                  (activeSheet?.rows ?? []).map((row, rIdx) => (
                    <View
                      key={rIdx}
                      style={[styles.tableRow, rIdx === 0 && styles.tableHeaderRow]}>
                      {row.map((cell, cIdx) => (
                        <View key={cIdx} style={styles.tableCell}>
                          <Text
                            style={[styles.cellText, rIdx === 0 && styles.headerCellText]}
                            numberOfLines={3}>
                            {cell}
                          </Text>
                        </View>
                      ))}
                    </View>
                  ))
                )}
              </ScrollView>
            </ScrollView>
          </View>
        ) : (
          <ScrollView contentContainerStyle={styles.docScroll}>
            {textTruncated ? (
              <Text style={styles.truncatedNote}>
                Showing first 256 KB of file. Tap Open With for full editor.
              </Text>
            ) : null}
            {isEditing ? (
              <TextInput
                value={textContent}
                onChangeText={setTextContent}
                multiline
                style={styles.textEditor}
                textAlignVertical="top"
              />
            ) : (
              <Text style={styles.codeText} selectable>
                {textContent || '(Empty file)'}
              </Text>
            )}
          </ScrollView>
        )}
      </SafeAreaView>
    </Modal>
  );
};

const themeStyles = (colors: ColorTheme, _layout: LayoutMetrics) =>
  ({
    root: {
      flex: 1,
      backgroundColor: colors.background,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 12,
      paddingVertical: 10,
      backgroundColor: colors.surface,
      borderBottomWidth: 1,
      borderColor: colors.border,
      gap: 8,
    },
    title: {
      flex: 1,
      fontSize: 14,
      fontWeight: '700',
      color: colors.text,
    },
    headerRight: {
      flexDirection: 'row',
      gap: 6,
    },
    headerBtn: {
      paddingHorizontal: 10,
      paddingVertical: 7,
      borderRadius: 8,
      backgroundColor: colors.cardElevated,
      borderWidth: 1,
      borderColor: colors.border,
    },
    headerBtnText: {
      color: colors.text,
      fontSize: 12,
      fontWeight: '700',
    },
    primaryBtn: {
      paddingHorizontal: 10,
      paddingVertical: 7,
      borderRadius: 8,
      backgroundColor: colors.primary,
    },
    primaryBtnText: {
      color: colors.textInverse,
      fontSize: 12,
      fontWeight: '700',
    },
    center: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: 24,
      gap: 12,
    },
    loadingText: {
      color: colors.textSecondary,
      fontSize: 13,
    },
    errorText: {
      color: colors.error,
      fontSize: 13,
      textAlign: 'center',
      lineHeight: 19,
    },
    imageWrap: {
      flex: 1,
      padding: 12,
      alignItems: 'center',
      justifyContent: 'center',
    },
    image: {
      width: '100%',
      height: '100%',
    },
    pdfWrap: {
      flex: 1,
    },
    pdfScroll: {
      padding: 12,
    },
    pdfImage: {
      width: '100%',
      borderRadius: 8,
    },
    pdfFooter: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      paddingVertical: 10,
      backgroundColor: colors.surface,
      borderTopWidth: 1,
      borderColor: colors.border,
    },
    pageBtn: {
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 8,
      backgroundColor: colors.cardElevated,
      borderWidth: 1,
      borderColor: colors.border,
    },
    pageBtnDisabled: {
      opacity: 0.4,
    },
    pageBtnText: {
      color: colors.text,
      fontSize: 13,
      fontWeight: '700',
    },
    pageCounter: {
      color: colors.textSecondary,
      fontSize: 13,
      fontWeight: '700',
    },
    docScroll: {
      padding: 16,
      paddingBottom: 36,
    },
    docMeta: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.primary,
      marginBottom: 10,
    },
    docText: {
      fontSize: 14,
      color: colors.text,
      lineHeight: 22,
    },
    truncatedNote: {
      fontSize: 11,
      color: colors.warning,
      marginBottom: 8,
    },
    codeText: {
      fontSize: 12,
      color: colors.text,
      lineHeight: 19,
      fontFamily: 'monospace',
    },
    textEditor: {
      minHeight: 400,
      backgroundColor: colors.input,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      padding: 12,
      color: colors.text,
      fontSize: 13,
      fontFamily: 'monospace',
    },
    tableRoot: {
      flex: 1,
    },
    sheetBarWrap: {
      flexShrink: 0,
      borderBottomWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    sheetBarContent: {
      paddingHorizontal: 12,
      paddingVertical: 10,
      gap: 8,
      alignItems: 'center',
    },
    sheetChip: {
      paddingHorizontal: 12,
      paddingVertical: 5,
      borderRadius: 14,
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
    },
    sheetChipActive: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    sheetChipText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.textSecondary,
    },
    sheetChipTextActive: {
      color: colors.textInverse,
    },
    tableScroll: {
      padding: 10,
    },
    tableRow: {
      flexDirection: 'row',
      borderBottomWidth: 1,
      borderColor: colors.border,
    },
    tableHeaderRow: {
      backgroundColor: colors.cardElevated,
    },
    tableCell: {
      width: 130,
      paddingHorizontal: 8,
      paddingVertical: 7,
      borderRightWidth: 1,
      borderColor: colors.border,
    },
    cellText: {
      fontSize: 12,
      color: colors.textSecondary,
    },
    headerCellText: {
      fontWeight: '800',
      color: colors.text,
    },
  }) as const;
