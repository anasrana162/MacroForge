import { VariableType } from '../types/macro';

export interface VariablePreset {
  name: string;
  type: VariableType;
  defaultValue: string;
  label: string;
  category: 'Presence & Modes' | 'Audio & Display' | 'Counters & Tracking' | 'Messages & Text';
  description: string;
  exampleUsage: string;
}

export const COMMON_VARIABLE_PRESETS: VariablePreset[] = [
  {
    name: 'isAtOffice',
    type: 'BOOLEAN',
    defaultValue: 'false',
    label: 'At Office Flag',
    category: 'Presence & Modes',
    description: 'Tracks whether you are currently at work so other macros behave differently.',
    exampleUsage: 'Set true on Office Wi-Fi, then check isAtOffice == true in constraints.',
  },
  {
    name: 'isAtHome',
    type: 'BOOLEAN',
    defaultValue: 'false',
    label: 'At Home Flag',
    category: 'Presence & Modes',
    description: 'Tracks if you are at home to allow louder alerts or skip commute reminders.',
    exampleUsage: 'Update via Home Wi-Fi or Geofence enter/exit macros.',
  },
  {
    name: 'isDriving',
    type: 'BOOLEAN',
    defaultValue: 'false',
    label: 'Driving Flag',
    category: 'Presence & Modes',
    description: 'Turn ON when connected to car Bluetooth to auto-read messages or mute alerts.',
    exampleUsage: 'Set true on Car Bluetooth connect; false on disconnect.',
  },
  {
    name: 'sleepMode',
    type: 'BOOLEAN',
    defaultValue: 'false',
    label: 'Sleep / Night Flag',
    category: 'Presence & Modes',
    description: 'Flag for overnight routines like dimming brightness or blocking non-urgent chimes.',
    exampleUsage: 'Toggle at 23:00 and reset at 07:00 via Time Schedule triggers.',
  },
  {
    name: 'savedMediaVolume',
    type: 'INTEGER',
    defaultValue: '60',
    label: 'Saved Media Volume (%)',
    category: 'Audio & Display',
    description: 'Remembers your preferred media volume level so macros can restore it later.',
    exampleUsage: 'Use in Set Volume or adjust with Set Variable (+ / -).',
  },
  {
    name: 'quietBrightness',
    type: 'INTEGER',
    defaultValue: '25',
    label: 'Low Brightness Level (%)',
    category: 'Audio & Display',
    description: 'Your preferred dim screen percentage for night, office, or battery saver macros.',
    exampleUsage: 'Use in Set Brightness or compare inside an If block.',
  },
  {
    name: 'lowBatteryLimit',
    type: 'INTEGER',
    defaultValue: '20',
    label: 'Low Battery Threshold (%)',
    category: 'Audio & Display',
    description: 'Custom battery alert threshold you can change in one place for all macros.',
    exampleUsage: 'Compare against [battery] or display in notifications: [v=lowBatteryLimit]%.',
  },
  {
    name: 'dailyTriggerCount',
    type: 'INTEGER',
    defaultValue: '0',
    label: 'Daily Run Counter',
    category: 'Counters & Tracking',
    description: 'Counts how many times a macro ran today (e.g., to limit alerts to 3 per day).',
    exampleUsage: 'Increment with Set Variable (operation: add, value: 1) and reset at midnight.',
  },
  {
    name: 'missedAlertsCount',
    type: 'INTEGER',
    defaultValue: '0',
    label: 'Missed Alerts Counter',
    category: 'Counters & Tracking',
    description: 'Counts important notifications received while your phone was muted or in Office mode.',
    exampleUsage: 'Display summary when leaving work: "You had [v=missedAlertsCount] alerts".',
  },
  {
    name: 'lastWifiName',
    type: 'STRING',
    defaultValue: '',
    label: 'Last Connected Wi-Fi',
    category: 'Messages & Text',
    description: 'Stores the last Wi-Fi network name using [wifi_ssid] for logs or conditions.',
    exampleUsage: 'Set to [wifi_ssid] on Wi-Fi connect so other macros know your last network.',
  },
  {
    name: 'lastNotificationText',
    type: 'STRING',
    defaultValue: '',
    label: 'Last Notification Text',
    category: 'Messages & Text',
    description: 'Saves the most recent matched notification text ([not_text]) for later review or TTS.',
    exampleUsage: 'Set to "[not_title]: [not_text]" on Notification Received.',
  },
  {
    name: 'quickNote',
    type: 'STRING',
    defaultValue: '',
    label: 'Quick Status / Note',
    category: 'Messages & Text',
    description: 'General-purpose text slot shared between macros, webhooks, and clipboard actions.',
    exampleUsage: 'Read anywhere with [v=quickNote] in Notifications, Toasts, or HTTP requests.',
  },
];
