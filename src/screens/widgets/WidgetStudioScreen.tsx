import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Modal, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { PinIcon, PlusIcon, TrashIcon } from '../../assets/icons';
import { AppHeader } from '../../components/AppHeader';
import { ConfirmModal } from '../../components/ConfirmModal';
import { PatternBackdrop } from '../../components/PatternBackdrop';
import { ColorTheme } from '../../constants/color';
import { createTemplateDesigns, makeWidgetId } from '../../constants/widgetTemplates';
import { LayoutMetrics, useStyles } from '../../hooks/useStyles';
import {
  PlacedWidgetSlot,
  WidgetDesign,
  WidgetStudioBridge,
} from '../../native/WidgetStudioBridge';
import { useNavigationStore } from '../../store/navigationStore';
import { useToastStore } from '../../store/toastStore';
import { WidgetEditorModal } from './components/WidgetEditorModal';

interface WidgetStudioScreenProps {
  editDesignId?: string;
}

type StudioTab = 'home' | 'designs' | 'templates';

export const WidgetStudioScreen: React.FC<WidgetStudioScreenProps> = ({ editDesignId }) => {
  const { styles, colors } = useStyles(themeStyles);
  const goBack = useNavigationStore((s) => s.goBack);
  const showToast = useToastStore((s) => s.showToast);

  const [activeTab, setActiveTab] = useState<StudioTab>('home');
  const [designs, setDesigns] = useState<WidgetDesign[]>([]);
  const [placedSlots, setPlacedSlots] = useState<PlacedWidgetSlot[]>([]);
  const [launcherPkg, setLauncherPkg] = useState('');
  const [novaTipDismissed, setNovaTipDismissed] = useState(false);

  const [editingState, setEditingState] = useState<{
    design: WidgetDesign;
    isExisting: boolean;
    bindToAppWidgetId?: number;
  } | null>(null);
  const [pendingDeleteDesign, setPendingDeleteDesign] = useState<WidgetDesign | null>(null);
  const [pendingRemoveSlot, setPendingRemoveSlot] = useState<PlacedWidgetSlot | null>(null);
  const [assigningDesign, setAssigningDesign] = useState<WidgetDesign | null>(null);
  const [swappingSlot, setSwappingSlot] = useState<PlacedWidgetSlot | null>(null);

  const initializedTabRef = useRef(false);
  const lastAutoOpenedEditIdRef = useRef<string | null>(null);
  const isEditorOpenRef = useRef(false);

  useEffect(() => {
    isEditorOpenRef.current = Boolean(editingState);
  }, [editingState]);

  const templates = useMemo(() => createTemplateDesigns(), []);
  const isNova = launcherPkg.toLowerCase().includes('teslacoilsw');

  const loadAll = useCallback(async () => {
    if (!WidgetStudioBridge.isAvailable()) return [];
    try {
      const [list, slots, pkg] = await Promise.all([
        WidgetStudioBridge.getWidgetDesigns(),
        WidgetStudioBridge.getPlacedWidgets(),
        WidgetStudioBridge.getLauncherPackage(),
      ]);
      setDesigns(list);
      setPlacedSlots(slots);
      setLauncherPkg(pkg);
      if (!initializedTabRef.current) {
        initializedTabRef.current = true;
        if (slots.length > 0) {
          setActiveTab('home');
        } else if (list.length > 0) {
          setActiveTab('designs');
        } else {
          setActiveTab('templates');
        }
      }
      return list;
    } catch {
      return [];
    }
  }, []);

  useEffect(() => {
    loadAll();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && !isEditorOpenRef.current) {
        loadAll();
      }
    });
    return () => sub.remove();
  }, [loadAll]);

  useEffect(() => {
    if (!editDesignId || lastAutoOpenedEditIdRef.current === editDesignId) return;
    lastAutoOpenedEditIdRef.current = editDesignId;
    loadAll().then((fresh) => {
      const match = fresh.find((d) => d.id === editDesignId);
      if (match) {
        setEditingState({ design: match, isExisting: true });
      }
    });
  }, [editDesignId, loadAll]);

  const handleSave = async (design: WidgetDesign, pinAfterSave: boolean) => {
    const wasNew = !editingState?.isExisting;
    const bindSlotId = editingState?.bindToAppWidgetId;
    setEditingState(null);
    try {
      const saved = await WidgetStudioBridge.saveWidgetDesign(design);
      if (bindSlotId != null) {
        await WidgetStudioBridge.assignDesignToWidget(bindSlotId, saved.id);
      }
      await loadAll();

      if (pinAfterSave && !isNova) {
        const pinned = await WidgetStudioBridge.pinWidgetDesign(saved.id);
        showToast(
          pinned
            ? `Widget "${saved.name}" ready to place on Home Screen`
            : 'Saved! Add via Home Screen → Widgets → MacroForge',
          pinned ? 'success' : 'info',
        );
      } else {
        showToast(
          bindSlotId != null
            ? `Saved "${saved.name}" independently to Widget #${bindSlotId}`
            : `Saved "${saved.name}" & synced Home Screen widgets`,
          'success',
        );
        if (wasNew && bindSlotId == null) {
          setActiveTab('designs');
        }
      }
    } catch (e) {
      showToast(`Save failed: ${String(e)}`, 'error');
    }
  };

  const handlePinOrAssign = async (design: WidgetDesign) => {
    if (isNova && placedSlots.length > 0) {
      setAssigningDesign(design);
      return;
    }
    try {
      const ok = await WidgetStudioBridge.pinWidgetDesign(design.id);
      if (isNova) {
        showToast(
          'Nova Launcher: long-press Home → Widgets → MacroForge → drag widget to place it',
          'info',
        );
      } else {
        showToast(
          ok
            ? `Launcher prompt sent for "${design.name}"`
            : 'Add via Home Screen → Widgets → MacroForge',
          ok ? 'success' : 'info',
        );
      }
    } catch (e) {
      showToast(`Pin failed: ${String(e)}`, 'error');
    }
  };

  const handleAssignToSlot = async (slot: PlacedWidgetSlot, design: WidgetDesign) => {
    setAssigningDesign(null);
    setSwappingSlot(null);
    try {
      await WidgetStudioBridge.assignDesignToWidget(slot.appWidgetId, design.id);
      await loadAll();
      showToast(`Applied "${design.name}" to Widget #${slot.appWidgetId}`, 'success');
    } catch (e) {
      showToast(`Assign failed: ${String(e)}`, 'error');
    }
  };

  const handleConfirmDeleteDesign = async () => {
    if (!pendingDeleteDesign) return;
    const target = pendingDeleteDesign;
    setPendingDeleteDesign(null);
    try {
      await WidgetStudioBridge.deleteWidgetDesign(target.id);
      await loadAll();
      showToast(`Deleted "${target.name}"`, 'info');
    } catch (e) {
      showToast(`Delete failed: ${String(e)}`, 'error');
    }
  };

  const handleConfirmRemoveSlot = async () => {
    if (!pendingRemoveSlot) return;
    const slot = pendingRemoveSlot;
    setPendingRemoveSlot(null);
    try {
      await WidgetStudioBridge.removePlacedWidget(slot.appWidgetId);
      await loadAll();
      showToast(`Removed Widget #${slot.appWidgetId} from Studio`, 'info');
    } catch (e) {
      showToast(`Remove failed: ${String(e)}`, 'error');
    }
  };

  const handleRefreshAll = async () => {
    try {
      await WidgetStudioBridge.refreshAllWidgets();
      await loadAll();
      showToast('All Home Screen widgets synced', 'success');
    } catch {
      // ignore
    }
  };

  // Any placed Home Screen widget can now seamlessly render Control Panels, Clocks, or Live Telemetry
  const compatibleAssignSlots = assigningDesign ? placedSlots : [];
  const compatibleSwapDesigns = swappingSlot ? designs : [];

  const tabs: { id: StudioTab; label: string; count: number }[] = [
    { id: 'home', label: 'Home', count: placedSlots.length },
    { id: 'designs', label: 'My Designs', count: designs.length },
    { id: 'templates', label: 'Templates', count: templates.length },
  ];

  return (
    <View style={styles.root}>
      <PatternBackdrop variant="grid" />
      <AppHeader
        title="Widget Studio"
        subtitle="Control Panels, Nothing & Pixel Clocks"
        onBack={goBack}
        rightElement={
          <TouchableOpacity style={styles.refreshBtn} onPress={handleRefreshAll}>
            <Text style={styles.refreshBtnText}>Sync All</Text>
          </TouchableOpacity>
        }
      />

      {/* Segmented top tabs to keep each section spacious and uncluttered */}
      <View style={styles.tabBarWrap}>
        <View style={styles.tabBar}>
          {tabs.map((tab) => {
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
                <View style={[styles.tabCount, active && styles.tabCountActive]}>
                  <Text style={[styles.tabCountText, active && styles.tabCountTextActive]}>
                    {tab.count}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {isNova && !novaTipDismissed ? (
          <View style={styles.novaStrip}>
            <Text style={styles.novaStripText}>
              <Text style={styles.novaStripBold}>Nova Launcher: </Text>
              Place new widgets via Home long-press → Widgets → MacroForge, then customize or swap
              here.
            </Text>
            <TouchableOpacity
              style={styles.novaDismissBtn}
              onPress={() => setNovaTipDismissed(true)}
              hitSlop={8}>
              <Text style={styles.novaDismissText}>✕</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {activeTab === 'home' ? (
          placedSlots.length === 0 ? (
            <View style={styles.emptyCard}>
              <PatternBackdrop variant="dots" />
              <Text style={styles.emptyTitle}>No Active Home Screen Widgets</Text>
              <Text style={styles.emptySub}>
                {isNova
                  ? 'Long-press your Nova Home Screen → Widgets → MacroForge to place a Control Panel or Clock widget, then return here to customize it.'
                  : 'Pick a template to create your first Control Panel, Nothing Dot Clock, or Live Telemetry widget.'}
              </Text>
              <TouchableOpacity
                style={styles.emptyCta}
                onPress={() => setActiveTab('templates')}>
                <Text style={styles.emptyCtaText}>Browse Templates</Text>
              </TouchableOpacity>
            </View>
          ) : (
            placedSlots.map((slot) => {
              const linked = designs.find((d) => d.id === slot.designId);
              const effectiveKind = slot.designKind ?? slot.providerKind;
              return (
                <View key={slot.appWidgetId} style={styles.placedCard}>
                  <PatternBackdrop variant="diagonal" accentCorner />
                  <View style={styles.placedHeader}>
                    <View style={styles.placedTitleRow}>
                      <Text style={styles.placedName} numberOfLines={1}>
                        {slot.designName}
                      </Text>
                      <View style={styles.slotIdPill}>
                        <Text style={styles.slotIdText}>#{slot.appWidgetId}</Text>
                      </View>
                    </View>
                    <View style={styles.kindBadge}>
                      <Text style={styles.kindBadgeText}>
                        {effectiveKind === 'control_panel'
                          ? 'PANEL'
                          : effectiveKind === 'status'
                          ? 'LIVE'
                          : 'CLOCK'}
                      </Text>
                    </View>
                  </View>

                  <Text style={styles.placedMeta}>
                    {effectiveKind === 'control_panel'
                      ? 'Dynamic Control Panel'
                      : effectiveKind === 'status'
                      ? 'Live Telemetry / Magic Text'
                      : 'Custom Clock'}{' '}
                    • {slot.widthDp}×{slot.heightDp} dp
                    {slot.isSharedDesign ? ' • Linked copy (edit to detach)' : ''}
                  </Text>

                  <View style={styles.cardFooter}>
                    <View style={styles.cardBtnGroup}>
                      <TouchableOpacity
                        style={styles.primaryActionBtn}
                        onPress={() => {
                          if (linked) {
                            if (slot.isSharedDesign) {
                              // Auto-clone into an independent design so editing this widget never overwrites another!
                              setEditingState({
                                design: {
                                  ...linked,
                                  id: makeWidgetId(),
                                  name: `${linked.name} (#${slot.appWidgetId})`,
                                  tiles: [...(linked.tiles ?? [])],
                                },
                                isExisting: true,
                                bindToAppWidgetId: slot.appWidgetId,
                              });
                            } else {
                              setEditingState({
                                design: linked,
                                isExisting: true,
                                bindToAppWidgetId: slot.appWidgetId,
                              });
                            }
                          } else {
                            setSwappingSlot(slot);
                          }
                        }}>
                        <Text style={styles.primaryActionText}>Customize</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.secondaryActionBtn}
                        onPress={() => setSwappingSlot(slot)}>
                        <Text style={styles.secondaryActionText}>Swap Design</Text>
                      </TouchableOpacity>
                    </View>

                    <TouchableOpacity
                      style={styles.delIconBtn}
                      onPress={() => setPendingRemoveSlot(slot)}
                      hitSlop={8}>
                      <TrashIcon color={colors.error} size={17} />
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })
          )
        ) : null}

        {activeTab === 'designs' ? (
          designs.length === 0 ? (
            <View style={styles.emptyCard}>
              <PatternBackdrop variant="dots" />
              <Text style={styles.emptyTitle}>No Saved Designs Yet</Text>
              <Text style={styles.emptySub}>
                Start from any template to design your own Control Panel, Nothing Dot Clock, Pixel
                Clock, or Live Telemetry widget.
              </Text>
              <TouchableOpacity
                style={styles.emptyCta}
                onPress={() => setActiveTab('templates')}>
                <Text style={styles.emptyCtaText}>Create From Template</Text>
              </TouchableOpacity>
            </View>
          ) : (
            designs.map((item) => (
              <View key={item.id} style={styles.savedCard}>
                <PatternBackdrop variant="diagonal" accentCorner />
                <TouchableOpacity
                  style={styles.savedBody}
                  activeOpacity={0.8}
                  onPress={() => setEditingState({ design: item, isExisting: true })}>
                  <View style={styles.savedTopRow}>
                    <Text style={styles.savedName} numberOfLines={1}>
                      {item.name}
                    </Text>
                    <View style={styles.kindBadge}>
                      <Text style={styles.kindBadgeText}>
                        {item.kind === 'control_panel'
                          ? 'PANEL'
                          : item.kind === 'status'
                          ? 'LIVE'
                          : (item.clockStyle ?? 'clock').replace('_', ' ').toUpperCase()}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.savedMeta}>
                    {item.theme.replace('_', ' ')} • {item.tiles?.length ?? 0} tile(s)
                  </Text>
                </TouchableOpacity>

                <View style={styles.cardFooter}>
                  <View style={styles.cardBtnGroup}>
                    <TouchableOpacity
                      style={styles.primaryActionBtn}
                      onPress={() => setEditingState({ design: item, isExisting: true })}>
                      <Text style={styles.primaryActionText}>Edit</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.secondaryActionBtn}
                      onPress={() => handlePinOrAssign(item)}>
                      <PinIcon color={colors.text} size={13} />
                      <Text style={styles.secondaryActionText}>
                        {isNova ? 'Apply to Slot' : 'Add to Home'}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  <TouchableOpacity
                    style={styles.delIconBtn}
                    onPress={() => setPendingDeleteDesign(item)}
                    hitSlop={8}>
                    <TrashIcon color={colors.error} size={17} />
                  </TouchableOpacity>
                </View>
              </View>
            ))
          )
        ) : null}

        {activeTab === 'templates' ? (
          <View style={styles.templateGrid}>
            {templates.map((tpl) => {
              const preview = tpl.design();
              return (
                <TouchableOpacity
                  key={tpl.tag}
                  style={styles.templateCard}
                  activeOpacity={0.8}
                  onPress={() => setEditingState({ design: tpl.design(), isExisting: false })}>
                  <PatternBackdrop variant="dots" />
                  <View style={styles.templateTop}>
                    <View style={styles.tagPill}>
                      <Text style={styles.tagText}>{tpl.tag}</Text>
                    </View>
                    <PlusIcon color={colors.primary} size={16} />
                  </View>
                  <Text style={styles.templateTitle}>{preview.name}</Text>
                  <Text style={styles.templateSub}>{tpl.subtitle}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        ) : null}
      </ScrollView>

      <WidgetEditorModal
        visible={Boolean(editingState)}
        initialDesign={editingState?.design ?? null}
        isExisting={editingState?.isExisting ?? false}
        isNova={isNova}
        onCancel={() => setEditingState(null)}
        onSave={handleSave}
      />

      {/* Apply a Saved Design to a placed Home Screen widget slot */}
      <Modal
        visible={Boolean(assigningDesign)}
        transparent
        animationType="fade"
        onRequestClose={() => setAssigningDesign(null)}>
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>
              Apply &ldquo;{assigningDesign?.name}&rdquo; to Widget
            </Text>
            <Text style={styles.sheetSub}>
              Pick a Home Screen widget slot to update immediately:
            </Text>
            {compatibleAssignSlots.map((slot) => (
              <TouchableOpacity
                key={slot.appWidgetId}
                style={styles.slotOption}
                onPress={() => assigningDesign && handleAssignToSlot(slot, assigningDesign)}>
                <Text style={styles.slotOptionTitle}>
                  {slot.designName} #{slot.appWidgetId}
                </Text>
                <Text style={styles.slotOptionMeta}>
                  {slot.widthDp}×{slot.heightDp} dp
                </Text>
              </TouchableOpacity>
            ))}
            <TouchableOpacity style={styles.cancelBtn} onPress={() => setAssigningDesign(null)}>
              <Text style={styles.cancelText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Swap which design is displayed on a placed Home Screen widget slot */}
      <Modal
        visible={Boolean(swappingSlot)}
        transparent
        animationType="fade"
        onRequestClose={() => setSwappingSlot(null)}>
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>
              Swap Design for Widget #{swappingSlot?.appWidgetId}
            </Text>
            <Text style={styles.sheetSub}>
              Choose any compatible saved design to display in this Home Screen slot:
            </Text>
            {compatibleSwapDesigns.length === 0 ? (
              <Text style={styles.emptySwapText}>
                No saved designs for this widget type yet. Create one from the Templates tab first!
              </Text>
            ) : (
              compatibleSwapDesigns.map((d) => (
                <TouchableOpacity
                  key={d.id}
                  style={styles.slotOption}
                  onPress={() => swappingSlot && handleAssignToSlot(swappingSlot, d)}>
                  <Text style={styles.slotOptionTitle}>{d.name}</Text>
                  <Text style={styles.slotOptionMeta}>
                    {d.theme.replace('_', ' ')} • {d.tiles?.length ?? 0} tile(s)
                  </Text>
                </TouchableOpacity>
              ))
            )}
            <TouchableOpacity style={styles.cancelBtn} onPress={() => setSwappingSlot(null)}>
              <Text style={styles.cancelText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <ConfirmModal
        visible={Boolean(pendingDeleteDesign)}
        title="Delete Saved Design?"
        message={`This will permanently delete "${pendingDeleteDesign?.name ?? ''}" from Widget Studio.`}
        confirmLabel="Delete"
        destructive
        onCancel={() => setPendingDeleteDesign(null)}
        onConfirm={handleConfirmDeleteDesign}
      />

      <ConfirmModal
        visible={Boolean(pendingRemoveSlot)}
        title={`Remove Widget #${pendingRemoveSlot?.appWidgetId ?? ''}?`}
        message="Removes and unbinds this widget slot from Widget Studio (great for cleaning up stale Nova Launcher slots). If the widget is still visible on your Home Screen, long-press it on Nova Launcher → Remove."
        confirmLabel="Remove"
        destructive
        onCancel={() => setPendingRemoveSlot(null)}
        onConfirm={handleConfirmRemoveSlot}
      />
    </View>
  );
};

const themeStyles = (colors: ColorTheme, _layout: LayoutMetrics) =>
  ({
    root: {
      flex: 1,
      backgroundColor: colors.background,
    },
    refreshBtn: {
      backgroundColor: colors.cardElevated,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      paddingHorizontal: 11,
      paddingVertical: 7,
      borderRadius: 9,
    },
    refreshBtnText: {
      color: colors.text,
      fontSize: 12,
      fontWeight: '700',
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
    tabCount: {
      minWidth: 20,
      paddingHorizontal: 5,
      paddingVertical: 1,
      borderRadius: 99,
      backgroundColor: colors.cardElevated,
      alignItems: 'center',
    },
    tabCountActive: {
      backgroundColor: colors.overlay,
    },
    tabCountText: {
      fontSize: 10,
      fontWeight: '800',
      color: colors.textMuted,
    },
    tabCountTextActive: {
      color: colors.textInverse,
    },
    content: {
      padding: 16,
      paddingTop: 10,
      paddingBottom: 36,
      gap: 12,
    },
    novaStrip: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      borderLeftWidth: 3,
      borderLeftColor: colors.primary,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 9,
      gap: 10,
    },
    novaStripText: {
      flex: 1,
      fontSize: 11,
      color: colors.textSecondary,
      lineHeight: 16,
    },
    novaStripBold: {
      color: colors.text,
      fontWeight: '800',
    },
    novaDismissBtn: {
      paddingHorizontal: 4,
      paddingVertical: 2,
    },
    novaDismissText: {
      fontSize: 13,
      fontWeight: '800',
      color: colors.textMuted,
    },
    placedCard: {
      backgroundColor: colors.card,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      padding: 15,
      overflow: 'hidden',
    },
    placedHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    placedTitleRow: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    placedName: {
      fontSize: 15,
      fontWeight: '800',
      color: colors.text,
      flexShrink: 1,
    },
    slotIdPill: {
      backgroundColor: colors.primarySoft,
      borderRadius: 6,
      paddingHorizontal: 6,
      paddingVertical: 2,
    },
    slotIdText: {
      fontSize: 11,
      color: colors.primary,
      fontWeight: '800',
    },
    placedMeta: {
      fontSize: 12,
      color: colors.textSecondary,
      marginTop: 5,
      marginBottom: 12,
    },
    cardFooter: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingTop: 11,
      borderTopWidth: 1,
      borderColor: colors.border,
      gap: 10,
    },
    cardBtnGroup: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      flex: 1,
    },
    primaryActionBtn: {
      backgroundColor: colors.primary,
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 9,
    },
    primaryActionText: {
      color: colors.textInverse,
      fontSize: 12,
      fontWeight: '800',
    },
    secondaryActionBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: colors.cardElevated,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 9,
    },
    secondaryActionText: {
      color: colors.text,
      fontSize: 12,
      fontWeight: '700',
    },
    delIconBtn: {
      padding: 8,
      borderRadius: 9,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    templateGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      rowGap: 12,
    },
    templateCard: {
      width: '48.2%',
      backgroundColor: colors.card,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      padding: 14,
      minHeight: 118,
      overflow: 'hidden',
    },
    templateTop: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 10,
    },
    tagPill: {
      backgroundColor: colors.primarySoft,
      borderRadius: 6,
      paddingHorizontal: 7,
      paddingVertical: 3,
    },
    tagText: {
      fontSize: 10,
      fontWeight: '800',
      color: colors.primary,
    },
    templateTitle: {
      fontSize: 14,
      fontWeight: '800',
      color: colors.text,
    },
    templateSub: {
      fontSize: 11,
      color: colors.textSecondary,
      marginTop: 4,
      lineHeight: 16,
    },
    emptyCard: {
      backgroundColor: colors.card,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      padding: 22,
      overflow: 'hidden',
      alignItems: 'flex-start',
    },
    emptyTitle: {
      fontSize: 15,
      fontWeight: '800',
      color: colors.text,
      marginBottom: 6,
    },
    emptySub: {
      fontSize: 12,
      color: colors.textSecondary,
      lineHeight: 18,
      marginBottom: 14,
    },
    emptyCta: {
      backgroundColor: colors.primary,
      paddingHorizontal: 14,
      paddingVertical: 9,
      borderRadius: 9,
    },
    emptyCtaText: {
      color: colors.textInverse,
      fontSize: 12,
      fontWeight: '800',
    },
    savedCard: {
      backgroundColor: colors.card,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      padding: 15,
      overflow: 'hidden',
    },
    savedBody: {
      marginBottom: 12,
    },
    savedTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    savedName: {
      fontSize: 15,
      fontWeight: '800',
      color: colors.text,
      flex: 1,
    },
    kindBadge: {
      backgroundColor: colors.primarySoft,
      borderRadius: 6,
      paddingHorizontal: 7,
      paddingVertical: 3,
    },
    kindBadgeText: {
      fontSize: 10,
      fontWeight: '800',
      color: colors.primary,
    },
    savedMeta: {
      fontSize: 12,
      color: colors.textSecondary,
      marginTop: 5,
    },
    backdrop: {
      flex: 1,
      backgroundColor: colors.overlay,
      justifyContent: 'flex-end',
    },
    sheet: {
      backgroundColor: colors.cardElevated,
      borderTopLeftRadius: 20,
      borderTopRightRadius: 20,
      borderTopWidth: 1,
      borderColor: colors.borderStrong,
      padding: 20,
      gap: 10,
    },
    sheetTitle: {
      fontSize: 16,
      fontWeight: '800',
      color: colors.text,
    },
    sheetSub: {
      fontSize: 12,
      color: colors.textSecondary,
      lineHeight: 17,
    },
    emptySwapText: {
      fontSize: 12,
      color: colors.textMuted,
      paddingVertical: 10,
      lineHeight: 17,
    },
    slotOption: {
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      borderRadius: 11,
      padding: 13,
    },
    slotOptionTitle: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.text,
    },
    slotOptionMeta: {
      fontSize: 11,
      color: colors.textMuted,
      marginTop: 2,
    },
    cancelBtn: {
      paddingVertical: 12,
      borderRadius: 10,
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      marginTop: 4,
    },
    cancelText: {
      color: colors.textSecondary,
      fontSize: 13,
      fontWeight: '700',
    },
  }) as const;
