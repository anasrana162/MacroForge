import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { PlusIcon, TrashIcon } from '../../../assets/icons';
import { ColorTheme } from '../../../constants/color';
import { LayoutMetrics, useStyles } from '../../../hooks/useStyles';
import { WidgetDesign, WidgetTile } from '../../../native/WidgetStudioBridge';

interface WidgetEditorTilesTabProps {
  draft: WidgetDesign;
  maxTiles: number;
  onAddTile: () => void;
  onEditTile: (index: number, tile: WidgetTile) => void;
  onCycleSpan: (index: number) => void;
  onMoveTile: (index: number, delta: number) => void;
  onRemoveTile: (index: number) => void;
}

export const WidgetEditorTilesTab: React.FC<WidgetEditorTilesTabProps> = ({
  draft,
  maxTiles,
  onAddTile,
  onEditTile,
  onCycleSpan,
  onMoveTile,
  onRemoveTile,
}) => {
  const { styles, colors } = useStyles(themeStyles);

  return (
    <View style={styles.container}>
      <View style={styles.headerCard}>
        <View style={styles.headerTextCol}>
          <Text style={styles.headerTitle}>
            {draft.kind === 'control_panel'
              ? `Panel Buttons (${draft.tiles.length}/${maxTiles})`
              : `Quick Action Strip (${draft.tiles.length}/${maxTiles})`}
          </Text>
          <Text style={styles.headerSub}>
            {draft.kind === 'control_panel'
              ? 'Tap a tile to edit, or tap 1× / 2× / FULL to resize its width.'
              : 'Optional buttons below your Clock or Telemetry widget.'}
          </Text>
        </View>
        {draft.tiles.length < maxTiles ? (
          <TouchableOpacity style={styles.addBtn} activeOpacity={0.85} onPress={onAddTile}>
            <PlusIcon color={colors.textInverse} size={14} />
            <Text style={styles.addBtnText}>Add</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {draft.tiles.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyTitle}>No tiles added yet</Text>
          <Text style={styles.emptySub}>
            {draft.kind === 'control_panel'
              ? 'Add Macros, Folders, Hidden Settings, Device Modes, Banking Safe, or Variables.'
              : 'Leave empty for a clean standalone Clock/Telemetry widget, or add up to 4 quick buttons.'}
          </Text>
        </View>
      ) : (
        draft.tiles.map((tile, idx) => {
          const spanVal = tile.span ?? 1;
          const spanLabel = spanVal >= 4 ? 'FULL' : `${spanVal}×`;
          return (
            <View key={tile.id} style={styles.tileCard}>
              <TouchableOpacity
                style={styles.tileMeta}
                activeOpacity={0.75}
                onPress={() => onEditTile(idx, tile)}>
                <Text style={styles.tileLabel} numberOfLines={1}>
                  {tile.label}
                </Text>
                <Text style={styles.tileSub} numberOfLines={1}>
                  {tile.type.replace('_', ' ').toUpperCase()}
                  {tile.target ? ` • ${tile.target}` : ''}
                </Text>
              </TouchableOpacity>

              <View style={styles.controls}>
                {draft.kind === 'control_panel' ? (
                  <TouchableOpacity style={styles.spanBtn} onPress={() => onCycleSpan(idx)}>
                    <Text style={styles.spanBtnText}>{spanLabel}</Text>
                  </TouchableOpacity>
                ) : null}
                <TouchableOpacity
                  style={[styles.orderBtn, idx === 0 && styles.orderBtnDisabled]}
                  disabled={idx === 0}
                  onPress={() => onMoveTile(idx, -1)}>
                  <Text style={styles.orderBtnText}>↑</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.orderBtn,
                    idx === draft.tiles.length - 1 && styles.orderBtnDisabled,
                  ]}
                  disabled={idx === draft.tiles.length - 1}
                  onPress={() => onMoveTile(idx, 1)}>
                  <Text style={styles.orderBtnText}>↓</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.delBtn}
                  onPress={() => onRemoveTile(idx)}
                  hitSlop={8}>
                  <TrashIcon color={colors.error} size={16} />
                </TouchableOpacity>
              </View>
            </View>
          );
        })
      )}
    </View>
  );
};

const themeStyles = (colors: ColorTheme, _layout: LayoutMetrics) =>
  ({
    container: {
      gap: 10,
    },
    headerCard: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: colors.card,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      padding: 14,
      gap: 12,
    },
    headerTextCol: {
      flex: 1,
    },
    headerTitle: {
      fontSize: 13,
      fontWeight: '800',
      color: colors.text,
    },
    headerSub: {
      fontSize: 11,
      color: colors.textSecondary,
      marginTop: 3,
      lineHeight: 15,
    },
    addBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      backgroundColor: colors.primary,
      paddingHorizontal: 13,
      paddingVertical: 9,
      borderRadius: 10,
    },
    addBtnText: {
      color: colors.textInverse,
      fontSize: 12,
      fontWeight: '800',
    },
    emptyCard: {
      backgroundColor: colors.card,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 20,
      gap: 5,
    },
    emptyTitle: {
      fontSize: 14,
      fontWeight: '800',
      color: colors.text,
    },
    emptySub: {
      fontSize: 12,
      color: colors.textSecondary,
      lineHeight: 18,
    },
    tileCard: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: colors.card,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      paddingHorizontal: 13,
      paddingVertical: 11,
      gap: 10,
    },
    tileMeta: {
      flex: 1,
    },
    tileLabel: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.text,
    },
    tileSub: {
      fontSize: 11,
      color: colors.textMuted,
      marginTop: 2,
    },
    controls: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    spanBtn: {
      paddingHorizontal: 8,
      paddingVertical: 5,
      borderRadius: 7,
      backgroundColor: colors.primarySoft,
      borderWidth: 1,
      borderColor: colors.primary,
    },
    spanBtnText: {
      fontSize: 10,
      fontWeight: '800',
      color: colors.primary,
    },
    orderBtn: {
      width: 28,
      height: 28,
      borderRadius: 7,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    orderBtnDisabled: {
      opacity: 0.35,
    },
    orderBtnText: {
      color: colors.text,
      fontSize: 12,
      fontWeight: '800',
    },
    delBtn: {
      padding: 4,
    },
  }) as const;
