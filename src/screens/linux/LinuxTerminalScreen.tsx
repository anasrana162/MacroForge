import React, { ComponentRef, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { BackIcon, TrashIcon } from '../../assets/icons';
import { ConfirmModal } from '../../components/ConfirmModal';
import { PatternBackdrop } from '../../components/PatternBackdrop';
import { ColorTheme } from '../../constants/color';
import { useKeyboardHeight } from '../../hooks/useKeyboardHeight';
import { LayoutMetrics, useStyles } from '../../hooks/useStyles';
import {
  LinuxInstallProgress,
  LinuxStatus,
  LinuxTerminalBridge,
} from '../../native/LinuxTerminalBridge';
import { useNavigationStore } from '../../store/navigationStore';
import { useToastStore } from '../../store/toastStore';
import { AnsiTone, parseAnsiSpans } from './ansiParser';
import { AlpineSetupView } from './components/AlpineSetupView';

interface LinuxTerminalScreenProps {
  initialWorkDir?: string;
}

const QUICK_SNIPPETS = [
  { label: 'Update Repos', cmd: 'apk update' },
  { label: 'Install Python 3', cmd: 'apk add --no-cache python3 py3-pip' },
  { label: 'Install Git + Curl', cmd: 'apk add --no-cache git curl' },
  { label: 'Install Node.js', cmd: 'apk add --no-cache nodejs npm' },
  { label: 'Open /sdcard', cmd: 'cd /sdcard && ls -la' },
  { label: 'System Info', cmd: 'uname -a && cat /etc/alpine-release && free -h' },
];

const EXTRA_KEYS: { label: string; kind: 'ctrl' | 'char'; val: string }[] = [
  { label: 'ESC', kind: 'ctrl', val: 'esc' },
  { label: 'TAB', kind: 'ctrl', val: 'tab' },
  { label: 'CTRL+C', kind: 'ctrl', val: 'ctrl_c' },
  { label: 'CTRL+D', kind: 'ctrl', val: 'ctrl_d' },
  { label: 'CTRL+L', kind: 'ctrl', val: 'ctrl_l' },
  { label: '↑', kind: 'ctrl', val: 'up' },
  { label: '↓', kind: 'ctrl', val: 'down' },
  { label: '←', kind: 'ctrl', val: 'left' },
  { label: '→', kind: 'ctrl', val: 'right' },
  { label: '|', kind: 'char', val: '|' },
  { label: '/', kind: 'char', val: '/' },
  { label: '~', kind: 'char', val: '~' },
  { label: '-', kind: 'char', val: '-' },
];

function formatMb(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 MB';
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const LinuxTerminalScreen: React.FC<LinuxTerminalScreenProps> = ({ initialWorkDir }) => {
  const { styles, colors } = useStyles(themeStyles);
  const goBack = useNavigationStore((s) => s.goBack);
  const showToast = useToastStore((s) => s.showToast);
  const keyboardHeight = useKeyboardHeight();

  const [loadingStatus, setLoadingStatus] = useState(true);
  const [status, setStatus] = useState<LinuxStatus | null>(null);
  const [installing, setInstalling] = useState(false);
  const [installProgress, setInstallProgress] = useState<LinuxInstallProgress | null>(null);
  const [installError, setInstallError] = useState<string | null>(null);

  const [rawOutput, setRawOutput] = useState('');
  const [inputLine, setInputLine] = useState('');
  const [sessionRunning, setSessionRunning] = useState(false);
  const [showSnippets, setShowSnippets] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const historyRef = useRef<string[]>([]);
  const historyIdxRef = useRef<number>(-1);

  const bootShell = useCallback(
    async (workDir?: string) => {
      const targetDir = workDir || initialWorkDir || '/root';
      const ok = await LinuxTerminalBridge.startSession(targetDir, 36, 72);
      setSessionRunning(ok);
      if (!ok) {
        showToast('Could not start Alpine shell session', 'error');
      }
    },
    [initialWorkDir, showToast],
  );

  const refreshStatusAndAttach = useCallback(async () => {
    setLoadingStatus(true);
    try {
      const st = await LinuxTerminalBridge.getStatus();
      setStatus(st);
      setInstalling(st.installing);
      setSessionRunning(st.sessionRunning);
      if (st.installed) {
        const buf = await LinuxTerminalBridge.getBufferedOutput();
        if (buf) setRawOutput(buf);
        if (!st.sessionRunning) {
          await bootShell(initialWorkDir);
        } else if (initialWorkDir) {
          const mapped = initialWorkDir.startsWith('/storage/emulated/0')
            ? `/sdcard${initialWorkDir.slice('/storage/emulated/0'.length)}`
            : initialWorkDir;
          await LinuxTerminalBridge.writeInput(`cd "${mapped}" && pwd\r`);
        }
      }
    } finally {
      setLoadingStatus(false);
    }
  }, [bootShell, initialWorkDir]);

  useEffect(() => {
    refreshStatusAndAttach();
    const unsubProgress = LinuxTerminalBridge.onInstallProgress((p) => {
      setInstallProgress(p);
      if (p.stage === 'error') {
        setInstalling(false);
        setInstallError(p.detail);
      } else if (p.stage === 'ready') {
        setInstalling(false);
        setInstallError(null);
      }
    });
    const unsubOut = LinuxTerminalBridge.onOutput((chunk) => {
      setRawOutput((prev) => {
        const combined = prev + chunk;
        return combined.length > 36000 ? combined.slice(combined.length - 36000) : combined;
      });
    });
    const unsubExit = LinuxTerminalBridge.onExit((code) => {
      setSessionRunning(false);
      setRawOutput((prev) => `${prev}\n\x1B[33m[Shell exited with code ${code}]\x1B[0m\n`);
    });
    return () => {
      unsubProgress();
      unsubOut();
      unsubExit();
    };
  }, [refreshStatusAndAttach]);

  useEffect(() => {
    if (status?.installed) {
      const t = setTimeout(() => scrollRef.current?.scrollToEnd({ animated: false }), 40);
      return () => clearTimeout(t);
    }
  }, [rawOutput, status?.installed, keyboardHeight]);

  const handleStartInstall = async () => {
    setInstallError(null);
    setInstalling(true);
    setInstallProgress({
      stage: 'resolving',
      progress: 3,
      detail: 'Connecting to dl-cdn.alpinelinux.org...',
    });
    const ok = await LinuxTerminalBridge.installAlpine();
    setInstalling(false);
    if (ok) {
      showToast('Alpine Linux installed!', 'success');
      const nextStatus = await LinuxTerminalBridge.getStatus();
      setStatus(nextStatus);
      setRawOutput('');
      await bootShell(initialWorkDir);
    }
  };

  const handleCancelInstall = async () => {
    await LinuxTerminalBridge.cancelInstall();
    setInstalling(false);
  };

  const handleSendCommand = async () => {
    const cmd = inputLine;
    setInputLine('');
    if (cmd.trim().length > 0) {
      historyRef.current = [cmd, ...historyRef.current.slice(0, 49)];
      historyIdxRef.current = -1;
    }
    if (!sessionRunning) {
      await bootShell();
    }
    await LinuxTerminalBridge.writeInput(`${cmd}\r`);
  };

  const handleRunSnippet = async (cmd: string) => {
    setShowSnippets(false);
    if (!sessionRunning) {
      await bootShell();
    }
    await LinuxTerminalBridge.writeInput(`${cmd}\r`);
  };

  const handleExtraKey = async (item: (typeof EXTRA_KEYS)[number]) => {
    if (item.kind === 'char') {
      setInputLine((prev) => prev + item.val);
      inputRef.current?.focus();
      return;
    }
    if (item.val === 'ctrl_l') {
      await LinuxTerminalBridge.clearBuffer();
      setRawOutput('');
      await LinuxTerminalBridge.sendControlKey('ctrl_l');
      return;
    }
    if (item.val === 'up' && historyRef.current.length > 0 && !inputLine.includes('\n')) {
      const nextIdx = Math.min(historyIdxRef.current + 1, historyRef.current.length - 1);
      historyIdxRef.current = nextIdx;
      setInputLine(historyRef.current[nextIdx]);
      return;
    }
    if (item.val === 'down' && historyIdxRef.current >= 0) {
      const nextIdx = historyIdxRef.current - 1;
      historyIdxRef.current = nextIdx;
      setInputLine(nextIdx >= 0 ? historyRef.current[nextIdx] : '');
      return;
    }
    await LinuxTerminalBridge.sendControlKey(item.val);
  };

  const handleClearTerminal = async () => {
    await LinuxTerminalBridge.clearBuffer();
    setRawOutput('');
    if (sessionRunning) {
      await LinuxTerminalBridge.writeInput('clear\r');
    }
  };

  const handleUninstall = async () => {
    setConfirmReset(false);
    const ok = await LinuxTerminalBridge.uninstallAlpine();
    if (ok) {
      setRawOutput('');
      setSessionRunning(false);
      setInstallProgress(null);
      setInstallError(null);
      showToast('Alpine Linux removed', 'info');
      const st = await LinuxTerminalBridge.getStatus();
      setStatus(st);
    } else {
      showToast('Could not remove Alpine files', 'error');
    }
  };

  const spans = useMemo(() => parseAnsiSpans(rawOutput), [rawOutput]);

  const toneColor = (tone: AnsiTone): string => {
    switch (tone) {
      case 'primary':
        return colors.primary;
      case 'success':
        return colors.success;
      case 'warning':
        return colors.warning;
      case 'accent':
        return colors.accent;
      case 'error':
        return colors.error;
      case 'muted':
        return colors.textMuted;
      default:
        return colors.text;
    }
  };

  return (
    <View style={[styles.root, { paddingBottom: keyboardHeight }]}>
      <PatternBackdrop variant="grid" />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={goBack} hitSlop={8}>
          <BackIcon color={colors.text} size={20} />
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <Text style={styles.headerTitle}>Linux Terminal</Text>
          <View style={styles.statusSubRow}>
            <View
              style={[
                styles.liveDot,
                {
                  backgroundColor: status?.installed
                    ? sessionRunning
                      ? colors.success
                      : colors.warning
                    : colors.textMuted,
                },
              ]}
            />
            <Text style={styles.headerSub} numberOfLines={1}>
              {status?.installed
                ? `Alpine ${status.version || 'ARM64'} • ${formatMb(status.sizeBytes)}`
                : 'Alpine Linux • Setup Required'}
            </Text>
          </View>
        </View>

        {status?.installed ? (
          <View style={styles.headerActions}>
            <TouchableOpacity
              style={[styles.hdrPill, showSnippets && styles.hdrPillActive]}
              onPress={() => setShowSnippets((v) => !v)}>
              <Text style={[styles.hdrPillText, showSnippets && styles.hdrPillTextActive]}>
                PKGS
              </Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.hdrIconBtn} onPress={() => setConfirmReset(true)}>
              <TrashIcon color={colors.error} size={17} />
            </TouchableOpacity>
          </View>
        ) : null}
      </View>

      {/* Main Content */}
      {loadingStatus ? (
        <View style={styles.loadingCenter}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.loadingText}>Checking Linux runtime...</Text>
        </View>
      ) : !status?.installed ? (
        <AlpineSetupView
          prootReady={status?.prootReady ?? false}
          installing={installing}
          progress={installProgress}
          errorMessage={installError}
          onStartInstall={handleStartInstall}
          onCancelInstall={handleCancelInstall}
        />
      ) : (
        <View style={styles.terminalBody}>
          {/* Quick Packages / Snippets Drawer */}
          {showSnippets ? (
            <View style={styles.snippetDrawer}>
              <View style={styles.snippetHead}>
                <Text style={styles.snippetTitle}>QUICK COMMANDS &amp; PACKAGES</Text>
                <TouchableOpacity onPress={handleClearTerminal}>
                  <Text style={styles.clearLink}>Clear Screen</Text>
                </TouchableOpacity>
              </View>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.snippetRow}>
                {QUICK_SNIPPETS.map((s) => (
                  <TouchableOpacity
                    key={s.label}
                    style={styles.snippetChip}
                    onPress={() => handleRunSnippet(s.cmd)}>
                    <Text style={styles.snippetChipText}>{s.label}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
          ) : null}

          {/* Scrollable ANSI Terminal Viewport */}
          <ScrollView
            ref={scrollRef}
            style={styles.outputScroll}
            contentContainerStyle={styles.outputContent}
            keyboardShouldPersistTaps="handled"
            onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: false })}>
            {spans.length === 0 ? (
              <Text style={styles.placeholderMono}>Starting Alpine Linux shell...</Text>
            ) : (
              <Text selectable style={styles.monoText}>
                {spans.map((sp, idx) => (
                  <Text
                    key={idx}
                    style={[
                      { color: toneColor(sp.tone) },
                      sp.bold && styles.monoBold,
                    ]}>
                    {sp.text}
                  </Text>
                ))}
              </Text>
            )}
          </ScrollView>

          {/* Restart banner if shell exited */}
          {!sessionRunning ? (
            <TouchableOpacity style={styles.restartBar} onPress={() => bootShell()}>
              <Text style={styles.restartBarText}>Shell stopped — Tap to start new Alpine session</Text>
            </TouchableOpacity>
          ) : null}

          {/* Termux-style Extra Keys Bar */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="always"
            style={styles.extraKeysStrip}
            contentContainerStyle={styles.extraKeysContent}>
            {EXTRA_KEYS.map((item) => (
              <TouchableOpacity
                key={item.label}
                style={styles.extraKeyBtn}
                activeOpacity={0.7}
                onPress={() => handleExtraKey(item)}>
                <Text style={styles.extraKeyText}>{item.label}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          {/* Command Input Dock */}
          <View style={styles.inputDock}>
            <Text style={styles.promptSymbol}>$</Text>
            <TextInput
              ref={inputRef}
              value={inputLine}
              onChangeText={setInputLine}
              placeholder="Enter Linux command (e.g., apk add python3)"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
              autoCorrect={false}
              spellCheck={false}
              returnKeyType="send"
              onSubmitEditing={handleSendCommand}
              blurOnSubmit={false}
              style={styles.cmdInput}
            />
            <TouchableOpacity style={styles.sendBtn} onPress={handleSendCommand}>
              <Text style={styles.sendBtnText}>RUN</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      <ConfirmModal
        visible={confirmReset}
        title="Uninstall Alpine Linux?"
        message="This removes the Alpine Linux root filesystem and all installed packages (Python, Git, Node, etc.) from MacroForge to free storage. Your /sdcard files are untouched."
        confirmLabel="Uninstall"
        destructive
        onCancel={() => setConfirmReset(false)}
        onConfirm={handleUninstall}
      />
    </View>
  );
};

const MONO_FONT = Platform.OS === 'android' ? 'monospace' : 'Courier';

const themeStyles = (colors: ColorTheme, _layout: LayoutMetrics) =>
  ({
    root: {
      flex: 1,
      backgroundColor: colors.background,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 14,
      paddingVertical: 11,
      backgroundColor: colors.surface,
      borderBottomWidth: 1,
      borderColor: colors.border,
      gap: 10,
    },
    backBtn: {
      padding: 6,
      borderRadius: 9,
      backgroundColor: colors.cardElevated,
      borderWidth: 1,
      borderColor: colors.border,
    },
    headerCenter: {
      flex: 1,
    },
    headerTitle: {
      fontSize: 16,
      fontWeight: '800',
      color: colors.text,
    },
    statusSubRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginTop: 2,
    },
    liveDot: {
      width: 7,
      height: 7,
      borderRadius: 4,
    },
    headerSub: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    headerActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
    },
    hdrPill: {
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 8,
      backgroundColor: colors.cardElevated,
      borderWidth: 1,
      borderColor: colors.borderStrong,
    },
    hdrPillActive: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    hdrPillText: {
      fontSize: 10,
      fontWeight: '900',
      letterSpacing: 0.7,
      color: colors.text,
    },
    hdrPillTextActive: {
      color: colors.textInverse,
    },
    hdrIconBtn: {
      padding: 7,
      borderRadius: 8,
      backgroundColor: colors.cardElevated,
      borderWidth: 1,
      borderColor: colors.border,
    },
    loadingCenter: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 12,
    },
    loadingText: {
      fontSize: 13,
      color: colors.textSecondary,
      fontWeight: '600',
    },
    terminalBody: {
      flex: 1,
    },
    snippetDrawer: {
      backgroundColor: colors.surface,
      borderBottomWidth: 1,
      borderColor: colors.border,
      paddingVertical: 10,
      gap: 8,
    },
    snippetHead: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 14,
    },
    snippetTitle: {
      fontSize: 10,
      fontWeight: '800',
      letterSpacing: 0.9,
      color: colors.textMuted,
    },
    clearLink: {
      fontSize: 11,
      fontWeight: '800',
      color: colors.primary,
    },
    snippetRow: {
      paddingHorizontal: 14,
      gap: 8,
    },
    snippetChip: {
      paddingHorizontal: 11,
      paddingVertical: 7,
      borderRadius: 9,
      backgroundColor: colors.primarySoft,
      borderWidth: 1,
      borderColor: colors.primary,
    },
    snippetChipText: {
      fontSize: 11,
      fontWeight: '800',
      color: colors.primary,
    },
    outputScroll: {
      flex: 1,
      backgroundColor: colors.background,
    },
    outputContent: {
      padding: 12,
      paddingBottom: 20,
    },
    placeholderMono: {
      fontFamily: MONO_FONT,
      fontSize: 12.5,
      color: colors.textMuted,
    },
    monoText: {
      fontFamily: MONO_FONT,
      fontSize: 12.5,
      lineHeight: 18,
      color: colors.text,
    },
    monoBold: {
      fontWeight: '700',
    },
    restartBar: {
      backgroundColor: colors.warningSoft,
      borderTopWidth: 1,
      borderColor: colors.warning,
      paddingVertical: 9,
      alignItems: 'center',
    },
    restartBarText: {
      fontSize: 12,
      fontWeight: '800',
      color: colors.warning,
    },
    extraKeysStrip: {
      maxHeight: 40,
      backgroundColor: colors.surface,
      borderTopWidth: 1,
      borderColor: colors.border,
    },
    extraKeysContent: {
      alignItems: 'center',
      paddingHorizontal: 8,
      gap: 6,
    },
    extraKeyBtn: {
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 7,
      backgroundColor: colors.cardElevated,
      borderWidth: 1,
      borderColor: colors.borderStrong,
    },
    extraKeyText: {
      fontFamily: MONO_FONT,
      fontSize: 11,
      fontWeight: '800',
      color: colors.text,
    },
    inputDock: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 10,
      paddingVertical: 8,
      backgroundColor: colors.surface,
      borderTopWidth: 1,
      borderColor: colors.border,
      gap: 8,
    },
    promptSymbol: {
      fontFamily: MONO_FONT,
      fontSize: 16,
      fontWeight: '900',
      color: colors.primary,
      paddingLeft: 4,
    },
    cmdInput: {
      flex: 1,
      fontFamily: MONO_FONT,
      fontSize: 13.5,
      color: colors.text,
      backgroundColor: colors.input,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 9,
      paddingHorizontal: 10,
      paddingVertical: 8,
    },
    sendBtn: {
      backgroundColor: colors.primary,
      borderRadius: 9,
      paddingHorizontal: 14,
      paddingVertical: 10,
    },
    sendBtnText: {
      color: colors.textInverse,
      fontSize: 11,
      fontWeight: '900',
      letterSpacing: 0.7,
    },
  }) as const;
