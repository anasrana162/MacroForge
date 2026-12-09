import React, { useMemo, useState } from 'react';
import { FlatList, Text, TouchableOpacity, View } from 'react-native';
import { PlayIcon, PlusIcon, TrashIcon } from '../../assets/icons';
import { AppHeader } from '../../components/AppHeader';
import { ConfirmModal } from '../../components/ConfirmModal';
import { ColorTheme } from '../../constants/color';
import { LayoutMetrics, useStyles } from '../../hooks/useStyles';
import { useMacroStore } from '../../store/macroStore';
import { useNavigationStore } from '../../store/navigationStore';

export const ActionBlocksScreen: React.FC = () => {
  const { styles, colors } = useStyles(themeStyles);
  const macros = useMacroStore((s) => s.macros);
  const testRunMacro = useMacroStore((s) => s.testRunMacro);
  const deleteMacro = useMacroStore((s) => s.deleteMacro);
  const navigate = useNavigationStore((s) => s.navigate);
  const goBack = useNavigationStore((s) => s.goBack);

  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  const blocks = useMemo(() => macros.filter((m) => m.isActionBlock), [macros]);

  return (
    <View style={styles.root}>
      <AppHeader
        title="Action Blocks"
        subtitle="Reusable subroutines with inputs & outputs"
        onBack={goBack}
        rightElement={
          <TouchableOpacity
            style={styles.addBtn}
            onPress={() => navigate({ name: 'MacroEditor', params: { isActionBlock: true } })}>
            <PlusIcon color={colors.textInverse} size={17} />
            <Text style={styles.addBtnText}>New</Text>
          </TouchableOpacity>
        }
      />

      <FlatList
        data={blocks}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.card}
            onPress={() => navigate({ name: 'MacroEditor', params: { macroId: item.id } })}
            activeOpacity={0.8}>
            <View style={styles.topRow}>
              <View style={styles.titleWrap}>
                <Text style={styles.name}>{item.name}</Text>
                <Text style={styles.meta}>
                  {item.category} • {item.actions.length} actions
                </Text>
              </View>
              <View style={styles.iconActions}>
                <TouchableOpacity onPress={() => testRunMacro(item.id)} hitSlop={8}>
                  <PlayIcon color={colors.success} size={18} />
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setPendingDeleteId(item.id)} hitSlop={8}>
                  <TrashIcon color={colors.error} size={18} />
                </TouchableOpacity>
              </View>
            </View>

            {(item.actionBlockInputs?.length || item.actionBlockOutputs?.length) ? (
              <View style={styles.paramsRow}>
                {item.actionBlockInputs?.length ? (
                  <Text style={styles.paramBadge}>
                    IN: {item.actionBlockInputs.join(', ')}
                  </Text>
                ) : null}
                {item.actionBlockOutputs?.length ? (
                  <Text style={styles.paramBadge}>
                    OUT: {item.actionBlockOutputs.join(', ')}
                  </Text>
                ) : null}
              </View>
            ) : null}
          </TouchableOpacity>
        )}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Text style={styles.emptyTitle}>No Action Blocks yet</Text>
            <Text style={styles.emptySub}>
              Create reusable routines once and invoke them from any macro via Run Action Block.
            </Text>
          </View>
        }
      />

      <ConfirmModal
        visible={Boolean(pendingDeleteId)}
        title="Delete Action Block?"
        message="This Action Block will be permanently removed."
        confirmLabel="Delete"
        destructive
        onCancel={() => setPendingDeleteId(null)}
        onConfirm={async () => {
          if (pendingDeleteId) await deleteMacro(pendingDeleteId);
          setPendingDeleteId(null);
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
    list: {
      padding: 16,
      paddingBottom: 28,
    },
    card: {
      backgroundColor: colors.card,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 14,
      marginBottom: 10,
    },
    topRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    titleWrap: {
      flex: 1,
      marginRight: 10,
    },
    name: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.text,
    },
    meta: {
      fontSize: 12,
      color: colors.textMuted,
      marginTop: 2,
    },
    iconActions: {
      flexDirection: 'row',
      gap: 14,
    },
    paramsRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
      marginTop: 10,
    },
    paramBadge: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.primary,
      backgroundColor: colors.primarySoft,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 6,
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
    emptySub: {
      fontSize: 13,
      color: colors.textMuted,
      textAlign: 'center',
      lineHeight: 19,
    },
  }) as const;
