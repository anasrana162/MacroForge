import React from 'react';
import { ScrollView, View } from 'react-native';
import { AppHeader } from '../../components/AppHeader';
import { ColorTheme } from '../../constants/color';
import { PERMISSION_ITEMS, usePermissions } from '../../hooks/settings/usePermissions';
import { LayoutMetrics, useStyles } from '../../hooks/useStyles';
import { PermissionRow } from './components/PermissionRow';

export const PermissionsScreen: React.FC = () => {
  const { styles } = useStyles(themeStyles);
  const { permissions, openSettings, goBack } = usePermissions();

  return (
    <View style={styles.root}>
      <AppHeader
        title="Permissions"
        subtitle="Enable only what your macros need"
        onBack={goBack}
      />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {PERMISSION_ITEMS.map((item) => (
          <PermissionRow
            key={item.key}
            item={item}
            granted={permissions[item.key]}
            onPress={() => openSettings(item.key)}
          />
        ))}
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
    content: {
      padding: 16,
      paddingBottom: 28,
    },
  }) as const;
