import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { AppHeader } from '../../components/AppHeader';
import { PatternBackdrop } from '../../components/PatternBackdrop';
import { ColorTheme } from '../../constants/color';
import { LayoutMetrics, useStyles } from '../../hooks/useStyles';
import {
  LanDevice,
  LanScanResult,
  NearbyWifiScanResult,
  NetworkToolkitBridge,
  RoomSignalReading,
  WifiTelemetry,
} from '../../native/NetworkToolkitBridge';
import { useNavigationStore } from '../../store/navigationStore';
import { useToastStore } from '../../store/toastStore';
import { DeviceInspectorModal } from './components/DeviceInspectorModal';
import { NetworkChannelsTab } from './components/NetworkChannelsTab';
import { NetworkDevicesTab } from './components/NetworkDevicesTab';
import { NetworkSignalTab } from './components/NetworkSignalTab';
import { NetworkToolsTab } from './components/NetworkToolsTab';

type NetworkTab = 'signal' | 'devices' | 'channels' | 'tools';

export const NetworkToolkitScreen: React.FC = () => {
  const { styles } = useStyles(themeStyles);
  const goBack = useNavigationStore((s) => s.goBack);
  const showToast = useToastStore((s) => s.showToast);

  const [activeTab, setActiveTab] = useState<NetworkTab>('signal');
  const [telemetry, setTelemetry] = useState<WifiTelemetry | null>(null);
  const [rssiHistory, setRssiHistory] = useState<number[]>([]);
  const [roomReadings, setRoomReadings] = useState<RoomSignalReading[]>([]);

  const [lanResult, setLanResult] = useState<LanScanResult | null>(null);
  const [scanningLan, setScanningLan] = useState(false);
  const [selectedDevice, setSelectedDevice] = useState<LanDevice | null>(null);

  const [nearby, setNearby] = useState<NearbyWifiScanResult | null>(null);
  const [scanningNearby, setScanningNearby] = useState(false);

  const isForegroundRef = useRef(true);

  const pollTelemetry = useCallback(async () => {
    if (!NetworkToolkitBridge.isAvailable() || !isForegroundRef.current) return;
    try {
      const info = await NetworkToolkitBridge.getWifiTelemetry();
      setTelemetry(info);
      setRssiHistory((prev) => [...prev.slice(-29), info.connected ? info.rssi : -100]);
    } catch {
      // ignore transient error
    }
  }, []);

  useEffect(() => {
    pollTelemetry();
    if (NetworkToolkitBridge.isAvailable()) {
      NetworkToolkitBridge.getRoomReadings()
        .then(setRoomReadings)
        .catch(() => {});
    }

    const timer = setInterval(pollTelemetry, 1000);
    const appSub = AppState.addEventListener('change', (state) => {
      isForegroundRef.current = state === 'active';
      if (state === 'active') {
        pollTelemetry();
        if (NetworkToolkitBridge.isAvailable()) {
          NetworkToolkitBridge.getRoomReadings()
            .then(setRoomReadings)
            .catch(() => {});
        }
      }
    });

    return () => {
      clearInterval(timer);
      appSub.remove();
    };
  }, [pollTelemetry]);

  const handleScanLan = useCallback(async () => {
    if (!NetworkToolkitBridge.isAvailable()) return;
    setScanningLan(true);
    try {
      const granted = await NetworkToolkitBridge.requestLocalNetworkPermission();
      if (!granted) {
        showToast('Please tap Allow on Local Network access, then tap Scan again', 'info');
        return;
      }
      const res = await NetworkToolkitBridge.scanLanDevices();
      setLanResult(res);
      if (!res.connected) {
        showToast('Connect to a Wi-Fi network first to scan LAN devices', 'warning');
      } else {
        showToast(`Found ${res.devices.length} online device(s) on ${res.ssid || 'Wi-Fi'}`, 'success');
      }
    } catch (e) {
      showToast(`LAN scan failed: ${String(e)}`, 'error');
    } finally {
      setScanningLan(false);
    }
  }, [showToast]);

  const handleScanNearby = useCallback(async () => {
    if (!NetworkToolkitBridge.isAvailable()) return;
    setScanningNearby(true);
    try {
      const res = await NetworkToolkitBridge.scanNearbyWifi();
      setNearby(res);
      showToast(`Detected ${res.aps.length} nearby access point(s)`, 'info');
    } catch (e) {
      showToast(`Wi-Fi scan failed: ${String(e)}`, 'error');
    } finally {
      setScanningNearby(false);
    }
  }, [showToast]);

  useEffect(() => {
    if (activeTab === 'channels' && !nearby && !scanningNearby) {
      handleScanNearby();
    } else if (activeTab === 'devices') {
      NetworkToolkitBridge.requestLocalNetworkPermission().catch(() => {});
    }
  }, [activeTab, nearby, scanningNearby, handleScanNearby]);

  const handleStampRoom = async (roomName: string) => {
    if (!telemetry?.connected) {
      showToast('Connect to Wi-Fi to stamp signal strength', 'warning');
      return;
    }
    const reading: RoomSignalReading = {
      id: `rm_${Date.now().toString(36)}`,
      room: roomName,
      rssi: telemetry.rssi,
      signalPercent: telemetry.signalPercent,
      band: telemetry.band,
      channel: telemetry.channel,
      ssid: telemetry.ssid,
      linkSpeedMbps: telemetry.linkSpeedMbps,
      timestamp: Date.now(),
    };
    try {
      const updated = await NetworkToolkitBridge.saveRoomReading(reading);
      setRoomReadings(updated);
      showToast(`Stamped ${roomName}: ${telemetry.rssi} dBm (${telemetry.signalPercent}%)`, 'success');
    } catch (e) {
      showToast(`Failed to save reading: ${String(e)}`, 'error');
    }
  };

  const handleDeleteRoom = async (id: string) => {
    try {
      const updated = await NetworkToolkitBridge.deleteRoomReading(id);
      setRoomReadings(updated);
    } catch {
      // ignore
    }
  };

  const handleSaveDeviceMeta = async (
    ip: string,
    label: string,
    trusted: boolean,
    macAddress: string,
  ) => {
    try {
      await NetworkToolkitBridge.saveTrustedDevice(ip, label, trusted, macAddress);
      setLanResult((prev) =>
        prev
          ? {
              ...prev,
              devices: prev.devices.map((d) =>
                d.ip === ip
                  ? {
                      ...d,
                      customLabel: label,
                      name: label.trim() || d.name,
                      trusted,
                      macAddress: macAddress.trim(),
                    }
                  : d,
              ),
            }
          : prev,
      );
      setSelectedDevice((prev) =>
        prev && prev.ip === ip
          ? {
              ...prev,
              customLabel: label,
              name: label.trim() || prev.name,
              trusted,
              macAddress: macAddress.trim(),
            }
          : prev,
      );
      showToast(`Saved "${label || ip}"`, 'success');
    } catch (e) {
      showToast(`Save failed: ${String(e)}`, 'error');
    }
  };

  const handleRemoveDevice = async (ip: string) => {
    try {
      await NetworkToolkitBridge.forgetDevice(ip);
      setSelectedDevice(null);
      setLanResult((prev) =>
        prev ? { ...prev, devices: prev.devices.filter((d) => d.ip !== ip) } : prev,
      );
      showToast(`Removed ${ip} from list & history`, 'info');
    } catch (e) {
      showToast(`Remove failed: ${String(e)}`, 'error');
    }
  };

  const handleOpenUrl = async (url: string) => {
    try {
      await NetworkToolkitBridge.openUrl(url);
    } catch (e) {
      showToast(`Could not open ${url}: ${String(e)}`, 'error');
    }
  };

  const handleOpenArCamera = async () => {
    try {
      await NetworkToolkitBridge.openWifiArCamera();
    } catch (e) {
      showToast(`Could not open AR Camera: ${String(e)}`, 'error');
    }
  };

  const handleOpenRouter = () => {
    const gw = telemetry?.gatewayIp || lanResult?.gatewayIp;
    if (!gw) {
      showToast('No Wi-Fi router gateway detected', 'warning');
      return;
    }
    handleOpenUrl(`http://${gw}`);
  };

  const tabs: { id: NetworkTab; label: string; count?: number }[] = [
    { id: 'signal', label: 'Signal' },
    { id: 'devices', label: 'Devices', count: lanResult?.devices.length },
    { id: 'channels', label: 'Channels' },
    { id: 'tools', label: 'Tools' },
  ];

  return (
    <View style={styles.root}>
      <PatternBackdrop variant="grid" />
      <AppHeader
        title="Network Toolkit"
        subtitle="Wi-Fi Signal Meter, LAN Scanner & Diagnostics"
        onBack={goBack}
      />

      <View style={styles.tabBarWrap}>
        <View style={styles.tabBar}>
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <TouchableOpacity
                key={tab.id}
                style={[styles.tabPill, active && styles.tabPillActive]}
                activeOpacity={0.8}
                onPress={() => setActiveTab(tab.id)}>
                <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>
                  {tab.label}
                </Text>
                {tab.count != null && tab.count > 0 ? (
                  <View style={[styles.tabCount, active && styles.tabCountActive]}>
                    <Text style={[styles.tabCountText, active && styles.tabCountTextActive]}>
                      {tab.count}
                    </Text>
                  </View>
                ) : null}
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        {activeTab === 'signal' ? (
          <NetworkSignalTab
            telemetry={telemetry}
            history={rssiHistory}
            roomReadings={roomReadings}
            onStampRoom={handleStampRoom}
            onDeleteRoom={handleDeleteRoom}
            onOpenRouter={handleOpenRouter}
            onOpenArCamera={handleOpenArCamera}
          />
        ) : activeTab === 'devices' ? (
          <NetworkDevicesTab
            scanResult={lanResult}
            scanning={scanningLan}
            gatewayIp={telemetry?.gatewayIp || lanResult?.gatewayIp || ''}
            onScan={handleScanLan}
            onSelectDevice={setSelectedDevice}
            onOpenRouter={handleOpenRouter}
          />
        ) : activeTab === 'channels' ? (
          <NetworkChannelsTab
            nearby={nearby}
            scanning={scanningNearby}
            onScan={handleScanNearby}
          />
        ) : (
          <NetworkToolsTab telemetry={telemetry} onOpenRouter={handleOpenRouter} />
        )}
      </ScrollView>

      <DeviceInspectorModal
        device={selectedDevice}
        gatewayIp={telemetry?.gatewayIp || lanResult?.gatewayIp || ''}
        onClose={() => setSelectedDevice(null)}
        onSaveMeta={handleSaveDeviceMeta}
        onRemoveDevice={handleRemoveDevice}
        onOpenUrl={handleOpenUrl}
      />
    </View>
  );
};

const themeStyles = (colors: ColorTheme, _layout: LayoutMetrics) =>
  ({
    root: {
      flex: 1,
      backgroundColor: colors.background,
    },
    tabBarWrap: {
      flexShrink: 0,
      paddingHorizontal: 16,
      paddingTop: 12,
      paddingBottom: 6,
      backgroundColor: colors.background,
    },
    tabBar: {
      flexDirection: 'row',
      backgroundColor: colors.surface,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      padding: 4,
      gap: 4,
    },
    tabPill: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
      paddingVertical: 9,
      borderRadius: 9,
    },
    tabPillActive: {
      backgroundColor: colors.primary,
    },
    tabLabel: {
      fontSize: 12,
      fontWeight: '800',
      color: colors.textSecondary,
    },
    tabLabelActive: {
      color: colors.textInverse,
    },
    tabCount: {
      minWidth: 18,
      paddingHorizontal: 5,
      paddingVertical: 1,
      borderRadius: 99,
      backgroundColor: colors.cardElevated,
      alignItems: 'center',
    },
    tabCountActive: {
      backgroundColor: colors.overlay,
    },
    tabCountText: {
      fontSize: 10,
      fontWeight: '800',
      color: colors.textMuted,
    },
    tabCountTextActive: {
      color: colors.textInverse,
    },
    content: {
      padding: 16,
      paddingTop: 10,
      paddingBottom: 36,
    },
  }) as const;
