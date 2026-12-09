import { useMemo, useState } from 'react';
import { useMacroStore } from '../../store/macroStore';
import { LogEntry } from '../../types/macro';

export type LogFilter =
  | 'ALL'
  | 'TRIGGER'
  | 'ACTION'
  | 'CONSTRAINT'
  | 'USER'
  | 'SYSTEM'
  | 'ERRORS';

export type LogGroupMode = 'MACRO' | 'DATE' | 'TIMELINE';

export interface LogSection {
  key: string;
  title: string;
  subtitle: string;
  errorCount: number;
  entries: LogEntry[];
}

function getDateBucketLabel(ts: number): string {
  const now = new Date();
  const target = new Date(ts);
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startYesterday = startToday - 86_400_000;
  if (ts >= startToday) return 'Today';
  if (ts >= startYesterday) return 'Yesterday';
  return target.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
}

export const useSystemLogs = () => {
  const logs = useMacroStore((s) => s.logs);
  const refreshLogs = useMacroStore((s) => s.refreshLogs);
  const clearLogs = useMacroStore((s) => s.clearLogs);

  const [filter, setFilter] = useState<LogFilter>('ALL');
  const [groupMode, setGroupMode] = useState<LogGroupMode>('MACRO');
  const [searchQuery, setSearchQuery] = useState('');
  const [collapsedKeys, setCollapsedKeys] = useState<Record<string, boolean>>({});

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return logs.filter((entry) => {
      const catOk =
        filter === 'ALL'
          ? true
          : filter === 'ERRORS'
          ? entry.level === 'ERROR' || entry.level === 'WARN'
          : entry.category === filter;
      const qOk =
        !q ||
        entry.message.toLowerCase().includes(q) ||
        (entry.macroName ?? '').toLowerCase().includes(q) ||
        entry.category.toLowerCase().includes(q);
      return catOk && qOk;
    });
  }, [logs, filter, searchQuery]);

  const sections = useMemo<LogSection[]>(() => {
    if (groupMode === 'TIMELINE') {
      return [
        {
          key: 'all',
          title: 'Chronological Timeline',
          subtitle: `${filteredLogs.length} events`,
          errorCount: filteredLogs.filter((e) => e.level !== 'INFO').length,
          entries: filteredLogs,
        },
      ];
    }

    const map = new Map<string, LogEntry[]>();
    for (const entry of filteredLogs) {
      const key =
        groupMode === 'MACRO'
          ? entry.macroName?.trim() || 'System & Engine'
          : getDateBucketLabel(entry.timestamp);
      const bucket = map.get(key);
      if (bucket) bucket.push(entry);
      else map.set(key, [entry]);
    }

    return Array.from(map.entries()).map(([title, entries]) => {
      const latest = entries[0]
        ? new Date(entries[0].timestamp).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          })
        : '';
      return {
        key: `${groupMode}_${title}`,
        title,
        subtitle: `${entries.length} event${entries.length === 1 ? '' : 's'} • Latest ${latest}`,
        errorCount: entries.filter((e) => e.level === 'ERROR' || e.level === 'WARN').length,
        entries,
      };
    });
  }, [filteredLogs, groupMode]);

  const toggleSection = (key: string) => {
    setCollapsedKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return {
    filter,
    setFilter,
    groupMode,
    setGroupMode,
    searchQuery,
    setSearchQuery,
    collapsedKeys,
    toggleSection,
    filteredLogs,
    sections,
    refreshLogs,
    clearLogs,
  };
};
