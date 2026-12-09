import { NativeEventEmitter, NativeModules, Platform } from 'react-native';

export interface QuickRoot {
  label: string;
  path: string;
  kind: 'storage' | 'folder' | 'system';
}

export interface FileEntry {
  name: string;
  path: string;
  isDirectory: boolean;
  isHidden: boolean;
  size: number;
  lastModified: number;
  extension: string;
  mimeType: string;
  canRead: boolean;
  canWrite: boolean;
  childCount: number;
}

export type FileSortBy = 'name' | 'size' | 'date' | 'type';

export interface TextFileResult {
  content: string;
  truncated: boolean;
  size: number;
}

export interface ParsedSheet {
  name: string;
  rows: string[][];
}

export interface ParsedDocumentResult {
  kind: 'document' | 'table';
  text?: string;
  paragraphCount?: number;
  sheets?: ParsedSheet[];
}

export interface RenderedPdfPage {
  pageCount: number;
  pageIndex: number;
  imagePath: string;
  width: number;
  height: number;
}

interface NativeFileManagerSpec {
  consumePendingOpenFolder(): Promise<string>;
  hasAllFilesAccess(): Promise<boolean>;
  requestAllFilesAccess(): Promise<boolean>;
  getQuickRoots(): Promise<string>;
  listDirectory(
    dirPath: string,
    showHidden: boolean,
    sortBy: string,
    sortAsc: boolean,
  ): Promise<string>;
  createFolder(parentPath: string, name: string): Promise<string>;
  createFile(parentPath: string, name: string, content: string): Promise<string>;
  renameEntry(path: string, newName: string): Promise<string>;
  deleteEntries(paths: string[]): Promise<number>;
  copyOrMoveEntries(paths: string[], destDirPath: string, move: boolean): Promise<number>;
  readTextFile(path: string, maxBytes: number): Promise<string>;
  writeTextFile(path: string, content: string): Promise<boolean>;
  parseDocument(path: string): Promise<string>;
  renderPdfPage(path: string, pageIndex: number): Promise<string>;
  openMediaPlayer(path: string, isVideo: boolean): Promise<boolean>;
  openWithSystem(path: string): Promise<boolean>;
  zipFiles(paths: string[], outputZipPath: string): Promise<number>;
  extractArchive(archivePath: string, destDirPath: string): Promise<number>;
  pinFolderShortcut(folderPath: string, label: string): Promise<boolean>;
  openSettingsTarget(action: string, component: string): Promise<boolean>;
  pinSettingsShortcut(
    id: string,
    label: string,
    action: string,
    component: string,
  ): Promise<boolean>;
  addListener(eventName: string): void;
  removeListeners(count: number): void;
}

const nativeMod = NativeModules.FileManagerModule as NativeFileManagerSpec | undefined;

const emitter =
  Platform.OS === 'android' && nativeMod ? new NativeEventEmitter(nativeMod as never) : null;

function requireNative(): NativeFileManagerSpec {
  if (!nativeMod) {
    throw new Error('FileManagerModule is unavailable on this platform');
  }
  return nativeMod;
}

export const FileManagerBridge = {
  isAvailable(): boolean {
    return Platform.OS === 'android' && Boolean(nativeMod);
  },

  async consumePendingOpenFolder(): Promise<string> {
    if (!nativeMod) return '';
    return nativeMod.consumePendingOpenFolder();
  },

  async hasAllFilesAccess(): Promise<boolean> {
    return requireNative().hasAllFilesAccess();
  },

  async requestAllFilesAccess(): Promise<boolean> {
    return requireNative().requestAllFilesAccess();
  },

  async getQuickRoots(): Promise<QuickRoot[]> {
    const raw = await requireNative().getQuickRoots();
    return JSON.parse(raw) as QuickRoot[];
  },

  async listDirectory(
    dirPath: string,
    showHidden: boolean,
    sortBy: FileSortBy,
    sortAsc: boolean,
  ): Promise<FileEntry[]> {
    const raw = await requireNative().listDirectory(dirPath, showHidden, sortBy, sortAsc);
    return JSON.parse(raw) as FileEntry[];
  },

  async createFolder(parentPath: string, name: string): Promise<string> {
    return requireNative().createFolder(parentPath, name);
  },

  async createFile(parentPath: string, name: string, content = ''): Promise<string> {
    return requireNative().createFile(parentPath, name, content);
  },

  async renameEntry(path: string, newName: string): Promise<string> {
    return requireNative().renameEntry(path, newName);
  },

  async deleteEntries(paths: string[]): Promise<number> {
    return requireNative().deleteEntries(paths);
  },

  async copyOrMoveEntries(paths: string[], destDirPath: string, move: boolean): Promise<number> {
    return requireNative().copyOrMoveEntries(paths, destDirPath, move);
  },

  async readTextFile(path: string, maxBytes = 256 * 1024): Promise<TextFileResult> {
    const raw = await requireNative().readTextFile(path, maxBytes);
    return JSON.parse(raw) as TextFileResult;
  },

  async writeTextFile(path: string, content: string): Promise<boolean> {
    return requireNative().writeTextFile(path, content);
  },

  async parseDocument(path: string): Promise<ParsedDocumentResult> {
    const raw = await requireNative().parseDocument(path);
    return JSON.parse(raw) as ParsedDocumentResult;
  },

  async renderPdfPage(path: string, pageIndex: number): Promise<RenderedPdfPage> {
    const raw = await requireNative().renderPdfPage(path, pageIndex);
    return JSON.parse(raw) as RenderedPdfPage;
  },

  async openMediaPlayer(path: string, isVideo: boolean): Promise<boolean> {
    return requireNative().openMediaPlayer(path, isVideo);
  },

  async openWithSystem(path: string): Promise<boolean> {
    return requireNative().openWithSystem(path);
  },

  async zipFiles(paths: string[], outputZipPath: string): Promise<number> {
    return requireNative().zipFiles(paths, outputZipPath);
  },

  async extractArchive(archivePath: string, destDirPath: string): Promise<number> {
    return requireNative().extractArchive(archivePath, destDirPath);
  },

  async pinFolderShortcut(folderPath: string, label: string): Promise<boolean> {
    return requireNative().pinFolderShortcut(folderPath, label);
  },

  async openSettingsTarget(action: string, component = ''): Promise<boolean> {
    return requireNative().openSettingsTarget(action, component);
  },

  async pinSettingsShortcut(
    id: string,
    label: string,
    action: string,
    component = '',
  ): Promise<boolean> {
    return requireNative().pinSettingsShortcut(id, label, action, component);
  },

  subscribeToOpenFolder(callback: (folderPath: string) => void): () => void {
    if (!emitter) return () => {};
    const sub = emitter.addListener('MacroForgeOpenFolder', (raw: unknown) => {
      if (typeof raw === 'string' && raw.trim()) {
        callback(raw.trim());
      }
    });
    return () => sub.remove();
  },
};
