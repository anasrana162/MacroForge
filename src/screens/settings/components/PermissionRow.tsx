import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { ColorTheme } from '../../../constants/color';
import { PermissionItemMeta } from '../../../hooks/settings/usePermissions';
import { LayoutMetrics, useStyles } from '../../../hooks/useStyles';

interface PermissionRowProps {
  item: PermissionItemMeta;
  granted: boolean;
  onPress: () => void;
}

export const PermissionRow: React.FC<PermissionRowProps> = ({
  item,
  granted,
  onPress,
}) => {
  const { styles, colors } = useStyles(themeStyles);

  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <View style={styles.info}>
          <Text style={styles.title}>{item.title}</Text>
          <Text style={styles.desc}>{item.description}</Text>
        </View>
        {item.adbCommand ? (
          <View
            style={[
              styles.badge,
              { backgroundColor: granted ? colors.successSoft : colors.input },
            ]}>
            <Text style={[styles.badgeText, { color: granted ? colors.success : colors.textMuted }]}>
              {granted ? 'Granted' : 'ADB'}
            </Text>
          </View>
        ) : (
          <TouchableOpacity
            style={[
              styles.actionBtn,
              { backgroundColor: granted ? colors.successSoft : colors.primary },
            ]}
            onPress={onPress}>
            <Text
              style={[
                styles.actionText,
                { color: granted ? colors.success : colors.textInverse },
              ]}>
              {granted ? 'Granted' : 'Grant'}
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {item.adbCommand ? (
        <View style={styles.adbBox}>
          <Text style={styles.adbText} selectable>
            {item.adbCommand}
          </Text>
        </View>
      ) : null}
    </View>
  );
};

const themeStyles = (colors: ColorTheme, _layout: LayoutMetrics) =>
  ({
    card: {
      backgroundColor: colors.card,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 14,
      marginBottom: 10,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
    },
    info: {
      flex: 1,
    },
    title: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.text,
    },
    desc: {
      fontSize: 12,
      color: colors.textSecondary,
      marginTop: 4,
      lineHeight: 17,
    },
    actionBtn: {
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 10,
    },
    actionText: {
      fontSize: 12,
      fontWeight: '700',
    },
    badge: {
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 10,
    },
    badgeText: {
      fontSize: 12,
      fontWeight: '700',
    },
    adbBox: {
      marginTop: 10,
      backgroundColor: colors.input,
      borderRadius: 8,
      padding: 10,
    },
    adbText: {
      fontSize: 11,
      color: colors.textSecondary,
      fontFamily: 'monospace',
    },
  }) as const;
