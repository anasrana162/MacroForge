import React, { useEffect, useState } from 'react';
import {
  BackHandler,
  Image,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { ColorTheme } from '../../../constants/color';
import { LayoutMetrics, useStyles } from '../../../hooks/useStyles';
import {
  WidgetDesign,
  WidgetStudioBridge,
  WidgetTile,
} from '../../../native/WidgetStudioBridge';
import { TileEditorModal } from './TileEditorModal';
import { WidgetEditorSetupTab } from './WidgetEditorSetupTab';
import { WidgetEditorStyleTab } from './WidgetEditorStyleTab';
import { WidgetEditorTilesTab } from './WidgetEditorTilesTab';

interface WidgetEditorModalProps {
  visible: boolean;
  initialDesign: WidgetDesign | null;
  isExisting?: boolean;
  isNova?: boolean;
  onCancel: () => void;
  onSave: (design: WidgetDesign, pinAfterSave: boolean) => void;
}

type EditorTab = 'setup' | 'style' | 'tiles';

export const WidgetEditorModal: React.FC<WidgetEditorModalProps> = ({
  visible,
  initialDesign,
  isExisting = false,
  isNova = false,
  onCancel,
  onSave,
}) => {
  const { styles, colors } = useStyles(themeStyles);
  const [activeTab, setActiveTab] = useState<EditorTab>('setup');
  const [draft, setDraft] = useState<WidgetDesign | null>(null);
  const [previewUri, setPreviewUri] = useState<string>('');
  const [wallpaperHex, setWallpaperHex] = useState<string>(colors.primary);
  const [saving, setSaving] = useState(false);
  const [editingTile, setEditingTile] = useState<{ index: number; tile: WidgetTile | null } | null>(
    null,
  );

  useEffect(() => {
    if (visible && initialDesign) {
      setSaving(false);
      setActiveTab('setup');
      setDraft({
        ...initialDesign,
        tiles: [...(initialDesign.tiles ?? [])],
      });
      WidgetStudioBridge.getWallpaperAccentHex()
        .then((hex) => {
          if (hex) setWallpaperHex(hex);
        })
        .catch(() => {});
    } else if (!visible) {
      setDraft(null);
      setEditingTile(null);
      setSaving(false);
    }
  }, [visible, initialDesign]);

  useEffect(() => {
    if (!draft || !visible) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const uri = await WidgetStudioBridge.renderPreviewBase64(draft);
        if (!cancelled && uri) setPreviewUri(uri);
      } catch {
        // ignore transient preview error
      }
    }, 100);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [draft, visible]);

  useEffect(() => {
    if (!visible) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (editingTile) {
        setEditingTile(null);
      } else {
        onCancel();
      }
      return true;
    });
    return () => sub.remove();
  }, [visible, editingTile, onCancel]);

  if (!visible || !draft) return null;

  const triggerSave = (pinAfterSave: boolean) => {
    if (saving) return;
    setSaving(true);
    onSave(draft, pinAfterSave);
  };

  const showPinCta = !isExisting && !isNova;
  const maxTiles = draft.kind === 'control_panel' ? 20 : 4;
  const isLight = draft.theme === 'clean_light';
  const resolvedAccent =
    draft.accentColor.toLowerCase() === 'wallpaper' ? wallpaperHex : draft.accentColor;
  const previewCols = draft.columns && draft.columns >= 2 ? draft.columns : 4;

  const previewRows = (() => {
    const rows: WidgetTile[][] = [];
    let cur: WidgetTile[] = [];
    let used = 0;
    for (const tile of draft.tiles) {
      const rawSpan = tile.span ?? 1;
      const s = rawSpan >= 4 ? previewCols : Math.min(rawSpan, previewCols);
      if (used + s > previewCols && cur.length > 0) {
        rows.push(cur);
        cur = [];
        used = 0;
      }
      cur.push(tile);
      used += s;
      if (used >= previewCols) {
        rows.push(cur);
        cur = [];
        used = 0;
      }
    }
    if (cur.length > 0) rows.push(cur);
    return rows.slice(0, 3);
  })();

  const update = <K extends keyof WidgetDesign>(key: K, val: WidgetDesign[K]) => {
    setDraft((prev) => (prev ? { ...prev, [key]: val } : prev));
  };

  const handleSaveTile = (tile: WidgetTile) => {
    setDraft((prev) => {
      if (!prev || !editingTile) return prev;
      const copy = [...prev.tiles];
      if (editingTile.index >= 0) {
        copy[editingTile.index] = tile;
      } else if (copy.length < maxTiles) {
        copy.push(tile);
      }
      return { ...prev, tiles: copy };
    });
    setEditingTile(null);
  };

  const moveTile = (index: number, delta: number) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const nextIdx = index + delta;
      if (nextIdx < 0 || nextIdx >= prev.tiles.length) return prev;
      const copy = [...prev.tiles];
      const [moved] = copy.splice(index, 1);
      copy.splice(nextIdx, 0, moved);
      return { ...prev, tiles: copy };
    });
  };

  const cycleTileSpan = (index: number) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const copy = [...prev.tiles];
      const cur = copy[index].span ?? 1;
      const next: 1 | 2 | 4 = cur === 1 ? 2 : cur === 2 ? 4 : 1;
      copy[index] = { ...copy[index], span: next };
      return { ...prev, tiles: copy };
    });
  };

  const removeTile = (index: number) => {
    setDraft((prev) => {
      if (!prev) return prev;
      return { ...prev, tiles: prev.tiles.filter((_, i) => i !== index) };
    });
  };

  const editorTabs: { id: EditorTab; label: string; badge?: number }[] = [
    { id: 'setup', label: 'Setup' },
    { id: 'style', label: 'Style' },
    { id: 'tiles', label: 'Tiles', badge: draft.tiles.length },
  ];

  return (
    <View style={styles.root}>
      {/* Minimal top bar */}
        <View style={styles.header}>
          <TouchableOpacity style={styles.cancelBtn} onPress={onCancel}>
            <Text style={styles.cancelBtnText}>Close</Text>
          </TouchableOpacity>
          <View style={styles.headerCenter}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {draft.name || 'Widget Maker'}
            </Text>
            <Text style={styles.headerSub}>LIVE EDITOR</Text>
          </View>
          <TouchableOpacity
            style={styles.saveBtn}
            disabled={saving}
            onPress={() => triggerSave(false)}>
            <Text style={styles.saveBtnText}>Save</Text>
          </TouchableOpacity>
        </View>

        {/* Pinned live widget preview */}
        <View style={styles.previewSection}>
          <View style={styles.previewFrame}>
            {previewUri ? (
              <Image source={{ uri: previewUri }} style={styles.previewImg} resizeMode="stretch" />
            ) : null}

            {draft.kind === 'control_panel' ? (
              <View style={styles.panelOverlay}>
                {draft.showHeader !== false &&
                (draft.showTitle !== false ||
                  draft.showMode !== false ||
                  draft.showEditButton !== false) ? (
                  <View style={styles.panelHeaderRow}>
                    <View style={styles.panelHeaderLeft}>
                      {draft.showTitle !== false ? (
                        <>
                          <View style={[styles.headerDot, { backgroundColor: resolvedAccent }]} />
                          <Text
                            style={[
                              styles.panelHeaderTitle,
                              { color: isLight ? colors.onAction : colors.text },
                            ]}
                            numberOfLines={1}>
                            {(draft.name || 'CONTROL PANEL').toUpperCase()}
                          </Text>
                        </>
                      ) : null}
                    </View>
                    <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                      {draft.showMode !== false ? (
                        <Text style={[styles.panelHeaderStatus, { color: resolvedAccent }]}>
                          MODE
                        </Text>
                      ) : null}
                      {draft.showEditButton !== false ? (
                        <Text style={[styles.panelHeaderStatus, { color: colors.textSecondary }]}>
                          EDIT
                        </Text>
                      ) : null}
                    </View>
                  </View>
                ) : null}
                <View style={styles.panelRowsWrap}>
                  {previewRows.map((rowTiles, rIdx) => (
                    <View key={rIdx} style={styles.panelPreviewRow}>
                      {rowTiles.map((t, tIdx) => {
                        const rawSpan = t.span ?? 1;
                        const weight = rawSpan >= 4 ? previewCols : rawSpan;
                        const showSub =
                          (rawSpan >= 2 || previewCols <= 2) && draft.showTileSubLabels !== false;
                        const showMainLabel = draft.showTileLabels !== false;
                        const isSampleActive = rIdx === 0 && tIdx === 0;
                        return (
                          <View
                            key={t.id}
                            style={[
                              styles.previewTilePill,
                              { flex: weight },
                              isSampleActive
                                ? { backgroundColor: resolvedAccent, borderColor: resolvedAccent }
                                : isLight
                                ? styles.previewTileLight
                                : styles.previewTileDark,
                            ]}>
                            <View
                              style={[
                                styles.previewIconCircle,
                                previewRows.length >= 3 && styles.previewIconCircleSm,
                                { backgroundColor: colors.overlay },
                              ]}>
                              <View
                                style={[
                                  styles.previewIconDot,
                                  {
                                    backgroundColor: isSampleActive
                                      ? colors.textInverse
                                      : resolvedAccent,
                                  },
                                ]}
                              />
                            </View>
                            {showMainLabel || showSub ? (
                              <View style={styles.previewTextCol}>
                                {showMainLabel ? (
                                  <Text
                                    style={[
                                      styles.previewTileLabel,
                                      {
                                        color: isSampleActive
                                          ? colors.textInverse
                                          : isLight
                                          ? colors.onAction
                                          : colors.text,
                                      },
                                    ]}
                                    numberOfLines={1}>
                                    {t.label}
                                  </Text>
                                ) : null}
                                {showSub ? (
                                  <Text
                                    style={[
                                      styles.previewTileTag,
                                      {
                                        color: isSampleActive
                                          ? colors.textInverse
                                          : colors.textMuted,
                                      },
                                    ]}
                                    numberOfLines={1}>
                                    {isSampleActive ? 'Active' : t.type.replace('_', ' ')}
                                  </Text>
                                ) : null}
                              </View>
                            ) : null}
                          </View>
                        );
                      })}
                    </View>
                  ))}
                </View>
              </View>
            ) : draft.tiles.length > 0 ? (
              <View style={styles.hybridBar}>
                {draft.tiles.slice(0, 4).map((t) => (
                  <View
                    key={t.id}
                    style={[
                      styles.hybridTile,
                      isLight ? styles.previewTileLight : styles.previewTileDark,
                    ]}>
                    <Text
                      style={[
                        styles.previewTileLabel,
                        { color: isLight ? colors.onAction : colors.text },
                      ]}
                      numberOfLines={1}>
                      {t.label}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        </View>

        {/* Clean 3-tab selector */}
        <View style={styles.tabBarWrap}>
          <View style={styles.tabBar}>
            {editorTabs.map((tab) => {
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
                  {tab.badge != null ? (
                    <View style={[styles.tabBadge, active && styles.tabBadgeActive]}>
                      <Text style={[styles.tabBadgeText, active && styles.tabBadgeTextActive]}>
                        {tab.badge}
                      </Text>
                    </View>
                  ) : null}
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          {activeTab === 'setup' ? (
            <WidgetEditorSetupTab draft={draft} onUpdate={update} />
          ) : activeTab === 'style' ? (
            <WidgetEditorStyleTab draft={draft} wallpaperHex={wallpaperHex} onUpdate={update} />
          ) : (
            <WidgetEditorTilesTab
              draft={draft}
              maxTiles={maxTiles}
              onAddTile={() => setEditingTile({ index: -1, tile: null })}
              onEditTile={(index, tile) => setEditingTile({ index, tile })}
              onCycleSpan={cycleTileSpan}
              onMoveTile={moveTile}
              onRemoveTile={removeTile}
            />
          )}
        </ScrollView>

        <View style={styles.footer}>
          <TouchableOpacity
            style={styles.pinMainBtn}
            disabled={saving}
            onPress={() => triggerSave(showPinCta)}>
            <Text style={styles.pinMainText}>
              {showPinCta ? 'Save & Add to Home Screen' : 'Save & Sync Widget'}
            </Text>
          </TouchableOpacity>
        </View>

        <TileEditorModal
          visible={Boolean(editingTile)}
          initialTile={editingTile?.tile ?? null}
          onCancel={() => setEditingTile(null)}
          onSave={handleSaveTile}
        />
    </View>
  );
};

const themeStyles = (colors: ColorTheme, _layout: LayoutMetrics) =>
  ({
    root: {
      position: 'absolute',
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      zIndex: 40,
      elevation: 16,
      backgroundColor: colors.background,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 14,
      paddingVertical: 10,
      backgroundColor: colors.surface,
      borderBottomWidth: 1,
      borderColor: colors.border,
    },
    headerCenter: {
      flex: 1,
      alignItems: 'center',
      paddingHorizontal: 10,
    },
    headerTitle: {
      fontSize: 15,
      fontWeight: '800',
      color: colors.text,
    },
    headerSub: {
      fontSize: 9,
      fontWeight: '800',
      letterSpacing: 1.1,
      color: colors.textMuted,
      marginTop: 1,
    },
    cancelBtn: {
      paddingHorizontal: 11,
      paddingVertical: 7,
      borderRadius: 9,
      backgroundColor: colors.cardElevated,
      borderWidth: 1,
      borderColor: colors.border,
    },
    cancelBtnText: {
      color: colors.textSecondary,
      fontSize: 12,
      fontWeight: '700',
    },
    saveBtn: {
      paddingHorizontal: 14,
      paddingVertical: 7,
      borderRadius: 9,
      backgroundColor: colors.primary,
    },
    saveBtnText: {
      color: colors.textInverse,
      fontSize: 12,
      fontWeight: '800',
    },
    previewSection: {
      paddingHorizontal: 16,
      paddingTop: 12,
      paddingBottom: 10,
      backgroundColor: colors.surface,
      borderBottomWidth: 1,
      borderColor: colors.border,
    },
    previewFrame: {
      width: '100%',
      height: 166,
      borderRadius: 16,
      overflow: 'hidden',
      backgroundColor: colors.background,
    },
    previewImg: {
      width: '100%',
      height: '100%',
    },
    panelOverlay: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      padding: 11,
    },
    panelHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 7,
    },
    panelHeaderLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      flex: 1,
    },
    headerDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
    },
    panelHeaderTitle: {
      fontSize: 10,
      fontWeight: '800',
      letterSpacing: 0.7,
    },
    panelHeaderStatus: {
      fontSize: 9,
      fontWeight: '800',
      letterSpacing: 0.6,
    },
    panelRowsWrap: {
      flex: 1,
      gap: 6,
    },
    panelPreviewRow: {
      flex: 1,
      flexDirection: 'row',
      gap: 6,
    },
    previewTilePill: {
      flexDirection: 'row',
      alignItems: 'center',
      borderRadius: 12,
      borderWidth: 1,
      paddingHorizontal: 8,
      paddingVertical: 3,
      gap: 6,
      overflow: 'hidden',
    },
    previewTileDark: {
      backgroundColor: colors.cardElevated,
      borderColor: colors.borderStrong,
    },
    previewTileLight: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
    },
    previewIconCircle: {
      width: 18,
      height: 18,
      borderRadius: 9,
      alignItems: 'center',
      justifyContent: 'center',
    },
    previewIconCircleSm: {
      width: 15,
      height: 15,
      borderRadius: 8,
    },
    previewIconDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
    },
    previewTextCol: {
      flex: 1,
    },
    previewTileLabel: {
      fontSize: 10,
      fontWeight: '700',
    },
    previewTileTag: {
      fontSize: 8,
      fontWeight: '700',
    },
    hybridBar: {
      position: 'absolute',
      left: 8,
      right: 8,
      bottom: 6,
      flexDirection: 'row',
      gap: 5,
    },
    hybridTile: {
      flex: 1,
      paddingVertical: 5,
      paddingHorizontal: 6,
      borderRadius: 8,
      borderWidth: 1,
      alignItems: 'center',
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
      gap: 6,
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
    tabBadge: {
      minWidth: 19,
      paddingHorizontal: 5,
      paddingVertical: 1,
      borderRadius: 99,
      backgroundColor: colors.cardElevated,
      alignItems: 'center',
    },
    tabBadgeActive: {
      backgroundColor: colors.overlay,
    },
    tabBadgeText: {
      fontSize: 10,
      fontWeight: '800',
      color: colors.textMuted,
    },
    tabBadgeTextActive: {
      color: colors.textInverse,
    },
    scrollContent: {
      padding: 16,
      paddingTop: 8,
      paddingBottom: 28,
    },
    footer: {
      paddingHorizontal: 16,
      paddingVertical: 12,
      backgroundColor: colors.surface,
      borderTopWidth: 1,
      borderColor: colors.border,
    },
    pinMainBtn: {
      backgroundColor: colors.primary,
      borderRadius: 12,
      paddingVertical: 13,
      alignItems: 'center',
    },
    pinMainText: {
      color: colors.textInverse,
      fontSize: 14,
      fontWeight: '800',
    },
  }) as const;
