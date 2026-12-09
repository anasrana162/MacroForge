import React, { useState } from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import { PlusIcon, TrashIcon } from '../../../assets/icons';
import { ColorTheme } from '../../../constants/color';
import { LayoutMetrics, useStyles } from '../../../hooks/useStyles';

interface LocalVariablesCardProps {
  localVariables: Record<string, string>;
  onAdd: (key: string, value: string) => void;
  onRemove: (key: string) => void;
}

export const LocalVariablesCard: React.FC<LocalVariablesCardProps> = ({
  localVariables,
  onAdd,
  onRemove,
}) => {
  const { styles, colors } = useStyles(themeStyles);
  const [name, setName] = useState('');
  const [value, setValue] = useState('');

  const entries = Object.entries(localVariables);

  const handleAdd = () => {
    const clean = name.trim();
    if (!clean) return;
    onAdd(clean, value);
    setName('');
    setValue('');
  };

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.title}>LOCAL VARIABLES ([lv=name])</Text>
      </View>

      <View style={styles.inputRow}>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Name"
          placeholderTextColor={colors.textMuted}
          style={styles.nameInput}
        />
        <TextInput
          value={value}
          onChangeText={setValue}
          placeholder="Default value"
          placeholderTextColor={colors.textMuted}
          style={styles.valInput}
        />
        <TouchableOpacity style={styles.addBtn} onPress={handleAdd}>
          <PlusIcon color={colors.textInverse} size={16} />
        </TouchableOpacity>
      </View>

      {entries.map(([k, v]) => (
        <View key={k} style={styles.varRow}>
          <Text style={styles.varKey}>{k}</Text>
          <Text style={styles.varVal} numberOfLines={1}>
            = {v || '(empty)'}
          </Text>
          <TouchableOpacity onPress={() => onRemove(k)} hitSlop={8}>
            <TrashIcon color={colors.textMuted} size={16} />
          </TouchableOpacity>
        </View>
      ))}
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
      padding: 12,
      marginBottom: 14,
    },
    header: {
      marginBottom: 8,
    },
    title: {
      fontSize: 12,
      fontWeight: '800',
      letterSpacing: 0.6,
      color: colors.textMuted,
    },
    inputRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    nameInput: {
      flex: 1,
      backgroundColor: colors.input,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 9,
      paddingHorizontal: 10,
      paddingVertical: 8,
      color: colors.text,
      fontSize: 13,
    },
    valInput: {
      flex: 1.2,
      backgroundColor: colors.input,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 9,
      paddingHorizontal: 10,
      paddingVertical: 8,
      color: colors.text,
      fontSize: 13,
    },
    addBtn: {
      width: 34,
      height: 34,
      borderRadius: 9,
      backgroundColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    varRow: {
      flexDirection: 'row',
      alignItems: 'center',
      marginTop: 8,
      paddingTop: 8,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      gap: 8,
    },
    varKey: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.text,
    },
    varVal: {
      flex: 1,
      fontSize: 12,
      color: colors.textSecondary,
    },
  }) as const;
