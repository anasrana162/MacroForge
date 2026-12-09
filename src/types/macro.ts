export type ComponentKind = 'trigger' | 'action' | 'constraint';

export interface ComponentNode {
  id: string;
  type: string;
  enabled: boolean;
  config: Record<string, unknown>;
}

export interface MacroDefinition {
  id: string;
  name: string;
  description: string;
  category: string;
  enabled: boolean;
  excludeFromLog: boolean;
  isActionBlock: boolean;
  triggers: ComponentNode[];
  actions: ComponentNode[];
  constraints: ComponentNode[];
  constraintLogic: 'AND' | 'OR';
  localVariables: Record<string, string>;
  actionBlockInputs?: string[];
  actionBlockOutputs?: string[];
  lastTriggeredAt: number;
  createdAt: number;
  updatedAt: number;
}

export type VariableType = 'STRING' | 'INTEGER' | 'DECIMAL' | 'BOOLEAN';

export interface MacroVariable {
  name: string;
  type: VariableType;
  value: string;
}

export interface MacroStopwatch {
  name: string;
  startedAt: number;
  accumulatedMs: number;
  isRunning: boolean;
  elapsedMs: number;
}

export interface LogEntry {
  id: number;
  timestamp: number;
  level: 'INFO' | 'WARN' | 'ERROR';
  category: 'TRIGGER' | 'ACTION' | 'CONSTRAINT' | 'SYSTEM' | 'USER';
  macroId: string | null;
  macroName: string | null;
  message: string;
}

export interface EngineStatus {
  engineEnabled: boolean;
  serviceRunning: boolean;
  currentMode: string;
  bankingModeActive: boolean;
  locationServicesEnabled?: boolean;
  activeMacroCount: number;
  totalMacroCount: number;
}

export interface PermissionStatuses {
  notifications: boolean;
  batteryOptimization: boolean;
  dndAccess: boolean;
  writeSettings: boolean;
  usageStats: boolean;
  notificationListener: boolean;
  accessibility: boolean;
  exactAlarm: boolean;
  location: boolean;
  backgroundLocation: boolean;
  bluetooth: boolean;
  overlay: boolean;
  microphone: boolean;
  allFiles: boolean;
  writeSecureSettings: boolean;
}

export interface DeviceModeInfo {
  id: string;
  name: string;
  source: 'SYSTEM' | 'MACROFORGE';
  enabled: boolean;
  active: boolean;
}

export interface GeofenceZone {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
}

export interface LocationFix {
  latitude: number;
  longitude: number;
  accuracy: number;
}

export interface WifiNetwork {
  ssid: string;
  connected: boolean;
}

export interface FloatingButtonConfig {
  id: string;
  label: string;
  macroId: string;
  color: string;
  enabled: boolean;
  x: number;
  y: number;
}

export interface QuickTilesConfig {
  tile1: string;
  tile2: string;
}

export interface InstalledApp {
  label: string;
  packageName: string;
  isSystem: boolean;
}

export type FieldType =
  | 'text'
  | 'number'
  | 'select'
  | 'boolean'
  | 'multiline'
  | 'appPicker'
  | 'systemSettingPicker'
  | 'macroPicker'
  | 'actionBlockPicker'
  | 'wifiPicker'
  | 'modePicker'
  | 'geofencePicker';

export interface FieldSchema {
  key: string;
  label: string;
  type: FieldType;
  placeholder?: string;
  helperText?: string;
  defaultValue: unknown;
  options?: { label: string; value: string }[];
  supportsMagicText?: boolean;
  allowEmpty?: boolean;
  multiSelect?: boolean;
}

export interface ComponentDescriptor {
  type: string;
  kind: ComponentKind;
  title: string;
  subtitle: string;
  category: string;
  requiresPermission?: keyof PermissionStatuses;
  fields: FieldSchema[];
  summarize: (config: Record<string, unknown>) => string;
}
