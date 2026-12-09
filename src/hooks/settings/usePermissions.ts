import { useCallback } from 'react';
import { MacroEngineBridge } from '../../native/MacroEngineBridge';
import { useMacroStore } from '../../store/macroStore';
import { useNavigationStore } from '../../store/navigationStore';
import { PermissionStatuses } from '../../types/macro';

export interface PermissionItemMeta {
  key: keyof PermissionStatuses;
  title: string;
  description: string;
  optional?: boolean;
  adbCommand?: string;
}

export const PERMISSION_ITEMS: PermissionItemMeta[] = [
  {
    key: 'notifications',
    title: 'Notifications (POST_NOTIFICATIONS)',
    description: 'Required for persistent engine status & notification actions.',
  },
  {
    key: 'batteryOptimization',
    title: 'Ignore Battery Optimizations',
    description: 'Prevents Android from killing MacroForge in the background.',
  },
  {
    key: 'exactAlarm',
    title: 'Alarms & Reminders',
    description: 'Needed for exact Day / Time scheduled triggers.',
  },
  {
    key: 'usageStats',
    title: 'App Usage Access (Banking-Safe)',
    description: 'Detects App Launched/Closed and Banking Mode without needing Accessibility.',
  },
  {
    key: 'dndAccess',
    title: 'Do Not Disturb Access',
    description: 'Allows Silent and Do Not Disturb ringer actions.',
  },
  {
    key: 'writeSettings',
    title: 'Modify System Settings',
    description: 'Allows screen brightness and display actions.',
  },
  {
    key: 'notificationListener',
    title: 'Notification Access',
    description: 'Allows Notification Received/Cleared triggers and dismissing notifications.',
  },
  {
    key: 'location',
    title: 'Location Access (Wi-Fi SSID)',
    description: 'Required by Android to read your Wi-Fi network name (e.g., Office Wi-Fi).',
  },
  {
    key: 'backgroundLocation',
    title: 'Background Location (Always Allow)',
    description: 'Allows reading Wi-Fi SSID reliably while MacroForge runs in the background.',
    optional: true,
  },
  {
    key: 'bluetooth',
    title: 'Nearby Devices (Bluetooth)',
    description: 'Allows Bluetooth device name triggers (earbuds, car stereo, watch).',
    optional: true,
  },
  {
    key: 'overlay',
    title: 'Display Over Other Apps',
    description: 'Allows draggable Floating Trigger Buttons to appear over any app.',
    optional: true,
  },
  {
    key: 'microphone',
    title: 'Microphone (Audio Recording)',
    description: 'Only needed if you use the Record Audio action.',
    optional: true,
  },
  {
    key: 'allFiles',
    title: 'All Files Access (File Manager)',
    description: 'Allows MacroForge File Manager to browse, edit, zip & manage storage files.',
    optional: true,
  },
  {
    key: 'accessibility',
    title: 'Accessibility Service (Optional)',
    description: 'Only needed for UI auto-tap actions. Automatically pauses in Banking Mode.',
    optional: true,
  },
  {
    key: 'writeSecureSettings',
    title: 'Secure Settings via ADB (Optional)',
    description: 'One-time ADB grant (no root/Shizuku). Lets Banking Mode auto re-enable Accessibility.',
    optional: true,
    adbCommand: 'adb shell pm grant com.macroforge android.permission.WRITE_SECURE_SETTINGS',
  },
];

export const usePermissions = () => {
  const permissions = useMacroStore((s) => s.permissions);
  const refreshPermissions = useMacroStore((s) => s.refreshPermissions);
  const goBack = useNavigationStore((s) => s.goBack);

  const openSettings = useCallback(async (key: keyof PermissionStatuses) => {
    await MacroEngineBridge.openPermissionSettings(key);
  }, []);

  return {
    permissions,
    refreshPermissions,
    openSettings,
    goBack,
  };
};
