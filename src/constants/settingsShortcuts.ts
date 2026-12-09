export interface SettingsShortcutPreset {
  id: string;
  title: string;
  subtitle: string;
  category: 'Developer & System' | 'Navigation & Gestures' | 'Modes & Notifications' | 'Network & Battery' | 'Apps & Privacy';
  action: string;
  component?: string;
}

export const SETTINGS_SHORTCUT_PRESETS: SettingsShortcutPreset[] = [
  // Developer & System
  {
    id: 'dev_options',
    title: 'Developer Options',
    subtitle: 'USB debugging, Wireless ADB, animation scales & system flags',
    category: 'Developer & System',
    action: 'android.settings.APPLICATION_DEVELOPMENT_SETTINGS',
  },
  {
    id: 'storage',
    title: 'Internal Storage',
    subtitle: 'View storage breakdown, app caches, and system space',
    category: 'Developer & System',
    action: 'android.settings.INTERNAL_STORAGE_SETTINGS',
  },
  {
    id: 'display',
    title: 'Display & Screen',
    subtitle: 'Brightness, refresh rate, timeout, font & screen size',
    category: 'Developer & System',
    action: 'android.settings.DISPLAY_SETTINGS',
  },
  {
    id: 'sound',
    title: 'Sound & Vibration',
    subtitle: 'Volumes, ringtones, haptics & Do Not Disturb audio',
    category: 'Developer & System',
    action: 'android.settings.SOUND_SETTINGS',
  },
  // Navigation & Gestures
  {
    id: 'nav_mode',
    title: 'System Navigation Bar',
    subtitle: 'Switch between Gesture Navigation and 3-Button Navigation bar',
    category: 'Navigation & Gestures',
    action: 'com.android.settings.NAVIGATION_MODE_SETTINGS',
    component: 'com.android.settings/.Settings$NavigationModeSettingsActivity',
  },
  {
    id: 'gesture_nav',
    title: 'Gesture Navigation Settings',
    subtitle: 'Back gesture sensitivity, pill bar & assistant corner swipe',
    category: 'Navigation & Gestures',
    action: '',
    component: 'com.android.settings/.Settings$GestureNavigationSettingsActivity',
  },
  {
    id: 'button_nav',
    title: '3-Button Navigation Settings',
    subtitle: 'Configure bottom 3-button navigation bar options',
    category: 'Navigation & Gestures',
    action: '',
    component: 'com.android.settings/.Settings$ButtonNavigationSettingsActivity',
  },
  {
    id: 'double_tap_power',
    title: 'Double-Tap Power Button',
    subtitle: 'Configure quick camera or wallet launch on power button press',
    category: 'Navigation & Gestures',
    action: 'android.settings.action.DOUBLE_TAP_POWER_SETTINGS',
  },
  // Modes & Notifications
  {
    id: 'notif_history',
    title: 'Notification History',
    subtitle: 'View recently dismissed & snoozed notifications (buried in settings)',
    category: 'Modes & Notifications',
    action: 'android.settings.NOTIFICATION_HISTORY',
    component: 'com.android.settings/.notification.history.NotificationHistoryActivity',
  },
  {
    id: 'zen_modes',
    title: 'Android Modes & Rules',
    subtitle: 'Manage Pixel Modes, schedules & MacroForge automatic rules',
    category: 'Modes & Notifications',
    action: 'android.settings.AUTOMATIC_ZEN_RULE_SETTINGS',
  },
  {
    id: 'flash_notif',
    title: 'Flash Notifications',
    subtitle: 'Camera flash or screen flash alerts for incoming notifications',
    category: 'Modes & Notifications',
    action: 'android.settings.FLASH_NOTIFICATIONS_SETTINGS',
  },
  {
    id: 'notif_listeners',
    title: 'Notification Access',
    subtitle: 'Manage apps allowed to read Android notifications',
    category: 'Modes & Notifications',
    action: 'android.settings.ACTION_NOTIFICATION_LISTENER_SETTINGS',
  },
  // Network & Battery
  {
    id: 'wireless_dns',
    title: 'Network & Private DNS',
    subtitle: 'Private DNS, VPN, Airplane mode & network controls',
    category: 'Network & Battery',
    action: 'android.settings.WIRELESS_SETTINGS',
  },
  {
    id: 'tether',
    title: 'Hotspot & Tethering',
    subtitle: 'Wi-Fi hotspot, USB tethering & Bluetooth tethering',
    category: 'Network & Battery',
    action: 'android.settings.TETHER_SETTINGS',
  },
  {
    id: 'data_saver',
    title: 'Data Saver',
    subtitle: 'Restrict background mobile data usage per app',
    category: 'Network & Battery',
    action: 'android.settings.DATA_SAVER_SETTINGS',
  },
  {
    id: 'battery_saver_sched',
    title: 'Battery Saver Schedule',
    subtitle: 'Configure automatic Battery Saver threshold & routines',
    category: 'Network & Battery',
    action: 'com.google.android.settings.fuelgauge.batterysaver.BatterySaverScheduleTrampoline',
  },
  {
    id: 'adaptive_battery',
    title: 'Adaptive Battery',
    subtitle: 'Pixel adaptive battery & background app restrictions',
    category: 'Network & Battery',
    action: 'com.google.android.settings.fuelgauge.batterysaver.AdaptiveBatteryTrampoline',
  },
  {
    id: 'location_scanning',
    title: 'Wi-Fi & Bluetooth Scanning',
    subtitle: 'Hidden toggle for background Wi-Fi/BT location scanning',
    category: 'Network & Battery',
    action: 'android.settings.LOCATION_SCANNING_SETTINGS',
  },
  // Apps & Privacy
  {
    id: 'accessibility',
    title: 'Accessibility Services',
    subtitle: 'Enable/disable installed Accessibility services & shortcuts',
    category: 'Apps & Privacy',
    action: 'android.settings.ACCESSIBILITY_SETTINGS',
  },
  {
    id: 'usage_access',
    title: 'Usage Access',
    subtitle: 'Manage apps permitted to monitor foreground app usage',
    category: 'Apps & Privacy',
    action: 'android.settings.USAGE_ACCESS_SETTINGS',
  },
  {
    id: 'all_files_access',
    title: 'All Files Access',
    subtitle: 'Manage apps with full storage access permissions',
    category: 'Apps & Privacy',
    action: 'android.settings.MANAGE_ALL_FILES_ACCESS_PERMISSION',
  },
  {
    id: 'unknown_sources',
    title: 'Install Unknown Apps',
    subtitle: 'Allow or revoke APK sideloading permissions per app',
    category: 'Apps & Privacy',
    action: 'android.settings.MANAGE_UNKNOWN_APP_SOURCES',
  },
];
