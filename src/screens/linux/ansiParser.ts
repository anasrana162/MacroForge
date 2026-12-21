export type AnsiTone = 'default' | 'primary' | 'success' | 'warning' | 'accent' | 'muted' | 'error';

export interface AnsiSpan {
  text: string;
  tone: AnsiTone;
  bold: boolean;
}

/**
 * Strips non-SGR terminal control sequences (OSC titles, cursor moves, erase codes),
 * applies backspace (\b) and carriage-return (\r) line rewrites, and tokenizes ANSI SGR colors
 * into semantic theme tones so terminal output stays crisp and theme-safe.
 */
export function normalizeTerminalStream(raw: string): string {
  // Remove OSC sequences: ESC ] ... (BEL or ESC \)
  let clean = raw.replace(/\x1B\][^\x07\x1B]*(?:\x07|\x1B\\)/g, '');
  // Remove non-SGR CSI sequences (keep ESC [ ... m for color parsing)
  clean = clean.replace(/\x1B\[[0-9;?]*[A-LN-Za-z]/g, (seq) => {
    // Handle clear screen ESC[2J by inserting a clean separator
    if (seq === '\x1B[2J' || seq === '\x1B[H') return '';
    return '';
  });
  // Normalize CRLF -> LF
  clean = clean.replace(/\r\n/g, '\n');

  // Apply carriage returns (\r overwrites current line, e.g. apk progress bars) and backspaces (\b)
  const lines = clean.split('\n');
  const outLines = lines.map((line) => {
    const crParts = line.split('\r');
    const finalPart = crParts[crParts.length - 1];
    const chars: string[] = [];
    for (let i = 0; i < finalPart.length; i++) {
      const ch = finalPart[i];
      if (ch === '\b' || ch === '\x7f') {
        chars.pop();
      } else {
        chars.push(ch);
      }
    }
    return chars.join('');
  });

  // Keep last 220 lines for silky-smooth rendering
  const trimmed = outLines.length > 220 ? outLines.slice(outLines.length - 220) : outLines;
  return trimmed.join('\n');
}

export function parseAnsiSpans(input: string): AnsiSpan[] {
  const normalized = normalizeTerminalStream(input);
  const regex = /\x1B\[([0-9;]*)m/g;
  const spans: AnsiSpan[] = [];
  let lastIndex = 0;
  let tone: AnsiTone = 'default';
  let bold = false;

  let match: RegExpExecArray | null;
  while ((match = regex.exec(normalized)) !== null) {
    if (match.index > lastIndex) {
      spans.push({ text: normalized.slice(lastIndex, match.index), tone, bold });
    }
    const codes = (match[1] || '0').split(';').map((n) => parseInt(n, 10) || 0);
    for (const c of codes) {
      if (c === 0) {
        tone = 'default';
        bold = false;
      } else if (c === 1) {
        bold = true;
      } else if (c === 22) {
        bold = false;
      } else if (c === 31 || c === 91) {
        tone = 'primary';
      } else if (c === 32 || c === 92) {
        tone = 'success';
      } else if (c === 33 || c === 93) {
        tone = 'warning';
      } else if (c === 34 || c === 36 || c === 94 || c === 96) {
        tone = 'accent';
      } else if (c === 35 || c === 95) {
        tone = 'primary';
      } else if (c === 90 || c === 30) {
        tone = 'muted';
      } else if (c === 37 || c === 97 || c === 39) {
        tone = 'default';
      }
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < normalized.length) {
    spans.push({ text: normalized.slice(lastIndex), tone, bold });
  }
  return spans;
}
