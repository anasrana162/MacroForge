import React, { useEffect, useRef } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { TerminalIcon } from '../../../assets/icons';
import { ColorTheme } from '../../../constants/color';
import { LayoutMetrics, useStyles } from '../../../hooks/useStyles';
import { LinuxInstallProgress } from '../../../native/LinuxTerminalBridge';

interface AlpineSetupViewProps {
  prootReady: boolean;
  installing: boolean;
  progress: LinuxInstallProgress | null;
  errorMessage: string | null;
  onStartInstall: () => void;
  onCancelInstall: () => void;
}

const STAGE_STEPS = [
  { id: 'resolving', label: 'Resolve latest Alpine ARM64 release' },
  { id: 'downloading', label: 'Download minirootfs (~3.5 MB)' },
  { id: 'extracting', label: 'Extract root filesystem & symlinks' },
  { id: 'configuring', label: 'Configure DNS, apk repos & /sdcard mount' },
] as const;

const STAGE_ORDER: Record<string, number> = {
  resolving: 0,
  downloading: 1,
  extracting: 2,
  configuring: 3,
  ready: 4,
};

export const AlpineSetupView: React.FC<AlpineSetupViewProps> = ({
  prootReady,
  installing,
  progress,
  errorMessage,
  onStartInstall,
  onCancelInstall,
}) => {
  const { styles, colors } = useStyles(themeStyles);

  const pulseAnim = useRef(new Animated.Value(0)).current;
  const barAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: installing ? 750 : 1600,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0,
          duration: installing ? 750 : 1600,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [installing, pulseAnim]);

  useEffect(() => {
    const target = Math.max(0, Math.min(100, progress?.progress ?? 0));
    Animated.timing(barAnim, {
      toValue: target,
      duration: 240,
      easing: Easing.out(Easing.quad),
      useNativeDriver: false,
    }).start();
  }, [progress?.progress, barAnim]);

  const pulseScale = pulseAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.18],
  });
  const pulseOpacity = pulseAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.42, 0.08],
  });
  const barWidth = barAnim.interpolate({
    inputRange: [0, 100],
    outputRange: ['0%', '100%'],
  });

  const currentStageIdx = progress ? STAGE_ORDER[progress.stage] ?? -1 : -1;

  return (
    <ScrollView
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}>
      {/* Hero Card with Animated Emblem */}
      <View style={styles.heroCard}>
        <View style={styles.emblemWrap}>
          <Animated.View
            style={[
              styles.emblemPulse,
              {
                transform: [{ scale: pulseScale }],
                opacity: pulseOpacity,
              },
            ]}
          />
          <View style={styles.emblemCore}>
            <TerminalIcon color={colors.primary} size={30} />
          </View>
        </View>

        <Text style={styles.heroTitle}>Alpine Linux Runtime</Text>
        <Text style={styles.heroSubtitle}>
          Full standalone Linux terminal inside MacroForge — no Termux or root required. Download
          once (~3.5 MB) to unlock apk, Python, Git, Node.js, SSH &amp; Linux macro actions.
        </Text>

        {/* Download / Extraction Live Animation Card */}
        {installing && progress ? (
          <View style={styles.progressBox}>
            <View style={styles.progressTopRow}>
              <View style={styles.progressLeft}>
                <ActivityIndicator size="small" color={colors.primary} />
                <Text style={styles.progressStage}>{progress.stage.toUpperCase()}</Text>
              </View>
              <Text style={styles.progressPct}>{progress.progress}%</Text>
            </View>

            <View style={styles.progressTrack}>
              <Animated.View style={[styles.progressFill, { width: barWidth }]} />
            </View>

            <Text style={styles.progressDetail} numberOfLines={2}>
              {progress.detail}
            </Text>

            <View style={styles.stageList}>
              {STAGE_STEPS.map((st, i) => {
                const done = currentStageIdx > i;
                const active = currentStageIdx === i;
                return (
                  <View key={st.id} style={styles.stageRow}>
                    <View
                      style={[
                        styles.stageDot,
                        done && styles.stageDotDone,
                        active && styles.stageDotActive,
                      ]}
                    />
                    <Text
                      style={[
                        styles.stageLabel,
                        done && styles.stageLabelDone,
                        active && styles.stageLabelActive,
                      ]}>
                      {st.label}
                    </Text>
                  </View>
                );
              })}
            </View>

            <TouchableOpacity style={styles.cancelBtn} onPress={onCancelInstall}>
              <Text style={styles.cancelBtnText}>Cancel Download</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
            {errorMessage ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorTitle}>Download Incomplete</Text>
                <Text style={styles.errorMsg}>{errorMessage}</Text>
                <Text style={styles.errorHint}>
                  Terminal features remain safely disabled until Alpine Linux finishes installing.
                </Text>
              </View>
            ) : null}

            {!prootReady ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorTitle}>Unsupported Device ABI</Text>
                <Text style={styles.errorMsg}>
                  This build includes the arm64-v8a PRoot runtime. Reinstall the arm64-v8a APK to
                  enable Linux Terminal.
                </Text>
              </View>
            ) : (
              <TouchableOpacity
                style={styles.installBtn}
                activeOpacity={0.85}
                onPress={onStartInstall}>
                <Text style={styles.installBtnText}>
                  {errorMessage ? 'Retry Download Alpine Linux' : 'Download & Setup Alpine Linux (~3.5 MB)'}
                </Text>
              </TouchableOpacity>
            )}
          </>
        )}
      </View>

      {/* Capability Preview (clearly shown as locked until downloaded) */}
      <View style={styles.infoCard}>
        <View style={styles.infoHeaderRow}>
          <Text style={styles.infoTitle}>WHAT YOU UNLOCK AFTER DOWNLOAD</Text>
          <View style={styles.lockedBadge}>
            <Text style={styles.lockedBadgeText}>NOT INSTALLED</Text>
          </View>
        </View>
        <FeatureRow
          title="Real Package Manager (apk)"
          desc="Install python3, git, nodejs, curl, vim, openssh, ffmpeg & more on demand."
        />
        <FeatureRow
          title="Direct Phone Storage (/sdcard)"
          desc="Mounted automatically to /storage/emulated/0 — open any folder from File Manager."
        />
        <FeatureRow
          title="Linux Macro Actions"
          desc="Run shell or Python scripts automatically on triggers and save output into variables."
          isLast
        />
      </View>
    </ScrollView>
  );
};

const FeatureRow: React.FC<{ title: string; desc: string; isLast?: boolean }> = ({
  title,
  desc,
  isLast,
}) => {
  const { styles } = useStyles(themeStyles);
  return (
    <View style={[styles.featureRow, isLast && styles.featureRowLast]}>
      <View style={styles.featureDot} />
      <View style={styles.featureTextCol}>
        <Text style={styles.featureTitle}>{title}</Text>
        <Text style={styles.featureDesc}>{desc}</Text>
      </View>
    </View>
  );
};

const themeStyles = (colors: ColorTheme, _layout: LayoutMetrics) =>
  ({
    scrollContent: {
      padding: 16,
      paddingBottom: 32,
      gap: 14,
    },
    heroCard: {
      backgroundColor: colors.card,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      padding: 20,
      alignItems: 'center',
      gap: 12,
    },
    emblemWrap: {
      width: 84,
      height: 84,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 4,
    },
    emblemPulse: {
      position: 'absolute',
      width: 80,
      height: 80,
      borderRadius: 40,
      backgroundColor: colors.primary,
    },
    emblemCore: {
      width: 64,
      height: 64,
      borderRadius: 20,
      backgroundColor: colors.primarySoft,
      borderWidth: 1.5,
      borderColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    heroTitle: {
      fontSize: 20,
      fontWeight: '900',
      color: colors.text,
      textAlign: 'center',
    },
    heroSubtitle: {
      fontSize: 13,
      color: colors.textSecondary,
      textAlign: 'center',
      lineHeight: 19,
    },
    installBtn: {
      width: '100%',
      backgroundColor: colors.primary,
      borderRadius: 12,
      paddingVertical: 14,
      paddingHorizontal: 16,
      alignItems: 'center',
      marginTop: 6,
    },
    installBtnText: {
      color: colors.textInverse,
      fontSize: 14,
      fontWeight: '800',
    },
    progressBox: {
      width: '100%',
      backgroundColor: colors.surface,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      padding: 14,
      gap: 10,
      marginTop: 4,
    },
    progressTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    progressLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    progressStage: {
      fontSize: 11,
      fontWeight: '900',
      letterSpacing: 1,
      color: colors.primary,
    },
    progressPct: {
      fontSize: 15,
      fontWeight: '900',
      color: colors.text,
    },
    progressTrack: {
      width: '100%',
      height: 8,
      borderRadius: 4,
      backgroundColor: colors.border,
      overflow: 'hidden',
    },
    progressFill: {
      height: '100%',
      borderRadius: 4,
      backgroundColor: colors.primary,
    },
    progressDetail: {
      fontSize: 12,
      color: colors.textSecondary,
      fontWeight: '600',
    },
    stageList: {
      gap: 7,
      marginTop: 4,
    },
    stageRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 9,
    },
    stageDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: colors.borderStrong,
    },
    stageDotDone: {
      backgroundColor: colors.success,
    },
    stageDotActive: {
      backgroundColor: colors.primary,
    },
    stageLabel: {
      fontSize: 12,
      color: colors.textMuted,
      fontWeight: '600',
    },
    stageLabelDone: {
      color: colors.success,
    },
    stageLabelActive: {
      color: colors.text,
      fontWeight: '700',
    },
    cancelBtn: {
      marginTop: 6,
      paddingVertical: 10,
      borderRadius: 10,
      backgroundColor: colors.cardElevated,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
    },
    cancelBtnText: {
      color: colors.textSecondary,
      fontSize: 12,
      fontWeight: '700',
    },
    errorBox: {
      width: '100%',
      backgroundColor: colors.errorSoft,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.error,
      padding: 12,
      gap: 4,
    },
    errorTitle: {
      fontSize: 12,
      fontWeight: '900',
      color: colors.error,
    },
    errorMsg: {
      fontSize: 12,
      color: colors.text,
      lineHeight: 17,
    },
    errorHint: {
      fontSize: 11,
      color: colors.textSecondary,
      marginTop: 2,
    },
    infoCard: {
      backgroundColor: colors.card,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      padding: 16,
      gap: 12,
    },
    infoHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    infoTitle: {
      fontSize: 11,
      fontWeight: '800',
      letterSpacing: 0.9,
      color: colors.textMuted,
    },
    lockedBadge: {
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 6,
      backgroundColor: colors.warningSoft,
    },
    lockedBadgeText: {
      fontSize: 9,
      fontWeight: '900',
      letterSpacing: 0.6,
      color: colors.warning,
    },
    featureRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 10,
      paddingBottom: 10,
      borderBottomWidth: 1,
      borderColor: colors.border,
    },
    featureRowLast: {
      paddingBottom: 0,
      borderBottomWidth: 0,
    },
    featureDot: {
      width: 7,
      height: 7,
      borderRadius: 4,
      backgroundColor: colors.primary,
      marginTop: 6,
    },
    featureTextCol: {
      flex: 1,
    },
    featureTitle: {
      fontSize: 13,
      fontWeight: '800',
      color: colors.text,
    },
    featureDesc: {
      fontSize: 12,
      color: colors.textSecondary,
      lineHeight: 17,
      marginTop: 2,
    },
  }) as const;
