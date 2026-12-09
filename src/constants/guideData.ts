import { PermissionStatuses } from '../types/macro';

export interface GuideConcept {
  id: string;
  badge: string;
  title: string;
  summary: string;
  example: string;
}

export interface StarterRecipe {
  id: string;
  title: string;
  trigger: string;
  constraint?: string;
  actions: string;
}

export interface ComponentGuideExtra {
  howItWorks: string;
  example?: string;
  tip?: string;
}

export interface MagicTextGuideItem {
  token: string;
  category: 'Time & Date' | 'Device & Network' | 'Notifications & Apps' | 'Location & NFC' | 'Variables & Math';
  description: string;
  exampleOutput: string;
}

export const PERMISSION_LABELS: Record<keyof PermissionStatuses, string> = {
  notifications: 'Notifications',
  batteryOptimization: 'Unrestricted Battery',
  dndAccess: 'Do Not Disturb Access',
  writeSettings: 'Modify System Settings',
  usageStats: 'Usage Access',
  notificationListener: 'Notification Access',
  accessibility: 'Accessibility Service',
  exactAlarm: 'Exact Alarms',
  location: 'Location Permission',
  backgroundLocation: 'Background Location',
  bluetooth: 'Nearby Devices (Bluetooth)',
  overlay: 'Display Over Other Apps',
  microphone: 'Microphone',
  allFiles: 'All Files Access',
  writeSecureSettings: 'ADB WRITE_SECURE_SETTINGS',
};

export const CORE_CONCEPTS: GuideConcept[] = [
  {
    id: 'flow',
    badge: 'CORE FLOW',
    title: 'Trigger → Constraints → Actions',
    summary:
      'A Macro wakes up when any of its Triggers happen. It checks your Constraints (optional rules). If they pass, it runs your Actions top-to-bottom.',
    example: 'Trigger: Office Wi-Fi Connected → Constraint: Mon–Fri → Action: Set Mode to Office.',
  },
  {
    id: 'trigger_binding',
    badge: 'MULTI-TRIGGER',
    title: 'Trigger-Specific Actions (Only on)',
    summary:
      'When a macro has 2 or more triggers, tap any action to bind it to one specific trigger. That lets one macro handle both "enter" and "exit" states cleanly.',
    example:
      'Trigger 1: Wi-Fi Connected → Action 1 (Only on Connected): Office Mode. Trigger 2: Wi-Fi Disconnected → Action 2 (Only on Disconnected): Standard Mode.',
  },
  {
    id: 'variables',
    badge: 'STATE',
    title: 'Global & Local Variables',
    summary:
      'Global variables ([v=name]) are shared across all macros and persist after reboot. Local variables ([lv=name]) live inside a single macro run for temporary calculations.',
    example: 'Set [v=isAtOffice] to true on arrival, then check it in other macros.',
  },
  {
    id: 'modes',
    badge: 'PROFILES',
    title: 'Device & Android System Modes',
    summary:
      'MacroForge Modes (Standard, Office, Home, Night, Driving, or custom) sync directly with Android System Modes & Do Not Disturb when DND Access is granted.',
    example: 'Set Mode → Office turns on the real Android "Office" mode in Quick Settings.',
  },
  {
    id: 'banking',
    badge: 'SAFETY',
    title: 'Banking Mode (Anti-Block Protection)',
    summary:
      'Many banking apps refuse to open if Accessibility or Developer Options are ON. Banking Mode pauses MacroForge Accessibility automatically when you open protected apps.',
    example: 'Add your banking apps in Settings → Banking Mode, or pin a 1-tap Dev Options toggle macro.',
  },
  {
    id: 'blocks',
    badge: 'REUSABLE',
    title: 'Action Blocks & Control Flow',
    summary:
      'Action Blocks are reusable mini-routines you can call from multiple macros with inputs and outputs. Use If / Else / Loop actions to add smart branching.',
    example: 'Build one "Quiet Routine" Action Block and call it from Night, Office, and Meeting macros.',
  },
];

export const STARTER_RECIPES: StarterRecipe[] = [
  {
    id: 'office_wifi',
    title: 'Auto Office Mode on Office Wi-Fi',
    trigger: '1) Wi-Fi Connected (Office SSIDs)  •  2) Wi-Fi Disconnected (Office SSIDs)',
    constraint: 'Days of Week: Mon–Fri (optional)',
    actions:
      'Action 1 (Only on Connected): Set Mode → Office  •  Action 2 (Only on Disconnected): Set Mode → Standard',
  },
  {
    id: 'flip_mute',
    title: 'Flip Phone Face-Down to Silence',
    trigger: 'Flip Device (Face Down)',
    actions: 'Ringer & DND → Vibrate Only  •  Vibrate Device → Short Buzz',
  },
  {
    id: 'night_charge',
    title: 'Night Charging Silent Mode',
    trigger: 'Power Connected (Charger Connected)',
    constraint: 'Time Window: 22:00 – 07:00',
    actions: 'Set Mode → Night  •  Set Brightness → 10%',
  },
  {
    id: 'banking_shortcut',
    title: '1-Tap Safe Banking Toggle',
    trigger: 'Manual / Pinned Home Screen Shortcut',
    actions: 'Developer Options → Off (also turns off USB/Wireless ADB)  •  Banking Mode → Enter',
  },
];

export const COMPONENT_GUIDE_EXTRAS: Record<string, ComponentGuideExtra> = {
  'trigger.wifi_state': {
    howItWorks:
      'Listens to Android network changes and matches the connected or disconnected Wi-Fi SSID against one or more selected network names.',
    example: 'Select both your 5G and 2.4G office routers so switching bands keeps Office mode active.',
    tip: 'Android hides Wi-Fi names when Phone Location is turned OFF. Keep Location ON for SSID triggers.',
  },
  'trigger.app_launched': {
    howItWorks:
      'Uses Android Usage Access (no Accessibility needed!) to detect when selected apps enter or leave the foreground.',
    example: 'Raise brightness when YouTube opens, or auto-enter Banking Mode for bank apps.',
    tip: '100% banking-safe because it does not require Accessibility Service.',
  },
  'trigger.geofence': {
    howItWorks:
      'Monitors saved GPS zones (from Settings → Geofence Zones) and triggers when you enter or exit the radius.',
    example: 'Switch to Home Mode when entering your Home geofence even before Wi-Fi connects.',
    tip: 'Grant Background Location ("Allow all the time") for reliable background zone triggers.',
  },
  'trigger.nfc_tag': {
    howItWorks:
      'Triggers instantly when you tap a physical NFC sticker or card to the back of your phone.',
    example: 'Stick an NFC tag on your car mount to launch Maps and turn up media volume.',
    tip: 'Tap any new NFC tag once and check the Logs tab to copy its exact Tag UID.',
  },
  'trigger.webhook': {
    howItWorks:
      'Runs a lightweight HTTP server on port 8787 on your phone so your Mac, PC, or smart home can trigger macros over local Wi-Fi.',
    example: 'curl "http://<phone-ip>:8787/alert?msg=BuildDone" to trigger a notification.',
    tip: 'Read incoming data with [wh_endpoint], [wh_query], and [wh_body].',
  },
  'trigger.notification_received': {
    howItWorks:
      'Watches incoming Android notifications and filters by selected apps and/or text keywords.',
    example: 'Auto-read urgent messages aloud or copy OTP codes from SMS notifications.',
    tip: 'Use [not_title], [not_text], and [not_app] in your actions.',
  },
  'trigger.shake_device': {
    howItWorks:
      'Activates the accelerometer only when a Shake macro is enabled (zero battery use otherwise).',
    example: 'Shake your phone to toggle the camera flashlight on or off.',
  },
  'trigger.flip_device': {
    howItWorks:
      'Detects when the phone is placed screen-down on a flat surface or picked back up.',
    example: 'Flip phone face-down during a meeting to switch to Vibrate or DND.',
  },
  'action.set_mode': {
    howItWorks:
      'Switches MacroForge mode AND activates/deactivates a real Android System Mode in Pixel Settings & Quick Settings.',
    example: 'Set to "Office" when arriving at work, and "Standard" when leaving to turn DND off.',
    tip: 'Requires Do Not Disturb Access in Settings → Permissions.',
  },
  'action.set_variable': {
    howItWorks:
      'Creates or updates a Global or Local variable. Supports Set, Add, Subtract, Toggle (boolean), and Append (text).',
    example: 'Increment dailyTriggerCount by 1, or set isAtOffice to true.',
  },
  'action.developer_options': {
    howItWorks:
      'Toggles Android Developer Options along with USB Debugging and Wireless Debugging (remembers Wireless Debugging to restore it cleanly).',
    example: 'Turn Developer Options OFF before opening banking apps, and back ON afterward.',
    tip: 'Requires one-time ADB WRITE_SECURE_SETTINGS permission (no root needed).',
  },
  'action.banking_mode': {
    howItWorks:
      'Immediately pauses MacroForge Accessibility Service via Android disableSelf() so strict banking apps do not block you, and can auto-restore it when exiting.',
    example: 'Combine with Developer Options OFF in a 1-tap Home Screen shortcut.',
  },
  'action.system_setting': {
    howItWorks:
      'Reads or writes Android System, Secure, or Global settings using curated presets (DNS, animations, dark mode, stay awake, etc.).',
    example: 'Toggle Private DNS or disable window animations for snappy speed.',
    tip: 'Secure and Global settings require the one-time ADB WRITE_SECURE_SETTINGS grant.',
  },
  'action.if_clause': {
    howItWorks:
      'Starts a conditional block. Actions between If and End If run only when the condition is true. Pair with Else If and Else for multi-way branching.',
    example: 'If [v=isAtOffice] == true → Set Volume 10% → Else → Set Volume 70% → End If.',
  },
  'action.loop_repeat': {
    howItWorks:
      'Repeats all actions between Loop Repeat and End Loop a fixed number of times (with optional index variable).',
    example: 'Flash the torch 3 times with a 0.5s Wait inside the loop.',
  },
  'action.wait_until_trigger': {
    howItWorks:
      'Pauses the current macro mid-run until another specific event occurs (or a timeout expires), then continues the remaining actions.',
    example: 'Open a banking app → Wait Until App Closed → restore Developer Options automatically.',
  },
  'action.run_action_block': {
    howItWorks:
      'Calls a reusable Action Block subroutine, passing optional input variables and receiving output variables back.',
    example: 'Call your "Notify Summary" block from multiple macros without duplicating actions.',
  },
  'constraint.wifi_ssid': {
    howItWorks:
      'Checks whether you are currently connected to (or NOT connected to) specific Wi-Fi networks before allowing a macro to run.',
    example: 'Only run a loud morning alarm reminder when on Home Wi-Fi.',
  },
  'constraint.day_of_week': {
    howItWorks:
      'Restricts a macro to selected weekdays (Mon, Tue, Wed, Thu, Fri, Sat, Sun).',
    example: 'Only activate Office Mode Monday through Friday.',
  },
  'constraint.time_range': {
    howItWorks:
      'Allows a macro only inside a start–end time window. Automatically handles overnight spans like 22:00 – 07:00.',
    example: 'Only dim screen brightness when plugging in charger between 22:00 and 07:00.',
  },
  'constraint.variable_compare': {
    howItWorks:
      'Checks a Global or Local variable against an expected value using ==, !=, contains, >, or <.',
    example: 'Only alert if dailyTriggerCount < 3 or isAtOffice == false.',
  },
  'constraint.stopwatch_compare': {
    howItWorks:
      'Checks how many seconds have elapsed on a named Stopwatch — ideal for preventing a macro from firing too often (cooldowns).',
    example: 'Only run if Stopwatch "alertCooldown" >= 300 seconds, then Reset the stopwatch in actions.',
  },
};

export const MAGIC_TEXT_GUIDE: MagicTextGuideItem[] = [
  {
    token: '[hour]:[minute]',
    category: 'Time & Date',
    description: 'Current 24-hour clock time (also supports [hour12] and [second]).',
    exampleOutput: '15:30',
  },
  {
    token: '[date]',
    category: 'Time & Date',
    description: 'Today’s calendar date in YYYY-MM-DD format.',
    exampleOutput: '2026-12-09',
  },
  {
    token: '[day_of_week]',
    category: 'Time & Date',
    description: 'Full name of the current weekday.',
    exampleOutput: 'Wednesday',
  },
  {
    token: '[battery]',
    category: 'Device & Network',
    description: 'Current battery percentage (0–100). Pair with [is_charging] (true/false).',
    exampleOutput: '84',
  },
  {
    token: '[mode]',
    category: 'Device & Network',
    description: 'Active MacroForge / Device Mode name.',
    exampleOutput: 'Office',
  },
  {
    token: '[wifi_ssid]',
    category: 'Device & Network',
    description: 'Currently connected Wi-Fi network name (requires Location ON).',
    exampleOutput: 'pcx 5g',
  },
  {
    token: '[bt_device]',
    category: 'Device & Network',
    description: 'Bluetooth device name from the last Bluetooth trigger.',
    exampleOutput: 'Pixel Buds Pro',
  },
  {
    token: '[clipboard]',
    category: 'Device & Network',
    description: 'Current text copied to the Android clipboard.',
    exampleOutput: 'https://example.com',
  },
  {
    token: '[not_title] / [not_text]',
    category: 'Notifications & Apps',
    description: 'Title, body text, and app package ([not_app]) of the notification that triggered the macro.',
    exampleOutput: 'WhatsApp: Meeting at 4pm',
  },
  {
    token: '[fg_app]',
    category: 'Notifications & Apps',
    description: 'Package name of the foreground app that fired an App Launched trigger.',
    exampleOutput: 'com.google.android.youtube',
  },
  {
    token: '[wh_endpoint] / [wh_body]',
    category: 'Notifications & Apps',
    description: 'Endpoint path, query ([wh_query]), and request body sent to Local HTTP Webhook (:8787).',
    exampleOutput: 'deploy',
  },
  {
    token: '[last_loc_latlong]',
    category: 'Location & NFC',
    description: 'Last captured GPS coordinates (also [last_loc_lat] and [last_loc_lng]).',
    exampleOutput: '24.860734,67.001136',
  },
  {
    token: '[geofence_name]',
    category: 'Location & NFC',
    description: 'Name of the Geofence Zone that was entered or exited.',
    exampleOutput: 'Office HQ',
  },
  {
    token: '[nfc_id] / [nfc_text]',
    category: 'Location & NFC',
    description: 'Hex UID and NDEF text payload read from a scanned NFC tag.',
    exampleOutput: '04A2B19C / desk',
  },
  {
    token: '[v=name]',
    category: 'Variables & Math',
    description: 'Reads any Global Variable by name (defined in Variables screen).',
    exampleOutput: '[v=isAtOffice] → true',
  },
  {
    token: '[lv=name]',
    category: 'Variables & Math',
    description: 'Reads a Local Variable scoped to the currently running macro or Action Block.',
    exampleOutput: '[lv=index] → 2',
  },
  {
    token: '[stopwatch=name]',
    category: 'Variables & Math',
    description: 'Elapsed seconds on a Stopwatch (use [stopwatch_ms=name] for milliseconds).',
    exampleOutput: '145',
  },
  {
    token: '[calc=expr]',
    category: 'Variables & Math',
    description: 'Evaluates live math expressions (+, -, *, /, parentheses) even with variables inside.',
    exampleOutput: '[calc=[battery]-10] → 74',
  },
];
