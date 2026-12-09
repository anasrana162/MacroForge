import React from 'react';
import {
  FlatList,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { TrashIcon } from '../../assets/icons';
import { AppHeader } from '../../components/AppHeader';
import { ColorTheme } from '../../constants/color';
import {
  LogFilter,
  LogGroupMode,
  useSystemLogs,
} from '../../hooks/logs/useSystemLogs';
import { LayoutMetrics, useStyles } from '../../hooks/useStyles';
import { LogRow } from './components/LogRow';

const FILTERS: LogFilter[] = [
  'ALL',
  'TRIGGER',
  'ACTION',
  'CONSTRAINT',
  'USER',
  'SYSTEM',
  'ERRORS',
];

const GROUP_MODES: { key: LogGroupMode; label: string }[] = [
  { key: 'MACRO', label: 'By Macro' },
  { key: 'DATE', label: 'By Date' },
  { key: 'TIMELINE', label: 'Timeline' },
];

export const SystemLogScreen: React.FC = () => {
  const { styles, colors } = useStyles(themeStyles);
  const {
    filter,
    setFilter,
    groupMode,
    setGroupMode,
    searchQuery,
    setSearchQuery,
    collapsedKeys,
    toggleSection,
    filteredLogs,
    sections,
    clearLogs,
  } = useSystemLogs();

  return (
    <View style={styles.root}>
      <AppHeader
        title="System Log"
        subtitle={`${filteredLogs.length} entries • ${sections.length} group(s)`}
        rightElement={
          <TouchableOpacity onPress={clearLogs} style={styles.clearBtn} hitSlop={8}>
            <TrashIcon color={colors.error} size={18} />
          </TouchableOpacity>
        }
      />

      <View style={styles.controls}>
        <View style={styles.modeSegment}>
          {GROUP_MODES.map((m) => {
            const active = groupMode === m.key;
            return (
              <TouchableOpacity
                key={m.key}
                style={[styles.segBtn, active && styles.segBtnActive]}
                onPress={() => setGroupMode(m.key)}>
                <Text style={[styles.segText, active && styles.segTextActive]}>
                  {m.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <TextInput
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Search logs by macro or message..."
          placeholderTextColor={colors.textMuted}
          style={styles.searchInput}
        />

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterRow}>
          {FILTERS.map((f) => {
            const active = filter === f;
            return (
              <TouchableOpacity
                key={f}
                style={[styles.chip, active && styles.chipActive]}
                onPress={() => setFilter(f)}>
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{f}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      <FlatList
        data={sections}
        keyExtractor={(s) => s.key}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => {
          const isCollapsed = Boolean(collapsedKeys[item.key]);
          if (groupMode === 'TIMELINE') {
            return (
              <View>
                {item.entries.map((entry, idx) => (
                  <LogRow key={`${entry.id}_${idx}`} entry={entry} />
                ))}
              </View>
            );
          }
          return (
            <View style={styles.groupCard}>
              <TouchableOpacity
                style={styles.groupHeader}
                onPress={() => toggleSection(item.key)}
                activeOpacity={0.8}>
                <View style={styles.groupHeaderLeft}>
                  <Text style={styles.groupTitle} numberOfLines={1}>
                    {item.title}
                  </Text>
                  <Text style={styles.groupSub}>{item.subtitle}</Text>
                </View>
                <View style={styles.groupHeaderRight}>
                  {item.errorCount > 0 ? (
                    <Text style={styles.errPill}>{item.errorCount} warn/err</Text>
                  ) : null}
                  <Text style={styles.chevron}>{isCollapsed ? '▸' : '▾'}</Text>
                </View>
              </TouchableOpacity>

              {!isCollapsed ? (
                <View style={styles.groupBody}>
                  {item.entries.map((entry, idx) => (
                    <LogRow key={`${entry.id}_${idx}`} entry={entry} />
                  ))}
                </View>
              ) : null}
            </View>
          );
        }}
        ListEmptyComponent={
          <Text style={styles.empty}>No execution logs match your filter.</Text>
        }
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
    clearBtn: {
      padding: 8,
      borderRadius: 10,
      backgroundColor: colors.errorSoft,
    },
    controls: {
      paddingHorizontal: 16,
      paddingTop: 12,
      paddingBottom: 6,
      gap: 8,
    },
    modeSegment: {
      flexDirection: 'row',
      backgroundColor: colors.card,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 4,
      gap: 4,
    },
    segBtn: {
      flex: 1,
      paddingVertical: 7,
      borderRadius: 8,
      alignItems: 'center',
    },
    segBtnActive: {
      backgroundColor: colors.primary,
    },
    segText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.textMuted,
    },
    segTextActive: {
      color: colors.textInverse,
    },
    searchInput: {
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      paddingHorizontal: 14,
      paddingVertical: 9,
      color: colors.text,
      fontSize: 13,
    },
    filterRow: {
      marginTop: 2,
    },
    chip: {
      paddingHorizontal: 11,
      paddingVertical: 6,
      borderRadius: 16,
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
      marginRight: 7,
    },
    chipActive: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    chipText: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.textSecondary,
    },
    chipTextActive: {
      color: colors.textInverse,
    },
    list: {
      padding: 16,
      paddingBottom: 28,
    },
    groupCard: {
      backgroundColor: colors.surface,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.border,
      marginBottom: 12,
      overflow: 'hidden',
    },
    groupHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 14,
      paddingVertical: 12,
      backgroundColor: colors.card,
    },
    groupHeaderLeft: {
      flex: 1,
      marginRight: 8,
    },
    groupTitle: {
      fontSize: 15,
      fontWeight: '800',
      color: colors.text,
    },
    groupSub: {
      fontSize: 11,
      color: colors.textMuted,
      marginTop: 2,
    },
    groupHeaderRight: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    errPill: {
      fontSize: 10,
      fontWeight: '800',
      color: colors.warning,
      backgroundColor: colors.warningSoft,
      paddingHorizontal: 7,
      paddingVertical: 3,
      borderRadius: 6,
    },
    chevron: {
      fontSize: 16,
      color: colors.textMuted,
    },
    groupBody: {
      padding: 10,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    empty: {
      textAlign: 'center',
      color: colors.textMuted,
      marginTop: 48,
      fontSize: 14,
    },
  }) as const;
