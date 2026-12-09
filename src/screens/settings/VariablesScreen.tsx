import React from 'react';
import {
  ScrollView,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { PlusIcon, TrashIcon } from '../../assets/icons';
import { AppHeader } from '../../components/AppHeader';
import { PatternBackdrop } from '../../components/PatternBackdrop';
import { ColorTheme } from '../../constants/color';
import { VariablePreset } from '../../constants/variablePresets';
import { useVariables } from '../../hooks/settings/useVariables';
import { LayoutMetrics, useStyles } from '../../hooks/useStyles';
import { VariableType } from '../../types/macro';

const VAR_TYPES: VariableType[] = ['STRING', 'INTEGER', 'DECIMAL', 'BOOLEAN'];

export const VariablesScreen: React.FC = () => {
  const { styles, colors } = useStyles(themeStyles);
  const {
    variables,
    presets,
    existingNames,
    activeTab,
    setActiveTab,
    name,
    setName,
    type,
    setType,
    value,
    setValue,
    handleAdd,
    handleQuickAddPreset,
    handleToggleBoolean,
    handleStepNumber,
    handleLoadIntoForm,
    deleteVariable,
    goBack,
  } = useVariables();

  const groupedPresets = React.useMemo(() => {
    const map = new Map<string, VariablePreset[]>();
    presets.forEach((p) => {
      const list = map.get(p.category) ?? [];
      list.push(p);
      map.set(p.category, list);
    });
    return Array.from(map.entries());
  }, [presets]);

  return (
    <View style={styles.root}>
      <PatternBackdrop variant="grid" />
      <AppHeader
        title="Global Variables"
        subtitle="Shared values you can read with [v=name] or update via actions"
        onBack={goBack}
      />

      <View style={styles.tabRow}>
        <TouchableOpacity
          style={[styles.tabBtn, activeTab === 'my' && styles.tabBtnActive]}
          onPress={() => setActiveTab('my')}>
          <Text style={[styles.tabText, activeTab === 'my' && styles.tabTextActive]}>
            My Variables ({variables.length})
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tabBtn, activeTab === 'presets' && styles.tabBtnActive]}
          onPress={() => setActiveTab('presets')}>
          <Text style={[styles.tabText, activeTab === 'presets' && styles.tabTextActive]}>
            Common Presets ({presets.length})
          </Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        <View style={styles.tipCard}>
          <Text style={styles.tipTitle}>How Variables Work</Text>
          <Text style={styles.tipBody}>
            Variables store flags, counters, or text across macros. Read any global variable using{' '}
            <Text style={styles.codeSpan}>[v=name]</Text> inside notifications, conditions, or If
            blocks, and change it with the <Text style={styles.codeSpan}>Set Variable</Text> action.
          </Text>
        </View>

        {activeTab === 'my' ? (
          <>
            <View style={styles.formCard}>
              <Text style={styles.formHeading}>Create or Update Variable</Text>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="Variable name (e.g., isAtOffice)"
                placeholderTextColor={colors.textMuted}
                style={styles.input}
              />
              <View style={styles.typeRow}>
                {VAR_TYPES.map((t) => {
                  const active = type === t;
                  return (
                    <TouchableOpacity
                      key={t}
                      style={[styles.typeChip, active && styles.typeChipActive]}
                      onPress={() => {
                        setType(t);
                        if (t === 'BOOLEAN' && value !== 'true' && value !== 'false') {
                          setValue('false');
                        }
                      }}>
                      <Text style={[styles.typeText, active && styles.typeTextActive]}>{t}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {type === 'BOOLEAN' ? (
                <View style={styles.boolRow}>
                  <Text style={styles.boolLabel}>
                    Value: {value.toLowerCase() === 'true' ? 'true (ON)' : 'false (OFF)'}
                  </Text>
                  <Switch
                    value={value.toLowerCase() === 'true'}
                    onValueChange={(v) => setValue(v ? 'true' : 'false')}
                    trackColor={{ false: colors.border, true: colors.primary }}
                    thumbColor={colors.textInverse}
                  />
                </View>
              ) : (
                <TextInput
                  value={value}
                  onChangeText={setValue}
                  placeholder={type === 'INTEGER' || type === 'DECIMAL' ? '0' : 'Initial value'}
                  placeholderTextColor={colors.textMuted}
                  keyboardType={type === 'INTEGER' || type === 'DECIMAL' ? 'numeric' : 'default'}
                  style={styles.input}
                />
              )}

              <TouchableOpacity style={styles.addBtn} onPress={handleAdd}>
                <Text style={styles.addBtnText}>Save Variable</Text>
              </TouchableOpacity>
            </View>

            {variables.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>No variables yet</Text>
                <Text style={styles.emptySub}>
                  Create one above or pick from ready-made examples in Common Presets.
                </Text>
                <TouchableOpacity
                  style={styles.browseBtn}
                  onPress={() => setActiveTab('presets')}>
                  <Text style={styles.browseBtnText}>Browse Common Presets</Text>
                </TouchableOpacity>
              </View>
            ) : (
              variables.map((item) => {
                const isBool = item.type === 'BOOLEAN';
                const isNum = item.type === 'INTEGER' || item.type === 'DECIMAL';
                return (
                  <TouchableOpacity
                    key={item.name}
                    style={styles.row}
                    activeOpacity={0.8}
                    onPress={() => handleLoadIntoForm(item)}>
                    <View style={styles.rowInfo}>
                      <View style={styles.rowHeader}>
                        <Text style={styles.varName}>{item.name}</Text>
                        <View style={styles.typeBadge}>
                          <Text style={styles.typeBadgeText}>{item.type}</Text>
                        </View>
                      </View>
                      <Text style={styles.varVal}>
                        Value: {item.value || '(empty)'} • Token: [v={item.name}]
                      </Text>
                    </View>

                    <View style={styles.rowActions}>
                      {isBool ? (
                        <Switch
                          value={item.value.toLowerCase() === 'true'}
                          onValueChange={() => handleToggleBoolean(item)}
                          trackColor={{ false: colors.border, true: colors.primary }}
                          thumbColor={colors.textInverse}
                        />
                      ) : isNum ? (
                        <View style={styles.stepper}>
                          <TouchableOpacity
                            style={styles.stepBtn}
                            onPress={() => handleStepNumber(item, -1)}>
                            <Text style={styles.stepBtnText}>−</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={styles.stepBtn}
                            onPress={() => handleStepNumber(item, 1)}>
                            <Text style={styles.stepBtnText}>+</Text>
                          </TouchableOpacity>
                        </View>
                      ) : null}
                      <TouchableOpacity
                        onPress={() => deleteVariable(item.name)}
                        hitSlop={8}
                        style={styles.deleteBtn}>
                        <TrashIcon color={colors.error} size={18} />
                      </TouchableOpacity>
                    </View>
                  </TouchableOpacity>
                );
              })
            )}
          </>
        ) : (
          groupedPresets.map(([category, items]) => (
            <View key={category} style={styles.presetGroup}>
              <Text style={styles.groupTitle}>{category}</Text>
              {items.map((preset) => {
                const added = existingNames.has(preset.name.toLowerCase());
                return (
                  <View key={preset.name} style={styles.presetCard}>
                    <View style={styles.presetTop}>
                      <View style={styles.presetMeta}>
                        <Text style={styles.presetLabel}>{preset.label}</Text>
                        <View style={styles.presetBadges}>
                          <Text style={styles.presetCode}>[v={preset.name}]</Text>
                          <View style={styles.typeBadge}>
                            <Text style={styles.typeBadgeText}>{preset.type}</Text>
                          </View>
                        </View>
                      </View>
                      <TouchableOpacity
                        style={[styles.presetAddBtn, added && styles.presetAddedBtn]}
                        disabled={added}
                        onPress={() => handleQuickAddPreset(preset)}>
                        {!added ? <PlusIcon color={colors.textInverse} size={14} /> : null}
                        <Text style={[styles.presetAddText, added && styles.presetAddedText]}>
                          {added ? 'Added' : 'Add'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                    <Text style={styles.presetDesc}>{preset.description}</Text>
                    <Text style={styles.presetExample}>Example: {preset.exampleUsage}</Text>
                  </View>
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
      backgroundColor: colors.background,
    },
    tabRow: {
      flexDirection: 'row',
      paddingHorizontal: 16,
      paddingTop: 12,
      gap: 8,
    },
    tabBtn: {
      flex: 1,
      paddingVertical: 9,
      borderRadius: 10,
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
    },
    tabBtnActive: {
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
    scrollContent: {
      padding: 16,
      paddingBottom: 32,
    },
    tipCard: {
      backgroundColor: colors.surface,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 12,
      marginBottom: 14,
    },
    tipTitle: {
      fontSize: 12,
      fontWeight: '800',
      color: colors.primary,
      textTransform: 'uppercase',
      letterSpacing: 0.7,
      marginBottom: 4,
    },
    tipBody: {
      fontSize: 12,
      color: colors.textSecondary,
      lineHeight: 17,
    },
    codeSpan: {
      fontWeight: '700',
      color: colors.text,
    },
    formCard: {
      backgroundColor: colors.card,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 14,
      gap: 10,
      marginBottom: 16,
    },
    formHeading: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.text,
    },
    input: {
      backgroundColor: colors.input,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 10,
      color: colors.text,
      fontSize: 14,
    },
    typeRow: {
      flexDirection: 'row',
      gap: 6,
      flexWrap: 'wrap',
    },
    typeChip: {
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 8,
      backgroundColor: colors.input,
      borderWidth: 1,
      borderColor: colors.border,
    },
    typeChipActive: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    typeText: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.textSecondary,
    },
    typeTextActive: {
      color: colors.textInverse,
    },
    boolRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: colors.input,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: 12,
      paddingVertical: 8,
    },
    boolLabel: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.text,
    },
    addBtn: {
      backgroundColor: colors.primary,
      borderRadius: 10,
      paddingVertical: 11,
      alignItems: 'center',
    },
    addBtnText: {
      color: colors.textInverse,
      fontWeight: '700',
      fontSize: 14,
    },
    emptyCard: {
      backgroundColor: colors.card,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 20,
      alignItems: 'center',
    },
    emptyTitle: {
      fontSize: 15,
      fontWeight: '700',
      color: colors.text,
      marginBottom: 4,
    },
    emptySub: {
      fontSize: 12,
      color: colors.textMuted,
      textAlign: 'center',
      marginBottom: 12,
      lineHeight: 17,
    },
    browseBtn: {
      backgroundColor: colors.primarySoft,
      borderWidth: 1,
      borderColor: colors.primary,
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 10,
    },
    browseBtnText: {
      color: colors.primary,
      fontSize: 12,
      fontWeight: '800',
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: colors.card,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 13,
      marginBottom: 8,
    },
    rowInfo: {
      flex: 1,
      marginRight: 10,
    },
    rowHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      flexWrap: 'wrap',
    },
    varName: {
      fontSize: 15,
      fontWeight: '700',
      color: colors.text,
    },
    typeBadge: {
      backgroundColor: colors.primarySoft,
      borderRadius: 6,
      paddingHorizontal: 6,
      paddingVertical: 2,
    },
    typeBadgeText: {
      fontSize: 10,
      fontWeight: '800',
      color: colors.primary,
    },
    varVal: {
      fontSize: 12,
      color: colors.textSecondary,
      marginTop: 4,
    },
    rowActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    stepper: {
      flexDirection: 'row',
      gap: 4,
    },
    stepBtn: {
      width: 28,
      height: 28,
      borderRadius: 8,
      backgroundColor: colors.cardElevated,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    stepBtnText: {
      color: colors.text,
      fontSize: 16,
      fontWeight: '700',
    },
    deleteBtn: {
      padding: 4,
    },
    presetGroup: {
      marginBottom: 14,
    },
    groupTitle: {
      fontSize: 11,
      fontWeight: '800',
      letterSpacing: 1,
      textTransform: 'uppercase',
      color: colors.textMuted,
      marginBottom: 8,
    },
    presetCard: {
      backgroundColor: colors.card,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 13,
      marginBottom: 8,
    },
    presetTop: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      marginBottom: 6,
    },
    presetMeta: {
      flex: 1,
      marginRight: 10,
    },
    presetLabel: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.text,
    },
    presetBadges: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginTop: 3,
    },
    presetCode: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.textSecondary,
    },
    presetAddBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: colors.primary,
      paddingHorizontal: 11,
      paddingVertical: 6,
      borderRadius: 8,
    },
    presetAddedBtn: {
      backgroundColor: colors.successSoft,
      borderWidth: 1,
      borderColor: colors.success,
    },
    presetAddText: {
      color: colors.textInverse,
      fontSize: 12,
      fontWeight: '700',
    },
    presetAddedText: {
      color: colors.success,
    },
    presetDesc: {
      fontSize: 12,
      color: colors.textSecondary,
      lineHeight: 17,
    },
    presetExample: {
      fontSize: 11,
      color: colors.textMuted,
      marginTop: 5,
      lineHeight: 16,
    },
  }) as const;
