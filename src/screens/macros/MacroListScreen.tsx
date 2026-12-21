import React, { useState } from 'react';
import {
  FlatList,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { PlusIcon } from '../../assets/icons';
import { AppHeader } from '../../components/AppHeader';
import { ConfirmModal } from '../../components/ConfirmModal';
import { ColorTheme } from '../../constants/color';
import { useMacroList } from '../../hooks/macros/useMacroList';
import { LayoutMetrics, useStyles } from '../../hooks/useStyles';
import { MacroDefinition } from '../../types/macro';
import { MacroCard } from './components/MacroCard';
import { PinShortcutModal } from './components/PinShortcutModal';
import { TestRunTriggerModal } from './components/TestRunTriggerModal';

export const MacroListScreen: React.FC = () => {
  const { styles, colors } = useStyles(themeStyles);
  const [pendingPinMacro, setPendingPinMacro] = useState<MacroDefinition | null>(null);
  const {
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
    pinMacroShortcut,
    openCreateMacro,
    openEditMacro,
  } = useMacroList();

  return (
    <View style={styles.root}>
      <AppHeader
        title="Macros"
        subtitle={`${filteredMacros.length} shown`}
        rightElement={
          <TouchableOpacity style={styles.addBtn} onPress={openCreateMacro}>
            <PlusIcon color={colors.textInverse} size={18} />
            <Text style={styles.addBtnText}>New</Text>
          </TouchableOpacity>
        }
      />

      <View style={styles.controls}>
        <TextInput
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Search macros..."
          placeholderTextColor={colors.textMuted}
          style={styles.searchInput}
        />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.catRow}>
          {categories.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <TouchableOpacity
                key={cat}
                style={[styles.catChip, active && styles.catChipActive]}
                onPress={() => setSelectedCategory(cat)}>
                <Text style={[styles.catText, active && styles.catTextActive]}>{cat}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      <FlatList
        data={filteredMacros}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        renderItem={({ item }) => (
          <MacroCard
            macro={item}
            onPress={() => openEditMacro(item.id)}
            onToggle={(enabled) => toggleMacroEnabled(item.id, enabled)}
            onTestRun={() => requestTestRun(item)}
            onPinShortcut={() => setPendingPinMacro(item)}
            onDeletePress={() => setPendingDeleteId(item.id)}
          />
        )}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Text style={styles.emptyTitle}>No macros yet</Text>
            <Text style={styles.emptySubtitle}>
              Tap + New to build your first Trigger → Action automation.
            </Text>
          </View>
        }
      />

      <ConfirmModal
        visible={Boolean(pendingDeleteId)}
        title="Delete Macro?"
        message="This macro will be permanently removed from MacroForge."
        confirmLabel="Delete"
        destructive
        onCancel={() => setPendingDeleteId(null)}
        onConfirm={confirmDelete}
      />

      <TestRunTriggerModal
        visible={Boolean(pendingTestMacro)}
        macro={pendingTestMacro}
        onCancel={() => setPendingTestMacro(null)}
        onSelectTrigger={confirmTestRunTrigger}
      />

      <PinShortcutModal
        visible={Boolean(pendingPinMacro)}
        macro={pendingPinMacro}
        onCancel={() => setPendingPinMacro(null)}
        onSelectMode={(mode) => {
          if (pendingPinMacro) {
            pinMacroShortcut(pendingPinMacro.id, mode);
          }
          setPendingPinMacro(null);
        }}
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
    addBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: colors.primary,
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 10,
    },
    addBtnText: {
      color: colors.textInverse,
      fontWeight: '700',
      fontSize: 13,
    },
    controls: {
      paddingHorizontal: 16,
      paddingTop: 12,
      paddingBottom: 6,
    },
    searchInput: {
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      paddingHorizontal: 14,
      paddingVertical: 10,
      color: colors.text,
      fontSize: 14,
    },
    catRow: {
      marginTop: 10,
    },
    catChip: {
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 16,
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
      marginRight: 8,
    },
    catChipActive: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    catText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    catTextActive: {
      color: colors.textInverse,
    },
    listContent: {
      padding: 16,
      paddingBottom: 28,
    },
    emptyBox: {
      alignItems: 'center',
      paddingVertical: 48,
      paddingHorizontal: 24,
    },
    emptyTitle: {
      fontSize: 17,
      fontWeight: '700',
      color: colors.text,
      marginBottom: 6,
    },
    emptySubtitle: {
      fontSize: 13,
      color: colors.textMuted,
      textAlign: 'center',
    },
  }) as const;
