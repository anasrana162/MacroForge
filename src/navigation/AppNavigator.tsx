import React, { useEffect } from 'react';
import { AppState, BackHandler, StatusBar, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BottomTabBar } from '../components/BottomTabBar';
import { ToastBanner } from '../components/ToastBanner';
import { ColorTheme } from '../constants/color';
import { LayoutMetrics, useStyles } from '../hooks/useStyles';
import { FileManagerBridge } from '../native/FileManagerBridge';
import { MacroEngineBridge } from '../native/MacroEngineBridge';
import { WidgetStudioBridge } from '../native/WidgetStudioBridge';
import { HomeScreen } from '../screens/dashboard/HomeScreen';
import { FileManagerScreen } from '../screens/files/FileManagerScreen';
import { GuideScreen } from '../screens/guide/GuideScreen';
import { SystemLogScreen } from '../screens/logs/SystemLogScreen';
import { ActionBlocksScreen } from '../screens/macros/ActionBlocksScreen';
import { ComponentPickerScreen } from '../screens/macros/ComponentPickerScreen';
import { MacroEditorScreen } from '../screens/macros/MacroEditorScreen';
import { MacroListScreen } from '../screens/macros/MacroListScreen';
import { BackupScreen } from '../screens/settings/BackupScreen';
import { BankingModeScreen } from '../screens/settings/BankingModeScreen';
import { FloatingButtonsScreen } from '../screens/settings/FloatingButtonsScreen';
import { GeofencesScreen } from '../screens/settings/GeofencesScreen';
import { PermissionsScreen } from '../screens/settings/PermissionsScreen';
import { QuickTilesScreen } from '../screens/settings/QuickTilesScreen';
import { SettingsHomeScreen } from '../screens/settings/SettingsHomeScreen';
import { SettingsShortcutsScreen } from '../screens/settings/SettingsShortcutsScreen';
import { StopwatchesScreen } from '../screens/settings/StopwatchesScreen';
import { VariablesScreen } from '../screens/settings/VariablesScreen';
import { WidgetStudioScreen } from '../screens/widgets/WidgetStudioScreen';
import { useMacroStore } from '../store/macroStore';
import { RouteEntry, useNavigationStore } from '../store/navigationStore';

export const AppNavigator: React.FC = () => {
  const { styles, isDarkTheme } = useStyles(themeStyles);
  const activeTab = useNavigationStore((s) => s.activeTab);
  const stack = useNavigationStore((s) => s.stack);
  const navigate = useNavigationStore((s) => s.navigate);
  const goBack = useNavigationStore((s) => s.goBack);

  const refreshAll = useMacroStore((s) => s.refreshAll);
  const refreshPermissions = useMacroStore((s) => s.refreshPermissions);
  const prependLog = useMacroStore((s) => s.prependLog);

  useEffect(() => {
    refreshAll();
    const unsubLog = MacroEngineBridge.subscribeToLogs(prependLog);
    const unsubMacro = MacroEngineBridge.subscribeToMacroChanges(() => {
      refreshAll();
    });
    const unsubFolder = FileManagerBridge.subscribeToOpenFolder((folderPath) => {
      navigate({ name: 'FileManager', params: { initialPath: folderPath } });
    });
    const unsubWidget = WidgetStudioBridge.subscribeToEditWidget((designId) => {
      navigate({ name: 'WidgetStudio', params: { editDesignId: designId } });
    });
    FileManagerBridge.consumePendingOpenFolder().then((folderPath) => {
      if (folderPath) {
        navigate({ name: 'FileManager', params: { initialPath: folderPath } });
      }
    });
    WidgetStudioBridge.consumePendingEditWidgetId().then((designId) => {
      if (designId) {
        navigate({ name: 'WidgetStudio', params: { editDesignId: designId } });
      }
    });
    const appStateSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        refreshPermissions();
      }
    });
    const backSub = BackHandler.addEventListener('hardwareBackPress', () => goBack());

    return () => {
      unsubLog();
      unsubMacro();
      unsubFolder();
      unsubWidget();
      appStateSub.remove();
      backSub.remove();
    };
  }, [refreshAll, refreshPermissions, prependLog, navigate, goBack]);

  const topRoute = stack[stack.length - 1];

  const renderRoute = (route: RouteEntry) => {
    switch (route.name) {
      case 'MacroEditor':
        return (
          <MacroEditorScreen
            macroId={route.params?.macroId}
            isActionBlock={route.params?.isActionBlock}
          />
        );
      case 'ComponentPicker':
        return (
          <ComponentPickerScreen
            kind={route.params.kind}
            onSelectType={route.params.onSelectType}
          />
        );
      case 'ActionBlocks':
        return <ActionBlocksScreen />;
      case 'Stopwatches':
        return <StopwatchesScreen />;
      case 'FloatingButtons':
        return <FloatingButtonsScreen />;
      case 'QuickTiles':
        return <QuickTilesScreen />;
      case 'Geofences':
        return <GeofencesScreen />;
      case 'Backup':
        return <BackupScreen />;
      case 'BankingMode':
        return <BankingModeScreen />;
      case 'Variables':
        return <VariablesScreen />;
      case 'Permissions':
        return <PermissionsScreen />;
      case 'Guide':
        return <GuideScreen />;
      case 'SettingsShortcuts':
        return <SettingsShortcutsScreen />;
      case 'FileManager':
        return <FileManagerScreen initialPath={route.params?.initialPath} />;
      case 'WidgetStudio':
        return <WidgetStudioScreen editDesignId={route.params?.editDesignId} />;
      case 'Tabs':
      default:
        switch (activeTab) {
          case 'Macros':
            return <MacroListScreen />;
          case 'Logs':
            return <SystemLogScreen />;
          case 'Settings':
            return <SettingsHomeScreen />;
          case 'Home':
          default:
            return <HomeScreen />;
        }
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <StatusBar barStyle={isDarkTheme ? 'light-content' : 'dark-content'} />
      <View style={styles.content}>
        {stack.map((route, index) => {
          const isTop = index === stack.length - 1;
          return (
            <View
              key={`${index}_${route.name}`}
              style={isTop ? styles.activeLayer : styles.hiddenLayer}>
              {renderRoute(route)}
            </View>
          );
        })}
      </View>
      {topRoute.name === 'Tabs' ? <BottomTabBar /> : null}
      <ToastBanner />
    </SafeAreaView>
  );
};

const themeStyles = (colors: ColorTheme, _layout: LayoutMetrics) =>
  ({
    safeArea: {
      flex: 1,
      backgroundColor: colors.surface,
    },
    content: {
      flex: 1,
      backgroundColor: colors.background,
    },
    activeLayer: {
      flex: 1,
    },
    hiddenLayer: {
      display: 'none',
    },
  }) as const;
