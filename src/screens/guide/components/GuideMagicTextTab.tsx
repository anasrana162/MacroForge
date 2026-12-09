import React, { useMemo } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { ColorTheme } from '../../../constants/color';
import { MAGIC_TEXT_GUIDE, MagicTextGuideItem } from '../../../constants/guideData';
import { LayoutMetrics, useStyles } from '../../../hooks/useStyles';

export const GuideMagicTextTab: React.FC = () => {
  const { styles } = useStyles(themeStyles);

  const grouped = useMemo(() => {
    const map = new Map<string, MagicTextGuideItem[]>();
    MAGIC_TEXT_GUIDE.forEach((item) => {
      const list = map.get(item.category) ?? [];
      list.push(item);
      map.set(item.category, list);
    });
    return Array.from(map.entries());
  }, []);

  return (
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View style={styles.introCard}>
        <Text style={styles.introTitle}>What is Magic Text?</Text>
        <Text style={styles.introBody}>
          Magic Text tokens automatically insert live device data, trigger details, or variable
          values into any text field (notifications, toasts, variables, HTTP requests, files, or TTS).
        </Text>
      </View>

      {grouped.map(([category, items]) => (
        <View key={category} style={styles.group}>
          <Text style={styles.groupHeader}>{category}</Text>
          {items.map((item) => (
            <View key={item.token} style={styles.card}>
              <View style={styles.topRow}>
                <View style={styles.tokenPill}>
                  <Text style={styles.tokenText}>{item.token}</Text>
                </View>
                <Text style={styles.outputText} numberOfLines={1}>
                  e.g. {item.exampleOutput}
                </Text>
              </View>
              <Text style={styles.descText}>{item.description}</Text>
            </View>
          ))}
        </View>
      ))}
    </ScrollView>
  );
};

const themeStyles = (colors: ColorTheme, _layout: LayoutMetrics) =>
  ({
    content: {
      padding: 16,
      paddingBottom: 32,
    },
    introCard: {
      backgroundColor: colors.surface,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 13,
      marginBottom: 14,
    },
    introTitle: {
      fontSize: 13,
      fontWeight: '800',
      color: colors.primary,
      marginBottom: 4,
    },
    introBody: {
      fontSize: 12,
      color: colors.textSecondary,
      lineHeight: 17,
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
    topRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      marginBottom: 6,
    },
    tokenPill: {
      backgroundColor: colors.primarySoft,
      borderRadius: 6,
      paddingHorizontal: 8,
      paddingVertical: 3,
    },
    tokenText: {
      fontSize: 12,
      fontWeight: '800',
      color: colors.primary,
    },
    outputText: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.textMuted,
      flexShrink: 1,
    },
    descText: {
      fontSize: 12,
      color: colors.textSecondary,
      lineHeight: 17,
    },
  }) as const;
