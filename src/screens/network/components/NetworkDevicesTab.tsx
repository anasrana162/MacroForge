import React from 'react';
import { ActivityIndicator, Text, TouchableOpacity, View } from 'react-native';
import { PatternBackdrop } from '../../../components/PatternBackdrop';
import { ColorTheme } from '../../../constants/color';
import { LayoutMetrics, useStyles } from '../../../hooks/useStyles';
import { LanDevice, LanScanResult } from '../../../native/NetworkToolkitBridge';

interface NetworkDevicesTabProps {
  scanResult: LanScanResult | null;
  scanning: boolean;
  gatewayIp: string;
  onScan: () => void;
  onSelectDevice: (device: LanDevice) => void;
  onOpenRouter: () => void;
}

const CATEGORY_LABEL: Record<string, string> = {
  ROUTER: 'ROUTER',
  THIS_PHONE: 'THIS PHONE',
  APPLE: 'APPLE',
  TV: 'TV / CAST',
  PRINTER: 'PRINTER',
  PC: 'PC / NAS',
  IOT: 'SMART IOT',
  PHONE: 'PHONE',
  DEVICE: 'DEVICE',
};

export const NetworkDevicesTab: React.FC<NetworkDevicesTabProps> = ({
  scanResult,
  scanning,
  gatewayIp,
  onScan,
  onSelectDevice,
  onOpenRouter,
}) => {
  const { styles, colors } = useStyles(themeStyles);
  const devices = scanResult?.devices ?? [];
  const trustedCount = devices.filter((d) => d.trusted).length;
  const unknownCount = devices.length - trustedCount;

  return (
    <View style={styles.container}>
      {/* Action Header Card */}
      <View style={styles.headerCard}>
        <PatternBackdrop variant="dots" />
        <View style={styles.summaryRow}>
          <View style={styles.summaryPill}>
            <Text style={styles.summaryNum}>{devices.length}</Text>
            <Text style={styles.summaryLbl}>ONLINE</Text>
          </View>
          <View style={styles.summaryPill}>
            <Text style={[styles.summaryNum, { color: colors.success }]}>{trustedCount}</Text>
            <Text style={styles.summaryLbl}>TRUSTED</Text>
          </View>
          <View style={styles.summaryPill}>
            <Text style={[styles.summaryNum, { color: unknownCount > 0 ? colors.warning : colors.textMuted }]}>
              {unknownCount}
            </Text>
            <Text style={styles.summaryLbl}>UNKNOWN</Text>
          </View>
        </View>

        <View style={styles.btnRow}>
          <TouchableOpacity
            style={styles.scanBtn}
            disabled={scanning}
            activeOpacity={0.85}
            onPress={onScan}>
            {scanning ? (
              <ActivityIndicator size="small" color={colors.textInverse} />
            ) : null}
            <Text style={styles.scanBtnText}>
              {scanning ? 'Scanning LAN (.1–.254)...' : 'Scan Wi-Fi Devices'}
            </Text>
          </TouchableOpacity>

          {gatewayIp ? (
            <TouchableOpacity style={styles.routerBtn} onPress={onOpenRouter}>
              <Text style={styles.routerBtnText}>Router Admin ↗</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        <Text style={styles.noteText}>
          Uses parallel TCP + ICMP + mDNS + SSDP + NetBIOS discovery. To block an unknown device,
          tap Router Admin to manage your router&apos;s Access Control / Blocklist.
        </Text>
      </View>

      {devices.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyTitle}>
            {scanning ? 'Discovering devices on your Wi-Fi...' : 'No devices scanned yet'}
          </Text>
          <Text style={styles.emptySub}>
            Tap &ldquo;Scan Wi-Fi Devices&rdquo; above to list phones, laptops, TVs, printers, and
            smart devices connected to your current Wi-Fi network.
          </Text>
        </View>
      ) : (
        devices.map((dev) => {
          const catTag = CATEGORY_LABEL[dev.category] ?? 'DEVICE';
          return (
            <TouchableOpacity
              key={dev.ip}
              style={styles.deviceCard}
              activeOpacity={0.8}
              onPress={() => onSelectDevice(dev)}>
              <View style={styles.deviceTop}>
                <View style={styles.nameGroup}>
                  <View
                    style={[
                      styles.trustDot,
                      { backgroundColor: dev.trusted ? colors.success : colors.warning },
                    ]}
                  />
                  <Text style={styles.deviceName} numberOfLines={1}>
                    {dev.name}
                  </Text>
                </View>
                <View style={[styles.catBadge, dev.isGateway && styles.catBadgePrimary]}>
                  <Text style={[styles.catBadgeText, dev.isGateway && styles.catBadgeTextPrimary]}>
                    {catTag}
                  </Text>
                </View>
              </View>

              <View style={styles.deviceBottom}>
                <Text style={styles.deviceIp}>
                  {dev.ip}
                  {dev.latencyMs > 0 ? `  •  ${dev.latencyMs} ms` : ''}
                  {dev.openPorts.length > 0 ? `  •  Ports: ${dev.openPorts.join(', ')}` : ''}
                </Text>
                <Text style={styles.inspectHint}>Inspect ›</Text>
              </View>
            </TouchableOpacity>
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
      overflow: 'hidden',
      gap: 12,
    },
    summaryRow: {
      flexDirection: 'row',
      gap: 8,
    },
    summaryPill: {
      flex: 1,
      backgroundColor: colors.surface,
      borderRadius: 11,
      borderWidth: 1,
      borderColor: colors.border,
      paddingVertical: 10,
      alignItems: 'center',
    },
    summaryNum: {
      fontSize: 20,
      fontWeight: '900',
      color: colors.text,
    },
    summaryLbl: {
      fontSize: 9,
      fontWeight: '800',
      letterSpacing: 0.9,
      color: colors.textMuted,
      marginTop: 2,
    },
    btnRow: {
      flexDirection: 'row',
      gap: 8,
    },
    scanBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      backgroundColor: colors.primary,
      paddingVertical: 11,
      borderRadius: 10,
    },
    scanBtnText: {
      color: colors.textInverse,
      fontSize: 13,
      fontWeight: '800',
    },
    routerBtn: {
      paddingHorizontal: 13,
      paddingVertical: 11,
      borderRadius: 10,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      justifyContent: 'center',
    },
    routerBtnText: {
      color: colors.text,
      fontSize: 12,
      fontWeight: '800',
    },
    noteText: {
      fontSize: 11,
      color: colors.textMuted,
      lineHeight: 16,
    },
    emptyCard: {
      backgroundColor: colors.card,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 20,
      gap: 5,
    },
    emptyTitle: {
      fontSize: 14,
      fontWeight: '800',
      color: colors.text,
    },
    emptySub: {
      fontSize: 12,
      color: colors.textSecondary,
      lineHeight: 18,
    },
    deviceCard: {
      backgroundColor: colors.card,
      borderRadius: 13,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      padding: 13,
      gap: 7,
    },
    deviceTop: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    nameGroup: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    trustDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
    },
    deviceName: {
      fontSize: 14,
      fontWeight: '800',
      color: colors.text,
      flex: 1,
    },
    catBadge: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 6,
      paddingHorizontal: 7,
      paddingVertical: 2,
    },
    catBadgePrimary: {
      backgroundColor: colors.primarySoft,
      borderColor: colors.primary,
    },
    catBadgeText: {
      fontSize: 9,
      fontWeight: '800',
      color: colors.textSecondary,
      letterSpacing: 0.6,
    },
    catBadgeTextPrimary: {
      color: colors.primary,
    },
    deviceBottom: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    deviceIp: {
      fontSize: 11,
      color: colors.textSecondary,
      flex: 1,
    },
    inspectHint: {
      fontSize: 11,
      fontWeight: '800',
      color: colors.primary,
    },
  }) as const;
