import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Text, TouchableOpacity, View } from 'react-native';
import Svg, { Rect, Text as SvgText } from 'react-native-svg';
import { ColorTheme } from '../../../constants/color';
import { LayoutMetrics, useStyles } from '../../../hooks/useStyles';
import { NearbyWifiScanResult } from '../../../native/NetworkToolkitBridge';

interface NetworkChannelsTabProps {
  nearby: NearbyWifiScanResult | null;
  scanning: boolean;
  onScan: () => void;
}

const CHANNELS_24 = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];
const CHANNELS_5 = [36, 40, 44, 48, 52, 60, 100, 149, 153, 157, 161, 165];

export const NetworkChannelsTab: React.FC<NetworkChannelsTabProps> = ({
  nearby,
  scanning,
  onScan,
}) => {
  const { styles, colors } = useStyles(themeStyles);
  const [band, setBand] = useState<'2.4 GHz' | '5 GHz'>('2.4 GHz');

  const aps = nearby?.aps ?? [];
  const filteredAps = useMemo(() => aps.filter((a) => a.band === band), [aps, band]);

  const channelList = band === '2.4 GHz' ? CHANNELS_24 : CHANNELS_5;
  const recommended =
    band === '2.4 GHz'
      ? nearby?.recommendedChannel24 ?? 1
      : nearby?.recommendedChannel5 ?? 36;

  const channelCounts = useMemo(() => {
    const map: Record<number, number> = {};
    for (const ch of channelList) map[ch] = 0;
    for (const ap of filteredAps) {
      if (map[ap.channel] !== undefined) {
        map[ap.channel] += 1;
      }
    }
    return map;
  }, [filteredAps, channelList]);

  const maxCount = Math.max(1, ...Object.values(channelCounts));

  return (
    <View style={styles.container}>
      <View style={styles.headerCard}>
        <View style={styles.topRow}>
          <View style={styles.bandSwitch}>
            {(['2.4 GHz', '5 GHz'] as const).map((b) => {
              const active = band === b;
              return (
                <TouchableOpacity
                  key={b}
                  style={[styles.bandPill, active && styles.bandPillActive]}
                  onPress={() => setBand(b)}>
                  <Text style={[styles.bandText, active && styles.bandTextActive]}>{b}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <TouchableOpacity style={styles.scanBtn} disabled={scanning} onPress={onScan}>
            {scanning ? <ActivityIndicator size="small" color={colors.textInverse} /> : null}
            <Text style={styles.scanBtnText}>{scanning ? 'Scanning...' : 'Scan APs'}</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.recBanner}>
          <Text style={styles.recLabel}>CLEANEST {band} CHANNEL</Text>
          <Text style={styles.recValue}>Channel {recommended}</Text>
        </View>

        {/* SVG Channel Congestion Bar Chart */}
        <View style={styles.chartWrap}>
          <Svg width="100%" height={106} viewBox="0 0 300 106">
            {channelList.map((ch, idx) => {
              const count = channelCounts[ch] ?? 0;
              const barW = 300 / channelList.length - 4;
              const x = idx * (300 / channelList.length) + 2;
              const maxBarH = 68;
              const h = count === 0 ? 5 : Math.max(12, (count / maxCount) * maxBarH);
              const y = 82 - h;
              const isRec = ch === recommended;
              const fill = isRec
                ? colors.success
                : count >= 3
                ? colors.error
                : count >= 1
                ? colors.primary
                : colors.borderStrong;
              return (
                <React.Fragment key={ch}>
                  <Rect x={x} y={y} width={barW} height={h} rx={4} fill={fill} />
                  {count > 0 ? (
                    <SvgText
                      x={x + barW / 2}
                      y={y - 4}
                      fontSize="9"
                      fontWeight="bold"
                      fill={colors.text}
                      textAnchor="middle">
                      {count}
                    </SvgText>
                  ) : null}
                  <SvgText
                    x={x + barW / 2}
                    y={98}
                    fontSize="8.5"
                    fontWeight="bold"
                    fill={isRec ? colors.success : colors.textMuted}
                    textAnchor="middle">
                    {ch}
                  </SvgText>
                </React.Fragment>
              );
            })}
          </Svg>
        </View>

        {nearby && !nearby.scanTriggered ? (
          <Text style={styles.throttleHint}>
            Android scan throttling is active (showing cached results). You can disable Wi-Fi scan
            throttling in Developer Options for instant rescans.
          </Text>
        ) : null}
      </View>

      <Text style={styles.sectionTitle}>
        Nearby {band} Access Points ({filteredAps.length})
      </Text>

      {filteredAps.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyTitle}>No {band} networks found</Text>
          <Text style={styles.emptySub}>
            Make sure Location is enabled on your phone and tap &ldquo;Scan APs&rdquo; above.
          </Text>
        </View>
      ) : (
        filteredAps.map((ap, i) => {
          const sigColor =
            ap.rssi >= -55
              ? colors.success
              : ap.rssi >= -67
              ? colors.accent
              : ap.rssi >= -77
              ? colors.warning
              : colors.error;
          return (
            <View
              key={`${ap.bssid}_${i}`}
              style={[styles.apCard, ap.isConnected && styles.apCardConnected]}>
              <View style={styles.apTop}>
                <Text style={styles.apSsid} numberOfLines={1}>
                  {ap.ssid}
                </Text>
                <Text style={[styles.apRssi, { color: sigColor }]}>{ap.rssi} dBm</Text>
              </View>
              <View style={styles.barTrack}>
                <View
                  style={[
                    styles.barFill,
                    { width: `${Math.max(8, ap.signalPercent)}%`, backgroundColor: sigColor },
                  ]}
                />
              </View>
              <Text style={styles.apMeta}>
                Ch {ap.channel} ({ap.channelWidthMhz} MHz) • {ap.security}
                {ap.isConnected ? ' • CONNECTED' : ''}
              </Text>
            </View>
          );
        })
      )}
    </View>
  );
};

const themeStyles = (colors: ColorTheme, _layout: LayoutMetrics) =>
  ({
    container: {
      gap: 11,
    },
    headerCard: {
      backgroundColor: colors.card,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      padding: 15,
      gap: 12,
    },
    topRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
    },
    bandSwitch: {
      flexDirection: 'row',
      backgroundColor: colors.surface,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 3,
      gap: 4,
    },
    bandPill: {
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 8,
    },
    bandPillActive: {
      backgroundColor: colors.primary,
    },
    bandText: {
      fontSize: 12,
      fontWeight: '800',
      color: colors.textSecondary,
    },
    bandTextActive: {
      color: colors.textInverse,
    },
    scanBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: colors.primary,
      paddingHorizontal: 14,
      paddingVertical: 9,
      borderRadius: 10,
    },
    scanBtnText: {
      color: colors.textInverse,
      fontSize: 12,
      fontWeight: '800',
    },
    recBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: colors.surface,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: 12,
      paddingVertical: 9,
    },
    recLabel: {
      fontSize: 10,
      fontWeight: '800',
      letterSpacing: 0.8,
      color: colors.textMuted,
    },
    recValue: {
      fontSize: 13,
      fontWeight: '900',
      color: colors.success,
    },
    chartWrap: {
      backgroundColor: colors.surface,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: 8,
      paddingVertical: 6,
    },
    throttleHint: {
      fontSize: 11,
      color: colors.warning,
      lineHeight: 16,
    },
    sectionTitle: {
      fontSize: 11,
      fontWeight: '800',
      letterSpacing: 0.9,
      textTransform: 'uppercase',
      color: colors.textMuted,
      marginTop: 2,
    },
    emptyCard: {
      backgroundColor: colors.card,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 18,
      gap: 4,
    },
    emptyTitle: {
      fontSize: 14,
      fontWeight: '800',
      color: colors.text,
    },
    emptySub: {
      fontSize: 12,
      color: colors.textSecondary,
      lineHeight: 17,
    },
    apCard: {
      backgroundColor: colors.card,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      padding: 12,
      gap: 6,
    },
    apCardConnected: {
      borderColor: colors.primary,
    },
    apTop: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: 8,
    },
    apSsid: {
      fontSize: 14,
      fontWeight: '800',
      color: colors.text,
      flex: 1,
    },
    apRssi: {
      fontSize: 12,
      fontWeight: '900',
    },
    barTrack: {
      height: 5,
      borderRadius: 3,
      backgroundColor: colors.border,
      overflow: 'hidden',
    },
    barFill: {
      height: '100%',
      borderRadius: 3,
    },
    apMeta: {
      fontSize: 11,
      color: colors.textSecondary,
    },
  }) as const;
