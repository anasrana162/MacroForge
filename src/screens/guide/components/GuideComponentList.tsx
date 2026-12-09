import React, { useMemo, useState } from 'react';
import { ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { ColorTheme } from '../../../constants/color';
import { COMPONENT_GUIDE_EXTRAS, PERMISSION_LABELS } from '../../../constants/guideData';
import { getDescriptorsByKind } from '../../../constants/registry';
import { LayoutMetrics, useStyles } from '../../../hooks/useStyles';
import { ComponentDescriptor, ComponentKind } from '../../../types/macro';

interface GuideComponentListProps {
  kind: ComponentKind;
}

export const GuideComponentList: React.FC<GuideComponentListProps> = ({ kind }) => {
  const { styles, colors } = useStyles(themeStyles);
  const [query, setQuery] = useState('');
  const [expandedType, setExpandedType] = useState<string | null>(null);

  const descriptors = useMemo(() => getDescriptorsByKind(kind), [kind]);

  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = descriptors.filter((d) => {
      if (!q) return true;
      const extra = COMPONENT_GUIDE_EXTRAS[d.type];
      return (
        d.title.toLowerCase().includes(q) ||
        d.subtitle.toLowerCase().includes(q) ||
        d.category.toLowerCase().includes(q) ||
        (extra?.howItWorks.toLowerCase().includes(q) ?? false)
      );
    });

    const map = new Map<string, ComponentDescriptor[]>();
    filtered.forEach((d) => {
      const list = map.get(d.category) ?? [];
      list.push(d);
      map.set(d.category, list);
    });
    return Array.from(map.entries());
  }, [descriptors, query]);

  const accentColor =
    kind === 'trigger'
      ? colors.trigger
      : kind === 'action'
      ? colors.action
      : colors.constraint;

  return (
    <View style={styles.root}>
      <View style={styles.searchWrap}>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={`Search ${kind}s (${descriptors.length} available)...`}
          placeholderTextColor={colors.textMuted}
          style={styles.searchInput}
        />
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {grouped.length === 0 ? (
          <Text style={styles.emptyText}>No matching {kind}s found.</Text>
        ) : (
          grouped.map(([category, items]) => (
            <View key={category} style={styles.group}>
              <Text style={styles.groupHeader}>
                {category} ({items.length})
              </Text>
              {items.map((desc) => {
                const expanded = expandedType === desc.type;
                const extra = COMPONENT_GUIDE_EXTRAS[desc.type];
                const permLabel = desc.requiresPermission
                  ? PERMISSION_LABELS[desc.requiresPermission]
                  : null;
                const fieldNames = desc.fields.map((f) => f.label);

                return (
                  <TouchableOpacity
                    key={desc.type}
                    style={[styles.card, expanded && styles.cardExpanded]}
                    activeOpacity={0.8}
                    onPress={() => setExpandedType(expanded ? null : desc.type)}>
                    <View style={styles.cardTop}>
                      <View style={[styles.accentBar, { backgroundColor: accentColor }]} />
                      <View style={styles.cardHeadText}>
                        <Text style={styles.title}>{desc.title}</Text>
                        <Text style={styles.subtitle}>{desc.subtitle}</Text>
                      </View>
                      <Text style={styles.chevron}>{expanded ? '−' : '+'}</Text>
                    </View>

                    {permLabel ? (
                      <View style={styles.permBadge}>
                        <Text style={styles.permBadgeText}>Needs: {permLabel}</Text>
                      </View>
                    ) : null}

                    {expanded ? (
                      <View style={styles.details}>
                        <Text style={styles.detailHeading}>How it works</Text>
                        <Text style={styles.detailBody}>
                          {extra?.howItWorks ?? desc.subtitle}
                        </Text>

                        {extra?.example ? (
                          <>
                            <Text style={styles.detailHeading}>Example</Text>
                            <Text style={styles.detailBody}>{extra.example}</Text>
                          </>
                        ) : null}

                        {fieldNames.length > 0 ? (
                          <>
                            <Text style={styles.detailHeading}>Options you can configure</Text>
                            <Text style={styles.detailBody}>{fieldNames.join(' • ')}</Text>
                          </>
                        ) : null}

                        {extra?.tip ? (
                          <View style={styles.tipBox}>
                            <Text style={styles.tipText}>Tip: {extra.tip}</Text>
                          </View>
                        ) : null}
                      </View>
                    ) : null}
                  </TouchableOpacity>
                );
              })}
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
};

const themeStyles = (colors: ColorTheme, _layout: LayoutMetrics) =>
  ({
    root: {
      flex: 1,
    },
    searchWrap: {
      paddingHorizontal: 16,
      paddingTop: 10,
      paddingBottom: 6,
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
    content: {
      padding: 16,
      paddingTop: 8,
      paddingBottom: 32,
    },
    emptyText: {
      textAlign: 'center',
      color: colors.textMuted,
      marginTop: 28,
      fontSize: 13,
    },
    group: {
      marginBottom: 14,
    },
    groupHeader: {
      fontSize: 11,
      fontWeight: '800',
      letterSpacing: 1,
      textTransform: 'uppercase',
      color: colors.textMuted,
      marginBottom: 8,
    },
    card: {
      backgroundColor: colors.card,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 12,
      marginBottom: 8,
    },
    cardExpanded: {
      borderColor: colors.borderStrong,
      backgroundColor: colors.cardElevated,
    },
    cardTop: {
      flexDirection: 'row',
      alignItems: 'flex-start',
    },
    accentBar: {
      width: 3,
      alignSelf: 'stretch',
      borderRadius: 2,
      marginRight: 10,
    },
    cardHeadText: {
      flex: 1,
      marginRight: 8,
    },
    title: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.text,
    },
    subtitle: {
      fontSize: 12,
      color: colors.textSecondary,
      marginTop: 2,
      lineHeight: 16,
    },
    chevron: {
      fontSize: 18,
      fontWeight: '700',
      color: colors.textMuted,
      paddingHorizontal: 4,
    },
    permBadge: {
      alignSelf: 'flex-start',
      marginTop: 8,
      marginLeft: 13,
      backgroundColor: colors.warningSoft,
      borderRadius: 6,
      paddingHorizontal: 7,
      paddingVertical: 2,
    },
    permBadgeText: {
      fontSize: 10,
      fontWeight: '700',
      color: colors.warning,
    },
    details: {
      marginTop: 10,
      paddingTop: 10,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      marginLeft: 13,
    },
    detailHeading: {
      fontSize: 10,
      fontWeight: '800',
      letterSpacing: 0.7,
      textTransform: 'uppercase',
      color: colors.primary,
      marginTop: 6,
      marginBottom: 2,
    },
    detailBody: {
      fontSize: 12,
      color: colors.textSecondary,
      lineHeight: 17,
    },
    tipBox: {
      marginTop: 8,
      backgroundColor: colors.surface,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 8,
    },
    tipText: {
      fontSize: 11,
      color: colors.text,
      lineHeight: 16,
    },
  }) as const;
