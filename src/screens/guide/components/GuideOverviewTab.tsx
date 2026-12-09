import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { ColorTheme } from '../../../constants/color';
import { CORE_CONCEPTS, STARTER_RECIPES } from '../../../constants/guideData';
import { LayoutMetrics, useStyles } from '../../../hooks/useStyles';

export const GuideOverviewTab: React.FC = () => {
  const { styles } = useStyles(themeStyles);

  return (
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <Text style={styles.sectionTitle}>How MacroForge Works</Text>
      {CORE_CONCEPTS.map((item) => (
        <View key={item.id} style={styles.card}>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{item.badge}</Text>
          </View>
          <Text style={styles.cardTitle}>{item.title}</Text>
          <Text style={styles.cardBody}>{item.summary}</Text>
          <View style={styles.exampleBox}>
            <Text style={styles.exampleLabel}>EXAMPLE</Text>
            <Text style={styles.exampleText}>{item.example}</Text>
          </View>
        </View>
      ))}

      <Text style={styles.sectionTitle}>Starter Macro Recipes</Text>
      {STARTER_RECIPES.map((recipe) => (
        <View key={recipe.id} style={styles.recipeCard}>
          <Text style={styles.recipeTitle}>{recipe.title}</Text>
          <View style={styles.stepRow}>
            <View style={[styles.stepDot, styles.triggerDot]} />
            <Text style={styles.stepText}>
              <Text style={styles.stepLabel}>Trigger: </Text>
              {recipe.trigger}
            </Text>
          </View>
          {recipe.constraint ? (
            <View style={styles.stepRow}>
              <View style={[styles.stepDot, styles.constraintDot]} />
              <Text style={styles.stepText}>
                <Text style={styles.stepLabel}>Constraint: </Text>
                {recipe.constraint}
              </Text>
            </View>
          ) : null}
          <View style={styles.stepRow}>
            <View style={[styles.stepDot, styles.actionDot]} />
            <Text style={styles.stepText}>
              <Text style={styles.stepLabel}>Actions: </Text>
              {recipe.actions}
            </Text>
          </View>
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
    sectionTitle: {
      fontSize: 11,
      fontWeight: '800',
      letterSpacing: 1.1,
      textTransform: 'uppercase',
      color: colors.textMuted,
      marginBottom: 10,
      marginTop: 6,
    },
    card: {
      backgroundColor: colors.card,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 14,
      marginBottom: 10,
    },
    badge: {
      alignSelf: 'flex-start',
      backgroundColor: colors.primarySoft,
      borderRadius: 6,
      paddingHorizontal: 7,
      paddingVertical: 2,
      marginBottom: 6,
    },
    badgeText: {
      fontSize: 10,
      fontWeight: '800',
      letterSpacing: 0.7,
      color: colors.primary,
    },
    cardTitle: {
      fontSize: 15,
      fontWeight: '800',
      color: colors.text,
      marginBottom: 5,
    },
    cardBody: {
      fontSize: 13,
      color: colors.textSecondary,
      lineHeight: 18,
    },
    exampleBox: {
      marginTop: 10,
      backgroundColor: colors.surface,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 10,
    },
    exampleLabel: {
      fontSize: 9,
      fontWeight: '800',
      letterSpacing: 0.8,
      color: colors.textMuted,
      marginBottom: 3,
    },
    exampleText: {
      fontSize: 12,
      color: colors.text,
      lineHeight: 17,
    },
    recipeCard: {
      backgroundColor: colors.card,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      padding: 14,
      marginBottom: 10,
    },
    recipeTitle: {
      fontSize: 14,
      fontWeight: '800',
      color: colors.text,
      marginBottom: 8,
    },
    stepRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 8,
      marginBottom: 5,
    },
    stepDot: {
      width: 7,
      height: 7,
      borderRadius: 4,
      marginTop: 5,
    },
    triggerDot: {
      backgroundColor: colors.trigger,
    },
    constraintDot: {
      backgroundColor: colors.constraint,
    },
    actionDot: {
      backgroundColor: colors.action,
    },
    stepLabel: {
      fontWeight: '700',
      color: colors.text,
    },
    stepText: {
      flex: 1,
      fontSize: 12,
      color: colors.textSecondary,
      lineHeight: 17,
    },
  }) as const;
