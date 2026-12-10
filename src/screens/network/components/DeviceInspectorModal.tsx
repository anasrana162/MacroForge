import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  ScrollView,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { BackIcon, BoltIcon, ShieldIcon, TrashIcon, WifiRadarIcon } from '../../../assets/icons';
import { ConfirmModal } from '../../../components/ConfirmModal';
import { PatternBackdrop } from '../../../components/PatternBackdrop';
import { ColorTheme } from '../../../constants/color';
import { LayoutMetrics, useStyles } from '../../../hooks/useStyles';
import {
  LanDevice,
  NetworkToolkitBridge,
  OpenPortInfo,
  PingResult,
  TracerouteResult,
} from '../../../native/NetworkToolkitBridge';
import { useToastStore } from '../../../store/toastStore';

interface DeviceInspectorModalProps {
  device: LanDevice | null;
  gatewayIp: string;
  onClose: () => void;
  onSaveMeta: (ip: string, label: string, trusted: boolean, macAddress: string) => void;
  onRemoveDevice: (ip: string) => void;
  onOpenUrl: (url: string) => void;
}

type ActivePanel = 'none' | 'block' | 'pause' | 'ping' | 'traceroute' | 'ports' | 'timeline';

function formatTimestamp(ms?: number): string {
  if (!ms) return '--';
  const d = new Date(ms);
  return d.toLocaleString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function formatOnlineDuration(sinceMs?: number): string {
  if (!sinceMs) return 'just now';
  const diffMin = Math.max(0, Math.floor((Date.now() - sinceMs) / 60000));
  if (diffMin < 1) return 'just now';
  if (diffMin < 60) return `${diffMin}m`;
  const hrs = Math.floor(diffMin / 60);
  const rem = diffMin % 60;
  return rem > 0 ? `${hrs}h ${rem}m` : `${hrs}h`;
}

export const DeviceInspectorModal: React.FC<DeviceInspectorModalProps> = ({
  device,
  gatewayIp,
  onClose,
  onSaveMeta,
  onRemoveDevice,
  onOpenUrl,
}) => {
  const { styles, colors } = useStyles(themeStyles);
  const showToast = useToastStore((s) => s.showToast);

  const [editing, setEditing] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [label, setLabel] = useState('');
  const [macAddress, setMacAddress] = useState('');
  const [trusted, setTrusted] = useState(true);

  const [activePanel, setActivePanel] = useState<ActivePanel>('none');
  const [ports, setPorts] = useState<OpenPortInfo[] | null>(null);
  const [scanningPorts, setScanningPorts] = useState(false);
  const [pingRes, setPingRes] = useState<PingResult | null>(null);
  const [pinging, setPinging] = useState(false);
  const [traceRes, setTraceRes] = useState<TracerouteResult | null>(null);
  const [tracing, setTracing] = useState(false);

  useEffect(() => {
    if (!device) return;
    setEditing(false);
    setConfirmRemove(false);
    setActivePanel('none');
    setLabel(device.customLabel || device.name);
    setMacAddress(device.macAddress || '');
    setTrusted(device.trusted);
    setPorts(null);
    setPingRes(null);
    setTraceRes(null);
  }, [device]);

  useEffect(() => {
    if (!device) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (editing) {
        setEditing(false);
      } else {
        onClose();
      }
      return true;
    });
    return () => sub.remove();
  }, [device, editing, onClose]);

  if (!device) return null;

  const runPortScan = async () => {
    setActivePanel('ports');
    setScanningPorts(true);
    try {
      const res = await NetworkToolkitBridge.scanDevicePorts(device.ip);
      setPorts(res);
    } catch (e) {
      showToast(`Port scan failed: ${String(e)}`, 'error');
    } finally {
      setScanningPorts(false);
    }
  };

  const runPing = async () => {
    setActivePanel('ping');
    setPinging(true);
    try {
      const res = await NetworkToolkitBridge.pingHost(device.ip, 4);
      setPingRes(res);
    } catch (e) {
      showToast(`Ping failed: ${String(e)}`, 'error');
    } finally {
      setPinging(false);
    }
  };

  const runTraceroute = async () => {
    setActivePanel('traceroute');
    setTracing(true);
    try {
      const res = await NetworkToolkitBridge.tracerouteHost(device.ip, 14);
      setTraceRes(res);
    } catch (e) {
      showToast(`Traceroute failed: ${String(e)}`, 'error');
    } finally {
      setTracing(false);
    }
  };

  const handleWake = async () => {
    const mac = (device.macAddress || macAddress).trim();
    if (!mac) {
      setEditing(true);
      showToast('Add this device MAC address first to send Wake-on-LAN', 'info');
      return;
    }
    try {
      await NetworkToolkitBridge.sendWakeOnLan(mac, '255.255.255.255');
      showToast(`Wake-on-LAN magic packet sent to ${mac}`, 'success');
    } catch (e) {
      showToast(`WoL failed: ${String(e)}`, 'error');
    }
  };

  const handleOpenRouterControl = async (mode: 'block' | 'pause') => {
    try {
      await NetworkToolkitBridge.copyToClipboard(device.macAddress || device.ip);
      showToast(
        mode === 'block'
          ? `Copied ${device.macAddress || device.ip} — block in Router Access Control`
          : `Copied ${device.macAddress || device.ip} — pause in Router Parental / QoS Controls`,
        'info',
      );
      if (gatewayIp) {
        onOpenUrl(`http://${gatewayIp}`);
      }
    } catch {
      if (gatewayIp) onOpenUrl(`http://${gatewayIp}`);
    }
  };

  const handleFlagAsUnknown = () => {
    setTrusted(false);
    onSaveMeta(device.ip, label || device.name, false, macAddress);
    showToast(`${device.name} flagged as Unknown`, 'info');
  };

  const handleCopy = async (val: string, fieldName: string) => {
    if (!val || val === '--') return;
    try {
      await NetworkToolkitBridge.copyToClipboard(val);
      showToast(`Copied ${fieldName}: ${val}`, 'info');
    } catch {
      // ignore
    }
  };

  const handleSaveEdit = () => {
    onSaveMeta(device.ip, label, trusted, macAddress);
    setEditing(false);
  };

  return (
    <View style={styles.root}>
      <PatternBackdrop variant="grid" />

      {/* Top Header (Fing-style: Back | Device Detail | EDIT) */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={onClose} hitSlop={8}>
          <BackIcon color={colors.text} size={20} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Device Detail</Text>
        <TouchableOpacity style={styles.editBtn} onPress={() => setEditing((v) => !v)}>
          <Text style={styles.editBtnText}>{editing ? 'DONE' : 'EDIT'}</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        {/* Hero Device Identity */}
        <View style={styles.heroCard}>
          <View style={styles.heroTop}>
            <View style={styles.heroTextCol}>
              <Text style={styles.deviceName} numberOfLines={2}>
                {device.name}
              </Text>
              <Text style={styles.deviceSubtitle}>
                {device.category.replace('_', ' ')} • {device.ip}
              </Text>
            </View>
            <View style={styles.heroIconFrame}>
              <WifiRadarIcon color={colors.primary} size={24} />
            </View>
          </View>

          <View style={styles.statusRow}>
            <View style={[styles.statusDot, { backgroundColor: colors.success }]} />
            <Text style={styles.statusText}>
              Device is online since {formatOnlineDuration(device.onlineSince)}
            </Text>
            <View
              style={[
                styles.trustChip,
                { backgroundColor: device.trusted ? colors.successSoft : colors.warningSoft },
              ]}>
              <Text
                style={[
                  styles.trustChipText,
                  { color: device.trusted ? colors.success : colors.warning },
                ]}>
                {device.trusted ? 'TRUSTED' : 'UNKNOWN'}
              </Text>
            </View>
          </View>
        </View>

        {/* Collapsible Edit Card */}
        {editing ? (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Edit Device Info</Text>
            <Text style={styles.fieldLabel}>Display Name</Text>
            <TextInput
              value={label}
              onChangeText={setLabel}
              placeholder="e.g., My iPhone, Office iMac"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
            />
            <Text style={styles.fieldLabel}>MAC Address (Optional — enables 1-tap Wake-on-LAN)</Text>
            <TextInput
              value={macAddress}
              onChangeText={setMacAddress}
              placeholder="AA:BB:CC:DD:EE:FF"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="characters"
              style={styles.input}
            />
            <View style={styles.toggleRow}>
              <View style={styles.toggleTextCol}>
                <Text style={styles.toggleTitle}>Trusted Device</Text>
                <Text style={styles.toggleSub}>
                  Trusted devices show green; unfamiliar devices alert in amber
                </Text>
              </View>
              <Switch
                value={trusted}
                onValueChange={setTrusted}
                trackColor={{ false: colors.border, true: colors.primary }}
                thumbColor={colors.textInverse}
              />
            </View>
            <TouchableOpacity style={styles.saveBtn} onPress={handleSaveEdit}>
              <Text style={styles.saveBtnText}>Save Changes</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {/* Fing-Style Circular "Manage this device" Action Grid */}
        <Text style={styles.groupHeading}>Manage this device</Text>
        <View style={styles.actionGrid}>
          <CircleAction
            label={'Block\ndevice'}
            accent={activePanel === 'block' ? colors.error : colors.primary}
            borderColor={activePanel === 'block' ? colors.error : colors.primary}
            onPress={() => setActivePanel((p) => (p === 'block' ? 'none' : 'block'))}
            icon={<ShieldIcon color={colors.textInverse} size={22} />}
          />
          <CircleAction
            label={'Pause\ninternet'}
            accent={activePanel === 'pause' ? colors.warning : colors.primary}
            borderColor={activePanel === 'pause' ? colors.warning : colors.primary}
            onPress={() => setActivePanel((p) => (p === 'pause' ? 'none' : 'pause'))}
            icon={
              <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
                <Path
                  d="M9 6v12M15 6v12"
                  stroke={colors.textInverse}
                  strokeWidth={2.6}
                  strokeLinecap="round"
                />
              </Svg>
            }
          />
          <CircleAction
            label="Timeline"
            accent={activePanel === 'timeline' ? colors.primary : colors.cardElevated}
            borderColor={colors.primary}
            onPress={() => setActivePanel((p) => (p === 'timeline' ? 'none' : 'timeline'))}
            icon={
              <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
                <Circle
                  cx={12}
                  cy={12}
                  r={8.5}
                  stroke={activePanel === 'timeline' ? colors.textInverse : colors.text}
                  strokeWidth={2}
                />
                <Path
                  d="M12 7.5V12l3 2"
                  stroke={activePanel === 'timeline' ? colors.textInverse : colors.text}
                  strokeWidth={2}
                  strokeLinecap="round"
                />
              </Svg>
            }
          />
          <CircleAction
            label={'Remove\ndevice'}
            accent={colors.cardElevated}
            borderColor={colors.error}
            onPress={() => setConfirmRemove(true)}
            icon={<TrashIcon color={colors.error} size={20} />}
          />
          <CircleAction
            label="Ping"
            accent={activePanel === 'ping' ? colors.primary : colors.cardElevated}
            borderColor={colors.primary}
            onPress={runPing}
            icon={
              <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
                <Path
                  d="M3 13h4l3-7 4 12 3-5h4"
                  stroke={activePanel === 'ping' ? colors.textInverse : colors.text}
                  strokeWidth={2.2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </Svg>
            }
          />
          <CircleAction
            label="Traceroute"
            accent={activePanel === 'traceroute' ? colors.primary : colors.cardElevated}
            borderColor={colors.primary}
            onPress={runTraceroute}
            icon={
              <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
                <Circle
                  cx={6}
                  cy={6}
                  r={2.5}
                  stroke={activePanel === 'traceroute' ? colors.textInverse : colors.text}
                  strokeWidth={2}
                />
                <Circle
                  cx={18}
                  cy={18}
                  r={2.5}
                  stroke={activePanel === 'traceroute' ? colors.textInverse : colors.text}
                  strokeWidth={2}
                />
                <Path
                  d="M8.5 6H15a3 3 0 0 1 0 6H9a3 3 0 0 0 0 6h6.5"
                  stroke={activePanel === 'traceroute' ? colors.textInverse : colors.text}
                  strokeWidth={2}
                  strokeLinecap="round"
                />
              </Svg>
            }
          />
          <CircleAction
            label={'Find open\nports'}
            accent={activePanel === 'ports' ? colors.primary : colors.cardElevated}
            borderColor={colors.primary}
            onPress={runPortScan}
            icon={
              <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
                <Path
                  d="M7 11V7a5 5 0 0 1 10 0v4M5 11h14v9H5v-9z"
                  stroke={activePanel === 'ports' ? colors.textInverse : colors.text}
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </Svg>
            }
          />
          <CircleAction
            label={'Wake\n(WoL)'}
            accent={colors.cardElevated}
            borderColor={colors.borderStrong}
            onPress={handleWake}
            icon={<BoltIcon color={colors.text} size={22} />}
          />
        </View>

        {/* Router Block / Pause Helper Panel */}
        {activePanel === 'block' || activePanel === 'pause' ? (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>
              {activePanel === 'block'
                ? 'Block Device via Router Access Control'
                : 'Pause Internet via Router QoS / Parental Control'}
            </Text>
            <Text style={styles.diagSub}>
              {activePanel === 'block'
                ? `Non-rooted Android apps cannot cut off other devices directly. Open your router admin (${gatewayIp || 'gateway'}) and add this device to Access Control / MAC Blocklist.`
                : `Schedule or pause internet access for ${device.name} inside your router's Parental Controls / Device Pause panel (${gatewayIp || 'gateway'}).`}
            </Text>
            <View style={styles.quickBtnRow}>
              <TouchableOpacity
                style={styles.quickPrimaryBtn}
                onPress={() => handleOpenRouterControl(activePanel)}>
                <Text style={styles.quickPrimaryText}>
                  Copy {device.macAddress ? 'MAC' : 'IP'} & Open Router ({gatewayIp || 'Admin'})
                </Text>
              </TouchableOpacity>
              {device.trusted ? (
                <TouchableOpacity style={styles.quickGhostBtn} onPress={handleFlagAsUnknown}>
                  <Text style={styles.quickGhostText}>Flag Unknown</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          </View>
        ) : null}

        {/* Live Diagnostic Result Panel */}
        {activePanel === 'ping' ? (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Ping Result ({device.ip})</Text>
            {pinging ? (
              <View style={styles.loadingRow}>
                <ActivityIndicator size="small" color={colors.primary} />
                <Text style={styles.loadingText}>Sending 4 ICMP probes...</Text>
              </View>
            ) : pingRes ? (
              <View style={styles.diagBody}>
                <Text style={styles.diagStrong}>
                  {pingRes.received}/{pingRes.sent} received • {pingRes.lossPercent}% loss
                </Text>
                <Text style={styles.diagSub}>
                  {pingRes.avgMs >= 0
                    ? `Min ${pingRes.minMs} ms  •  Avg ${pingRes.avgMs} ms  •  Max ${pingRes.maxMs} ms`
                    : 'No response (firewall may be dropping probes)'}
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}

        {activePanel === 'traceroute' ? (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Traceroute ({device.ip})</Text>
            {tracing ? (
              <View style={styles.loadingRow}>
                <ActivityIndicator size="small" color={colors.primary} />
                <Text style={styles.loadingText}>Tracing network hops...</Text>
              </View>
            ) : traceRes ? (
              <View style={styles.hopList}>
                {traceRes.hops.length === 0 ? (
                  <Text style={styles.diagSub}>No hops returned.</Text>
                ) : (
                  traceRes.hops.map((h) => (
                    <View key={h.hop} style={styles.hopRow}>
                      <Text style={styles.hopNum}>#{h.hop}</Text>
                      <Text style={styles.hopIp} numberOfLines={1}>
                        {h.ip} {h.hostname && h.hostname !== h.ip ? `(${h.hostname})` : ''}
                      </Text>
                      <Text style={styles.hopMs}>{h.rttMs >= 0 ? `${h.rttMs} ms` : '*'}</Text>
                    </View>
                  ))
                )}
              </View>
            ) : null}
          </View>
        ) : null}

        {activePanel === 'ports' ? (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Open Ports ({ports?.length ?? 0})</Text>
            {scanningPorts ? (
              <View style={styles.loadingRow}>
                <ActivityIndicator size="small" color={colors.primary} />
                <Text style={styles.loadingText}>Scanning 19 common service ports...</Text>
              </View>
            ) : ports ? (
              ports.length === 0 ? (
                <Text style={styles.diagSub}>No common service ports open on this device.</Text>
              ) : (
                <View style={styles.portWrap}>
                  {ports.map((p) => (
                    <View key={p.port} style={styles.portChip}>
                      <Text style={styles.portChipText}>
                        {p.port} • {p.service}
                      </Text>
                    </View>
                  ))}
                </View>
              )
            ) : null}
          </View>
        ) : null}

        {activePanel === 'timeline' ? (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Presence Timeline</Text>
            {(device.timeline ?? []).length === 0 ? (
              <Text style={styles.diagSub}>First detected on this scan.</Text>
            ) : (
              (device.timeline ?? []).map((ev, i) => (
                <View key={`${ev.timestamp}_${i}`} style={styles.timelineRow}>
                  <View style={[styles.timelineDot, { backgroundColor: colors.success }]} />
                  <View style={styles.timelineCol}>
                    <Text style={styles.timelineEvt}>{ev.event}</Text>
                    <Text style={styles.timelineTime}>{formatTimestamp(ev.timestamp)}</Text>
                  </View>
                </View>
              ))
            )}
          </View>
        ) : null}

        {/* Fing-Style Network Details Key-Value Table */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Network Details</Text>
          <DetailRow
            label="IP Address"
            value={device.ip}
            highlight
            onPress={() => handleCopy(device.ip, 'IP Address')}
          />
          <DetailRow
            label="MAC Address"
            value={device.macAddress || 'Tap EDIT to store for WoL'}
            muted={!device.macAddress}
            onPress={() =>
              device.macAddress ? handleCopy(device.macAddress, 'MAC Address') : setEditing(true)
            }
          />
          <DetailRow
            label="Bonjour / mDNS Name"
            value={device.bonjourName || device.hostname || '--'}
          />
          <DetailRow
            label="Discovery Source"
            value={device.discoveryMethod || 'ICMP / TCP'}
          />
          <DetailRow
            label="Latency"
            value={device.latencyMs > 0 ? `${device.latencyMs} ms` : 'Local'}
          />
          <DetailRow label="First Seen" value={formatTimestamp(device.firstSeenAt)} />
          <DetailRow label="Last Update" value={formatTimestamp(device.lastSeenAt)} />
          <DetailRow
            label="Scan Sightings"
            value={`${device.seenCount ?? 1} scan(s)`}
          />
          <DetailRow
            label="Web Interface"
            value={`http://${device.ip} ↗`}
            highlight
            isLast
            onPress={() => onOpenUrl(`http://${device.ip}`)}
          />
        </View>
      </ScrollView>

      <ConfirmModal
        visible={confirmRemove}
        title="Remove Device?"
        message={`Forget ${device.name} (${device.ip}) from your device list, saved label, and presence history? It will reappear if detected on a future scan.`}
        confirmLabel="Remove"
        destructive
        onCancel={() => setConfirmRemove(false)}
        onConfirm={() => {
          setConfirmRemove(false);
          onRemoveDevice(device.ip);
        }}
      />
    </View>
  );
};

const CircleAction: React.FC<{
  label: string;
  accent: string;
  borderColor?: string;
  icon: React.ReactNode;
  onPress: () => void;
}> = ({ label, accent, borderColor, icon, onPress }) => {
  const { styles } = useStyles(themeStyles);
  return (
    <TouchableOpacity style={styles.actionItem} activeOpacity={0.8} onPress={onPress}>
      <View
        style={[
          styles.actionCircle,
          { backgroundColor: accent, borderColor: borderColor ?? accent },
        ]}>
        {icon}
      </View>
      <Text style={styles.actionLabel}>{label}</Text>
    </TouchableOpacity>
  );
};

const DetailRow: React.FC<{
  label: string;
  value: string;
  highlight?: boolean;
  muted?: boolean;
  isLast?: boolean;
  onPress?: () => void;
}> = ({ label, value, highlight, muted, isLast, onPress }) => {
  const { styles, colors } = useStyles(themeStyles);
  const inner = (
    <View style={[styles.detailRow, isLast && styles.detailRowLast]}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text
        style={[
          styles.detailValue,
          highlight && { color: colors.primary },
          muted && { color: colors.textMuted },
        ]}
        numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
  if (onPress) {
    return (
      <TouchableOpacity activeOpacity={0.7} onPress={onPress}>
        {inner}
      </TouchableOpacity>
    );
  }
  return inner;
};

const themeStyles = (colors: ColorTheme, _layout: LayoutMetrics) =>
  ({
    root: {
      position: 'absolute',
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      zIndex: 50,
      elevation: 20,
      backgroundColor: colors.background,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 14,
      paddingVertical: 12,
      backgroundColor: colors.surface,
      borderBottomWidth: 1,
      borderColor: colors.border,
    },
    backBtn: {
      padding: 6,
      borderRadius: 9,
      backgroundColor: colors.cardElevated,
      borderWidth: 1,
      borderColor: colors.border,
    },
    headerTitle: {
      fontSize: 16,
      fontWeight: '800',
      color: colors.text,
    },
    editBtn: {
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 9,
      backgroundColor: colors.primarySoft,
    },
    editBtnText: {
      fontSize: 11,
      fontWeight: '900',
      color: colors.primary,
      letterSpacing: 0.7,
    },
    content: {
      padding: 16,
      paddingBottom: 36,
      gap: 14,
    },
    heroCard: {
      backgroundColor: colors.card,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      padding: 16,
      gap: 14,
    },
    heroTop: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
    },
    heroTextCol: {
      flex: 1,
    },
    deviceName: {
      fontSize: 21,
      fontWeight: '900',
      color: colors.text,
    },
    deviceSubtitle: {
      fontSize: 12,
      color: colors.textSecondary,
      marginTop: 3,
    },
    heroIconFrame: {
      width: 52,
      height: 52,
      borderRadius: 14,
      backgroundColor: colors.primarySoft,
      borderWidth: 1,
      borderColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    statusRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingTop: 12,
      borderTopWidth: 1,
      borderColor: colors.border,
    },
    statusDot: {
      width: 9,
      height: 9,
      borderRadius: 5,
    },
    statusText: {
      flex: 1,
      fontSize: 12,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    trustChip: {
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 6,
    },
    trustChipText: {
      fontSize: 9,
      fontWeight: '900',
      letterSpacing: 0.7,
    },
    groupHeading: {
      fontSize: 15,
      fontWeight: '800',
      color: colors.text,
      marginTop: 2,
    },
    actionGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      rowGap: 16,
    },
    actionItem: {
      width: '25%',
      alignItems: 'center',
      gap: 7,
    },
    actionCircle: {
      width: 54,
      height: 54,
      borderRadius: 27,
      borderWidth: 1.5,
      alignItems: 'center',
      justifyContent: 'center',
    },
    actionLabel: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.textSecondary,
      textAlign: 'center',
      lineHeight: 14,
    },
    card: {
      backgroundColor: colors.card,
      borderRadius: 15,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      padding: 15,
      gap: 10,
    },
    sectionTitle: {
      fontSize: 11,
      fontWeight: '800',
      letterSpacing: 0.9,
      textTransform: 'uppercase',
      color: colors.textMuted,
    },
    fieldLabel: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.textSecondary,
    },
    input: {
      backgroundColor: colors.input,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 10,
      color: colors.text,
      fontSize: 14,
    },
    toggleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
    },
    toggleTextCol: {
      flex: 1,
    },
    toggleTitle: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.text,
    },
    toggleSub: {
      fontSize: 11,
      color: colors.textMuted,
      marginTop: 2,
    },
    saveBtn: {
      backgroundColor: colors.primary,
      borderRadius: 10,
      paddingVertical: 11,
      alignItems: 'center',
    },
    saveBtnText: {
      color: colors.textInverse,
      fontSize: 13,
      fontWeight: '800',
    },
    quickBtnRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      marginTop: 4,
    },
    quickPrimaryBtn: {
      flex: 1,
      minWidth: 180,
      backgroundColor: colors.primary,
      borderRadius: 10,
      paddingVertical: 11,
      paddingHorizontal: 12,
      alignItems: 'center',
    },
    quickPrimaryText: {
      color: colors.textInverse,
      fontSize: 12,
      fontWeight: '800',
    },
    quickGhostBtn: {
      backgroundColor: colors.cardElevated,
      borderWidth: 1,
      borderColor: colors.warning,
      borderRadius: 10,
      paddingVertical: 11,
      paddingHorizontal: 14,
      alignItems: 'center',
    },
    quickGhostText: {
      color: colors.warning,
      fontSize: 12,
      fontWeight: '800',
    },
    loadingRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingVertical: 6,
    },
    loadingText: {
      fontSize: 12,
      color: colors.textSecondary,
    },
    diagBody: {
      gap: 4,
    },
    diagStrong: {
      fontSize: 13,
      fontWeight: '800',
      color: colors.text,
    },
    diagSub: {
      fontSize: 12,
      color: colors.textSecondary,
    },
    hopList: {
      gap: 6,
    },
    hopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderRadius: 9,
      paddingHorizontal: 10,
      paddingVertical: 8,
      gap: 8,
    },
    hopNum: {
      fontSize: 11,
      fontWeight: '900',
      color: colors.primary,
      width: 24,
    },
    hopIp: {
      flex: 1,
      fontSize: 12,
      fontWeight: '700',
      color: colors.text,
    },
    hopMs: {
      fontSize: 11,
      fontWeight: '800',
      color: colors.success,
    },
    portWrap: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
    },
    portChip: {
      backgroundColor: colors.primarySoft,
      borderRadius: 7,
      paddingHorizontal: 9,
      paddingVertical: 5,
    },
    portChipText: {
      fontSize: 11,
      fontWeight: '800',
      color: colors.primary,
    },
    timelineRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingVertical: 4,
    },
    timelineDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
    },
    timelineCol: {
      flex: 1,
    },
    timelineEvt: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.text,
    },
    timelineTime: {
      fontSize: 11,
      color: colors.textMuted,
      marginTop: 1,
    },
    detailRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: 10,
      borderBottomWidth: 1,
      borderColor: colors.border,
      gap: 12,
    },
    detailRowLast: {
      borderBottomWidth: 0,
      paddingBottom: 2,
    },
    detailLabel: {
      fontSize: 12,
      color: colors.textSecondary,
      fontWeight: '600',
    },
    detailValue: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.text,
      flexShrink: 1,
      textAlign: 'right',
    },
  }) as const;
