import { NativeEventEmitter, NativeModules, Platform } from 'react-native';

export interface LinuxStatus {
  installed: boolean;
  installing: boolean;
  prootReady: boolean;
  ptyReady: boolean;
  version: string;
  sizeBytes: number;
  rootfsPath: string;
  sessionRunning: boolean;
}

export interface LinuxInstallProgress {
  stage: 'resolving' | 'downloading' | 'extracting' | 'configuring' | 'ready' | 'error';
  progress: number;
  detail: string;
  bytesDownloaded?: number;
  totalBytes?: number;
}

export interface LinuxCommandResult {
  exitCode: number;
  output: string;
  error: string;
}

interface NativeLinuxTerminalSpec {
  getStatus(): Promise<string>;
  installAlpine(): Promise<boolean>;
  cancelInstall(): Promise<boolean>;
  uninstallAlpine(): Promise<boolean>;
  startSession(workDir: string, rows: number, cols: number): Promise<boolean>;
  writeInput(text: string): Promise<boolean>;
  sendControlKey(key: string): Promise<boolean>;
  resizeSession(rows: number, cols: number): Promise<boolean>;
  stopSession(): Promise<boolean>;
  getBufferedOutput(): Promise<string>;
  clearBuffer(): Promise<boolean>;
  runOneShotCommand(command: string, workDir: string, timeoutSeconds: number): Promise<string>;
  addListener(eventName: string): void;
  removeListeners(count: number): void;
}

const nativeMod = NativeModules.LinuxTerminalModule as NativeLinuxTerminalSpec | undefined;
const emitter =
  Platform.OS === 'android' && nativeMod ? new NativeEventEmitter(nativeMod as never) : null;

const DEFAULT_STATUS: LinuxStatus = {
  installed: false,
  installing: false,
  prootReady: false,
  ptyReady: false,
  version: '',
  sizeBytes: 0,
  rootfsPath: '',
  sessionRunning: false,
};

export const LinuxTerminalBridge = {
  async getStatus(): Promise<LinuxStatus> {
    if (!nativeMod) return DEFAULT_STATUS;
    try {
      const raw = await nativeMod.getStatus();
      return { ...DEFAULT_STATUS, ...(JSON.parse(raw) as Partial<LinuxStatus>) };
    } catch {
      return DEFAULT_STATUS;
    }
  },

  async installAlpine(): Promise<boolean> {
    if (!nativeMod) return false;
    return nativeMod.installAlpine();
  },

  async cancelInstall(): Promise<boolean> {
    if (!nativeMod) return false;
    return nativeMod.cancelInstall();
  },

  async uninstallAlpine(): Promise<boolean> {
    if (!nativeMod) return false;
    return nativeMod.uninstallAlpine();
  },

  async startSession(workDir = '/root', rows = 34, cols = 80): Promise<boolean> {
    if (!nativeMod) return false;
    return nativeMod.startSession(workDir, rows, cols);
  },

  async writeInput(text: string): Promise<boolean> {
    if (!nativeMod) return false;
    return nativeMod.writeInput(text);
  },

  async sendControlKey(key: string): Promise<boolean> {
    if (!nativeMod) return false;
    return nativeMod.sendControlKey(key);
  },

  async resizeSession(rows: number, cols: number): Promise<boolean> {
    if (!nativeMod) return false;
    return nativeMod.resizeSession(rows, cols);
  },

  async stopSession(): Promise<boolean> {
    if (!nativeMod) return false;
    return nativeMod.stopSession();
  },

  async getBufferedOutput(): Promise<string> {
    if (!nativeMod) return '';
    return nativeMod.getBufferedOutput();
  },

  async clearBuffer(): Promise<boolean> {
    if (!nativeMod) return false;
    return nativeMod.clearBuffer();
  },

  async runOneShotCommand(
    command: string,
    workDir = '/root',
    timeoutSeconds = 30,
  ): Promise<LinuxCommandResult> {
    if (!nativeMod) return { exitCode: -1, output: '', error: 'Native module unavailable' };
    try {
      const raw = await nativeMod.runOneShotCommand(command, workDir, timeoutSeconds);
      return JSON.parse(raw) as LinuxCommandResult;
    } catch (e) {
      return { exitCode: -1, output: '', error: String(e) };
    }
  },

  onInstallProgress(cb: (p: LinuxInstallProgress) => void): () => void {
    if (!emitter) return () => {};
    const sub = emitter.addListener('LinuxInstallProgress', (evt: unknown) => {
      if (evt) cb(evt as LinuxInstallProgress);
    });
    return () => sub.remove();
  },

  onOutput(cb: (data: string) => void): () => void {
    if (!emitter) return () => {};
    const sub = emitter.addListener('LinuxTerminalOutput', (evt: { data?: string }) => {
      if (evt?.data) cb(evt.data);
    });
    return () => sub.remove();
  },

  onExit(cb: (exitCode: number) => void): () => void {
    if (!emitter) return () => {};
    const sub = emitter.addListener('LinuxTerminalExit', (evt: { exitCode?: number }) => {
      cb(evt?.exitCode ?? 0);
    });
    return () => sub.remove();
  },
};
