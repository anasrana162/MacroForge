export interface SystemSettingPreset {
  id: string;
  title: string;
  table: 'system' | 'secure' | 'global';
  key: string;
  valueType: 'int' | 'string' | 'float';
  defaultValue: string;
  tooltip: string;
  quickValues: { label: string; value: string }[];
}

export const POPULAR_SYSTEM_SETTINGS: SystemSettingPreset[] = [
  {
    id: 'dev_options',
    title: 'Developer Options',
    table: 'global',
    key: 'development_settings_enabled',
    valueType: 'int',
    defaultValue: '0',
    tooltip:
      'Turns Android Developer Options on (1) or off (0). Useful to disable before opening banking apps and restore afterward. Requires ADB WRITE_SECURE_SETTINGS.',
    quickValues: [
      { label: 'OFF (0)', value: '0' },
      { label: 'ON (1)', value: '1' },
    ],
  },
  {
    id: 'usb_debugging',
    title: 'USB Debugging (ADB)',
    table: 'global',
    key: 'adb_enabled',
    valueType: 'int',
    defaultValue: '1',
    tooltip:
      'Controls Android Debug Bridge over USB (0 = Off, 1 = On). Requires Developer Options enabled and ADB WRITE_SECURE_SETTINGS.',
    quickValues: [
      { label: 'OFF (0)', value: '0' },
      { label: 'ON (1)', value: '1' },
    ],
  },
  {
    id: 'wireless_debugging',
    title: 'Wireless Debugging (ADB over Wi-Fi)',
    table: 'global',
    key: 'adb_wifi_enabled',
    valueType: 'int',
    defaultValue: '1',
    tooltip:
      'Toggles Wireless Debugging on Android 11+ (0 = Off, 1 = On) so you can debug React Native over Wi-Fi without a cable.',
    quickValues: [
      { label: 'OFF (0)', value: '0' },
      { label: 'ON (1)', value: '1' },
    ],
  },
  {
    id: 'battery_saver',
    title: 'Battery Saver Mode',
    table: 'global',
    key: 'low_power',
    valueType: 'int',
    defaultValue: '1',
    tooltip:
      'Activates (1) or deactivates (0) Android Battery Saver to restrict background sync and animations when battery is low.',
    quickValues: [
      { label: 'OFF (0)', value: '0' },
      { label: 'ON (1)', value: '1' },
    ],
  },
  {
    id: 'airplane_mode',
    title: 'Airplane Mode',
    table: 'global',
    key: 'airplane_mode_on',
    valueType: 'int',
    defaultValue: '1',
    tooltip:
      'Writes the Airplane Mode flag (0 = Off, 1 = On). Note: some Android versions require an extra radio toggle or Quick Settings tap to apply immediately.',
    quickValues: [
      { label: 'OFF (0)', value: '0' },
      { label: 'ON (1)', value: '1' },
    ],
  },
  {
    id: 'stay_awake',
    title: 'Stay Awake While Charging',
    table: 'global',
    key: 'stay_on_while_plugged_in',
    valueType: 'int',
    defaultValue: '7',
    tooltip:
      'Keeps screen awake while plugged in. Bitmask: 0 = Never, 1 = AC, 2 = USB, 4 = Wireless, 7 = All charger types (great for dev testing).',
    quickValues: [
      { label: 'Never (0)', value: '0' },
      { label: 'USB Only (2)', value: '2' },
      { label: 'All Chargers (7)', value: '7' },
    ],
  },
  {
    id: 'animator_scale',
    title: 'Animator Duration Scale',
    table: 'global',
    key: 'animator_duration_scale',
    valueType: 'float',
    defaultValue: '0.5',
    tooltip:
      'Controls UI animation speed. 0 = Instant/Off, 0.5 = 2x faster snappy UI, 1.0 = Default Android speed.',
    quickValues: [
      { label: 'Off (0)', value: '0' },
      { label: 'Fast (0.5)', value: '0.5' },
      { label: 'Normal (1.0)', value: '1.0' },
    ],
  },
  {
    id: 'transition_scale',
    title: 'Transition Animation Scale',
    table: 'global',
    key: 'transition_animation_scale',
    valueType: 'float',
    defaultValue: '0.5',
    tooltip:
      'Controls speed of screen/activity transitions. 0 = Instant, 0.5 = 2x faster, 1.0 = Normal.',
    quickValues: [
      { label: 'Off (0)', value: '0' },
      { label: 'Fast (0.5)', value: '0.5' },
      { label: 'Normal (1.0)', value: '1.0' },
    ],
  },
  {
    id: 'window_scale',
    title: 'Window Animation Scale',
    table: 'global',
    key: 'window_animation_scale',
    valueType: 'float',
    defaultValue: '0.5',
    tooltip:
      'Controls speed of dialog/window popups. 0 = Instant, 0.5 = 2x faster, 1.0 = Normal.',
    quickValues: [
      { label: 'Off (0)', value: '0' },
      { label: 'Fast (0.5)', value: '0.5' },
      { label: 'Normal (1.0)', value: '1.0' },
    ],
  },
  {
    id: 'dark_mode',
    title: 'System Dark Theme',
    table: 'secure',
    key: 'ui_night_mode',
    valueType: 'int',
    defaultValue: '2',
    tooltip:
      'Switches Android system-wide theme: 1 = Light Mode, 2 = Dark Mode, 0 = Auto (schedule/sunset).',
    quickValues: [
      { label: 'Auto (0)', value: '0' },
      { label: 'Light (1)', value: '1' },
      { label: 'Dark (2)', value: '2' },
    ],
  },
  {
    id: 'location_mode',
    title: 'Location / GPS Mode',
    table: 'secure',
    key: 'location_mode',
    valueType: 'int',
    defaultValue: '3',
    tooltip:
      'Turns Android Location services off (0) or on high accuracy (3). Great for enabling GPS only when Maps opens.',
    quickValues: [
      { label: 'OFF (0)', value: '0' },
      { label: 'High Accuracy (3)', value: '3' },
    ],
  },
  {
    id: 'auto_rotate',
    title: 'Auto-Rotate Screen',
    table: 'system',
    key: 'accelerometer_rotation',
    valueType: 'int',
    defaultValue: '1',
    tooltip:
      'Locks portrait/current orientation (0) or enables Auto-Rotate (1). Only needs standard Modify System Settings permission.',
    quickValues: [
      { label: 'Locked (0)', value: '0' },
      { label: 'Auto-Rotate (1)', value: '1' },
    ],
  },
  {
    id: 'screen_timeout',
    title: 'Screen Sleep Timeout',
    table: 'system',
    key: 'screen_off_timeout',
    valueType: 'int',
    defaultValue: '60000',
    tooltip:
      'Sets inactivity duration (in milliseconds) before the screen turns off. Only needs Modify System Settings.',
    quickValues: [
      { label: '15s', value: '15000' },
      { label: '30s', value: '30000' },
      { label: '1 min', value: '60000' },
      { label: '5 min', value: '300000' },
      { label: '10 min', value: '600000' },
    ],
  },
  {
    id: 'show_touches',
    title: 'Show Taps / Touches',
    table: 'system',
    key: 'show_touches',
    valueType: 'int',
    defaultValue: '1',
    tooltip:
      'Displays a visual white dot wherever you tap the screen (0 = Off, 1 = On). Helpful when recording app demos.',
    quickValues: [
      { label: 'OFF (0)', value: '0' },
      { label: 'ON (1)', value: '1' },
    ],
  },
  {
    id: 'haptic_feedback',
    title: 'Touch Vibration (Haptics)',
    table: 'system',
    key: 'haptic_feedback_enabled',
    valueType: 'int',
    defaultValue: '1',
    tooltip:
      'Turns system touch vibration feedback on (1) or off (0). Only needs Modify System Settings.',
    quickValues: [
      { label: 'OFF (0)', value: '0' },
      { label: 'ON (1)', value: '1' },
    ],
  },
  {
    id: 'touch_sounds',
    title: 'Touch Click Sounds',
    table: 'system',
    key: 'sound_effects_enabled',
    valueType: 'int',
    defaultValue: '0',
    tooltip:
      'Enables (1) or silences (0) system UI tap/click sound effects. Only needs Modify System Settings.',
    quickValues: [
      { label: 'Silent (0)', value: '0' },
      { label: 'On (1)', value: '1' },
    ],
  },
];

export function findSystemSettingPreset(
  table: string,
  key: string,
): SystemSettingPreset | undefined {
  return POPULAR_SYSTEM_SETTINGS.find(
    (p) => p.table === table.toLowerCase() && p.key === key,
  );
}
