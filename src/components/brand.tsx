import { View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { useTheme } from '../theme';
import { AppText } from './base';

/** Marca: um "A" em forma de seta ascendente com o "+" verde. */
export function LogoMark({ size = 40 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48">
      <Defs>
        <LinearGradient id="aprovaMark" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#0A1845" />
          <Stop offset="1" stopColor="#2563EB" />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width="48" height="48" rx="15" fill="url(#aprovaMark)" />
      <Path d="M10 36 L22 12 L34 36" stroke="#FFFFFF" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <Path d="M16 29 L21 33 L29 24" stroke="#4FD99B" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <Path d="M37 9 V19 M32 14 H42" stroke="#4FD99B" strokeWidth="3.5" strokeLinecap="round" fill="none" />
    </Svg>
  );
}

export function Logo({ size = 36, slogan }: { size?: number; slogan?: boolean }) {
  const { colors } = useTheme();
  return (
    <View accessible accessibilityLabel="APROVA mais" style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1 }}>
      <LogoMark size={size} />
      <View style={{ flexShrink: 1 }}>
        <AppText maxFontSizeMultiplier={1.2} style={{ fontSize: size * 0.56, lineHeight: size * 0.72, fontWeight: '900', letterSpacing: 0.5 }}>
          APROVA<AppText color={colors.success} style={{ fontSize: size * 0.66, lineHeight: size * 0.72, fontWeight: '900' }}>+</AppText>
        </AppText>
        {slogan ? <AppText variant="caption" muted>Sua aprovação começa aqui.</AppText> : null}
      </View>
    </View>
  );
}
