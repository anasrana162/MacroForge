import React, { useEffect, useRef, useState } from 'react';
import { Animated, Text, TouchableOpacity, View } from 'react-native';
import {
  BoltIcon,
  ListIcon,
  PlusIcon,
  SlidersIcon,
  TerminalIcon,
} from '../assets/icons';
import { ColorTheme } from '../constants/color';
import { LayoutMetrics, useStyles } from '../hooks/useStyles';
import { RootTab, useNavigationStore } from '../store/navigationStore';

type SlotEntry =
  | { kind: 'tab'; key: RootTab; label: string; slotIndex: number }
  | { kind: 'fab'; slotIndex: number };

const SLOTS: SlotEntry[] = [
  { kind: 'tab', key: 'Home', label: 'Home', slotIndex: 0 },
  { kind: 'tab', key: 'Macros', label: 'Macros', slotIndex: 1 },
  { kind: 'fab', slotIndex: 2 },
  { kind: 'tab', key: 'Logs', label: 'Logs', slotIndex: 3 },
  { kind: 'tab', key: 'Settings', label: 'Settings', slotIndex: 4 },
];

const TAB_TO_SLOT: Record<RootTab, number> = {
  Home: 0,
  Macros: 1,
  Logs: 3,
  Settings: 4,
};

export const BottomTabBar: React.FC = () => {
  const { styles, colors } = useStyles(themeStyles);
  const activeTab = useNavigationStore((s) => s.activeTab);
  const setActiveTab = useNavigationStore((s) => s.setActiveTab);
  const navigate = useNavigationStore((s) => s.navigate);

  const [dockWidth, setDockWidth] = useState(0);
  const horizontalPad = 6;
  const innerWidth = Math.max(0, dockWidth - horizontalPad * 2);
  const slotWidth = innerWidth > 0 ? innerWidth / SLOTS.length : 0;

  const slideX = useRef(new Animated.Value(0)).current;
  const fabScale = useRef(new Animated.Value(1)).current;
  const tabScales = useRef<Record<RootTab, Animated.Value>>({
    Home: new Animated.Value(1),
    Macros: new Animated.Value(1),
    Logs: new Animated.Value(1),
    Settings: new Animated.Value(1),
  }).current;

  useEffect(() => {
    if (slotWidth <= 0) return;
    const targetX = horizontalPad + TAB_TO_SLOT[activeTab] * slotWidth;
    Animated.spring(slideX, {
      toValue: targetX,
      useNativeDriver: true,
      damping: 20,
      stiffness: 240,
      mass: 0.7,
    }).start();

    const scale = tabScales[activeTab];
    scale.setValue(0.9);
    Animated.spring(scale, {
      toValue: 1,
      useNativeDriver: true,
      damping: 14,
      stiffness: 280,
    }).start();
  }, [activeTab, slotWidth, slideX, tabScales]);

  const handleFabPress = () => {
    Animated.sequence([
      Animated.timing(fabScale, {
        toValue: 0.88,
        duration: 70,
        useNativeDriver: true,
      }),
      Animated.spring(fabScale, {
        toValue: 1,
        useNativeDriver: true,
        damping: 14,
        stiffness: 260,
      }),
    ]).start();
    navigate({ name: 'MacroEditor' });
  };

  const renderIcon = (key: RootTab, active: boolean) => {
    const color = active ? colors.primary : colors.textMuted;
    switch (key) {
      case 'Home':
        return <BoltIcon color={color} size={18} />;
      case 'Macros':
        return <ListIcon color={color} size={18} />;
      case 'Logs':
        return <TerminalIcon color={color} size={18} />;
      case 'Settings':
        return <SlidersIcon color={color} size={18} />;
    }
  };

  return (
    <View style={styles.outerWrap}>
      <View
        style={styles.dock}
        onLayout={(e) => setDockWidth(e.nativeEvent.layout.width)}>
        {slotWidth > 0 ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.activePill,
              {
                width: slotWidth - 4,
                transform: [{ translateX: Animated.add(slideX, 2) }],
              },
            ]}
          />
        ) : null}

        {SLOTS.map((slot) => {
          if (slot.kind === 'fab') {
            return (
              <View key="center_fab" style={styles.fabSlot}>
                <Animated.View style={{ transform: [{ scale: fabScale }] }}>
                  <TouchableOpacity
                    style={styles.fabBtn}
                    onPress={handleFabPress}
                    activeOpacity={0.82}>
                    <PlusIcon color={colors.textInverse} size={22} />
                  </TouchableOpacity>
                </Animated.View>
              </View>
            );
          }

          const active = activeTab === slot.key;
          return (
            <TouchableOpacity
              key={slot.key}
              style={styles.tab}
              onPress={() => setActiveTab(slot.key)}
              activeOpacity={0.75}>
              <Animated.View
                style={[
                  styles.tabInner,
                  { transform: [{ scale: tabScales[slot.key] }] },
                ]}>
                {renderIcon(slot.key, active)}
                <Text
                  style={[styles.label, active && styles.activeLabel]}
                  numberOfLines={1}>
                  {slot.label}
                </Text>
              </Animated.View>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
};

const themeStyles = (colors: ColorTheme, _layout: LayoutMetrics) =>
  ({
    outerWrap: {
      backgroundColor: colors.background,
      paddingHorizontal: 14,
      paddingTop: 6,
      paddingBottom: 8,
    },
    dock: {
      flexDirection: 'row',
      alignItems: 'center',
      height: 60,
      paddingHorizontal: 6,
      backgroundColor: colors.card,
      borderRadius: 30,
      borderWidth: 1,
      borderColor: colors.border,
      elevation: 8,
    },
    activePill: {
      position: 'absolute',
      top: 6,
      bottom: 6,
      left: 0,
      borderRadius: 24,
      backgroundColor: colors.cardElevated,
    },
    tab: {
      flex: 1,
      height: '100%',
      alignItems: 'center',
      justifyContent: 'center',
    },
    tabInner: {
      alignItems: 'center',
      justifyContent: 'center',
      gap: 3,
    },
    label: {
      fontSize: 10,
      fontWeight: '600',
      letterSpacing: 0.2,
      color: colors.textMuted,
    },
    activeLabel: {
      color: colors.text,
      fontWeight: '700',
    },
    fabSlot: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    fabBtn: {
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
  }) as const;
