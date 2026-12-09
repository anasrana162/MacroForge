import React, { useState } from 'react';
import {
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { CheckIcon, PlayIcon } from '../../assets/icons';
import { AppHeader } from '../../components/AppHeader';
import { ColorTheme } from '../../constants/color';
import { useMacroEditor } from '../../hooks/macros/useMacroEditor';
import { LayoutMetrics, useStyles } from '../../hooks/useStyles';
import { ComponentSectionCard } from './components/ComponentSectionCard';
import { ConfigFormModal } from './components/ConfigFormModal';
import { LocalVariablesCard } from './components/LocalVariablesCard';
import { TestRunTriggerModal } from './components/TestRunTriggerModal';

interface MacroEditorScreenProps {
  macroId?: string;
  isActionBlock?: boolean;
}

export const MacroEditorScreen: React.FC<MacroEditorScreenProps> = ({
  macroId,
  isActionBlock = false,
}) => {
  const { styles, colors } = useStyles(themeStyles);
  const [isDragging, setIsDragging] = useState(false);
  const {
    draft,
    isEditingExisting,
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
  } = useMacroEditor(macroId, isActionBlock);

  const editingBlock = draft.isActionBlock;

  return (
    <View style={styles.root}>
      <AppHeader
        title={
          editingBlock
            ? isEditingExisting
              ? 'Edit Action Block'
              : 'New Action Block'
            : isEditingExisting
            ? 'Edit Macro'
            : 'New Macro'
        }
        onBack={goBack}
        rightElement={
          <View style={styles.headerActions}>
            <TouchableOpacity style={styles.testBtn} onPress={handleTestRun}>
              <PlayIcon color={colors.success} size={17} />
            </TouchableOpacity>
            <TouchableOpacity style={styles.saveBtn} onPress={handleSave}>
              <CheckIcon color={colors.textInverse} size={17} />
              <Text style={styles.saveBtnText}>Save</Text>
            </TouchableOpacity>
          </View>
        }
      />

      <ScrollView
        contentContainerStyle={styles.content}
        scrollEnabled={!isDragging}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        <View style={styles.metaCard}>
          <TextInput
            value={draft.name}
            onChangeText={(txt) => updateField('name', txt)}
            placeholder={
              editingBlock
                ? 'Action Block name (e.g., Safe Banking Prep)'
                : 'Macro name (e.g., Night Charging Mute)'
            }
            placeholderTextColor={colors.textMuted}
            style={styles.nameInput}
          />
          <TextInput
            value={draft.category}
            onChangeText={(txt) => updateField('category', txt)}
            placeholder="Category (e.g., Power, Audio, Banking)"
            placeholderTextColor={colors.textMuted}
            style={styles.categoryInput}
          />
          {editingBlock ? (
            <>
              <TextInput
                value={(draft.actionBlockInputs ?? []).join(', ')}
                onChangeText={(txt) =>
                  updateField(
                    'actionBlockInputs',
                    txt
                      .split(',')
                      .map((s) => s.trim())
                      .filter(Boolean),
                  )
                }
                placeholder="Input var names (comma-separated, e.g. message, level)"
                placeholderTextColor={colors.textMuted}
                style={styles.categoryInput}
              />
              <TextInput
                value={(draft.actionBlockOutputs ?? []).join(', ')}
                onChangeText={(txt) =>
                  updateField(
                    'actionBlockOutputs',
                    txt
                      .split(',')
                      .map((s) => s.trim())
                      .filter(Boolean),
                  )
                }
                placeholder="Output var names (comma-separated, e.g. result)"
                placeholderTextColor={colors.textMuted}
                style={styles.categoryInput}
              />
            </>
          ) : null}
        </View>

        {!editingBlock ? (
          <ComponentSectionCard
            kind="trigger"
            title="Triggers"
            nodes={draft.triggers}
            onAdd={() => openComponentPicker('trigger')}
            onEdit={(node) => openEditNode('trigger', node)}
            onRemove={(id) => removeNode('trigger', id)}
            onReorder={(from, to) => reorderNode('trigger', from, to)}
            onDragStateChange={setIsDragging}
          />
        ) : null}

        <ComponentSectionCard
          kind="action"
          title="Actions"
          nodes={draft.actions}
          macroTriggers={draft.triggers}
          onAdd={() => openComponentPicker('action')}
          onEdit={(node) => openEditNode('action', node)}
          onRemove={(id) => removeNode('action', id)}
          onReorder={(from, to) => reorderNode('action', from, to)}
          onDragStateChange={setIsDragging}
        />

        {!editingBlock ? (
          <ComponentSectionCard
            kind="constraint"
            title="Constraints"
            nodes={draft.constraints}
            onAdd={() => openComponentPicker('constraint')}
            onEdit={(node) => openEditNode('constraint', node)}
            onRemove={(id) => removeNode('constraint', id)}
            onReorder={(from, to) => reorderNode('constraint', from, to)}
            onDragStateChange={setIsDragging}
            headerRight={
              <TouchableOpacity
                style={styles.logicBadge}
                onPress={() =>
                  updateField('constraintLogic', draft.constraintLogic === 'AND' ? 'OR' : 'AND')
                }>
                <Text style={styles.logicBadgeText}>{draft.constraintLogic}</Text>
              </TouchableOpacity>
            }
          />
        ) : null}

        <LocalVariablesCard
          localVariables={draft.localVariables}
          onAdd={setLocalVariable}
          onRemove={removeLocalVariable}
        />
      </ScrollView>

      <ConfigFormModal
        visible={Boolean(editingNode)}
        node={editingNode?.node ?? null}
        macroTriggers={draft.triggers}
        onCancel={() => setEditingNode(null)}
        onSave={saveEditingNode}
      />

      <TestRunTriggerModal
        visible={showTestTriggerPicker}
        macro={draft}
        onCancel={() => setShowTestTriggerPicker(false)}
        onSelectTrigger={runTestWithTrigger}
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
      alignItems: 'center',
      gap: 8,
    },
    testBtn: {
      padding: 8,
      borderRadius: 10,
      backgroundColor: colors.successSoft,
    },
    saveBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: colors.primary,
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 10,
    },
    saveBtnText: {
      color: colors.textInverse,
      fontWeight: '700',
      fontSize: 13,
    },
    content: {
      padding: 16,
      paddingBottom: 32,
    },
    metaCard: {
      backgroundColor: colors.card,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 14,
      marginBottom: 14,
      gap: 10,
    },
    nameInput: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.text,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      paddingBottom: 8,
    },
    categoryInput: {
      fontSize: 13,
      color: colors.textSecondary,
      paddingVertical: 2,
    },
    logicBadge: {
      paddingHorizontal: 9,
      paddingVertical: 4,
      borderRadius: 8,
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.constraint,
    },
    logicBadgeText: {
      fontSize: 11,
      fontWeight: '800',
      color: colors.constraint,
    },
  }) as const;
