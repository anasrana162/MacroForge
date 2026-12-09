import React from 'react';
import {
  FlatList,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { CheckIcon } from '../../assets/icons';
import { AppHeader } from '../../components/AppHeader';
import { ColorTheme } from '../../constants/color';
import { useBankingMode } from '../../hooks/settings/useBankingMode';
import { LayoutMetrics, useStyles } from '../../hooks/useStyles';

export const BankingModeScreen: React.FC = () => {
  const { styles, colors } = useStyles(themeStyles);
  const {
    bankingModeActive,
    accessibilityEnabled,
    hasAutoRestore,
    protectedBankingApps,
    filteredApps,
    searchQuery,
    setSearchQuery,
    loadingApps,
    toggleBankingMode,
    toggleAppProtected,
    goBack,
  } = useBankingMode();

  return (
    <View style={styles.root}>
      <AppHeader
        title="Banking Mode"
        subtitle="Auto-pause Accessibility for banking apps"
        onBack={goBack}
      />

      <View style={styles.topSection}>
        <View style={styles.statusCard}>
          <View style={styles.statusRow}>
            <View style={styles.statusInfo}>
              <Text style={styles.statusTitle}>Banking Mode</Text>
              <Text style={styles.statusDesc}>
                Accessibility is currently {accessibilityEnabled ? 'ON' : 'OFF'}.{' '}
                {hasAutoRestore
                  ? 'Auto-restore enabled via ADB Secure Settings.'
                  : 'Re-enable shortcut notification will appear when paused.'}
              </Text>
            </View>
            <Switch
              value={bankingModeActive}
              onValueChange={toggleBankingMode}
              trackColor={{ false: colors.border, true: colors.warning }}
              thumbColor={colors.textInverse}
            />
          </View>
        </View>

        <Text style={styles.listHeading}>
          Protected Banking Apps ({protectedBankingApps.length} selected)
        </Text>
        <TextInput
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Search installed apps..."
          placeholderTextColor={colors.textMuted}
          style={styles.searchInput}
        />
      </View>

      <FlatList
        data={filteredApps}
        keyExtractor={(item) => item.packageName}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => {
          const selected = protectedBankingApps.includes(item.packageName);
          return (
            <TouchableOpacity
              style={[styles.appRow, selected && styles.appRowSelected]}
              onPress={() => toggleAppProtected(item.packageName)}>
              <View style={styles.appInfo}>
                <Text style={styles.appLabel}>{item.label}</Text>
                <Text style={styles.appPkg}>{item.packageName}</Text>
              </View>
              {selected ? <CheckIcon color={colors.warning} size={20} /> : null}
            </TouchableOpacity>
          );
        }}
        ListEmptyComponent={
          <Text style={styles.empty}>
            {loadingApps ? 'Loading installed apps...' : 'No matching apps found.'}
          </Text>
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
    topSection: {
      paddingHorizontal: 16,
      paddingTop: 14,
    },
    statusCard: {
      backgroundColor: colors.card,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 14,
      marginBottom: 14,
    },
    statusRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
    },
    statusInfo: {
      flex: 1,
    },
    statusTitle: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.text,
    },
    statusDesc: {
      fontSize: 12,
      color: colors.textSecondary,
      marginTop: 4,
      lineHeight: 17,
    },
    listHeading: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.textMuted,
      marginBottom: 8,
      textTransform: 'uppercase',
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
      marginBottom: 8,
    },
    list: {
      paddingHorizontal: 16,
      paddingBottom: 28,
    },
    appRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: colors.card,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 12,
      marginBottom: 8,
    },
    appRowSelected: {
      borderColor: colors.warning,
      backgroundColor: colors.warningSoft,
    },
    appInfo: {
      flex: 1,
      marginRight: 10,
    },
    appLabel: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.text,
    },
    appPkg: {
      fontSize: 11,
      color: colors.textMuted,
      marginTop: 2,
    },
    empty: {
      textAlign: 'center',
      color: colors.textMuted,
      marginTop: 32,
    },
  }) as const;
