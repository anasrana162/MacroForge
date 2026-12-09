import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { AppHeader } from '../../components/AppHeader';
import { ColorTheme } from '../../constants/color';
import { getDescriptorsByKind } from '../../constants/registry';
import { LayoutMetrics, useStyles } from '../../hooks/useStyles';
import { useNavigationStore } from '../../store/navigationStore';
import { ComponentKind } from '../../types/macro';

interface ComponentPickerScreenProps {
  kind: ComponentKind;
  onSelectType: (type: string) => void;
}

export const ComponentPickerScreen: React.FC<ComponentPickerScreenProps> = ({
  kind,
  onSelectType,
}) => {
  const { styles, colors } = useStyles(themeStyles);
  const goBack = useNavigationStore((s) => s.goBack);
  const [query, setQuery] = useState('');

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    return getDescriptorsByKind(kind).filter(
      (d) =>
        !q ||
        d.title.toLowerCase().includes(q) ||
        d.subtitle.toLowerCase().includes(q) ||
        d.category.toLowerCase().includes(q),
    );
  }, [kind, query]);

  const accent =
    kind === 'trigger'
      ? colors.trigger
      : kind === 'action'
      ? colors.action
      : colors.constraint;

  const heading =
    kind === 'trigger'
      ? 'Add Trigger'
      : kind === 'action'
      ? 'Add Action'
      : 'Add Constraint';

  return (
    <View style={styles.root}>
      <AppHeader title={heading} onBack={goBack} />

      <View style={styles.searchWrap}>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={`Search ${kind}s...`}
          placeholderTextColor={colors.textMuted}
          style={styles.searchInput}
        />
      </View>

      <FlatList
        data={items}
        keyExtractor={(item) => item.type}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.card}
            onPress={() => onSelectType(item.type)}
            activeOpacity={0.75}>
            <View style={[styles.strip, { backgroundColor: accent }]} />
            <View style={styles.cardBody}>
              <Text style={styles.category}>{item.category}</Text>
              <Text style={styles.title}>{item.title}</Text>
              <Text style={styles.subtitle}>{item.subtitle}</Text>
            </View>
          </TouchableOpacity>
        )}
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
    searchWrap: {
      padding: 16,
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
    list: {
      padding: 16,
      paddingBottom: 28,
    },
    card: {
      flexDirection: 'row',
      backgroundColor: colors.card,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.border,
      overflow: 'hidden',
      marginBottom: 10,
    },
    strip: {
      width: 5,
    },
    cardBody: {
      flex: 1,
      padding: 13,
    },
    category: {
      fontSize: 11,
      fontWeight: '700',
      textTransform: 'uppercase',
      color: colors.textMuted,
      marginBottom: 2,
    },
    title: {
      fontSize: 15,
      fontWeight: '700',
      color: colors.text,
    },
    subtitle: {
      fontSize: 12,
      color: colors.textSecondary,
      marginTop: 3,
    },
  }) as const;
