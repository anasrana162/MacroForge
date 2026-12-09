import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { PlusIcon } from '../../../assets/icons';
import { ColorTheme } from '../../../constants/color';
import { LayoutMetrics, useStyles } from '../../../hooks/useStyles';
import { ComponentKind, ComponentNode } from '../../../types/macro';
import { DraggableNodeList } from './DraggableNodeList';

interface ComponentSectionCardProps {
  kind: ComponentKind;
  title: string;
  nodes: ComponentNode[];
  macroTriggers?: ComponentNode[];
  onAdd: () => void;
  onEdit: (node: ComponentNode) => void;
  onRemove: (nodeId: string) => void;
  onReorder: (fromIndex: number, toIndex: number) => void;
  onDragStateChange: (dragging: boolean) => void;
  headerRight?: React.ReactNode;
}

export const ComponentSectionCard: React.FC<ComponentSectionCardProps> = ({
  kind,
  title,
  nodes,
  macroTriggers,
  onAdd,
  onEdit,
  onRemove,
  onReorder,
  onDragStateChange,
  headerRight,
}) => {
  const { styles, colors } = useStyles(themeStyles);

  const accent =
    kind === 'trigger'
      ? colors.trigger
      : kind === 'action'
      ? colors.action
      : colors.constraint;

  const softBg =
    kind === 'trigger'
      ? colors.triggerSoft
      : kind === 'action'
      ? colors.actionSoft
      : colors.constraintSoft;

  const plusIconColor =
    kind === 'trigger'
      ? colors.textInverse
      : kind === 'action'
      ? colors.onAction
      : colors.onConstraint;

  return (
    <View style={styles.card}>
      <View style={[styles.header, { backgroundColor: softBg }]}>
        <View style={styles.headerLeft}>
          <View style={[styles.bar, { backgroundColor: accent }]} />
          <Text style={[styles.title, { color: accent }]}>{title}</Text>
          {nodes.length > 1 ? (
            <Text style={styles.hint}>Drag ⠿ to reorder</Text>
          ) : null}
        </View>
        <View style={styles.headerRight}>
          {headerRight}
          <TouchableOpacity
            style={[styles.addBtn, { backgroundColor: accent }]}
            onPress={onAdd}
            hitSlop={8}>
            <PlusIcon color={plusIconColor} size={16} />
          </TouchableOpacity>
        </View>
      </View>

      {nodes.length === 0 ? (
        <Text style={styles.empty}>Tap + to add {title.toLowerCase()}</Text>
      ) : (
        <DraggableNodeList
          nodes={nodes}
          macroTriggers={macroTriggers}
          accentColor={accent}
          onEdit={onEdit}
          onRemove={onRemove}
          onReorder={onReorder}
          onDragStateChange={onDragStateChange}
        />
      )}
    </View>
  );
};

const themeStyles = (colors: ColorTheme, _layout: LayoutMetrics) =>
  ({
    card: {
      backgroundColor: colors.card,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.border,
      marginBottom: 14,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 14,
      paddingVertical: 11,
      borderTopLeftRadius: 13,
      borderTopRightRadius: 13,
    },
    headerLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    bar: {
      width: 4,
      height: 16,
      borderRadius: 2,
    },
    title: {
      fontSize: 14,
      fontWeight: '800',
      letterSpacing: 0.4,
      textTransform: 'uppercase',
    },
    hint: {
      fontSize: 11,
      color: colors.textMuted,
      fontWeight: '500',
    },
    headerRight: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    addBtn: {
      width: 28,
      height: 28,
      borderRadius: 8,
      alignItems: 'center',
      justifyContent: 'center',
    },
    empty: {
      fontSize: 13,
      color: colors.textMuted,
      padding: 14,
    },
  }) as const;
