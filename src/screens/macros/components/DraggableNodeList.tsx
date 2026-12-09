import React, { useMemo, useRef, useState } from 'react';
import {
  Animated,
  PanResponder,
  PanResponderInstance,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { DragHandleIcon, TrashIcon } from '../../../assets/icons';
import { ColorTheme } from '../../../constants/color';
import { findDescriptor } from '../../../constants/registry';
import { LayoutMetrics, useStyles } from '../../../hooks/useStyles';
import { ComponentNode } from '../../../types/macro';

interface DraggableNodeListProps {
  nodes: ComponentNode[];
  macroTriggers?: ComponentNode[];
  accentColor: string;
  onEdit: (node: ComponentNode) => void;
  onRemove: (nodeId: string) => void;
  onReorder: (fromIndex: number, toIndex: number) => void;
  onDragStateChange: (dragging: boolean) => void;
}

const DEFAULT_ROW_HEIGHT = 64;

const CONTROL_FLOW_OPENERS = new Set([
  'action.if_clause',
  'action.loop_repeat',
  'action.loop_while',
]);
const CONTROL_FLOW_MIDDLES = new Set([
  'action.else_if_clause',
  'action.else_clause',
]);
const CONTROL_FLOW_CLOSERS = new Set([
  'action.end_if',
  'action.end_loop',
]);

function computeIndentLevels(nodes: ComponentNode[]): number[] {
  const levels: number[] = [];
  let depth = 0;
  for (const node of nodes) {
    if (CONTROL_FLOW_CLOSERS.has(node.type)) {
      depth = Math.max(0, depth - 1);
      levels.push(depth);
    } else if (CONTROL_FLOW_MIDDLES.has(node.type)) {
      levels.push(Math.max(0, depth - 1));
    } else if (CONTROL_FLOW_OPENERS.has(node.type)) {
      levels.push(depth);
      depth = Math.min(4, depth + 1);
    } else {
      levels.push(depth);
    }
  }
  return levels;
}

export const DraggableNodeList: React.FC<DraggableNodeListProps> = ({
  nodes,
  macroTriggers = [],
  accentColor,
  onEdit,
  onRemove,
  onReorder,
  onDragStateChange,
}) => {
  const { styles, colors } = useStyles(themeStyles);

  const [draggingIndex, setDraggingIndex] = useState<number | null>(null);
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);

  const dragY = useRef(new Animated.Value(0)).current;
  const heightsRef = useRef<number[]>([]);
  const activeIdxRef = useRef<number | null>(null);
  const hoverIdxRef = useRef<number | null>(null);
  const nodesLengthRef = useRef(nodes.length);
  nodesLengthRef.current = nodes.length;

  const onReorderRef = useRef(onReorder);
  onReorderRef.current = onReorder;
  const onDragStateRef = useRef(onDragStateChange);
  onDragStateRef.current = onDragStateChange;

  const computeTargetIndex = (from: number, dy: number): number => {
    const count = nodesLengthRef.current;
    let target = from;
    if (dy > 0) {
      let acc = 0;
      for (let i = from + 1; i < count; i++) {
        const h = heightsRef.current[i] || DEFAULT_ROW_HEIGHT;
        if (dy > acc + h * 0.5) {
          target = i;
          acc += h;
        } else {
          break;
        }
      }
    } else if (dy < 0) {
      let acc = 0;
      for (let i = from - 1; i >= 0; i--) {
        const h = heightsRef.current[i] || DEFAULT_ROW_HEIGHT;
        if (-dy > acc + h * 0.5) {
          target = i;
          acc += h;
        } else {
          break;
        }
      }
    }
    return target;
  };

  const finishDrag = () => {
    const from = activeIdxRef.current;
    const to = hoverIdxRef.current;
    activeIdxRef.current = null;
    hoverIdxRef.current = null;
    dragY.setValue(0);
    setDraggingIndex(null);
    setHoverIndex(null);
    onDragStateRef.current(false);
    if (from !== null && to !== null && from !== to) {
      onReorderRef.current(from, to);
    }
  };

  const responders = useMemo<PanResponderInstance[]>(() => {
    return nodes.map((_, idx) =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          activeIdxRef.current = idx;
          hoverIdxRef.current = idx;
          dragY.setValue(0);
          setDraggingIndex(idx);
          setHoverIndex(idx);
          onDragStateRef.current(true);
        },
        onPanResponderMove: (_evt, gesture) => {
          const from = activeIdxRef.current;
          if (from === null) return;
          dragY.setValue(gesture.dy);
          const nextHover = computeTargetIndex(from, gesture.dy);
          if (nextHover !== hoverIdxRef.current) {
            hoverIdxRef.current = nextHover;
            setHoverIndex(nextHover);
          }
        },
        onPanResponderRelease: finishDrag,
        onPanResponderTerminate: finishDrag,
      }),
    );
    // Recreate responders when list length or node IDs change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nodes.map((n) => n.id).join('|')]);

  const draggedHeight =
    draggingIndex !== null
      ? heightsRef.current[draggingIndex] || DEFAULT_ROW_HEIGHT
      : 0;

  const indentLevels = useMemo(() => computeIndentLevels(nodes), [nodes]);

  return (
    <View>
      {nodes.map((node, idx) => {
        const desc = findDescriptor(node.type);
        const summary = desc ? desc.summarize(node.config) : node.type;
        const isDragged = draggingIndex === idx;
        const indent = indentLevels[idx] ?? 0;
        const isControlFlow =
          CONTROL_FLOW_OPENERS.has(node.type) ||
          CONTROL_FLOW_MIDDLES.has(node.type) ||
          CONTROL_FLOW_CLOSERS.has(node.type);

        let shiftY = 0;
        if (draggingIndex !== null && hoverIndex !== null && !isDragged) {
          if (idx >= hoverIndex && idx < draggingIndex) {
            shiftY = draggedHeight;
          } else if (idx > draggingIndex && idx <= hoverIndex) {
            shiftY = -draggedHeight;
          }
        }

        const animatedStyle = isDragged
          ? {
              transform: [{ translateY: dragY }, { scale: 1.02 }],
              zIndex: 20,
              elevation: 8,
              borderColor: accentColor,
              borderWidth: 1.5,
              borderRadius: 10,
              backgroundColor: colors.cardElevated,
            }
          : shiftY !== 0
          ? { transform: [{ translateY: shiftY }] }
          : undefined;

        return (
          <Animated.View
            key={node.id}
            style={[
              styles.itemRow,
              isControlFlow && styles.controlFlowRow,
              indent > 0 && { paddingLeft: 10 + indent * 16 },
              animatedStyle,
            ]}
            onLayout={(e) => {
              heightsRef.current[idx] = e.nativeEvent.layout.height;
            }}>
            {indent > 0 ? (
              <View
                style={[styles.indentRail, { left: 10 + (indent - 1) * 16 + 5 }]}
                pointerEvents="none"
              />
            ) : null}

            {nodes.length > 1 ? (
              <View
                style={styles.dragHandle}
                {...responders[idx]?.panHandlers}>
                <DragHandleIcon
                  color={isDragged ? accentColor : colors.textMuted}
                  size={18}
                />
              </View>
            ) : null}

            <TouchableOpacity
              style={styles.itemTapArea}
              onPress={() => onEdit(node)}
              activeOpacity={0.75}>
              <Text
                style={[
                  styles.itemTitle,
                  isControlFlow && styles.controlFlowTitle,
                ]}>
                {desc?.title ?? node.type}
              </Text>
              <Text style={styles.itemSummary} numberOfLines={2}>
                {summary}
              </Text>
              {node.config.onlyForTriggerId ? (() => {
                const matched = macroTriggers.find(
                  (t) => t.id === String(node.config.onlyForTriggerId),
                );
                if (!matched) return null;
                const matchedDesc = findDescriptor(matched.type);
                const label = matchedDesc
                  ? matchedDesc.summarize(matched.config)
                  : matched.type;
                return (
                  <Text style={styles.triggerBindBadge} numberOfLines={1}>
                    Only on: {label}
                  </Text>
                );
              })() : null}
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => onRemove(node.id)}
              style={styles.deleteBtn}
              hitSlop={8}>
              <TrashIcon color={colors.textMuted} size={17} />
            </TouchableOpacity>
          </Animated.View>
        );
      })}
    </View>
  );
};

const themeStyles = (colors: ColorTheme, _layout: LayoutMetrics) =>
  ({
    itemRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 10,
      paddingVertical: 11,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      backgroundColor: colors.card,
    },
    controlFlowRow: {
      backgroundColor: colors.surface,
    },
    indentRail: {
      position: 'absolute',
      top: 0,
      bottom: 0,
      width: 2,
      backgroundColor: colors.primary,
      opacity: 0.5,
    },
    controlFlowTitle: {
      color: colors.primary,
    },
    dragHandle: {
      paddingHorizontal: 6,
      paddingVertical: 10,
      marginRight: 4,
      justifyContent: 'center',
      alignItems: 'center',
    },
    itemTapArea: {
      flex: 1,
      paddingHorizontal: 4,
      marginRight: 6,
    },
    itemTitle: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.text,
    },
    itemSummary: {
      fontSize: 12,
      color: colors.textSecondary,
      marginTop: 2,
    },
    triggerBindBadge: {
      marginTop: 4,
      alignSelf: 'flex-start',
      fontSize: 10,
      fontWeight: '700',
      color: colors.primary,
      backgroundColor: colors.primarySoft,
      paddingHorizontal: 7,
      paddingVertical: 2,
      borderRadius: 6,
    },
    deleteBtn: {
      padding: 6,
    },
  }) as const;
