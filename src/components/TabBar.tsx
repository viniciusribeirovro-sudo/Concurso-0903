import { useEffect, useState } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { Feather } from '@expo/vector-icons';
import { useTheme } from '../theme';
import { AppText, PressableScale, type FeatherName } from './base';

const TABS: Record<string, { label: string; icon: FeatherName }> = {
  index: { label: 'Início', icon: 'home' },
  concursos: { label: 'Concursos', icon: 'award' },
  questoes: { label: 'Questões', icon: 'book-open' },
  simulados: { label: 'Simulados', icon: 'clock' },
  perfil: { label: 'Perfil', icon: 'user' },
};

export function TabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const { colors, radius, space } = useTheme();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const [width, setWidth] = useState(0);
  const routes = state.routes.filter((r) => TABS[r.name]);
  const current = state.routes[state.index]?.key;
  const index = Math.max(0, routes.findIndex((r) => r.key === current));
  const slot = routes.length ? width / routes.length : 0;
  const x = useSharedValue(0);
  useEffect(() => {
    const to = index * slot;
    x.value = reduced ? to : withSpring(to, { damping: 20, stiffness: 220 });
  }, [index, slot, reduced, x]);
  const indicator = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  return (
    <View style={{ backgroundColor: colors.bg, paddingHorizontal: space.sm, paddingTop: 4, paddingBottom: Math.max(insets.bottom, space.sm) }}>
      <View
        accessibilityRole="tablist"
        style={{
          width: '100%', maxWidth: 600, alignSelf: 'center', backgroundColor: colors.surface,
          borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: 4, elevation: 6,
          shadowColor: '#061030', shadowOpacity: 0.12, shadowRadius: 16, shadowOffset: { width: 0, height: 6 },
        }}
      >
        <View style={{ flexDirection: 'row' }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
          {slot > 0 ? (
            <Animated.View
              pointerEvents="none"
              style={[{ position: 'absolute', top: 0, bottom: 0, left: 0, width: slot, borderRadius: radius.md + 2, backgroundColor: colors.surfaceAlt }, indicator]}
            />
          ) : null}
          {routes.map((route) => {
            const tab = TABS[route.name]!;
            const focused = route.key === current;
            const color = focused ? colors.primary : colors.textMuted;
            return (
              <PressableScale
                key={route.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: focused }}
                accessibilityLabel={tab.label}
                onPress={() => {
                  const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                  if (!focused && !event.defaultPrevented) navigateToTab(route.key);
                }}
                style={{ flex: 1, minHeight: 54, alignItems: 'center', justifyContent: 'center', gap: 2, paddingHorizontal: 2 }}
              >
                <Feather name={tab.icon} size={21} color={color} />
                <AppText
                  variant="caption" color={color} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.15}
                  style={{ fontSize: 11, lineHeight: 14, fontWeight: focused ? '800' : '600' }}
                >
                  {tab.label}
                </AppText>
              </PressableScale>
            );
          })}
        </View>
      </View>
    </View>
  );
}
