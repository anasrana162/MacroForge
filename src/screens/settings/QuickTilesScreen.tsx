import React, { useState } from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { AppHeader } from '../../components/AppHeader';
import { ColorTheme } from '../../constants/color';
import { LayoutMetrics, useStyles } from '../../hooks/useStyles';
import { MacroPickerModal } from '../macros/components/MacroPickerModal';
import { useMacroStore } from '../../store/macroStore';
import { useNavigationStore } from '../../store/navigationStore';

export const QuickTilesScreen: React.FC = () => {
  const { styles } = useStyles(themeStyles);
  const quickTiles = useMacroStore((s) => s.quickTiles);
  const macros = useMacroStore((s) => s.macros);
  const setQuickTile = useMacroStore((s) => s.setQuickTile);
  const goBack = useNavigationStore((s) => s.goBack);

  const [activeSlot, setActiveSlot] = useState<1 | 2 | null>(null);

  const tile1Macro = macros.find((m) => m.id === quickTiles.tile1);
  const tile2Macro = macros.find((m) => m.id === quickTiles.tile2);

  return (
    <View style={styles.root}>
      <AppHeader
        title="Quick Settings Tiles"
        subtitle="Run macros directly from Android's pull-down shade"
        onBack={goBack}
      />

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.infoBox}>
          <Text style={styles.infoText}>
            Swipe down Android Quick Settings, tap the Edit (pencil) button, and drag
            "Macro Tile 1", "Macro Tile 2", or "Banking Mode" into your active tiles.
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.slotLabel}>MACRO TILE 1</Text>
          <Text style={styles.macroName}>
            {tile1Macro ? tile1Macro.name : 'Not assigned'}
          </Text>
          <View style={styles.btnRow}>
            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={() => setActiveSlot(1)}>
              <Text style={styles.primaryText}>Assign Macro</Text>
            </TouchableOpacity>
            {tile1Macro ? (
              <TouchableOpacity
                style={styles.clearBtn}
                onPress={() => setQuickTile(1, '')}>
                <Text style={styles.clearText}>Clear</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.slotLabel}>MACRO TILE 2</Text>
          <Text style={styles.macroName}>
            {tile2Macro ? tile2Macro.name : 'Not assigned'}
          </Text>
          <View style={styles.btnRow}>
            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={() => setActiveSlot(2)}>
              <Text style={styles.primaryText}>Assign Macro</Text>
            </TouchableOpacity>
            {tile2Macro ? (
              <TouchableOpacity
                style={styles.clearBtn}
                onPress={() => setQuickTile(2, '')}>
                <Text style={styles.clearText}>Clear</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>
      </ScrollView>

      <MacroPickerModal
        visible={activeSlot !== null}
        onlyActionBlocks={false}
        selectedId={activeSlot === 1 ? quickTiles.tile1 : quickTiles.tile2}
        onCancel={() => setActiveSlot(null)}
        onSelect={(m) => {
          if (activeSlot) setQuickTile(activeSlot, m.id);
          setActiveSlot(null);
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
    content: {
      padding: 16,
      gap: 12,
    },
    infoBox: {
      backgroundColor: colors.surface,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 14,
    },
    infoText: {
      fontSize: 12,
      color: colors.textSecondary,
      lineHeight: 18,
    },
    card: {
      backgroundColor: colors.card,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 16,
      gap: 8,
    },
    slotLabel: {
      fontSize: 11,
      fontWeight: '800',
      letterSpacing: 0.8,
      color: colors.primary,
    },
    macroName: {
      fontSize: 17,
      fontWeight: '700',
      color: colors.text,
      marginBottom: 6,
    },
    btnRow: {
      flexDirection: 'row',
      gap: 10,
    },
    primaryBtn: {
      flex: 1,
      backgroundColor: colors.primary,
      borderRadius: 10,
      paddingVertical: 10,
      alignItems: 'center',
    },
    primaryText: {
      color: colors.textInverse,
      fontWeight: '700',
      fontSize: 13,
    },
    clearBtn: {
      paddingHorizontal: 16,
      paddingVertical: 10,
      borderRadius: 10,
      backgroundColor: colors.input,
    },
    clearText: {
      color: colors.textSecondary,
      fontWeight: '600',
      fontSize: 13,
    },
  }) as const;
