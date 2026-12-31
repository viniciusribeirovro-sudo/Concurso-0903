import { useMemo } from 'react';
import { useColorScheme, type TextStyle } from 'react-native';
import { useApp } from '../data/store';

export interface Colors {
  bg: string; surface: string; surfaceAlt: string; text: string; textMuted: string;
  primary: string; accent: string; onAccent: string; success: string; successSoft: string;
  danger: string; dangerSoft: string; warning: string; border: string;
  heroGradient: readonly [string, string];
}

const light: Colors = {
  bg: '#F4F6FC', surface: '#FFFFFF', surfaceAlt: '#E8EDF9', text: '#0A1536', textMuted: '#4F5C7E',
  primary: '#1B44BF', accent: '#2160E0', onAccent: '#FFFFFF',
  success: '#0D7349', successSoft: '#DDF3E8', danger: '#B23844', dangerSoft: '#F9E6E8',
  warning: '#8A5800', border: '#DCE2F1', heroGradient: ['#0A1845', '#1D47BD'],
};

const dark: Colors = {
  bg: '#060C1D', surface: '#0E1833', surfaceAlt: '#17244A', text: '#EDF1FF', textMuted: '#9DAACD',
  primary: '#8FB0FF', accent: '#6394FF', onAccent: '#061030',
  success: '#4FD99B', successSoft: '#0F3128', danger: '#FF8F98', dangerSoft: '#3A1B26',
  warning: '#F2C063', border: '#223159', heroGradient: ['#101D4E', '#1B3894'],
};

export const space = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 } as const;
export const radius = { sm: 10, md: 16, lg: 24, pill: 999 } as const;

export const type: Record<'display' | 'title' | 'heading' | 'body' | 'caption', TextStyle> = {
  display: { fontSize: 34, lineHeight: 40, fontWeight: '800', letterSpacing: -1 },
  title: { fontSize: 26, lineHeight: 32, fontWeight: '800', letterSpacing: -0.6 },
  heading: { fontSize: 18, lineHeight: 24, fontWeight: '700', letterSpacing: -0.2 },
  body: { fontSize: 16, lineHeight: 24, fontWeight: '400' },
  caption: { fontSize: 13, lineHeight: 18, fontWeight: '500' },
};

export interface Theme {
  dark: boolean; colors: Colors; space: typeof space; radius: typeof radius; type: typeof type;
}

export function useTheme(): Theme {
  const { themePref } = useApp();
  const system = useColorScheme();
  const isDark = themePref === 'dark' || (themePref === 'system' && system === 'dark');
  return useMemo(() => ({ dark: isDark, colors: isDark ? dark : light, space, radius, type }), [isDark]);
}
