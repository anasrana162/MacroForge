import React, { useState } from 'react';
import { ActivityIndicator, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { ColorTheme } from '../../../constants/color';
import { LayoutMetrics, useStyles } from '../../../hooks/useStyles';
import {
  NetworkToolkitBridge,
  PingResult,
  PublicIpResult,
  TracerouteResult,
  WifiTelemetry,
} from '../../../native/NetworkToolkitBridge';
import { useToastStore } from '../../../store/toastStore';

interface NetworkToolsTabProps {
  telemetry: WifiTelemetry | null;
  onOpenRouter: () => void;
}

export const NetworkToolsTab: React.FC<NetworkToolsTabProps> = ({ telemetry, onOpenRouter }) => {
  const { styles, colors } = useStyles(themeStyles);
  const showToast = useToastStore((s) => s.showToast);

  const [pingTarget, setPingTarget] = useState('1.1.1.1');
  const [pinging, setPinging] = useState(false);
  const [pingRes, setPingRes] = useState<PingResult | null>(null);
  const [tracing, setTracing] = useState(false);
  const [traceRes, setTraceRes] = useState<TracerouteResult | null>(null);

  const [wolMac, setWolMac] = useState('');
  const [wolBroadcast, setWolBroadcast] = useState('255.255.255.255');
  const [sendingWol, setSendingWol] = useState(false);

  const [publicIp, setPublicIp] = useState<PublicIpResult | null>(null);
  const [loadingPublicIp, setLoadingPublicIp] = useState(false);

  const runPing = async (targetOverride?: string) => {
    const host = (targetOverride ?? pingTarget).trim();
    if (!host) return;
    if (targetOverride) setPingTarget(targetOverride);
    setPinging(true);
    try {
      const res = await NetworkToolkitBridge.pingHost(host, 4);
      setPingRes(res);
    } catch (e) {
      showToast(`Ping failed: ${String(e)}`, 'error');
    } finally {
      setPinging(false);
    }
  };

  const runTraceroute = async () => {
    const host = pingTarget.trim();
    if (!host) return;
    setTracing(true);
    try {
      const res = await NetworkToolkitBridge.tracerouteHost(host, 14);
      setTraceRes(res);
    } catch (e) {
      showToast(`Traceroute failed: ${String(e)}`, 'error');
    } finally {
      setTracing(false);
    }
  };

  const handleSendWol = async () => {
    const mac = wolMac.trim();
    if (!mac) {
      showToast('Enter a target MAC address (AA:BB:CC:DD:EE:FF)', 'warning');
      return;
    }
    setSendingWol(true);
    try {
      await NetworkToolkitBridge.sendWakeOnLan(mac, wolBroadcast.trim() || '255.255.255.255');
      showToast(`Wake-on-LAN packet sent to ${mac}`, 'success');
    } catch (e) {
      showToast(`WoL failed: ${String(e)}`, 'error');
    } finally {
      setSendingWol(false);
    }
  };

  const fetchPublicIp = async () => {
    setLoadingPublicIp(true);
    try {
      const res = await NetworkToolkitBridge.getPublicIp();
      setPublicIp(res);
      if (!res.online) {
        showToast('Could not reach public IP service', 'warning');
      }
    } catch (e) {
      showToast(`Lookup failed: ${String(e)}`, 'error');
    } finally {
      setLoadingPublicIp(false);
    }
  };

  const pingPresets = [
    ...(telemetry?.gatewayIp ? [{ label: `Router (${telemetry.gatewayIp})`, host: telemetry.gatewayIp }] : []),
    { label: 'Cloudflare 1.1.1.1', host: '1.1.1.1' },
    { label: 'Google 8.8.8.8', host: '8.8.8.8' },
  ];

  return (
    <View style={styles.container}>
      {/* Ping & Latency Diagnostics */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Ping & Latency Monitor</Text>
        <View style={styles.row}>
          <TextInput
            value={pingTarget}
            onChangeText={setPingTarget}
            placeholder="Host or IP (e.g., 1.1.1.1)"
            placeholderTextColor={colors.textMuted}
            autoCapitalize="none"
            style={styles.input}
          />
          <TouchableOpacity style={styles.primaryBtn} disabled={pinging} onPress={() => runPing()}>
            {pinging ? <ActivityIndicator size="small" color={colors.textInverse} /> : null}
            <Text style={styles.primaryBtnText}>{pinging ? '...' : 'Ping'}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.traceBtn} disabled={tracing} onPress={runTraceroute}>
            {tracing ? <ActivityIndicator size="small" color={colors.text} /> : null}
            <Text style={styles.secondaryBtnText}>{tracing ? '...' : 'Trace'}</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.presetRow}>
          {pingPresets.map((p) => (
            <TouchableOpacity key={p.host} style={styles.presetChip} onPress={() => runPing(p.host)}>
              <Text style={styles.presetText}>{p.label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {pingRes ? (
          <View style={styles.resultBox}>
            <Text style={styles.resultTitle}>
              {pingRes.host} {pingRes.resolvedIp && pingRes.resolvedIp !== pingRes.host ? `(${pingRes.resolvedIp})` : ''}
            </Text>
            <Text style={styles.resultMeta}>
              Received {pingRes.received}/{pingRes.sent} • Loss {pingRes.lossPercent}%
            </Text>
            {pingRes.avgMs >= 0 ? (
              <Text style={styles.resultStrong}>
                Min {pingRes.minMs} ms  •  Avg {pingRes.avgMs} ms  •  Max {pingRes.maxMs} ms
              </Text>
            ) : (
              <Text style={styles.resultWarn}>No response from host</Text>
            )}
          </View>
        ) : null}

        {traceRes ? (
          <View style={styles.resultBox}>
            <Text style={styles.resultTitle}>
              Traceroute → {traceRes.host} ({traceRes.hops.length} hops)
            </Text>
            {traceRes.hops.map((h) => (
              <Text key={h.hop} style={styles.resultMeta}>
                #{h.hop}  {h.ip} {h.rttMs >= 0 ? `(${h.rttMs} ms)` : '(timeout)'}
              </Text>
            ))}
          </View>
        ) : null}
      </View>

      {/* Wake-on-LAN */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Wake-on-LAN (Magic Packet)</Text>
        <Text style={styles.cardSub}>
          Wake a PC, Mac, or NAS on your local Wi-Fi network. You can also automate this using the
          &ldquo;Wake-on-LAN&rdquo; action in any MacroForge macro!
        </Text>
        <TextInput
          value={wolMac}
          onChangeText={setWolMac}
          placeholder="Target MAC (e.g., AA:BB:CC:DD:EE:FF)"
          placeholderTextColor={colors.textMuted}
          autoCapitalize="characters"
          style={styles.inputFull}
        />
        <TextInput
          value={wolBroadcast}
          onChangeText={setWolBroadcast}
          placeholder="Broadcast IP (default 255.255.255.255)"
          placeholderTextColor={colors.textMuted}
          autoCapitalize="none"
          style={styles.inputFull}
        />
        <TouchableOpacity
          style={styles.fullBtn}
          disabled={sendingWol}
          onPress={handleSendWol}>
          <Text style={styles.primaryBtnText}>
            {sendingWol ? 'Sending Packet...' : 'Send Wake-on-LAN Packet'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Public IP & Router Admin */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>WAN & Router Access</Text>
        <View style={styles.actionRow}>
          <TouchableOpacity
            style={styles.secondaryBtn}
            disabled={loadingPublicIp}
            onPress={fetchPublicIp}>
            {loadingPublicIp ? <ActivityIndicator size="small" color={colors.text} /> : null}
            <Text style={styles.secondaryBtnText}>Check Public IP</Text>
          </TouchableOpacity>
          {telemetry?.gatewayIp ? (
            <TouchableOpacity style={styles.secondaryBtn} onPress={onOpenRouter}>
              <Text style={styles.secondaryBtnText}>Open Router Admin ↗</Text>
            </TouchableOpacity>
          ) : null}
        </View>
        {publicIp ? (
          <View style={styles.resultBox}>
            <Text style={styles.resultTitle}>
              Public WAN IP: {publicIp.online ? publicIp.publicIp : 'Offline'}
            </Text>
            <Text style={styles.resultMeta}>
              Local IP: {telemetry?.localIp || '--'} • Gateway: {telemetry?.gatewayIp || '--'}
            </Text>
          </View>
        ) : null}
      </View>
    </View>
  );
};

const themeStyles = (colors: ColorTheme, _layout: LayoutMetrics) =>
  ({
    container: {
      gap: 14,
    },
    card: {
      backgroundColor: colors.card,
      borderRadius: 15,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      padding: 15,
      gap: 10,
    },
    cardTitle: {
      fontSize: 11,
      fontWeight: '800',
      letterSpacing: 0.9,
      textTransform: 'uppercase',
      color: colors.textMuted,
    },
    cardSub: {
      fontSize: 12,
      color: colors.textSecondary,
      lineHeight: 17,
      marginTop: -4,
    },
    row: {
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
      paddingVertical: 10,
      color: colors.text,
      fontSize: 13,
    },
    inputFull: {
      backgroundColor: colors.input,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 10,
      color: colors.text,
      fontSize: 13,
    },
    primaryBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: colors.primary,
      paddingHorizontal: 14,
      borderRadius: 10,
    },
    traceBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 4,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      paddingHorizontal: 12,
      borderRadius: 10,
    },
    fullBtn: {
      backgroundColor: colors.primary,
      paddingVertical: 12,
      borderRadius: 10,
      alignItems: 'center',
    },
    primaryBtnText: {
      color: colors.textInverse,
      fontSize: 13,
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
    resultBox: {
      backgroundColor: colors.surface,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 12,
      gap: 4,
    },
    resultTitle: {
      fontSize: 13,
      fontWeight: '800',
      color: colors.text,
    },
    resultMeta: {
      fontSize: 11,
      color: colors.textSecondary,
    },
    resultStrong: {
      fontSize: 12,
      fontWeight: '800',
      color: colors.success,
      marginTop: 2,
    },
    resultWarn: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.warning,
    },
    actionRow: {
      flexDirection: 'row',
      gap: 8,
    },
    secondaryBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      borderRadius: 10,
      paddingVertical: 11,
    },
    secondaryBtnText: {
      color: colors.text,
      fontSize: 12,
      fontWeight: '800',
    },
  }) as const;
