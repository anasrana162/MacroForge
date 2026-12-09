export interface ColorTheme {
  background: string;
  surface: string;
  card: string;
  cardElevated: string;
  input: string;
  border: string;
  borderStrong: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  textInverse: string;
  primary: string;
  primarySoft: string;
  accent: string;
  // Geometric pattern tokens
  patternDot: string;
  patternLine: string;
  // MacroForge Red / White / Black semantic accents
  trigger: string;
  triggerSoft: string;
  action: string;
  actionSoft: string;
  onAction: string;
  constraint: string;
  constraintSoft: string;
  onConstraint: string;
  // Status colors
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  error: string;
  errorSoft: string;
  overlay: string;
}

export const Colors: { dark: ColorTheme; light: ColorTheme } = {
  dark: {
    background: '#050506',
    surface: '#0B0B0D',
    card: '#111114',
    cardElevated: '#18181D',
    input: '#17171C',
    border: '#25252D',
    borderStrong: '#383842',
    text: '#FFFFFF',
    textSecondary: '#C4C4CC',
    textMuted: '#7C7C88',
    textInverse: '#FFFFFF',
    primary: '#EF233C',
    primarySoft: 'rgba(239, 35, 60, 0.14)',
    accent: '#FFFFFF',
    patternDot: 'rgba(255, 255, 255, 0.08)',
    patternLine: 'rgba(255, 255, 255, 0.045)',
    trigger: '#EF233C',
    triggerSoft: 'rgba(239, 35, 60, 0.14)',
    action: '#F4F4F6',
    actionSoft: 'rgba(255, 255, 255, 0.08)',
    onAction: '#09090B',
    constraint: '#A1A1AA',
    constraintSoft: 'rgba(161, 161, 170, 0.12)',
    onConstraint: '#09090B',
    success: '#22C55E',
    successSoft: 'rgba(34, 197, 94, 0.14)',
    warning: '#F59E0B',
    warningSoft: 'rgba(245, 158, 11, 0.15)',
    error: '#EF233C',
    errorSoft: 'rgba(239, 35, 60, 0.15)',
    overlay: 'rgba(0, 0, 0, 0.8)',
  },
  light: {
    background: '#F5F5F7',
    surface: '#FFFFFF',
    card: '#FFFFFF',
    cardElevated: '#EFEFF2',
    input: '#EFEFF3',
    border: '#E2E2E8',
    borderStrong: '#C8C8D2',
    text: '#09090B',
    textSecondary: '#3F3F46',
    textMuted: '#71717A',
    textInverse: '#FFFFFF',
    primary: '#D90429',
    primarySoft: 'rgba(217, 4, 41, 0.1)',
    accent: '#09090B',
    patternDot: 'rgba(9, 9, 11, 0.085)',
    patternLine: 'rgba(9, 9, 11, 0.045)',
    trigger: '#D90429',
    triggerSoft: 'rgba(217, 4, 41, 0.1)',
    action: '#09090B',
    actionSoft: 'rgba(9, 9, 11, 0.07)',
    onAction: '#FFFFFF',
    constraint: '#52525B',
    constraintSoft: 'rgba(82, 82, 91, 0.1)',
    onConstraint: '#FFFFFF',
    success: '#16A34A',
    successSoft: 'rgba(22, 163, 74, 0.12)',
    warning: '#D97706',
    warningSoft: 'rgba(217, 119, 6, 0.12)',
    error: '#D90429',
    errorSoft: 'rgba(217, 4, 41, 0.12)',
    overlay: 'rgba(9, 9, 11, 0.6)',
  },
};
