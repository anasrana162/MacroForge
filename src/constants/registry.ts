import { ComponentDescriptor, ComponentKind } from '../types/macro';

export const MAGIC_TEXT_TOKENS = [
  { token: '[hour]', label: 'Hour (24h)' },
  { token: '[minute]', label: 'Minute' },
  { token: '[date]', label: 'Date (YYYY-MM-DD)' },
  { token: '[day_of_week]', label: 'Day of Week' },
  { token: '[battery]', label: 'Battery %' },
  { token: '[is_charging]', label: 'Is Charging' },
  { token: '[macro_name]', label: 'Macro Name' },
  { token: '[mode]', label: 'Current Mode' },
  { token: '[not_title]', label: 'Notification Title' },
  { token: '[not_text]', label: 'Notification Text' },
  { token: '[not_app]', label: 'Notification App' },
  { token: '[fg_app]', label: 'Foreground App' },
  { token: '[wifi_ssid]', label: 'Wi-Fi SSID' },
  { token: '[bt_device]', label: 'Bluetooth Device' },
  { token: '[clipboard]', label: 'Clipboard Text' },
  { token: '[wh_endpoint]', label: 'Webhook Endpoint' },
  { token: '[wh_query]', label: 'Webhook Query' },
  { token: '[wh_body]', label: 'Webhook Body' },
  { token: '[last_loc_latlong]', label: 'Last GPS Lat,Lng' },
  { token: '[geofence_name]', label: 'Geofence Name' },
  { token: '[nfc_id]', label: 'NFC Tag ID' },
  { token: '[nfc_text]', label: 'NFC Tag Text' },
  { token: '[v=myVar]', label: 'Global Variable' },
  { token: '[lv=myVar]', label: 'Local Variable' },
  { token: '[stopwatch=timer1]', label: 'Stopwatch (sec)' },
  { token: '[calc=1+1]', label: 'Math Calc' },
];

export const TRIGGER_DESCRIPTORS: ComponentDescriptor[] = [
  {
    type: 'trigger.power_connected',
    kind: 'trigger',
    title: 'Power Connected / Disconnected',
    subtitle: 'Fires when charger is plugged in or unplugged',
    category: 'Battery & Power',
    fields: [
      {
        key: 'state',
        label: 'Power Event',
        type: 'select',
        defaultValue: 'connected',
        options: [
          { label: 'Charger Connected', value: 'connected' },
          { label: 'Charger Disconnected', value: 'disconnected' },
        ],
      },
    ],
    summarize: (c) => (c.state === 'disconnected' ? 'Charger disconnected' : 'Charger connected'),
  },
  {
    type: 'trigger.battery_level',
    kind: 'trigger',
    title: 'Battery Level',
    subtitle: 'Fires when battery crosses a percentage threshold',
    category: 'Battery & Power',
    fields: [
      {
        key: 'direction',
        label: 'Condition',
        type: 'select',
        defaultValue: 'drops_below',
        options: [
          { label: 'Drops below', value: 'drops_below' },
          { label: 'Rises above', value: 'rises_above' },
          { label: 'Equals', value: 'equals' },
        ],
      },
      {
        key: 'level',
        label: 'Battery Percentage (1-100)',
        type: 'number',
        defaultValue: 20,
        placeholder: '20',
      },
    ],
    summarize: (c) => `Battery ${String(c.direction ?? 'drops_below').replace('_', ' ')} ${c.level ?? 20}%`,
  },
  {
    type: 'trigger.time_of_day',
    kind: 'trigger',
    title: 'Day / Time Schedule',
    subtitle: 'Fires daily at a specific hour and minute',
    category: 'Date & Time',
    requiresPermission: 'exactAlarm',
    fields: [
      { key: 'hour', label: 'Hour (0-23)', type: 'number', defaultValue: 8, placeholder: '8' },
      { key: 'minute', label: 'Minute (0-59)', type: 'number', defaultValue: 0, placeholder: '0' },
    ],
    summarize: (c) => {
      const hh = String(c.hour ?? 8).padStart(2, '0');
      const mm = String(c.minute ?? 0).padStart(2, '0');
      return `Daily at ${hh}:${mm}`;
    },
  },
  {
    type: 'trigger.wifi_state',
    kind: 'trigger',
    title: 'Wi-Fi Connected / Disconnected (SSID)',
    subtitle: 'Match any Wi-Fi or specific network names like Office_WiFi',
    category: 'Connectivity',
    requiresPermission: 'location',
    fields: [
      {
        key: 'state',
        label: 'Wi-Fi Event',
        type: 'select',
        defaultValue: 'connected',
        options: [
          { label: 'Wi-Fi Connected', value: 'connected' },
          { label: 'Wi-Fi Disconnected', value: 'disconnected' },
        ],
      },
      {
        key: 'ssid',
        label: 'Wi-Fi Networks (optional, multi-select)',
        type: 'wifiPicker',
        defaultValue: '',
        placeholder: 'Any Wi-Fi (tap to select networks)',
        helperText: 'Grant Location + Background Location so Android exposes nearby/connected SSIDs.',
      },
    ],
    summarize: (c) => {
      const ev = c.state === 'disconnected' ? 'Disconnected from' : 'Connected to';
      return c.ssid ? `${ev} "${String(c.ssid)}"` : `Wi-Fi ${String(c.state ?? 'connected')}`;
    },
  },
  {
    type: 'trigger.bluetooth_device',
    kind: 'trigger',
    title: 'Bluetooth State / Device',
    subtitle: 'Fires on Bluetooth On/Off or device connect/disconnect',
    category: 'Connectivity',
    requiresPermission: 'bluetooth',
    fields: [
      {
        key: 'event',
        label: 'Bluetooth Event',
        type: 'select',
        defaultValue: 'device_connected',
        options: [
          { label: 'Device Connected', value: 'device_connected' },
          { label: 'Device Disconnected', value: 'device_disconnected' },
          { label: 'Bluetooth Turned On', value: 'bt_on' },
          { label: 'Bluetooth Turned Off', value: 'bt_off' },
        ],
      },
      {
        key: 'deviceName',
        label: 'Device Name Contains (optional)',
        type: 'text',
        defaultValue: '',
        placeholder: 'AirPods, Car Audio, Watch...',
      },
    ],
    summarize: (c) => {
      const ev = String(c.event ?? 'device_connected').replace('_', ' ');
      return c.deviceName ? `BT ${ev}: "${String(c.deviceName)}"` : `BT ${ev}`;
    },
  },
  {
    type: 'trigger.webhook',
    kind: 'trigger',
    title: 'Local HTTP Webhook (Port 8787)',
    subtitle: 'Trigger via http://<phone-ip>:8787/<endpoint> from scripts or Mac',
    category: 'Connectivity',
    fields: [
      {
        key: 'endpoint',
        label: 'Endpoint Path (blank = any)',
        type: 'text',
        defaultValue: 'trigger',
        placeholder: 'office / alert / deploy',
        helperText: 'Reads [wh_endpoint], [wh_query], and [wh_body] in actions.',
      },
    ],
    summarize: (c) => `HTTP :8787/${String(c.endpoint || '*')}`,
  },
  {
    type: 'trigger.screen_state',
    kind: 'trigger',
    title: 'Screen On / Off / Unlocked',
    subtitle: 'Fires on display state or device unlock',
    category: 'Device Events',
    fields: [
      {
        key: 'state',
        label: 'Screen Event',
        type: 'select',
        defaultValue: 'unlocked',
        options: [
          { label: 'Screen Turned On', value: 'on' },
          { label: 'Screen Turned Off', value: 'off' },
          { label: 'Device Unlocked', value: 'unlocked' },
        ],
      },
    ],
    summarize: (c) => `Screen ${String(c.state ?? 'unlocked')}`,
  },
  {
    type: 'trigger.app_launched',
    kind: 'trigger',
    title: 'Application Launched / Closed',
    subtitle: 'Banking-safe detection via Usage Access (no Accessibility needed)',
    category: 'Applications',
    requiresPermission: 'usageStats',
    fields: [
      {
        key: 'event',
        label: 'Event',
        type: 'select',
        defaultValue: 'launched',
        options: [
          { label: 'App Launched', value: 'launched' },
          { label: 'App Closed', value: 'closed' },
        ],
      },
      {
        key: 'packageNames',
        label: 'Applications',
        type: 'appPicker',
        defaultValue: [],
        placeholder: 'Tap to choose one or more apps',
        helperText: 'Select one or multiple apps to monitor via Usage Access',
        multiSelect: true,
      },
    ],
    summarize: (c) => {
      const labels = Array.isArray(c.appLabels) ? (c.appLabels as string[]) : [];
      const pkgs = Array.isArray(c.packageNames) ? (c.packageNames as string[]) : [];
      const fallback = c.appLabel || c.packageName;
      const displayList = labels.length > 0 ? labels : pkgs.length > 0 ? pkgs : fallback ? [String(fallback)] : [];
      const names =
        displayList.length === 0
          ? 'No app selected'
          : displayList.length <= 2
          ? displayList.join(', ')
          : `${displayList.slice(0, 2).join(', ')} +${displayList.length - 2}`;
      return `${names} (${String(c.event ?? 'launched')})`;
    },
  },
  {
    type: 'trigger.notification_received',
    kind: 'trigger',
    title: 'Notification Received',
    subtitle: 'Fires when a matching notification arrives',
    category: 'Notifications',
    requiresPermission: 'notificationListener',
    fields: [
      {
        key: 'packageNames',
        label: 'Filter Apps (optional)',
        type: 'appPicker',
        defaultValue: [],
        placeholder: 'Any app (tap to filter)',
        allowEmpty: true,
        multiSelect: true,
      },
      {
        key: 'keyword',
        label: 'Contains Text (optional)',
        type: 'text',
        defaultValue: '',
        placeholder: 'OTP, urgent, etc.',
      },
    ],
    summarize: (c) => {
      const parts: string[] = [];
      const labels = Array.isArray(c.appLabels) ? (c.appLabels as string[]) : [];
      const pkgs = Array.isArray(c.packageNames) ? (c.packageNames as string[]) : [];
      const fallback = c.appLabel || c.packageName;
      const list = labels.length > 0 ? labels : pkgs.length > 0 ? pkgs : fallback ? [String(fallback)] : [];
      if (list.length > 0) {
        parts.push(
          list.length <= 2 ? `apps: ${list.join(', ')}` : `apps: ${list.slice(0, 2).join(', ')} +${list.length - 2}`,
        );
      }
      if (c.keyword) parts.push(`"${c.keyword}"`);
      return parts.length > 0 ? parts.join(' • ') : 'Any notification';
    },
  },
  {
    type: 'trigger.headphones',
    kind: 'trigger',
    title: 'Headphones Connected / Removed',
    subtitle: 'Fires when wired audio jack changes state',
    category: 'Device Events',
    fields: [
      {
        key: 'state',
        label: 'Headphones Event',
        type: 'select',
        defaultValue: 'connected',
        options: [
          { label: 'Connected', value: 'connected' },
          { label: 'Disconnected', value: 'disconnected' },
        ],
      },
    ],
    summarize: (c) => `Headphones ${String(c.state ?? 'connected')}`,
  },
  {
    type: 'trigger.device_boot',
    kind: 'trigger',
    title: 'Device Booted',
    subtitle: 'Fires once after Android finishes booting',
    category: 'Device Events',
    fields: [],
    summarize: () => 'On device startup',
  },
  {
    type: 'trigger.variable_changed',
    kind: 'trigger',
    title: 'Variable Value Changed',
    subtitle: 'Fires when a global variable is updated',
    category: 'Variables & Modes',
    fields: [
      {
        key: 'variableName',
        label: 'Variable Name (blank = any)',
        type: 'text',
        defaultValue: '',
        placeholder: 'counter',
      },
    ],
    summarize: (c) => (c.variableName ? `Variable "${String(c.variableName)}" changed` : 'Any global variable changed'),
  },
  {
    type: 'trigger.mode_changed',
    kind: 'trigger',
    title: 'Device / MacroForge Mode Changed',
    subtitle: 'Fires when switching to a selected Device or MacroForge mode',
    category: 'Variables & Modes',
    fields: [
      {
        key: 'mode',
        label: 'Target Mode (blank = any change)',
        type: 'modePicker',
        defaultValue: '',
        placeholder: 'Any Mode (tap to pick)',
        allowEmpty: true,
      },
    ],
    summarize: (c) => (c.mode ? `Entered mode "${String(c.mode)}"` : 'Any mode change'),
  },
  {
    type: 'trigger.regular_interval',
    kind: 'trigger',
    title: 'Regular Interval (Every N Minutes)',
    subtitle: 'Fires repeatedly every 1 to 1440 minutes',
    category: 'Date & Time',
    requiresPermission: 'exactAlarm',
    fields: [
      {
        key: 'intervalMinutes',
        label: 'Interval (Minutes, 1-1440)',
        type: 'number',
        defaultValue: 15,
        placeholder: '15',
      },
    ],
    summarize: (c) => `Every ${c.intervalMinutes ?? 15} min`,
  },
  {
    type: 'trigger.notification_cleared',
    kind: 'trigger',
    title: 'Notification Cleared / Dismissed',
    subtitle: 'Fires when a matching notification is dismissed',
    category: 'Notifications',
    requiresPermission: 'notificationListener',
    fields: [
      {
        key: 'packageNames',
        label: 'Filter Apps (optional)',
        type: 'appPicker',
        defaultValue: [],
        placeholder: 'Any app (tap to filter)',
        allowEmpty: true,
        multiSelect: true,
      },
      {
        key: 'keyword',
        label: 'Contains Text (optional)',
        type: 'text',
        defaultValue: '',
        placeholder: 'Keyword filter',
      },
    ],
    summarize: (c) => (c.keyword ? `Cleared: "${String(c.keyword)}"` : 'Notification cleared'),
  },
  {
    type: 'trigger.shake_device',
    kind: 'trigger',
    title: 'Shake / Chop-Chop Device',
    subtitle: 'Motorola-style Chop-Chop or multi-shake accelerometer gesture',
    category: 'Sensors',
    fields: [
      {
        key: 'style',
        label: 'Gesture Style',
        type: 'select',
        defaultValue: 'chop_chop',
        options: [
          { label: 'Chop-Chop (Motorola — 2 quick chops)', value: 'chop_chop' },
          { label: 'Any Shake (Back-and-forth)', value: 'any' },
        ],
      },
      {
        key: 'sensitivity',
        label: 'Sensitivity',
        type: 'select',
        defaultValue: 'medium',
        options: [
          { label: 'High (Easy)', value: 'high' },
          { label: 'Medium', value: 'medium' },
          { label: 'Low (Firm)', value: 'low' },
        ],
      },
    ],
    summarize: (c) =>
      `${String(c.style ?? 'chop_chop') === 'chop_chop' ? 'Chop-Chop' : 'Shake'} (${String(c.sensitivity ?? 'medium')})`,
  },
  {
    type: 'trigger.flip_device',
    kind: 'trigger',
    title: 'Flip Device (Face Down / Face Up)',
    subtitle: 'Great for flipping phone face down on desk to silence',
    category: 'Sensors',
    fields: [
      {
        key: 'state',
        label: 'Orientation',
        type: 'select',
        defaultValue: 'face_down',
        options: [
          { label: 'Flipped Face Down', value: 'face_down' },
          { label: 'Flipped Face Up', value: 'face_up' },
        ],
      },
    ],
    summarize: (c) => (c.state === 'face_up' ? 'Flipped Face Up' : 'Flipped Face Down'),
  },
  {
    type: 'trigger.proximity',
    kind: 'trigger',
    title: 'Proximity Sensor (Near / Far)',
    subtitle: 'Detects waving over sensor or putting phone in pocket',
    category: 'Sensors',
    fields: [
      {
        key: 'state',
        label: 'Proximity State',
        type: 'select',
        defaultValue: 'near',
        options: [
          { label: 'Near (Covered)', value: 'near' },
          { label: 'Far (Uncovered)', value: 'far' },
        ],
      },
    ],
    summarize: (c) => `Proximity ${String(c.state ?? 'near')}`,
  },
  {
    type: 'trigger.airplane_mode',
    kind: 'trigger',
    title: 'Airplane Mode Changed',
    subtitle: 'Fires when Airplane Mode turns On or Off',
    category: 'Device Events',
    fields: [
      {
        key: 'state',
        label: 'Airplane Mode',
        type: 'select',
        defaultValue: 'on',
        options: [
          { label: 'Turned On', value: 'on' },
          { label: 'Turned Off', value: 'off' },
        ],
      },
    ],
    summarize: (c) => `Airplane mode ${String(c.state ?? 'on')}`,
  },
  {
    type: 'trigger.power_saver',
    kind: 'trigger',
    title: 'Battery Saver Changed',
    subtitle: 'Fires when Android Battery Saver turns On or Off',
    category: 'Battery & Power',
    fields: [
      {
        key: 'state',
        label: 'Battery Saver',
        type: 'select',
        defaultValue: 'on',
        options: [
          { label: 'Enabled', value: 'on' },
          { label: 'Disabled', value: 'off' },
        ],
      },
    ],
    summarize: (c) => `Battery Saver ${String(c.state ?? 'on')}`,
  },
  // --- Phase 4 Accessibility Triggers ---
  {
    type: 'trigger.screen_content',
    kind: 'trigger',
    title: 'Screen Content Match (Accessibility)',
    subtitle: 'Fires when specific text appears on screen (pauses in Banking Mode)',
    category: 'UI Automation',
    requiresPermission: 'accessibility',
    fields: [
      {
        key: 'text',
        label: 'Visible Text to Match',
        type: 'text',
        defaultValue: '',
        placeholder: 'Skip Ad, Allow, Update...',
      },
    ],
    summarize: (c) => `Screen shows "${String(c.text || '')}"`,
  },
  {
    type: 'trigger.volume_button',
    kind: 'trigger',
    title: 'Volume Button Long Press (Accessibility)',
    subtitle: 'Hold Volume Up or Down (~0.6s) to trigger a macro',
    category: 'Device Events',
    requiresPermission: 'accessibility',
    fields: [
      {
        key: 'button',
        label: 'Hardware Button',
        type: 'select',
        defaultValue: 'volume_up',
        options: [
          { label: 'Volume Up (Long Press)', value: 'volume_up' },
          { label: 'Volume Down (Long Press)', value: 'volume_down' },
        ],
      },
    ],
    summarize: (c) =>
      c.button === 'volume_down' ? 'Hold Volume Down' : 'Hold Volume Up',
  },
  // --- Phase 5 Location & NFC Triggers ---
  {
    type: 'trigger.geofence',
    kind: 'trigger',
    title: 'Geofence Zone (Enter / Exit)',
    subtitle: 'Fires when entering or leaving a saved GPS zone (e.g., Office, Home)',
    category: 'Location & NFC',
    requiresPermission: 'location',
    fields: [
      {
        key: 'geofenceId',
        label: 'Geofence Zone',
        type: 'geofencePicker',
        defaultValue: '',
        placeholder: 'Tap to pick a saved Geofence Zone',
      },
      {
        key: 'event',
        label: 'Transition',
        type: 'select',
        defaultValue: 'enter',
        options: [
          { label: 'Entered Zone', value: 'enter' },
          { label: 'Exited Zone', value: 'exit' },
        ],
      },
    ],
    summarize: (c) =>
      `${c.event === 'exit' ? 'Exited' : 'Entered'} "${String(c.geofenceName || c.geofenceId || 'zone')}"`,
  },
  {
    type: 'trigger.nfc_tag',
    kind: 'trigger',
    title: 'NFC Tag Scanned',
    subtitle: 'Tap an NFC sticker/tag against your phone (logs tag ID in Logs tab)',
    category: 'Location & NFC',
    fields: [
      {
        key: 'tagId',
        label: 'Tag UID Hex (optional, blank = any tag)',
        type: 'text',
        defaultValue: '',
        placeholder: 'Tap tag once to see UID in Logs',
      },
      {
        key: 'tagText',
        label: 'NDEF Text Contains (optional)',
        type: 'text',
        defaultValue: '',
        placeholder: 'desk, car, office...',
      },
    ],
    summarize: (c) => {
      if (c.tagText) return `NFC text "${String(c.tagText)}"`;
      if (c.tagId) return `NFC ID ${String(c.tagId)}`;
      return 'Any NFC tag';
    },
  },
];

export const ACTION_DESCRIPTORS: ComponentDescriptor[] = [
  {
    type: 'action.show_notification',
    kind: 'action',
    title: 'Display Notification',
    subtitle: 'Show a custom notification (supports Magic Text)',
    category: 'Notifications',
    requiresPermission: 'notifications',
    fields: [
      {
        key: 'title',
        label: 'Title',
        type: 'text',
        defaultValue: 'MacroForge',
        placeholder: 'Alert title',
        supportsMagicText: true,
      },
      {
        key: 'body',
        label: 'Message',
        type: 'multiline',
        defaultValue: 'Battery is at [battery]% at [hour]:[minute]',
        placeholder: 'Notification body',
        supportsMagicText: true,
      },
    ],
    summarize: (c) => `${String(c.title ?? 'MacroForge')}: ${String(c.body ?? '')}`,
  },
  {
    type: 'action.toast',
    kind: 'action',
    title: 'Popup Message (Toast)',
    subtitle: 'Show a brief system toast overlay',
    category: 'Notifications',
    fields: [
      {
        key: 'message',
        label: 'Message',
        type: 'text',
        defaultValue: 'Macro [macro_name] executed',
        supportsMagicText: true,
      },
    ],
    summarize: (c) => String(c.message ?? 'Toast'),
  },
  {
    type: 'action.set_volume',
    kind: 'action',
    title: 'Set Volume',
    subtitle: 'Adjust media, ring, notification, or alarm volume',
    category: 'Volume & Audio',
    fields: [
      {
        key: 'stream',
        label: 'Audio Stream',
        type: 'select',
        defaultValue: 'media',
        options: [
          { label: 'Media', value: 'media' },
          { label: 'Ring', value: 'ring' },
          { label: 'Notification', value: 'notification' },
          { label: 'Alarm', value: 'alarm' },
          { label: 'Voice Call', value: 'call' },
        ],
      },
      { key: 'percent', label: 'Volume % (0-100)', type: 'number', defaultValue: 50, placeholder: '50' },
    ],
    summarize: (c) => `${String(c.stream ?? 'media')} -> ${c.percent ?? 50}%`,
  },
  {
    type: 'action.set_ringer_mode',
    kind: 'action',
    title: 'Ringer & Sound Mode (Bell Toggle)',
    subtitle: 'Cycle Sound/Vibrate/Silent like the bell button, or set Full Volume / DND',
    category: 'Volume & Audio',
    requiresPermission: 'dndAccess',
    fields: [
      {
        key: 'mode',
        label: 'Sound Mode',
        type: 'select',
        defaultValue: 'cycle',
        options: [
          { label: 'Cycle Bell (Sound → Vibrate → Silent)', value: 'cycle' },
          { label: 'Full Volume (Calls & Notifications 100%)', value: 'full' },
          { label: 'Normal (Sound On)', value: 'normal' },
          { label: 'Vibrate Only', value: 'vibrate' },
          { label: 'Silent', value: 'silent' },
          { label: 'DND Priority Only', value: 'dnd_priority' },
          { label: 'DND Total Silence', value: 'dnd_none' },
        ],
      },
    ],
    summarize: (c) => {
      const m = String(c.mode ?? 'cycle');
      if (m === 'cycle') return 'Cycle Bell (Sound/Vibrate/Silent)';
      if (m === 'full') return 'Full Volume (100%)';
      return `Mode: ${m}`;
    },
  },
  {
    type: 'action.lock_screen',
    kind: 'action',
    title: 'Lock Screen',
    subtitle: 'Immediately lock the device screen (preserves fingerprint/face unlock)',
    category: 'Device Actions',
    requiresPermission: 'accessibility',
    fields: [],
    summarize: () => 'Lock Screen',
  },
  {
    type: 'action.set_brightness',
    kind: 'action',
    title: 'Set Screen Brightness',
    subtitle: 'Set manual brightness level or enable Auto',
    category: 'Screen & Display',
    requiresPermission: 'writeSettings',
    fields: [
      { key: 'auto', label: 'Enable Auto Brightness', type: 'boolean', defaultValue: false },
      { key: 'percent', label: 'Brightness % (1-100)', type: 'number', defaultValue: 60 },
    ],
    summarize: (c) => (c.auto ? 'Auto brightness' : `Manual ${c.percent ?? 60}%`),
  },
  {
    type: 'action.vibrate',
    kind: 'action',
    title: 'Vibrate Device',
    subtitle: 'Trigger a vibration pattern',
    category: 'Device Actions',
    fields: [
      {
        key: 'pattern',
        label: 'Pattern',
        type: 'select',
        defaultValue: 'short',
        options: [
          { label: 'Short Buzz', value: 'short' },
          { label: 'Long Buzz', value: 'long' },
          { label: 'Double Pulse', value: 'double' },
          { label: 'SOS', value: 'sos' },
        ],
      },
    ],
    summarize: (c) => `Pattern: ${String(c.pattern ?? 'short')}`,
  },
  {
    type: 'action.flashlight',
    kind: 'action',
    title: 'Torch / Flashlight',
    subtitle: 'Turn camera flashlight On, Off, or Toggle',
    category: 'Device Actions',
    fields: [
      {
        key: 'state',
        label: 'State',
        type: 'select',
        defaultValue: 'toggle',
        options: [
          { label: 'Toggle', value: 'toggle' },
          { label: 'Turn On', value: 'on' },
          { label: 'Turn Off', value: 'off' },
        ],
      },
    ],
    summarize: (c) => `Flashlight ${String(c.state ?? 'toggle')}`,
  },
  {
    type: 'action.speak_text',
    kind: 'action',
    title: 'Speak Text (TTS)',
    subtitle: 'Read text aloud with Android Text-to-Speech',
    category: 'Volume & Audio',
    fields: [
      {
        key: 'text',
        label: 'Text to Speak',
        type: 'multiline',
        defaultValue: 'Battery is at [battery] percent',
        supportsMagicText: true,
      },
    ],
    summarize: (c) => `"${String(c.text ?? '')}"`,
  },
  {
    type: 'action.wait',
    kind: 'action',
    title: 'Wait Before Next Action',
    subtitle: 'Pause execution for N seconds',
    category: 'Logic & Timing',
    fields: [{ key: 'seconds', label: 'Seconds', type: 'number', defaultValue: 3, placeholder: '3' }],
    summarize: (c) => `Wait ${c.seconds ?? 3}s`,
  },
  {
    type: 'action.launch_app',
    kind: 'action',
    title: 'Launch Application',
    subtitle: 'Open an installed app by package name',
    category: 'Applications',
    fields: [
      {
        key: 'packageName',
        label: 'Application',
        type: 'appPicker',
        defaultValue: '',
        placeholder: 'Tap to choose an app to launch',
      },
    ],
    summarize: (c) => `Launch ${String(c.appLabel || c.packageName || '(none)')}`,
  },
  {
    type: 'action.open_url',
    kind: 'action',
    title: 'Open Website / URL',
    subtitle: 'Open any HTTP URL or deep link',
    category: 'Web & HTTP',
    fields: [
      {
        key: 'url',
        label: 'URL',
        type: 'text',
        defaultValue: 'https://',
        placeholder: 'https://example.com',
        supportsMagicText: true,
      },
    ],
    summarize: (c) => String(c.url || 'https://'),
  },
  {
    type: 'action.http_request',
    kind: 'action',
    title: 'HTTP Request / Webhook',
    subtitle: 'Send GET/POST/PUT/DELETE and optionally save response',
    category: 'Web & HTTP',
    fields: [
      {
        key: 'method',
        label: 'Method',
        type: 'select',
        defaultValue: 'GET',
        options: [
          { label: 'GET', value: 'GET' },
          { label: 'POST', value: 'POST' },
          { label: 'PUT', value: 'PUT' },
          { label: 'DELETE', value: 'DELETE' },
        ],
      },
      {
        key: 'url',
        label: 'Endpoint URL',
        type: 'text',
        defaultValue: 'https://httpbin.org/get',
        supportsMagicText: true,
      },
      {
        key: 'headersJson',
        label: 'Headers JSON (optional)',
        type: 'multiline',
        defaultValue: '',
        placeholder: '{"Authorization": "Bearer ..."}',
        supportsMagicText: true,
      },
      {
        key: 'body',
        label: 'Request Body (POST/PUT)',
        type: 'multiline',
        defaultValue: '',
        placeholder: '{"battery": "[battery]"}',
        supportsMagicText: true,
      },
      {
        key: 'saveToVariable',
        label: 'Save Response to Global Variable (optional)',
        type: 'text',
        defaultValue: '',
        placeholder: 'lastHttpResponse',
      },
    ],
    summarize: (c) => `${String(c.method ?? 'GET')} ${String(c.url ?? '')}`,
  },
  {
    type: 'action.set_variable',
    kind: 'action',
    title: 'Set Variable',
    subtitle: 'Set, increment, decrement, toggle boolean, or append to a variable',
    category: 'Variables & Modes',
    fields: [
      {
        key: 'scope',
        label: 'Scope',
        type: 'select',
        defaultValue: 'global',
        options: [
          { label: 'Global Variable', value: 'global' },
          { label: 'Local Variable', value: 'local' },
        ],
      },
      {
        key: 'operation',
        label: 'Operation',
        type: 'select',
        defaultValue: 'set',
        options: [
          { label: 'Set Value', value: 'set' },
          { label: 'Increment (+)', value: 'increment' },
          { label: 'Decrement (-)', value: 'decrement' },
          { label: 'Toggle Boolean', value: 'toggle_boolean' },
          { label: 'Append Text', value: 'append' },
        ],
      },
      { key: 'variableName', label: 'Variable Name', type: 'text', defaultValue: 'counter' },
      {
        key: 'value',
        label: 'Value / Step',
        type: 'text',
        defaultValue: '1',
        supportsMagicText: true,
      },
    ],
    summarize: (c) =>
      `${String(c.variableName || 'var')} (${String(c.operation ?? 'set')}) ${String(c.value ?? '')}`,
  },
  {
    type: 'action.set_mode',
    kind: 'action',
    title: 'Set Device / MacroForge Mode',
    subtitle: 'Pick from fetched Android Device Modes or MacroForge modes',
    category: 'Variables & Modes',
    fields: [
      {
        key: 'mode',
        label: 'Mode',
        type: 'modePicker',
        defaultValue: 'Office',
        placeholder: 'Tap to choose Device or MacroForge mode',
      },
    ],
    summarize: (c) => `Mode -> ${String(c.mode ?? 'Standard')}`,
  },
  {
    type: 'action.log_message',
    kind: 'action',
    title: 'Write User Log',
    subtitle: 'Append a custom entry into MacroForge logs',
    category: 'Logging',
    fields: [
      {
        key: 'message',
        label: 'Log Message',
        type: 'text',
        defaultValue: '[macro_name] ran at [hour]:[minute]',
        supportsMagicText: true,
      },
    ],
    summarize: (c) => String(c.message ?? ''),
  },
  {
    type: 'action.ui_click_text',
    kind: 'action',
    title: 'UI Interaction: Click Text',
    subtitle: 'Tap or long-press an on-screen button by text (optional Accessibility)',
    category: 'UI Automation',
    requiresPermission: 'accessibility',
    fields: [
      {
        key: 'text',
        label: 'Visible Text to Tap',
        type: 'text',
        defaultValue: '',
        placeholder: 'Skip, Allow, OK...',
        supportsMagicText: true,
      },
      { key: 'longClick', label: 'Long Press', type: 'boolean', defaultValue: false },
    ],
    summarize: (c) => `${c.longClick ? 'Long-tap' : 'Tap'} "${String(c.text || '')}"`,
  },
  {
    type: 'action.ui_click_coords',
    kind: 'action',
    title: 'UI Interaction: Tap Coordinates (X, Y)',
    subtitle: 'Dispatch a touch gesture at exact screen pixel coordinates',
    category: 'UI Automation',
    requiresPermission: 'accessibility',
    fields: [
      { key: 'x', label: 'X Pixel', type: 'number', defaultValue: 540 },
      { key: 'y', label: 'Y Pixel', type: 'number', defaultValue: 1200 },
      { key: 'longClick', label: 'Long Press', type: 'boolean', defaultValue: false },
    ],
    summarize: (c) => `${c.longClick ? 'Long-tap' : 'Tap'} (${c.x ?? 540}, ${c.y ?? 1200})`,
  },
  {
    type: 'action.ui_swipe',
    kind: 'action',
    title: 'UI Interaction: Swipe Gesture',
    subtitle: 'Swipe up, down, left, right, or custom coordinates',
    category: 'UI Automation',
    requiresPermission: 'accessibility',
    fields: [
      {
        key: 'direction',
        label: 'Swipe Direction',
        type: 'select',
        defaultValue: 'up',
        options: [
          { label: 'Swipe Up', value: 'up' },
          { label: 'Swipe Down', value: 'down' },
          { label: 'Swipe Left', value: 'left' },
          { label: 'Swipe Right', value: 'right' },
          { label: 'Custom Coords', value: 'custom' },
        ],
      },
      { key: 'durationMs', label: 'Duration (ms)', type: 'number', defaultValue: 300 },
      { key: 'startX', label: 'Start X (Custom)', type: 'number', defaultValue: 500 },
      { key: 'startY', label: 'Start Y (Custom)', type: 'number', defaultValue: 1400 },
      { key: 'endX', label: 'End X (Custom)', type: 'number', defaultValue: 500 },
      { key: 'endY', label: 'End Y (Custom)', type: 'number', defaultValue: 400 },
    ],
    summarize: (c) => `Swipe ${String(c.direction ?? 'up')} (${c.durationMs ?? 300}ms)`,
  },
  {
    type: 'action.ui_set_text',
    kind: 'action',
    title: 'UI Interaction: Paste / Set Text',
    subtitle: 'Type text into the focused input or a field matching hint text',
    category: 'UI Automation',
    requiresPermission: 'accessibility',
    fields: [
      {
        key: 'targetHint',
        label: 'Target Field Hint/Text (blank = focused input)',
        type: 'text',
        defaultValue: '',
        placeholder: 'Search, Message...',
      },
      {
        key: 'text',
        label: 'Text to Enter',
        type: 'multiline',
        defaultValue: '',
        supportsMagicText: true,
      },
    ],
    summarize: (c) => `Set text "${String(c.text ?? '').slice(0, 28)}"`,
  },
  {
    type: 'action.ui_read_screen',
    kind: 'action',
    title: 'UI Interaction: Read Screen Text',
    subtitle: 'Capture all visible screen text into a global variable',
    category: 'UI Automation',
    requiresPermission: 'accessibility',
    fields: [
      {
        key: 'saveToVariable',
        label: 'Save to Global Variable',
        type: 'text',
        defaultValue: 'screenText',
      },
    ],
    summarize: (c) => `Read screen -> [v=${String(c.saveToVariable || 'screenText')}]`,
  },
  {
    type: 'action.global_action',
    kind: 'action',
    title: 'System Navigation / Action (Back, Home, Screenshot...)',
    subtitle: 'Press Back, Home, Recents, Lock Screen, Screenshot, or Quick Settings',
    category: 'UI Automation',
    requiresPermission: 'accessibility',
    fields: [
      {
        key: 'actionName',
        label: 'System Action',
        type: 'select',
        defaultValue: 'back',
        options: [
          { label: 'Press Back', value: 'back' },
          { label: 'Press Home', value: 'home' },
          { label: 'Recents / Overview', value: 'recents' },
          { label: 'Expand Notifications', value: 'notifications' },
          { label: 'Expand Quick Settings', value: 'quick_settings' },
          { label: 'Take Screenshot', value: 'screenshot' },
          { label: 'Lock Screen', value: 'lock_screen' },
          { label: 'Power Dialog', value: 'power_dialog' },
        ],
      },
    ],
    summarize: (c) => `System: ${String(c.actionName ?? 'back').replace('_', ' ')}`,
  },
  {
    type: 'action.developer_options',
    kind: 'action',
    title: 'Developer Options (On / Off)',
    subtitle: 'Toggle Android Developer Options & USB Debugging (requires ADB Secure Settings)',
    category: 'Device Settings',
    requiresPermission: 'writeSecureSettings',
    fields: [
      {
        key: 'state',
        label: 'Developer Options State',
        type: 'select',
        defaultValue: 'off',
        options: [
          { label: 'Turn OFF', value: 'off' },
          { label: 'Turn ON', value: 'on' },
          { label: 'Toggle', value: 'toggle' },
        ],
      },
      {
        key: 'manageAdb',
        label: 'Also toggle USB Debugging (ADB)',
        type: 'boolean',
        defaultValue: true,
      },
    ],
    summarize: (c) =>
      `Dev Options -> ${String(c.state ?? 'off').toUpperCase()}${c.manageAdb ? ' (+ADB)' : ''}`,
  },
  {
    type: 'action.usb_debugging',
    kind: 'action',
    title: 'USB Debugging (ADB)',
    subtitle: 'Turn USB Debugging On, Off, or Toggle (requires ADB Secure Settings)',
    category: 'Device Settings',
    requiresPermission: 'writeSecureSettings',
    fields: [
      {
        key: 'state',
        label: 'USB Debugging State',
        type: 'select',
        defaultValue: 'on',
        options: [
          { label: 'Turn ON', value: 'on' },
          { label: 'Turn OFF', value: 'off' },
          { label: 'Toggle', value: 'toggle' },
        ],
      },
    ],
    summarize: (c) => `USB Debugging -> ${String(c.state ?? 'on').toUpperCase()}`,
  },
  {
    type: 'action.banking_mode',
    kind: 'action',
    title: 'Banking Mode (On / Off)',
    subtitle: 'Pause Accessibility Service for banking apps and auto-restore afterward',
    category: 'Device Settings',
    fields: [
      {
        key: 'state',
        label: 'Banking Mode State',
        type: 'select',
        defaultValue: 'on',
        options: [
          { label: 'Turn ON (Pause Accessibility)', value: 'on' },
          { label: 'Turn OFF (Restore Accessibility)', value: 'off' },
          { label: 'Toggle', value: 'toggle' },
        ],
      },
    ],
    summarize: (c) => `Banking Mode -> ${String(c.state ?? 'on').toUpperCase()}`,
  },
  {
    type: 'action.system_setting',
    kind: 'action',
    title: 'System Setting (System / Secure / Global)',
    subtitle: 'Pick a popular Android setting with tooltip or enter any custom key',
    category: 'Device Settings',
    requiresPermission: 'writeSecureSettings',
    fields: [
      {
        key: 'preset',
        label: 'Popular Setting Preset',
        type: 'systemSettingPicker',
        defaultValue: '',
        placeholder: 'Browse popular Android settings...',
      },
      {
        key: 'table',
        label: 'Settings Table',
        type: 'select',
        defaultValue: 'global',
        options: [
          { label: 'Global', value: 'global' },
          { label: 'Secure', value: 'secure' },
          { label: 'System', value: 'system' },
        ],
      },
      {
        key: 'key',
        label: 'Setting Key',
        type: 'text',
        defaultValue: '',
        placeholder: 'development_settings_enabled',
        supportsMagicText: true,
      },
      {
        key: 'valueType',
        label: 'Value Type',
        type: 'select',
        defaultValue: 'int',
        options: [
          { label: 'Integer', value: 'int' },
          { label: 'String', value: 'string' },
          { label: 'Float', value: 'float' },
        ],
      },
      {
        key: 'value',
        label: 'Value',
        type: 'text',
        defaultValue: '0',
        placeholder: '0 or 1',
        supportsMagicText: true,
      },
    ],
    summarize: (c) =>
      `${c.presetTitle ? `${String(c.presetTitle)} (` : ''}${String(c.table ?? 'global')}.${String(c.key || 'key')}${c.presetTitle ? ')' : ''} = ${String(c.value ?? '')}`,
  },
  // --- Phase 2 Control Flow & Macro Orchestration ---
  {
    type: 'action.if_clause',
    kind: 'action',
    title: 'If Condition',
    subtitle: 'Run nested actions only when condition passes (auto-adds End If)',
    category: 'Control Flow',
    fields: [
      {
        key: 'conditionType',
        label: 'Condition Type',
        type: 'select',
        defaultValue: 'variable_compare',
        options: [
          { label: 'Variable Compare', value: 'variable_compare' },
          { label: 'Battery Level', value: 'battery_level' },
          { label: 'Charging State', value: 'charging_state' },
          { label: 'Wi-Fi Connected', value: 'wifi_connected' },
          { label: 'Screen On', value: 'screen_state' },
          { label: 'Mode Matches', value: 'mode' },
          { label: 'Stopwatch Seconds', value: 'stopwatch_compare' },
        ],
      },
      { key: 'variableName', label: 'Variable / Stopwatch Name (if applicable)', type: 'text', defaultValue: '' },
      {
        key: 'operator',
        label: 'Operator (Variable / Battery / Stopwatch)',
        type: 'select',
        defaultValue: '==',
        options: [
          { label: '==', value: '==' },
          { label: '!=', value: '!=' },
          { label: '<', value: '<' },
          { label: '<=', value: '<=' },
          { label: '>=', value: '>=' },
          { label: '>', value: '>' },
          { label: 'contains', value: 'contains' },
        ],
      },
      { key: 'value', label: 'Value / Level / Mode / Seconds', type: 'text', defaultValue: '', supportsMagicText: true },
      { key: 'level', label: 'Battery % (if Battery Level)', type: 'number', defaultValue: 20 },
      { key: 'seconds', label: 'Seconds (if Stopwatch)', type: 'number', defaultValue: 60 },
      { key: 'stopwatchName', label: 'Stopwatch Name (if Stopwatch)', type: 'text', defaultValue: '' },
      { key: 'mode', label: 'Mode Name (if Mode Matches)', type: 'text', defaultValue: 'Home' },
      { key: 'negate', label: 'Invert Condition (NOT)', type: 'boolean', defaultValue: false },
    ],
    summarize: (c) => {
      const prefix = c.negate ? 'IF NOT ' : 'IF ';
      const kind = String(c.conditionType ?? 'variable_compare');
      if (kind === 'variable_compare') {
        return `${prefix}${String(c.variableName || 'var')} ${String(c.operator ?? '==')} ${String(c.value ?? '')}`;
      }
      if (kind === 'battery_level') return `${prefix}battery ${String(c.operator ?? '<=')} ${c.level ?? 20}%`;
      if (kind === 'stopwatch_compare') {
        return `${prefix}stopwatch "${String(c.stopwatchName || 'sw')}" ${String(c.operator ?? '>=')} ${c.seconds ?? 60}s`;
      }
      if (kind === 'mode') return `${prefix}mode == "${String(c.mode ?? 'Home')}"`;
      return `${prefix}${kind.replace('_', ' ')}`;
    },
  },
  {
    type: 'action.else_if_clause',
    kind: 'action',
    title: 'Else If Condition',
    subtitle: 'Alternative branch inside an If block',
    category: 'Control Flow',
    fields: [
      {
        key: 'conditionType',
        label: 'Condition Type',
        type: 'select',
        defaultValue: 'variable_compare',
        options: [
          { label: 'Variable Compare', value: 'variable_compare' },
          { label: 'Battery Level', value: 'battery_level' },
          { label: 'Wi-Fi Connected', value: 'wifi_connected' },
          { label: 'Mode Matches', value: 'mode' },
        ],
      },
      { key: 'variableName', label: 'Variable Name', type: 'text', defaultValue: '' },
      {
        key: 'operator',
        label: 'Operator',
        type: 'select',
        defaultValue: '==',
        options: [
          { label: '==', value: '==' },
          { label: '!=', value: '!=' },
          { label: '<', value: '<' },
          { label: '<=', value: '<=' },
          { label: '>=', value: '>=' },
          { label: '>', value: '>' },
        ],
      },
      { key: 'value', label: 'Value', type: 'text', defaultValue: '', supportsMagicText: true },
      { key: 'level', label: 'Battery %', type: 'number', defaultValue: 50 },
      { key: 'mode', label: 'Mode Name', type: 'text', defaultValue: 'Office' },
    ],
    summarize: (c) => `ELSE IF ${String(c.conditionType ?? 'variable_compare')}`,
  },
  {
    type: 'action.else_clause',
    kind: 'action',
    title: 'Else',
    subtitle: 'Fallback branch inside an If block',
    category: 'Control Flow',
    fields: [],
    summarize: () => 'ELSE',
  },
  {
    type: 'action.end_if',
    kind: 'action',
    title: 'End If',
    subtitle: 'Closes an If / Else block',
    category: 'Control Flow',
    fields: [],
    summarize: () => 'END IF',
  },
  {
    type: 'action.loop_repeat',
    kind: 'action',
    title: 'Loop (Repeat N Times)',
    subtitle: 'Repeats nested actions N times (auto-adds End Loop)',
    category: 'Control Flow',
    fields: [
      { key: 'count', label: 'Repeat Count', type: 'text', defaultValue: '3', supportsMagicText: true },
      {
        key: 'indexVariable',
        label: 'Loop Counter Local Variable (optional)',
        type: 'text',
        defaultValue: 'i',
        placeholder: 'i (access via [lv=i])',
      },
    ],
    summarize: (c) => `REPEAT ${String(c.count ?? '3')}x${c.indexVariable ? ` (var: ${String(c.indexVariable)})` : ''}`,
  },
  {
    type: 'action.loop_while',
    kind: 'action',
    title: 'Loop (While Condition)',
    subtitle: 'Repeats while condition holds (auto-adds End Loop)',
    category: 'Control Flow',
    fields: [
      {
        key: 'conditionType',
        label: 'Condition Type',
        type: 'select',
        defaultValue: 'variable_compare',
        options: [
          { label: 'Variable Compare', value: 'variable_compare' },
          { label: 'Charging State', value: 'charging_state' },
          { label: 'Wi-Fi Connected', value: 'wifi_connected' },
          { label: 'Screen On', value: 'screen_state' },
        ],
      },
      { key: 'variableName', label: 'Variable Name', type: 'text', defaultValue: '' },
      {
        key: 'operator',
        label: 'Operator',
        type: 'select',
        defaultValue: '<',
        options: [
          { label: '<', value: '<' },
          { label: '<=', value: '<=' },
          { label: '==', value: '==' },
          { label: '!=', value: '!=' },
          { label: '>', value: '>' },
        ],
      },
      { key: 'value', label: 'Value', type: 'text', defaultValue: '5' },
    ],
    summarize: (c) => `WHILE ${String(c.variableName || c.conditionType || 'condition')} ${String(c.operator ?? '<')} ${String(c.value ?? '')}`,
  },
  {
    type: 'action.end_loop',
    kind: 'action',
    title: 'End Loop',
    subtitle: 'Closes a Repeat or While loop',
    category: 'Control Flow',
    fields: [],
    summarize: () => 'END LOOP',
  },
  {
    type: 'action.break_loop',
    kind: 'action',
    title: 'Break From Loop',
    subtitle: 'Immediately exits the enclosing Loop',
    category: 'Control Flow',
    fields: [],
    summarize: () => 'BREAK LOOP',
  },
  {
    type: 'action.continue_loop',
    kind: 'action',
    title: 'Continue Loop',
    subtitle: 'Skips to the next iteration of the enclosing Loop',
    category: 'Control Flow',
    fields: [],
    summarize: () => 'CONTINUE LOOP',
  },
  {
    type: 'action.wait_until_trigger',
    kind: 'action',
    title: 'Wait Until Trigger',
    subtitle: 'Pause macro until a specified event fires (or timeout)',
    category: 'Control Flow',
    fields: [
      {
        key: 'waitTriggerType',
        label: 'Wait For Event',
        type: 'select',
        defaultValue: 'trigger.app_launched',
        options: [
          { label: 'App Launched / Closed', value: 'trigger.app_launched' },
          { label: 'Screen On / Off / Unlock', value: 'trigger.screen_state' },
          { label: 'Power Connected / Disconnected', value: 'trigger.power_connected' },
          { label: 'Wi-Fi State Change', value: 'trigger.wifi_state' },
          { label: 'Notification Received', value: 'trigger.notification_received' },
          { label: 'Variable Changed', value: 'trigger.variable_changed' },
          { label: 'Mode Changed', value: 'trigger.mode_changed' },
        ],
      },
      {
        key: 'matchValue',
        label: 'Filter Text / Package (optional)',
        type: 'text',
        defaultValue: '',
        placeholder: 'e.g. com.askari or OTP',
        supportsMagicText: true,
      },
      {
        key: 'timeoutSeconds',
        label: 'Timeout Seconds (0 = no timeout)',
        type: 'number',
        defaultValue: 300,
      },
    ],
    summarize: (c) =>
      `Wait for ${String(c.waitTriggerType ?? 'event').replace('trigger.', '')}${c.matchValue ? ` (${String(c.matchValue)})` : ''} • ${c.timeoutSeconds ?? 300}s`,
  },
  {
    type: 'action.stop_macro',
    kind: 'action',
    title: 'Stop / Exit Macro',
    subtitle: 'Immediately ends execution of this macro',
    category: 'Control Flow',
    fields: [],
    summarize: () => 'STOP MACRO',
  },
  {
    type: 'action.run_action_block',
    kind: 'action',
    title: 'Run Action Block',
    subtitle: 'Execute a reusable Action Block with optional input/output vars',
    category: 'Action Blocks & Macros',
    fields: [
      {
        key: 'actionBlockId',
        label: 'Action Block',
        type: 'actionBlockPicker',
        defaultValue: '',
        placeholder: 'Tap to pick an Action Block',
      },
      {
        key: 'inputsJson',
        label: 'Inputs JSON (optional)',
        type: 'multiline',
        defaultValue: '',
        placeholder: '{"message": "Hello [battery]%"}',
        supportsMagicText: true,
      },
      {
        key: 'outputsJson',
        label: 'Output Var Mapping JSON (optional)',
        type: 'multiline',
        defaultValue: '',
        placeholder: '{"blockOutput": "myLocalVar"}',
      },
    ],
    summarize: (c) => `Run Block: ${String(c.actionBlockName || c.actionBlockId || '(none)')}`,
  },
  {
    type: 'action.trigger_macro',
    kind: 'action',
    title: 'Trigger Another Macro',
    subtitle: 'Immediately run another saved macro',
    category: 'Action Blocks & Macros',
    fields: [
      {
        key: 'targetMacroId',
        label: 'Target Macro',
        type: 'macroPicker',
        defaultValue: '',
        placeholder: 'Tap to choose a macro',
      },
    ],
    summarize: (c) => `Trigger: ${String(c.targetMacroName || c.targetMacroId || '(none)')}`,
  },
  {
    type: 'action.toggle_macro',
    kind: 'action',
    title: 'Enable / Disable Macro',
    subtitle: 'Turn another macro On, Off, or Toggle',
    category: 'Action Blocks & Macros',
    fields: [
      {
        key: 'targetMacroId',
        label: 'Target Macro',
        type: 'macroPicker',
        defaultValue: '',
        placeholder: 'Tap to choose a macro',
      },
      {
        key: 'state',
        label: 'Action',
        type: 'select',
        defaultValue: 'toggle',
        options: [
          { label: 'Enable', value: 'enable' },
          { label: 'Disable', value: 'disable' },
          { label: 'Toggle', value: 'toggle' },
        ],
      },
    ],
    summarize: (c) =>
      `${String(c.state ?? 'toggle').toUpperCase()}: ${String(c.targetMacroName || c.targetMacroId || '(none)')}`,
  },
  {
    type: 'action.cancel_macro',
    kind: 'action',
    title: 'Cancel Macro Actions',
    subtitle: 'Stop any currently waiting or running instance of a macro',
    category: 'Action Blocks & Macros',
    fields: [
      {
        key: 'targetMacroId',
        label: 'Target Macro',
        type: 'macroPicker',
        defaultValue: '',
        placeholder: 'Tap to choose a macro',
      },
    ],
    summarize: (c) => `Cancel: ${String(c.targetMacroName || c.targetMacroId || '(none)')}`,
  },
  {
    type: 'action.stopwatch',
    kind: 'action',
    title: 'Stopwatch (Start / Pause / Reset)',
    subtitle: 'Control a named stopwatch for cooldowns or time tracking',
    category: 'Variables & Modes',
    fields: [
      {
        key: 'stopwatchName',
        label: 'Stopwatch Name',
        type: 'text',
        defaultValue: 'cooldown',
        placeholder: 'cooldown / workTimer',
        supportsMagicText: true,
      },
      {
        key: 'operation',
        label: 'Operation',
        type: 'select',
        defaultValue: 'start',
        options: [
          { label: 'Start', value: 'start' },
          { label: 'Pause', value: 'pause' },
          { label: 'Reset (0s)', value: 'reset' },
          { label: 'Reset & Start', value: 'restart' },
        ],
      },
    ],
    summarize: (c) => `Stopwatch "${String(c.stopwatchName || 'default')}" -> ${String(c.operation ?? 'start')}`,
  },
  // --- Phase 3 Actions ---
  {
    type: 'action.media_control',
    kind: 'action',
    title: 'Media Control (Play / Pause / Skip)',
    subtitle: 'Control Spotify, YouTube Music, or any active media player',
    category: 'Volume & Audio',
    fields: [
      {
        key: 'command',
        label: 'Command',
        type: 'select',
        defaultValue: 'play_pause',
        options: [
          { label: 'Play / Pause', value: 'play_pause' },
          { label: 'Next Track', value: 'next' },
          { label: 'Previous Track', value: 'previous' },
          { label: 'Play', value: 'play' },
          { label: 'Pause', value: 'pause' },
          { label: 'Stop', value: 'stop' },
        ],
      },
    ],
    summarize: (c) => `Media: ${String(c.command ?? 'play_pause').replace('_', ' ')}`,
  },
  {
    type: 'action.play_sound',
    kind: 'action',
    title: 'Play Alert Sound',
    subtitle: 'Play system notification, ringtone, or alarm chime',
    category: 'Volume & Audio',
    fields: [
      {
        key: 'soundType',
        label: 'Sound Type',
        type: 'select',
        defaultValue: 'notification',
        options: [
          { label: 'Notification Chime', value: 'notification' },
          { label: 'Alarm Tone', value: 'alarm' },
          { label: 'Ringtone', value: 'ringtone' },
        ],
      },
    ],
    summarize: (c) => `Play ${String(c.soundType ?? 'notification')} sound`,
  },
  {
    type: 'action.clear_notifications',
    kind: 'action',
    title: 'Clear Notifications',
    subtitle: 'Dismiss notifications from selected apps or matching a keyword',
    category: 'Notifications',
    requiresPermission: 'notificationListener',
    fields: [
      {
        key: 'packageNames',
        label: 'Filter Apps (optional, blank = all)',
        type: 'appPicker',
        defaultValue: [],
        placeholder: 'All apps (tap to pick specific apps)',
        allowEmpty: true,
        multiSelect: true,
      },
      {
        key: 'keyword',
        label: 'Contains Text (optional)',
        type: 'text',
        defaultValue: '',
        placeholder: 'Promo, sale, etc.',
        supportsMagicText: true,
      },
    ],
    summarize: (c) => (c.keyword ? `Clear matching "${String(c.keyword)}"` : 'Clear notifications'),
  },
  {
    type: 'action.set_clipboard',
    kind: 'action',
    title: 'Set Clipboard Text',
    subtitle: 'Copy text or Magic Text directly to system clipboard',
    category: 'Device Actions',
    fields: [
      {
        key: 'text',
        label: 'Clipboard Content',
        type: 'multiline',
        defaultValue: '',
        placeholder: 'Text to copy (supports Magic Text)',
        supportsMagicText: true,
      },
    ],
    summarize: (c) => `Copy "${String(c.text ?? '').slice(0, 32)}"`,
  },
  {
    type: 'action.screen_timeout',
    kind: 'action',
    title: 'Set Screen Timeout',
    subtitle: 'Change display sleep duration (15s to 30m)',
    category: 'Screen & Display',
    requiresPermission: 'writeSettings',
    fields: [
      {
        key: 'seconds',
        label: 'Timeout',
        type: 'select',
        defaultValue: '60',
        options: [
          { label: '15 sec', value: '15' },
          { label: '30 sec', value: '30' },
          { label: '1 min', value: '60' },
          { label: '2 min', value: '120' },
          { label: '5 min', value: '300' },
          { label: '10 min', value: '600' },
          { label: '30 min', value: '1800' },
        ],
      },
    ],
    summarize: (c) => `Screen timeout -> ${c.seconds ?? 60}s`,
  },
  {
    type: 'action.auto_rotate',
    kind: 'action',
    title: 'Auto-Rotate Screen',
    subtitle: 'Turn screen auto-rotation On, Off, or Toggle',
    category: 'Screen & Display',
    requiresPermission: 'writeSettings',
    fields: [
      {
        key: 'state',
        label: 'Auto-Rotate',
        type: 'select',
        defaultValue: 'toggle',
        options: [
          { label: 'Turn On', value: 'on' },
          { label: 'Turn Off (Lock)', value: 'off' },
          { label: 'Toggle', value: 'toggle' },
        ],
      },
    ],
    summarize: (c) => `Auto-Rotate -> ${String(c.state ?? 'toggle').toUpperCase()}`,
  },
  {
    type: 'action.keep_awake',
    kind: 'action',
    title: 'Keep Screen Awake',
    subtitle: 'Hold screen awake for N seconds (0 = release lock)',
    category: 'Screen & Display',
    fields: [
      {
        key: 'seconds',
        label: 'Duration Seconds (0 = release)',
        type: 'number',
        defaultValue: 300,
      },
    ],
    summarize: (c) => (Number(c.seconds) === 0 ? 'Release Keep Awake' : `Keep awake ${c.seconds ?? 300}s`),
  },
  {
    type: 'action.wake_on_lan',
    kind: 'action',
    title: 'Wake-on-LAN (Magic Packet)',
    subtitle: 'Wake a PC, Mac, or NAS on your local Wi-Fi network',
    category: 'Connectivity & Network',
    fields: [
      {
        key: 'macAddress',
        label: 'Target MAC Address',
        type: 'text',
        defaultValue: '',
        placeholder: 'AA:BB:CC:DD:EE:FF',
        supportsMagicText: true,
      },
      {
        key: 'broadcastIp',
        label: 'Broadcast IP (optional)',
        type: 'text',
        defaultValue: '255.255.255.255',
        placeholder: '255.255.255.255',
      },
    ],
    summarize: (c) => (c.macAddress ? `Wake ${String(c.macAddress)}` : 'Send Wake-on-LAN packet'),
  },
  {
    type: 'action.file_operation',
    kind: 'action',
    title: 'File Operation (Read / Write / Append / Delete)',
    subtitle: 'Store logs or data in MacroForge Documents folder',
    category: 'Files & Intents',
    fields: [
      {
        key: 'operation',
        label: 'Operation',
        type: 'select',
        defaultValue: 'append',
        options: [
          { label: 'Write (Overwrite)', value: 'write' },
          { label: 'Append Line', value: 'append' },
          { label: 'Read into Variable', value: 'read' },
          { label: 'Delete File', value: 'delete' },
        ],
      },
      {
        key: 'fileName',
        label: 'File Name',
        type: 'text',
        defaultValue: 'macro_log.txt',
        supportsMagicText: true,
      },
      {
        key: 'content',
        label: 'Text Content (Write / Append)',
        type: 'multiline',
        defaultValue: '[date] [hour]:[minute] - [macro_name]',
        supportsMagicText: true,
      },
      {
        key: 'saveToVariable',
        label: 'Save to Global Variable (Read)',
        type: 'text',
        defaultValue: '',
        placeholder: 'fileText',
      },
    ],
    summarize: (c) => `File ${String(c.operation ?? 'append')}: ${String(c.fileName ?? 'notes.txt')}`,
  },
  {
    type: 'action.send_intent',
    kind: 'action',
    title: 'Send Android Intent',
    subtitle: 'Broadcast or launch an Activity with custom action & JSON extras',
    category: 'Files & Intents',
    fields: [
      {
        key: 'target',
        label: 'Target Type',
        type: 'select',
        defaultValue: 'broadcast',
        options: [
          { label: 'Broadcast', value: 'broadcast' },
          { label: 'Start Activity', value: 'activity' },
        ],
      },
      {
        key: 'intentAction',
        label: 'Intent Action',
        type: 'text',
        defaultValue: '',
        placeholder: 'android.intent.action.VIEW',
        supportsMagicText: true,
      },
      {
        key: 'packageName',
        label: 'Target Package (optional)',
        type: 'text',
        defaultValue: '',
      },
      {
        key: 'extrasJson',
        label: 'Extras JSON (optional)',
        type: 'multiline',
        defaultValue: '',
        placeholder: '{"key": "value"}',
        supportsMagicText: true,
      },
    ],
    summarize: (c) => `Intent (${String(c.target ?? 'broadcast')}): ${String(c.intentAction || '(none)')}`,
  },
  // --- Phase 5 Location & Media Actions ---
  {
    type: 'action.get_location',
    kind: 'action',
    title: 'Get Current GPS Location',
    subtitle: 'Updates [last_loc_latlong] and optionally saves coordinates to a variable',
    category: 'Location & Media',
    requiresPermission: 'location',
    fields: [
      {
        key: 'saveToVariable',
        label: 'Save Lat,Lng to Global Variable (optional)',
        type: 'text',
        defaultValue: 'myLocation',
        placeholder: 'myLocation',
      },
    ],
    summarize: (c) =>
      c.saveToVariable ? `Get GPS -> [v=${String(c.saveToVariable)}]` : 'Refresh GPS location',
  },
  {
    type: 'action.record_audio',
    kind: 'action',
    title: 'Record Microphone Audio',
    subtitle: 'Records .m4a audio clip to MacroForge Documents/Recordings',
    category: 'Location & Media',
    requiresPermission: 'microphone',
    fields: [
      {
        key: 'operation',
        label: 'Action',
        type: 'select',
        defaultValue: 'start',
        options: [
          { label: 'Start Recording', value: 'start' },
          { label: 'Stop Active Recording', value: 'stop' },
        ],
      },
      {
        key: 'durationSeconds',
        label: 'Duration Seconds (3-600)',
        type: 'number',
        defaultValue: 15,
      },
    ],
    summarize: (c) =>
      c.operation === 'stop' ? 'Stop audio recording' : `Record audio (${c.durationSeconds ?? 15}s)`,
  },
  {
    type: 'action.open_android_settings',
    kind: 'action',
    title: 'Open Hidden Android Settings',
    subtitle: 'Jump straight to Developer Options, System Navigation, Modes, DNS, etc.',
    category: 'System & Shortcuts',
    fields: [
      {
        key: 'settingsAction',
        label: 'Android Settings Screen',
        type: 'select',
        defaultValue: 'android.settings.APPLICATION_DEVELOPMENT_SETTINGS',
        options: [
          { label: 'Developer Options', value: 'android.settings.APPLICATION_DEVELOPMENT_SETTINGS' },
          { label: 'System Navigation Bar (Gesture / 3-Button)', value: 'com.android.settings.NAVIGATION_MODE_SETTINGS' },
          { label: 'Notification History', value: 'android.settings.NOTIFICATION_HISTORY' },
          { label: 'Android Modes & Rules', value: 'android.settings.AUTOMATIC_ZEN_RULE_SETTINGS' },
          { label: 'Network & Private DNS', value: 'android.settings.WIRELESS_SETTINGS' },
          { label: 'Hotspot & Tethering', value: 'android.settings.TETHER_SETTINGS' },
          { label: 'Accessibility Services', value: 'android.settings.ACCESSIBILITY_SETTINGS' },
          { label: 'Usage Access', value: 'android.settings.USAGE_ACCESS_SETTINGS' },
          { label: 'All Files Access', value: 'android.settings.MANAGE_ALL_FILES_ACCESS_PERMISSION' },
          { label: 'Internal Storage', value: 'android.settings.INTERNAL_STORAGE_SETTINGS' },
          { label: 'Display & Screen', value: 'android.settings.DISPLAY_SETTINGS' },
          { label: 'Sound & Vibration', value: 'android.settings.SOUND_SETTINGS' },
        ],
      },
      {
        key: 'settingsComponent',
        label: 'Custom Activity Component (optional, pkg/.Activity)',
        type: 'text',
        defaultValue: '',
        placeholder: 'com.android.settings/.Settings$GestureNavigationSettingsActivity',
      },
    ],
    summarize: (c) => {
      const comp = String(c.settingsComponent || '').trim();
      if (comp) return `Open ${comp.split('.').pop()}`;
      return `Open ${String(c.settingsAction || 'Settings').split('.').pop()}`;
    },
  },
  {
    type: 'action.refresh_widgets',
    kind: 'action',
    title: 'Refresh Home Screen Widgets',
    subtitle: 'Immediately redraw all MacroForge Control Panel, Clock & Live Status widgets',
    category: 'System & Shortcuts',
    fields: [],
    summarize: () => 'Refresh all Home Screen widgets',
  },
  {
    type: 'action.run_linux_command',
    kind: 'action',
    title: 'Run Linux Command (Alpine)',
    subtitle: 'Execute a shell/Python/Git command inside Alpine Linux and optionally save output',
    category: 'System & Shortcuts',
    fields: [
      {
        key: 'command',
        label: 'Linux Command',
        type: 'text',
        defaultValue: '',
        placeholder: 'e.g., python3 /sdcard/script.py or uname -a',
        supportsMagicText: true,
      },
      {
        key: 'workDir',
        label: 'Working Directory',
        type: 'text',
        defaultValue: '/root',
        placeholder: '/root or /sdcard',
      },
      {
        key: 'saveToVariable',
        label: 'Save Output to Variable (Optional)',
        type: 'text',
        defaultValue: '',
        placeholder: 'e.g., linux_out',
      },
      {
        key: 'timeoutSeconds',
        label: 'Timeout (seconds)',
        type: 'number',
        defaultValue: 30,
        placeholder: '30',
      },
    ],
    summarize: (c) => {
      const cmd = String(c.command ?? '').trim();
      return cmd ? `Linux: ${cmd.slice(0, 32)}` : 'Run Linux command';
    },
  },
];

export const CONSTRAINT_DESCRIPTORS: ComponentDescriptor[] = [
  {
    type: 'constraint.charging_state',
    kind: 'constraint',
    title: 'Charging State',
    subtitle: 'Only run while charging or on battery',
    category: 'Battery & Power',
    fields: [
      { key: 'isCharging', label: 'Device Must Be Charging', type: 'boolean', defaultValue: true },
    ],
    summarize: (c) => (c.isCharging ? 'While charging' : 'Not charging'),
  },
  {
    type: 'constraint.battery_level',
    kind: 'constraint',
    title: 'Battery Level',
    subtitle: 'Check current battery percentage',
    category: 'Battery & Power',
    fields: [
      {
        key: 'operator',
        label: 'Operator',
        type: 'select',
        defaultValue: '<=',
        options: [
          { label: '< Less than', value: '<' },
          { label: '<= At most', value: '<=' },
          { label: '== Equals', value: '==' },
          { label: '>= At least', value: '>=' },
          { label: '> Greater than', value: '>' },
        ],
      },
      { key: 'level', label: 'Battery %', type: 'number', defaultValue: 30 },
    ],
    summarize: (c) => `Battery ${String(c.operator ?? '<=')} ${c.level ?? 30}%`,
  },
  {
    type: 'constraint.time_range',
    kind: 'constraint',
    title: 'Time Window',
    subtitle: 'Only run between start and end time (supports overnight)',
    category: 'Date & Time',
    fields: [
      { key: 'startHour', label: 'Start Hour (0-23)', type: 'number', defaultValue: 22 },
      { key: 'startMinute', label: 'Start Minute (0-59)', type: 'number', defaultValue: 0 },
      { key: 'endHour', label: 'End Hour (0-23)', type: 'number', defaultValue: 7 },
      { key: 'endMinute', label: 'End Minute (0-59)', type: 'number', defaultValue: 0 },
    ],
    summarize: (c) => {
      const sh = String(c.startHour ?? 22).padStart(2, '0');
      const sm = String(c.startMinute ?? 0).padStart(2, '0');
      const eh = String(c.endHour ?? 7).padStart(2, '0');
      const em = String(c.endMinute ?? 0).padStart(2, '0');
      return `${sh}:${sm} – ${eh}:${em}`;
    },
  },
  {
    type: 'constraint.screen_state',
    kind: 'constraint',
    title: 'Screen On / Off',
    subtitle: 'Check whether screen is currently awake',
    category: 'Device State',
    fields: [{ key: 'screenOn', label: 'Screen Must Be On', type: 'boolean', defaultValue: true }],
    summarize: (c) => (c.screenOn ? 'Screen is ON' : 'Screen is OFF'),
  },
  {
    type: 'constraint.wifi_connected',
    kind: 'constraint',
    title: 'Wi-Fi Connected',
    subtitle: 'Check current Wi-Fi connectivity',
    category: 'Connectivity',
    fields: [{ key: 'connected', label: 'Wi-Fi Must Be Connected', type: 'boolean', defaultValue: true }],
    summarize: (c) => (c.connected ? 'Wi-Fi connected' : 'Wi-Fi disconnected'),
  },
  {
    type: 'constraint.dnd_state',
    kind: 'constraint',
    title: 'Do Not Disturb State',
    subtitle: 'Check whether DND is active',
    category: 'Device State',
    fields: [{ key: 'active', label: 'DND Must Be Active', type: 'boolean', defaultValue: false }],
    summarize: (c) => (c.active ? 'DND active' : 'DND inactive'),
  },
  {
    type: 'constraint.variable_compare',
    kind: 'constraint',
    title: 'Compare Variable',
    subtitle: 'Compare a global or local variable against a value',
    category: 'Variables & Modes',
    fields: [
      { key: 'variableName', label: 'Variable Name', type: 'text', defaultValue: '' },
      {
        key: 'operator',
        label: 'Operator',
        type: 'select',
        defaultValue: '==',
        options: [
          { label: '== Equals', value: '==' },
          { label: '!= Not equals', value: '!=' },
          { label: 'contains', value: 'contains' },
          { label: '> Greater than', value: '>' },
          { label: '< Less than', value: '<' },
        ],
      },
      { key: 'value', label: 'Expected Value', type: 'text', defaultValue: '' },
    ],
    summarize: (c) => `${String(c.variableName || 'var')} ${String(c.operator ?? '==')} ${String(c.value ?? '')}`,
  },
  {
    type: 'constraint.mode',
    kind: 'constraint',
    title: 'Device / MacroForge Mode',
    subtitle: 'Only run when in a specific Device or MacroForge mode',
    category: 'Variables & Modes',
    fields: [
      {
        key: 'mode',
        label: 'Mode',
        type: 'modePicker',
        defaultValue: 'Office',
        placeholder: 'Tap to pick mode',
      },
      { key: 'invert', label: 'Invert (NOT in this mode)', type: 'boolean', defaultValue: false },
    ],
    summarize: (c) => `${c.invert ? 'Not in' : 'In'} mode "${String(c.mode ?? 'Office')}"`,
  },
  {
    type: 'constraint.stopwatch_compare',
    kind: 'constraint',
    title: 'Stopwatch Elapsed Time',
    subtitle: 'Great for cooldowns (e.g., only run if >= 300 seconds elapsed)',
    category: 'Variables & Modes',
    fields: [
      { key: 'stopwatchName', label: 'Stopwatch Name', type: 'text', defaultValue: 'cooldown' },
      {
        key: 'operator',
        label: 'Operator',
        type: 'select',
        defaultValue: '>=',
        options: [
          { label: '>= At least', value: '>=' },
          { label: '> Greater than', value: '>' },
          { label: '<= At most', value: '<=' },
          { label: '< Less than', value: '<' },
        ],
      },
      { key: 'seconds', label: 'Seconds', type: 'number', defaultValue: 60 },
    ],
    summarize: (c) =>
      `Stopwatch "${String(c.stopwatchName || 'sw')}" ${String(c.operator ?? '>=')} ${c.seconds ?? 60}s`,
  },
  // --- Phase 3 Constraints ---
  {
    type: 'constraint.wifi_ssid',
    kind: 'constraint',
    title: 'Wi-Fi Network (SSID)',
    subtitle: 'Only run when connected (or not connected) to specific Wi-Fi',
    category: 'Connectivity',
    requiresPermission: 'location',
    fields: [
      {
        key: 'ssid',
        label: 'Wi-Fi Networks (multi-select)',
        type: 'wifiPicker',
        defaultValue: '',
        placeholder: 'Tap to pick Wi-Fi networks',
      },
      { key: 'invert', label: 'Invert (NOT connected to these SSIDs)', type: 'boolean', defaultValue: false },
    ],
    summarize: (c) => `${c.invert ? 'Not on' : 'On'} Wi-Fi "${String(c.ssid || '*')}"`,
  },
  {
    type: 'constraint.day_of_week',
    kind: 'constraint',
    title: 'Days of Week',
    subtitle: 'Restrict macro to specific weekdays (e.g., Mon–Fri for Office)',
    category: 'Date & Time',
    fields: [
      {
        key: 'days',
        label: 'Allowed Days (comma-separated)',
        type: 'text',
        defaultValue: 'Mon,Tue,Wed,Thu,Fri',
        placeholder: 'Mon,Tue,Wed,Thu,Fri',
      },
    ],
    summarize: (c) => `Days: ${String(c.days ?? 'Mon,Tue,Wed,Thu,Fri')}`,
  },
  {
    type: 'constraint.bluetooth_state',
    kind: 'constraint',
    title: 'Bluetooth On / Off',
    subtitle: 'Check whether Bluetooth radio is enabled',
    category: 'Connectivity',
    fields: [{ key: 'enabled', label: 'Bluetooth Must Be ON', type: 'boolean', defaultValue: true }],
    summarize: (c) => (c.enabled ? 'Bluetooth ON' : 'Bluetooth OFF'),
  },
  {
    type: 'constraint.power_saver',
    kind: 'constraint',
    title: 'Battery Saver State',
    subtitle: 'Check whether Battery Saver is active',
    category: 'Battery & Power',
    fields: [{ key: 'active', label: 'Battery Saver Must Be Active', type: 'boolean', defaultValue: false }],
    summarize: (c) => (c.active ? 'Battery Saver ON' : 'Battery Saver OFF'),
  },
  {
    type: 'constraint.airplane_mode',
    kind: 'constraint',
    title: 'Airplane Mode State',
    subtitle: 'Check whether Airplane Mode is active',
    category: 'Device State',
    fields: [{ key: 'active', label: 'Airplane Mode Must Be Active', type: 'boolean', defaultValue: false }],
    summarize: (c) => (c.active ? 'Airplane Mode ON' : 'Airplane Mode OFF'),
  },
  {
    type: 'constraint.foreground_app',
    kind: 'constraint',
    title: 'Application Running in Foreground',
    subtitle: 'Banking-safe check via Usage Access (supports multi-select)',
    category: 'Applications',
    requiresPermission: 'usageStats',
    fields: [
      {
        key: 'packageNames',
        label: 'Applications',
        type: 'appPicker',
        defaultValue: [],
        placeholder: 'Tap to choose apps',
        multiSelect: true,
      },
      { key: 'invert', label: 'Invert (NOT in foreground)', type: 'boolean', defaultValue: false },
    ],
    summarize: (c) => {
      const labels = Array.isArray(c.appLabels) ? (c.appLabels as string[]) : [];
      const names = labels.length > 0 ? labels.slice(0, 2).join(', ') : 'selected apps';
      return `${c.invert ? 'Not in' : 'In'} ${names}`;
    },
  },
  {
    type: 'constraint.geofence',
    kind: 'constraint',
    title: 'Geofence Zone (Inside / Outside)',
    subtitle: 'Only run when currently inside or outside a saved GPS zone',
    category: 'Location & NFC',
    requiresPermission: 'location',
    fields: [
      {
        key: 'geofenceId',
        label: 'Geofence Zone',
        type: 'geofencePicker',
        defaultValue: '',
        placeholder: 'Tap to choose Geofence Zone',
      },
      {
        key: 'state',
        label: 'Position',
        type: 'select',
        defaultValue: 'inside',
        options: [
          { label: 'Inside Zone', value: 'inside' },
          { label: 'Outside Zone', value: 'outside' },
        ],
      },
    ],
    summarize: (c) =>
      `${c.state === 'outside' ? 'Outside' : 'Inside'} "${String(c.geofenceName || c.geofenceId || 'zone')}"`,
  },
];

export const ALL_DESCRIPTORS: ComponentDescriptor[] = [
  ...TRIGGER_DESCRIPTORS,
  ...ACTION_DESCRIPTORS,
  ...CONSTRAINT_DESCRIPTORS,
];

export function getDescriptorsByKind(kind: ComponentKind): ComponentDescriptor[] {
  if (kind === 'trigger') return TRIGGER_DESCRIPTORS;
  if (kind === 'action') return ACTION_DESCRIPTORS;
  return CONSTRAINT_DESCRIPTORS;
}

export function findDescriptor(type: string): ComponentDescriptor | undefined {
  return ALL_DESCRIPTORS.find((d) => d.type === type);
}

export function buildDefaultConfig(descriptor: ComponentDescriptor): Record<string, unknown> {
  const cfg: Record<string, unknown> = {};
  for (const field of descriptor.fields) {
    cfg[field.key] = field.defaultValue;
  }
  return cfg;
}
