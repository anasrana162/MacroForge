import React, { useMemo, useState } from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import Svg, { Circle, Line, Polyline } from 'react-native-svg';
import { TrashIcon } from '../../../assets/icons';
import { PatternBackdrop } from '../../../components/PatternBackdrop';
import { ColorTheme } from '../../../constants/color';
import { LayoutMetrics, useStyles } from '../../../hooks/useStyles';
import { RoomSignalReading, WifiTelemetry } from '../../../native/NetworkToolkitBridge';

interface NetworkSignalTabProps {
  telemetry: WifiTelemetry | null;
  history: number[];
  roomReadings: RoomSignalReading[];
  onStampRoom: (roomName: string) => void;
  onDeleteRoom: (id: string) => void;
  onOpenRouter: () => void;
  onOpenArCamera: () => void;
}

const ROOM_PRESETS = ['Office', 'Living Room', 'Bedroom', 'Kitchen', 'Hallway', 'Balcony'];

export const NetworkSignalTab: React.FC<NetworkSignalTabProps> = ({
  telemetry,
  history,
  roomReadings,
  onStampRoom,
  onDeleteRoom,
  onOpenRouter,
  onOpenArCamera,
}) => {
  const { styles, colors } = useStyles(themeStyles);
  const [roomInput, setRoomInput] = useState('');

  const rssi = telemetry?.connected ? telemetry.rssi : -100;
  const pct = telemetry?.connected ? telemetry.signalPercent : 0;
  const qualityColor = !telemetry?.connected
    ? colors.textMuted
    : rssi >= -55
    ? colors.success
    : rssi >= -67
    ? colors.accent
    : rssi >= -77
    ? colors.warning
    : colors.error;

  const gaugeRadius = 46;
  const gaugeCirc = 2 * Math.PI * gaugeRadius;
  const gaugeOffset = gaugeCirc * (1 - pct / 100);

  const chartPoints = useMemo(() => {
    const samples = history.length > 0 ? history : [-100];
    const w = 280;
    const h = 76;
    const step = samples.length > 1 ? w / (samples.length - 1) : w;
    return samples
      .map((val, idx) => {
        const clamped = Math.max(-100, Math.min(-35, val));
        const norm = (clamped + 100) / 65; // 0 = -100 dBm, 1 = -35 dBm
        const x = (idx * step).toFixed(1);
        const y = (h - norm * (h - 12) - 6).toFixed(1);
        return `${x},${y}`;
      })
      .join(' ');
  }, [history]);

  const handleStamp = (preset?: string) => {
    const label = (preset ?? roomInput).trim() || `Spot #${roomReadings.length + 1}`;
    onStampRoom(label);
    if (!preset) setRoomInput('');
  };

  return (
    <View style={styles.container}>
      {/* Hero Signal Gauge + Live Info Card */}
      <View style={styles.heroCard}>
        <PatternBackdrop variant="diagonal" accentCorner />
        <View style={styles.heroTop}>
          <View style={styles.gaugeWrap}>
            <Svg width={112} height={112} viewBox="0 0 112 112">
              <Circle
                cx={56}
                cy={56}
                r={gaugeRadius}
                stroke={colors.borderStrong}
                strokeWidth={9}
                fill="none"
              />
              <Circle
                cx={56}
                cy={56}
                r={gaugeRadius}
                stroke={qualityColor}
                strokeWidth={9}
                strokeDasharray={`${gaugeCirc} ${gaugeCirc}`}
                strokeDashoffset={gaugeOffset}
                strokeLinecap="round"
                rotation={-90}
                origin="56, 56"
                fill="none"
              />
            </Svg>
            <View style={styles.gaugeCenter}>
              <Text style={styles.gaugeDbm}>{telemetry?.connected ? `${rssi}` : '--'}</Text>
              <Text style={styles.gaugeUnit}>dBm</Text>
            </View>
          </View>

          <View style={styles.heroInfo}>
            <View style={styles.statusRow}>
              <View style={[styles.liveDot, { backgroundColor: qualityColor }]} />
              <Text style={[styles.qualityLabel, { color: qualityColor }]}>
                {(telemetry?.quality ?? 'Offline').toUpperCase()} • {pct}%
              </Text>
            </View>
            <Text style={styles.ssidTitle} numberOfLines={2}>
              {telemetry?.ssid ?? 'Checking Wi-Fi...'}
            </Text>
            <Text style={styles.heroSub}>
              {telemetry?.connected
                ? `${telemetry.wifiStandard} • ${telemetry.band} (Ch ${telemetry.channel})`
                : 'Connect to Wi-Fi to inspect live signal'}
            </Text>
            {telemetry?.connected && telemetry.gatewayIp ? (
              <TouchableOpacity style={styles.routerChip} onPress={onOpenRouter}>
                <Text style={styles.routerChipText}>Router {telemetry.gatewayIp} ↗</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        {/* Launch Live AR Camera Signal Scanner */}
        <TouchableOpacity
          style={styles.arLaunchBtn}
          activeOpacity={0.85}
          onPress={onOpenArCamera}>
          <View style={styles.arLaunchTextCol}>
            <Text style={styles.arLaunchTitle}>Launch Wi-Fi AR Camera</Text>
            <Text style={styles.arLaunchSub}>
              Walk around with live camera + floating 3D signal spheres &amp; floorplan radar
            </Text>
          </View>
          <View style={styles.arLaunchPill}>
            <Text style={styles.arLaunchPillText}>AR LIVE</Text>
          </View>
        </TouchableOpacity>

        {/* Live 1-Second Rolling Signal Graph */}
        <View style={styles.graphCard}>
          <View style={styles.graphHeader}>
            <Text style={styles.graphTitle}>LIVE SIGNAL STREAM (1s)</Text>
            <Text style={styles.graphRange}>-35 dBm (best) ↔ -100 dBm</Text>
          </View>
          <Svg width="100%" height={78} viewBox="0 0 280 78">
            <Line x1={0} y1={14} x2={280} y2={14} stroke={colors.border} strokeDasharray="4 4" strokeWidth={1} />
            <Line x1={0} y1={42} x2={280} y2={42} stroke={colors.border} strokeDasharray="4 4" strokeWidth={1} />
            <Line x1={0} y1={70} x2={280} y2={70} stroke={colors.border} strokeDasharray="4 4" strokeWidth={1} />
            <Polyline
              points={chartPoints}
              fill="none"
              stroke={qualityColor}
              strokeWidth={2.6}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          </Svg>
        </View>
      </View>

      {/* Live Telemetry Bento Grid */}
      <View style={styles.statsGrid}>
        <StatTile
          label="Link Speed"
          value={telemetry?.connected ? `${telemetry.linkSpeedMbps} Mbps` : '--'}
          sub={
            telemetry?.connected
              ? `Tx ${telemetry.txLinkSpeedMbps} / Rx ${telemetry.rxLinkSpeedMbps}`
              : 'Offline'
          }
        />
        <StatTile
          label="Frequency"
          value={telemetry?.connected ? `${telemetry.frequencyMhz} MHz` : '--'}
          sub={telemetry?.connected ? `${telemetry.band} • Ch ${telemetry.channel}` : '--'}
        />
        <StatTile
          label="Local IP"
          value={telemetry?.localIp || '--'}
          sub={telemetry?.subnetMask ? `Mask ${telemetry.subnetMask}` : '--'}
        />
        <StatTile
          label="DNS Server"
          value={telemetry?.dnsServers?.[0] || '--'}
          sub={telemetry?.gatewayIp ? `GW ${telemetry.gatewayIp}` : '--'}
        />
      </View>

      {/* Walk-Around Room Signal Mapper (WiFiAR style without heavy ARCore) */}
      <View style={styles.mapperCard}>
        <Text style={styles.sectionTitle}>Walk-Around Room Signal Mapper</Text>
        <Text style={styles.mapperHint}>
          Walk to any room or desk and stamp the live dBm signal to compare coverage & find dead
          zones.
        </Text>

        <View style={styles.inputRow}>
          <TextInput
            value={roomInput}
            onChangeText={setRoomInput}
            placeholder="Room or spot name (e.g., Desk)"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
          />
          <TouchableOpacity
            style={styles.stampBtn}
            disabled={!telemetry?.connected}
            onPress={() => handleStamp()}>
            <Text style={styles.stampBtnText}>Stamp</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.presetRow}>
          {ROOM_PRESETS.map((p) => (
            <TouchableOpacity
              key={p}
              style={styles.presetChip}
              disabled={!telemetry?.connected}
              onPress={() => handleStamp(p)}>
              <Text style={styles.presetText}>+ {p}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {roomReadings.length === 0 ? (
          <Text style={styles.emptyRooms}>
            No spots logged yet — tap a room preset above while walking around.
          </Text>
        ) : (
          roomReadings.map((r) => {
            const barColor =
              r.rssi >= -55
                ? colors.success
                : r.rssi >= -67
                ? colors.accent
                : r.rssi >= -77
                ? colors.warning
                : colors.error;
            return (
              <View key={r.id} style={styles.roomRow}>
                <View style={styles.roomInfo}>
                  <View style={styles.roomTop}>
                    <Text style={styles.roomName}>{r.room}</Text>
                    <Text style={[styles.roomDbm, { color: barColor }]}>
                      {r.rssi} dBm ({r.signalPercent}%)
                    </Text>
                  </View>
                  <View style={styles.roomBarTrack}>
                    <View
                      style={[
                        styles.roomBarFill,
                        { width: `${Math.max(8, r.signalPercent)}%`, backgroundColor: barColor },
                      ]}
                    />
                  </View>
                  <Text style={styles.roomMeta}>
                    {r.ssid} • {r.band} Ch {r.channel} • {r.linkSpeedMbps} Mbps
                  </Text>
                </View>
                <TouchableOpacity onPress={() => onDeleteRoom(r.id)} hitSlop={8}>
                  <TrashIcon color={colors.textMuted} size={15} />
                </TouchableOpacity>
              </View>
            );
          })
        )}
      </View>
    </View>
  );
};

const StatTile: React.FC<{ label: string; value: string; sub: string }> = ({ label, value, sub }) => {
  const { styles } = useStyles(themeStyles);
  return (
    <View style={styles.statTile}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statVal} numberOfLines={1}>
        {value}
      </Text>
      <Text style={styles.statSub} numberOfLines={1}>
        {sub}
      </Text>
    </View>
  );
};

const themeStyles = (colors: ColorTheme, _layout: LayoutMetrics) =>
  ({
    container: {
      gap: 14,
    },
    heroCard: {
      backgroundColor: colors.card,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      padding: 15,
      overflow: 'hidden',
      gap: 14,
    },
    heroTop: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14,
    },
    gaugeWrap: {
      width: 112,
      height: 112,
      alignItems: 'center',
      justifyContent: 'center',
    },
    gaugeCenter: {
      position: 'absolute',
      alignItems: 'center',
    },
    gaugeDbm: {
      fontSize: 24,
      fontWeight: '900',
      color: colors.text,
    },
    gaugeUnit: {
      fontSize: 10,
      fontWeight: '800',
      color: colors.textMuted,
      letterSpacing: 0.8,
    },
    heroInfo: {
      flex: 1,
      gap: 4,
    },
    statusRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    liveDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
    },
    qualityLabel: {
      fontSize: 11,
      fontWeight: '800',
      letterSpacing: 0.8,
    },
    ssidTitle: {
      fontSize: 17,
      fontWeight: '800',
      color: colors.text,
    },
    heroSub: {
      fontSize: 12,
      color: colors.textSecondary,
    },
    routerChip: {
      alignSelf: 'flex-start',
      marginTop: 4,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 8,
      backgroundColor: colors.primarySoft,
      borderWidth: 1,
      borderColor: colors.primary,
    },
    routerChipText: {
      fontSize: 11,
      fontWeight: '800',
      color: colors.primary,
    },
    arLaunchBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: colors.primary,
      borderRadius: 12,
      paddingHorizontal: 14,
      paddingVertical: 12,
      gap: 10,
    },
    arLaunchTextCol: {
      flex: 1,
    },
    arLaunchTitle: {
      color: colors.textInverse,
      fontSize: 14,
      fontWeight: '900',
    },
    arLaunchSub: {
      color: colors.textInverse,
      fontSize: 11,
      opacity: 0.88,
      marginTop: 2,
      lineHeight: 15,
    },
    arLaunchPill: {
      backgroundColor: colors.overlay,
      borderRadius: 99,
      paddingHorizontal: 10,
      paddingVertical: 5,
    },
    arLaunchPillText: {
      color: colors.textInverse,
      fontSize: 10,
      fontWeight: '900',
      letterSpacing: 0.8,
    },
    graphCard: {
      backgroundColor: colors.surface,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 10,
      gap: 6,
    },
    graphHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    graphTitle: {
      fontSize: 10,
      fontWeight: '800',
      letterSpacing: 0.8,
      color: colors.textMuted,
    },
    graphRange: {
      fontSize: 9,
      color: colors.textMuted,
      fontWeight: '600',
    },
    statsGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      rowGap: 10,
    },
    statTile: {
      width: '48.5%',
      backgroundColor: colors.card,
      borderRadius: 13,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      padding: 12,
      gap: 3,
    },
    statLabel: {
      fontSize: 10,
      fontWeight: '800',
      letterSpacing: 0.8,
      textTransform: 'uppercase',
      color: colors.textMuted,
    },
    statVal: {
      fontSize: 15,
      fontWeight: '800',
      color: colors.text,
    },
    statSub: {
      fontSize: 11,
      color: colors.textSecondary,
    },
    mapperCard: {
      backgroundColor: colors.card,
      borderRadius: 16,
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
    mapperHint: {
      fontSize: 12,
      color: colors.textSecondary,
      lineHeight: 17,
      marginTop: -4,
    },
    inputRow: {
      flexDirection: 'row',
      gap: 8,
    },
    input: {
      flex: 1,
      backgroundColor: colors.input,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 9,
      color: colors.text,
      fontSize: 13,
    },
    stampBtn: {
      backgroundColor: colors.primary,
      paddingHorizontal: 16,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
    },
    stampBtnText: {
      color: colors.textInverse,
      fontSize: 12,
      fontWeight: '800',
    },
    presetRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 7,
    },
    presetChip: {
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 8,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    presetText: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.textSecondary,
    },
    emptyRooms: {
      fontSize: 12,
      color: colors.textMuted,
      paddingVertical: 4,
    },
    roomRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: colors.surface,
      borderRadius: 11,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 11,
    },
    roomInfo: {
      flex: 1,
      gap: 5,
    },
    roomTop: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    roomName: {
      fontSize: 13,
      fontWeight: '800',
      color: colors.text,
    },
    roomDbm: {
      fontSize: 12,
      fontWeight: '800',
    },
    roomBarTrack: {
      height: 5,
      borderRadius: 3,
      backgroundColor: colors.border,
      overflow: 'hidden',
    },
    roomBarFill: {
      height: '100%',
      borderRadius: 3,
    },
    roomMeta: {
      fontSize: 10,
      color: colors.textMuted,
    },
  }) as const;
