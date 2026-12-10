import { NativeModules, Platform } from 'react-native';

export interface WifiTelemetry {
  connected: boolean;
  ssid: string;
  bssid: string;
  rssi: number;
  signalPercent: number;
  quality: 'Excellent' | 'Good' | 'Fair' | 'Weak' | 'Offline' | string;
  frequencyMhz: number;
  band: string;
  channel: number;
  linkSpeedMbps: number;
  txLinkSpeedMbps: number;
  rxLinkSpeedMbps: number;
  wifiStandard: string;
  localIp: string;
  gatewayIp: string;
  subnetMask: string;
  subnetPrefix: string;
  dnsServers: string[];
  timestamp: number;
}

export interface NearbyWifiAp {
  ssid: string;
  bssid: string;
  rssi: number;
  signalPercent: number;
  frequencyMhz: number;
  band: string;
  channel: number;
  channelWidthMhz: number;
  security: string;
  isConnected: boolean;
}

export interface NearbyWifiScanResult {
  scanTriggered: boolean;
  aps: NearbyWifiAp[];
  recommendedChannel24: number;
  recommendedChannel5: number;
  timestamp: number;
}

export type LanDeviceCategory =
  | 'ROUTER'
  | 'THIS_PHONE'
  | 'APPLE'
  | 'TV'
  | 'PRINTER'
  | 'PC'
  | 'IOT'
  | 'PHONE'
  | 'DEVICE';

export interface DeviceTimelineEvent {
  event: string;
  timestamp: number;
}

export interface LanDevice {
  ip: string;
  name: string;
  hostname: string;
  bonjourName?: string;
  discoveryMethod?: string;
  customLabel: string;
  macAddress?: string;
  category: LanDeviceCategory;
  openPorts: number[];
  latencyMs: number;
  isLocal: boolean;
  isGateway: boolean;
  trusted: boolean;
  firstSeenAt?: number;
  lastSeenAt?: number;
  onlineSince?: number;
  seenCount?: number;
  timeline?: DeviceTimelineEvent[];
}

export interface TracerouteHop {
  hop: number;
  ip: string;
  hostname: string;
  rttMs: number;
  reached: boolean;
}

export interface TracerouteResult {
  host: string;
  resolvedIp: string;
  reached: boolean;
  hops: TracerouteHop[];
}

export interface LanScanResult {
  connected: boolean;
  ssid?: string;
  gatewayIp: string;
  localIp: string;
  subnetPrefix: string;
  devices: LanDevice[];
  scannedAt: number;
}

export interface OpenPortInfo {
  port: number;
  service: string;
}

export interface PingResult {
  host: string;
  resolvedIp: string;
  sent: number;
  received: number;
  lossPercent: number;
  minMs: number;
  avgMs: number;
  maxMs: number;
  samples: number[];
}

export interface RoomSignalReading {
  id: string;
  room: string;
  rssi: number;
  signalPercent: number;
  band: string;
  channel: number;
  ssid: string;
  linkSpeedMbps: number;
  timestamp: number;
}

export interface PublicIpResult {
  publicIp: string;
  online: boolean;
}

interface NativeNetworkToolkitSpec {
  getWifiTelemetry(): Promise<string>;
  scanNearbyWifi(): Promise<string>;
  requestLocalNetworkPermission(): Promise<boolean>;
  scanLanDevices(): Promise<string>;
  scanDevicePorts(ip: string): Promise<string>;
  pingHost(host: string, count: number): Promise<string>;
  tracerouteHost(host: string, maxHops: number): Promise<string>;
  forgetDevice(ip: string): Promise<boolean>;
  copyToClipboard(text: string): Promise<boolean>;
  sendWakeOnLan(mac: string, broadcastIp: string): Promise<boolean>;
  getPublicIp(): Promise<string>;
  openWifiArCamera(): Promise<boolean>;
  openUrl(url: string): Promise<boolean>;
  getRoomReadings(): Promise<string>;
  saveRoomReading(readingJson: string): Promise<string>;
  deleteRoomReading(id: string): Promise<string>;
  saveTrustedDevice(ip: string, label: string, trusted: boolean, macAddress: string): Promise<boolean>;
}

const nativeMod = NativeModules.NetworkToolkitModule as NativeNetworkToolkitSpec | undefined;

function requireNative(): NativeNetworkToolkitSpec {
  if (!nativeMod) {
    throw new Error('NetworkToolkitModule is unavailable on this platform');
  }
  return nativeMod;
}

export const NetworkToolkitBridge = {
  isAvailable(): boolean {
    return Platform.OS === 'android' && Boolean(nativeMod);
  },

  async getWifiTelemetry(): Promise<WifiTelemetry> {
    const raw = await requireNative().getWifiTelemetry();
    return JSON.parse(raw) as WifiTelemetry;
  },

  async scanNearbyWifi(): Promise<NearbyWifiScanResult> {
    const raw = await requireNative().scanNearbyWifi();
    return JSON.parse(raw) as NearbyWifiScanResult;
  },

  async requestLocalNetworkPermission(): Promise<boolean> {
    if (!nativeMod) return true;
    return nativeMod.requestLocalNetworkPermission();
  },

  async scanLanDevices(): Promise<LanScanResult> {
    const raw = await requireNative().scanLanDevices();
    return JSON.parse(raw) as LanScanResult;
  },

  async scanDevicePorts(ip: string): Promise<OpenPortInfo[]> {
    const raw = await requireNative().scanDevicePorts(ip);
    return JSON.parse(raw) as OpenPortInfo[];
  },

  async pingHost(host: string, count = 4): Promise<PingResult> {
    const raw = await requireNative().pingHost(host, count);
    return JSON.parse(raw) as PingResult;
  },

  async tracerouteHost(host: string, maxHops = 14): Promise<TracerouteResult> {
    const raw = await requireNative().tracerouteHost(host, maxHops);
    return JSON.parse(raw) as TracerouteResult;
  },

  async forgetDevice(ip: string): Promise<boolean> {
    return requireNative().forgetDevice(ip);
  },

  async copyToClipboard(text: string): Promise<boolean> {
    return requireNative().copyToClipboard(text);
  },

  async sendWakeOnLan(mac: string, broadcastIp = '255.255.255.255'): Promise<boolean> {
    return requireNative().sendWakeOnLan(mac, broadcastIp);
  },

  async getPublicIp(): Promise<PublicIpResult> {
    const raw = await requireNative().getPublicIp();
    return JSON.parse(raw) as PublicIpResult;
  },

  async openWifiArCamera(): Promise<boolean> {
    return requireNative().openWifiArCamera();
  },

  async openUrl(url: string): Promise<boolean> {
    return requireNative().openUrl(url);
  },

  async getRoomReadings(): Promise<RoomSignalReading[]> {
    const raw = await requireNative().getRoomReadings();
    return JSON.parse(raw) as RoomSignalReading[];
  },

  async saveRoomReading(reading: RoomSignalReading): Promise<RoomSignalReading[]> {
    const raw = await requireNative().saveRoomReading(JSON.stringify(reading));
    return JSON.parse(raw) as RoomSignalReading[];
  },

  async deleteRoomReading(id: string): Promise<RoomSignalReading[]> {
    const raw = await requireNative().deleteRoomReading(id);
    return JSON.parse(raw) as RoomSignalReading[];
  },

  async saveTrustedDevice(
    ip: string,
    label: string,
    trusted: boolean,
    macAddress = '',
  ): Promise<boolean> {
    return requireNative().saveTrustedDevice(ip, label, trusted, macAddress);
  },
};
