import React from 'react';
import { Text, View } from 'react-native';
import { ColorTheme } from '../../../constants/color';
import { LayoutMetrics, useStyles } from '../../../hooks/useStyles';
import { LogEntry } from '../../../types/macro';

interface LogRowProps {
  entry: LogEntry;
}

export const LogRow: React.FC<LogRowProps> = ({ entry }) => {
  const { styles, colors } = useStyles(themeStyles);

  const badgeColor =
    entry.level === 'ERROR'
      ? colors.error
      : entry.level === 'WARN'
      ? colors.warning
      : entry.category === 'TRIGGER'
      ? colors.trigger
      : entry.category === 'ACTION'
      ? colors.action
      : entry.category === 'CONSTRAINT'
      ? colors.constraint
      : colors.textMuted;

  const time = new Date(entry.timestamp).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  return (
    <View style={styles.row}>
      <View style={styles.top}>
        <Text style={[styles.badge, { color: badgeColor }]}>{entry.category}</Text>
        {entry.macroName ? (
          <Text style={styles.macroName} numberOfLines={1}>
            {entry.macroName}
          </Text>
        ) : null}
        <Text style={styles.time}>{time}</Text>
      </View>
      <Text style={styles.message}>{entry.message}</Text>
    </View>
  );
};

const themeStyles = (colors: ColorTheme, _layout: LayoutMetrics) =>
  ({
    row: {
      backgroundColor: colors.card,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 12,
      marginBottom: 8,
    },
    top: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginBottom: 4,
    },
    badge: {
      fontSize: 10,
      fontWeight: '800',
      letterSpacing: 0.5,
    },
    macroName: {
      flex: 1,
      fontSize: 12,
      fontWeight: '700',
      color: colors.text,
    },
    time: {
      fontSize: 11,
      color: colors.textMuted,
    },
    message: {
      fontSize: 13,
      color: colors.textSecondary,
      lineHeight: 18,
    },
  }) as const;
