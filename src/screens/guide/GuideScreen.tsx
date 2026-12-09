import React, { useState } from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { AppHeader } from '../../components/AppHeader';
import { PatternBackdrop } from '../../components/PatternBackdrop';
import { ColorTheme } from '../../constants/color';
import {
  ACTION_DESCRIPTORS,
  CONSTRAINT_DESCRIPTORS,
  TRIGGER_DESCRIPTORS,
} from '../../constants/registry';
import { LayoutMetrics, useStyles } from '../../hooks/useStyles';
import { useNavigationStore } from '../../store/navigationStore';
import { GuideComponentList } from './components/GuideComponentList';
import { GuideMagicTextTab } from './components/GuideMagicTextTab';
import { GuideOverviewTab } from './components/GuideOverviewTab';

type GuideTab = 'basics' | 'triggers' | 'actions' | 'constraints' | 'magic';

const TABS: { id: GuideTab; label: string }[] = [
  { id: 'basics', label: 'Basics' },
  { id: 'triggers', label: `Triggers (${TRIGGER_DESCRIPTORS.length})` },
  { id: 'actions', label: `Actions (${ACTION_DESCRIPTORS.length})` },
  { id: 'constraints', label: `Constraints (${CONSTRAINT_DESCRIPTORS.length})` },
  { id: 'magic', label: 'Magic Text' },
];

export const GuideScreen: React.FC = () => {
  const { styles } = useStyles(themeStyles);
  const goBack = useNavigationStore((s) => s.goBack);
  const [activeTab, setActiveTab] = useState<GuideTab>('basics');

  return (
    <View style={styles.root}>
      <PatternBackdrop variant="grid" />
      <AppHeader
        title="MacroForge Guide"
        subtitle="Learn triggers, actions, constraints & variables"
        onBack={goBack}
      />

      <View style={styles.tabsWrap}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabsRow}>
          {TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <TouchableOpacity
                key={tab.id}
                style={[styles.tabChip, active && styles.tabChipActive]}
                onPress={() => setActiveTab(tab.id)}>
                <Text style={[styles.tabText, active && styles.tabTextActive]}>{tab.label}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      <View style={styles.body}>
        {activeTab === 'basics' ? <GuideOverviewTab /> : null}
        {activeTab === 'triggers' ? <GuideComponentList kind="trigger" /> : null}
        {activeTab === 'actions' ? <GuideComponentList kind="action" /> : null}
        {activeTab === 'constraints' ? <GuideComponentList kind="constraint" /> : null}
        {activeTab === 'magic' ? <GuideMagicTextTab /> : null}
      </View>
    </View>
  );
};

const themeStyles = (colors: ColorTheme, _layout: LayoutMetrics) =>
  ({
    root: {
      flex: 1,
      backgroundColor: colors.background,
    },
    tabsWrap: {
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      backgroundColor: colors.surface,
    },
    tabsRow: {
      paddingHorizontal: 16,
      paddingVertical: 10,
      gap: 8,
    },
    tabChip: {
      paddingHorizontal: 13,
      paddingVertical: 7,
      borderRadius: 18,
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
    },
    tabChipActive: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    tabText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.textSecondary,
    },
    tabTextActive: {
      color: colors.textInverse,
    },
    body: {
      flex: 1,
    },
  }) as const;
