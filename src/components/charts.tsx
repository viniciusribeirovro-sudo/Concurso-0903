import { useEffect, type ReactNode } from 'react';
import { View } from 'react-native';
import Animated, {
  Easing, useAnimatedProps, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { useTheme } from '../theme';
import { AppText } from './base';

const clamp = (v: number) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);

function useGrow(value: number) {
  const reduced = useReducedMotion();
  const progress = useSharedValue(reduced ? value : 0);
  useEffect(() => {
    progress.value = reduced ? value : withTiming(value, { duration: 800, easing: Easing.out(Easing.cubic) });
  }, [value, reduced, progress]);
  return progress;
}

export function ProgressBar({ value, color, trackColor }: { value: number; color?: string; trackColor?: string }) {
  const { colors, radius } = useTheme();
  const v = clamp(value);
  const progress = useGrow(v);
  const fill = useAnimatedStyle(() => ({ width: `${progress.value * 100}%` as `${number}%` }));
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(v * 100) }}
      style={{ height: 8, borderRadius: radius.pill, backgroundColor: trackColor ?? colors.surfaceAlt, overflow: 'hidden' }}
    >
      <Animated.View style={[{ height: '100%', borderRadius: radius.pill, backgroundColor: color ?? colors.accent }, fill]} />
    </View>
  );
}

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export function ProgressRing({ value, size = 120, stroke = 10, children, color, trackColor }: {
  value: number; size?: number; stroke?: number; children?: ReactNode; color?: string; trackColor?: string;
}) {
  const { colors } = useTheme();
  const v = clamp(value);
  const r = (size - stroke) / 2;
  const length = 2 * Math.PI * r;
  const progress = useGrow(v);
  const animatedProps = useAnimatedProps(() => ({ strokeDashoffset: length * (1 - progress.value) }));
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(v * 100) }}
      style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}
    >
      <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={trackColor ?? colors.surfaceAlt} strokeWidth={stroke} fill="none" />
        <AnimatedCircle
          cx={size / 2} cy={size / 2} r={r} fill="none"
          stroke={color ?? colors.accent} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={`${length} ${length}`}
          animatedProps={animatedProps}
          opacity={v === 0 ? 0 : 1}
        />
      </Svg>
      {children}
    </View>
  );
}

const BAR_HEIGHT = 110;

function Bar({ ratio, color }: { ratio: number; color: string }) {
  const progress = useGrow(ratio);
  const style = useAnimatedStyle(() => ({ height: Math.max(4, progress.value * BAR_HEIGHT) }));
  return <Animated.View style={[{ width: '70%', maxWidth: 28, borderRadius: 8, backgroundColor: color }, style]} />;
}

export function BarChart({ data, max }: { data: { label: string; value: number }[]; max?: number }) {
  const { colors } = useTheme();
  const top = Math.max(1, max ?? Math.max(0, ...data.map((d) => d.value)));
  return (
    <View
      accessible
      accessibilityLabel={`Gráfico de barras. ${data.map((d) => `${d.label}: ${Math.round(d.value)}`).join(', ')}`}
      style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6 }}
    >
      {data.map((d, i) => (
        <View key={`${d.label}-${i}`} style={{ flex: 1, alignItems: 'center', gap: 6 }}>
          <AppText variant="caption" muted numberOfLines={1} adjustsFontSizeToFit>
            {d.value > 0 ? Math.round(d.value) : ' '}
          </AppText>
          <Bar ratio={clamp(d.value / top)} color={d.value > 0 ? (i === data.length - 1 ? colors.accent : colors.primary) : colors.surfaceAlt} />
          <AppText variant="caption" muted numberOfLines={1} adjustsFontSizeToFit>{d.label}</AppText>
        </View>
      ))}
    </View>
  );
}
