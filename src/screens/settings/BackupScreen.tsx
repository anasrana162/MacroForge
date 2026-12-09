import React from 'react';
import {
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { AppHeader } from '../../components/AppHeader';
import { ColorTheme } from '../../constants/color';
import { useBackup } from '../../hooks/settings/useBackup';
import { LayoutMetrics, useStyles } from '../../hooks/useStyles';

export const BackupScreen: React.FC = () => {
  const { styles, colors } = useStyles(themeStyles);
  const {
    exportedJson,
    importText,
    setImportText,
    handleExport,
    handleShare,
    handleImport,
    goBack,
  } = useBackup();

  return (
    <View style={styles.root}>
      <AppHeader
        title="Backup & Restore"
        subtitle="Export or import macros, blocks, vars & stopwatches"
        onBack={goBack}
      />

      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled">
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Export Backup</Text>
          <Text style={styles.cardSub}>
            Generates a portable JSON snapshot of everything in MacroForge.
          </Text>
          <View style={styles.btnRow}>
            <TouchableOpacity style={styles.primaryBtn} onPress={handleExport}>
              <Text style={styles.primaryBtnText}>Generate JSON</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.secondaryBtn} onPress={handleShare}>
              <Text style={styles.secondaryBtnText}>Share / Save</Text>
            </TouchableOpacity>
          </View>
          {exportedJson ? (
            <View style={styles.previewBox}>
              <Text style={styles.previewText} selectable numberOfLines={12}>
                {exportedJson}
              </Text>
            </View>
          ) : null}
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Restore / Import</Text>
          <Text style={styles.cardSub}>
            Paste a MacroForge JSON backup below to merge and restore.
          </Text>
          <TextInput
            value={importText}
            onChangeText={setImportText}
            placeholder='{"version": 1, "macros": [...]}'
            placeholderTextColor={colors.textMuted}
            multiline
            style={styles.importInput}
          />
          <TouchableOpacity style={styles.primaryBtn} onPress={handleImport}>
            <Text style={styles.primaryBtnText}>Restore From JSON</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
};

const themeStyles = (colors: ColorTheme, _layout: LayoutMetrics) =>
  ({
    root: {
      flex: 1,
      backgroundColor: colors.background,
    },
    content: {
      padding: 16,
      paddingBottom: 32,
    },
    card: {
      backgroundColor: colors.card,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 16,
      marginBottom: 14,
      gap: 10,
    },
    cardTitle: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.text,
    },
    cardSub: {
      fontSize: 12,
      color: colors.textMuted,
      lineHeight: 17,
    },
    btnRow: {
      flexDirection: 'row',
      gap: 10,
    },
    primaryBtn: {
      flex: 1,
      backgroundColor: colors.primary,
      borderRadius: 10,
      paddingVertical: 11,
      alignItems: 'center',
    },
    primaryBtnText: {
      color: colors.textInverse,
      fontWeight: '700',
      fontSize: 13,
    },
    secondaryBtn: {
      flex: 1,
      backgroundColor: colors.input,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      paddingVertical: 11,
      alignItems: 'center',
    },
    secondaryBtnText: {
      color: colors.text,
      fontWeight: '700',
      fontSize: 13,
    },
    previewBox: {
      backgroundColor: colors.input,
      borderRadius: 10,
      padding: 10,
    },
    previewText: {
      fontSize: 11,
      color: colors.textSecondary,
      fontFamily: 'monospace',
    },
    importInput: {
      backgroundColor: colors.input,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      padding: 12,
      color: colors.text,
      fontSize: 12,
      minHeight: 110,
      textAlignVertical: 'top',
      fontFamily: 'monospace',
    },
  }) as const;
