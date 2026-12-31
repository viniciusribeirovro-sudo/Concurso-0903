import { createContext, useContext, type ComponentProps, type ReactNode } from 'react';
import {
  ActivityIndicator, KeyboardAvoidingView, Pressable, ScrollView, Text, TextInput, View,
  type AccessibilityRole, type AccessibilityState, type StyleProp, type TextInputProps,
  type TextProps, type ViewStyle,
} from 'react-native';
import Animated, {
  FadeInDown, ReduceMotion, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useTheme } from '../theme';

export type FeatherName = ComponentProps<typeof Feather>['name'];

/** Dentro das abas, a barra inferior já cobre a área segura de baixo. */
export const InTabsContext = createContext(false);

export interface AppTextProps extends TextProps {
  variant?: 'display' | 'title' | 'heading' | 'body' | 'caption';
  muted?: boolean;
  color?: string;
}

export function AppText({ variant = 'body', muted, color, style, ...rest }: AppTextProps) {
  const { colors, type } = useTheme();
  const isHeader = variant === 'display' || variant === 'title';
  return (
    <Text
      accessibilityRole={isHeader ? 'header' : undefined}
      maxFontSizeMultiplier={isHeader ? 1.3 : 1.6}
      {...rest}
      style={[type[variant], { color: color ?? (muted ? colors.textMuted : colors.text) }, style]}
    />
  );
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export interface PressableScaleProps {
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  accessibilityRole?: AccessibilityRole;
  accessibilityState?: AccessibilityState;
  disabled?: boolean;
  children?: ReactNode;
}

export function PressableScale({
  onPress, style, children, disabled, accessibilityRole = 'button', accessibilityState, accessibilityLabel,
}: PressableScaleProps) {
  const reduced = useReducedMotion();
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const to = (v: number) => {
    if (!reduced) scale.value = withSpring(v, { damping: 18, stiffness: 320 });
  };
  return (
    <AnimatedPressable
      disabled={disabled}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: !!disabled, ...accessibilityState }}
      onPressIn={() => to(0.97)}
      onPressOut={() => to(1)}
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        onPress?.();
      }}
      style={[style, animated]}
    >
      {children}
    </AnimatedPressable>
  );
}

export interface ButtonProps {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  icon?: FeatherName;
  disabled?: boolean;
  loading?: boolean;
}

export function Button({ title, onPress, variant = 'primary', icon, disabled, loading }: ButtonProps) {
  const { colors, radius, space } = useTheme();
  const look = {
    primary: { bg: colors.primary, fg: colors.onAccent },
    secondary: { bg: colors.surfaceAlt, fg: colors.text },
    ghost: { bg: 'transparent', fg: colors.primary },
    danger: { bg: colors.dangerSoft, fg: colors.danger },
  }[variant];
  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityLabel={title}
      accessibilityState={{ busy: !!loading }}
      style={{
        minHeight: 52, borderRadius: radius.md, backgroundColor: look.bg, paddingHorizontal: space.lg,
        paddingVertical: space.sm, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
        gap: space.sm, opacity: disabled ? 0.45 : 1,
      }}
    >
      {loading ? (
        <ActivityIndicator color={look.fg} />
      ) : (
        <>
          {icon ? <Feather name={icon} size={18} color={look.fg} /> : null}
          <AppText color={look.fg} style={{ fontWeight: '700', textAlign: 'center', flexShrink: 1 }}>{title}</AppText>
        </>
      )}
    </PressableScale>
  );
}

export interface ScreenProps {
  children?: ReactNode;
  scroll?: boolean;
  padded?: boolean;
  footer?: ReactNode;
}

export function Screen({ children, scroll = true, padded = true, footer }: ScreenProps) {
  const { colors, space } = useTheme();
  const insets = useSafeAreaInsets();
  const inTabs = useContext(InTabsContext);
  const bottom = inTabs ? 0 : insets.bottom;
  const content: ViewStyle = {
    width: '100%', maxWidth: 720, alignSelf: 'center', gap: space.md,
    paddingHorizontal: padded ? space.md : 0, paddingTop: space.sm,
    paddingBottom: footer ? space.md : space.xl + bottom,
  };
  return (
    <KeyboardAvoidingView
      behavior="padding"
      style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right }}
    >
      {scroll ? (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[content, { flex: 1 }]}>{children}</View>
      )}
      {footer ? (
        <View
          style={{
            paddingHorizontal: space.md, paddingTop: space.sm, paddingBottom: Math.max(bottom, space.md),
            gap: space.sm, width: '100%', maxWidth: 720, alignSelf: 'center',
          }}
        >
          {footer}
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}

export function Header({ title, subtitle, back, right }: { title: string; subtitle?: string; back?: boolean; right?: ReactNode }) {
  const { colors, radius, space } = useTheme();
  const router = useRouter();
  return (
    <View style={{ gap: space.sm, paddingTop: space.sm }}>
      {back ? (
        <PressableScale
          accessibilityLabel="Voltar"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          style={{
            width: 48, height: 48, borderRadius: radius.pill, backgroundColor: colors.surface,
            borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center',
          }}
        >
          <Feather name="arrow-left" size={22} color={colors.text} />
        </PressableScale>
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <View style={{ flex: 1 }}>
          <AppText variant="title">{title}</AppText>
          {subtitle ? <AppText muted>{subtitle}</AppText> : null}
        </View>
        {right}
      </View>
    </View>
  );
}

export function ListRow({ title, subtitle, icon, right, onPress }: {
  title: string; subtitle?: string; icon?: FeatherName; right?: ReactNode; onPress?: () => void;
}) {
  const { colors, radius, space } = useTheme();
  const body = (
    <>
      {icon ? (
        <View
          style={{
            width: 44, height: 44, borderRadius: radius.md, backgroundColor: colors.surfaceAlt,
            alignItems: 'center', justifyContent: 'center',
          }}
        >
          <Feather name={icon} size={20} color={colors.primary} />
        </View>
      ) : null}
      <View style={{ flex: 1 }}>
        <AppText style={{ fontWeight: '600' }}>{title}</AppText>
        {subtitle ? <AppText variant="caption" muted>{subtitle}</AppText> : null}
      </View>
      {right ?? (onPress ? <Feather name="chevron-right" size={20} color={colors.textMuted} /> : null)}
    </>
  );
  const style: ViewStyle = {
    flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md - 4, minHeight: 60,
    borderBottomWidth: 1, borderBottomColor: colors.border,
  };
  return onPress ? (
    <PressableScale onPress={onPress} style={style} accessibilityLabel={subtitle ? `${title}. ${subtitle}` : title}>
      {body}
    </PressableScale>
  ) : (
    <View style={style}>{body}</View>
  );
}

export function Chip({ label, selected, onPress }: { label: string; selected?: boolean; onPress?: () => void }) {
  const { colors, radius, space } = useTheme();
  const fg = selected ? colors.onAccent : colors.text;
  return (
    <PressableScale
      onPress={onPress}
      disabled={!onPress}
      accessibilityLabel={label}
      accessibilityState={{ selected: !!selected }}
      style={{
        minHeight: 44, maxWidth: '100%', paddingHorizontal: space.md, paddingVertical: space.sm,
        borderRadius: radius.pill, flexDirection: 'row', alignItems: 'center', gap: 6,
        backgroundColor: selected ? colors.primary : colors.surface,
        borderWidth: 1, borderColor: selected ? colors.primary : colors.border,
      }}
    >
      {selected ? <Feather name="check" size={14} color={fg} /> : null}
      <AppText variant="caption" color={fg} style={{ fontWeight: '700', flexShrink: 1 }}>{label}</AppText>
    </PressableScale>
  );
}

export function FadeIn({ children, delay = 0, style }: { children?: ReactNode; delay?: number; style?: StyleProp<ViewStyle> }) {
  const reduced = useReducedMotion();
  if (reduced) return <View style={style}>{children}</View>;
  return (
    <Animated.View
      entering={FadeInDown.delay(delay).duration(420).reduceMotion(ReduceMotion.System)}
      style={style}
    >
      {children}
    </Animated.View>
  );
}

export function EmptyState({ icon, title, message, actionLabel, onAction }: {
  icon: FeatherName; title: string; message: string; actionLabel?: string; onAction?: () => void;
}) {
  const { colors, radius, space } = useTheme();
  const halo = (size: number): ViewStyle => ({
    width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center',
  });
  return (
    <FadeIn style={{ alignItems: 'center', gap: space.md, paddingVertical: space.xl, paddingHorizontal: space.md }}>
      <View style={[halo(128), { backgroundColor: colors.surfaceAlt }]}>
        <View style={[halo(84), { backgroundColor: colors.surface, borderRadius: radius.lg, transform: [{ rotate: '-8deg' }] }]}>
          <Feather name={icon} size={36} color={colors.primary} />
        </View>
      </View>
      <AppText variant="heading" style={{ textAlign: 'center' }}>{title}</AppText>
      <AppText muted style={{ textAlign: 'center', maxWidth: 340 }}>{message}</AppText>
      {actionLabel && onAction ? <Button title={actionLabel} onPress={onAction} /> : null}
    </FadeIn>
  );
}

export function Field({ label, style, onFocus, onBlur, ...props }: TextInputProps & { label: string }) {
  const { colors, radius, space, type } = useTheme();
  const focus = useSharedValue(0);
  const reduced = useReducedMotion();
  const line = useAnimatedStyle(() => ({ opacity: focus.value }));
  const animateTo = (v: number) => {
    focus.value = withTiming(v, { duration: reduced ? 0 : 180 });
  };
  return (
    <View style={{ gap: 6 }}>
      <AppText variant="caption" muted>{label}</AppText>
      <View style={{ borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }}>
        <TextInput
          accessibilityLabel={label}
          placeholderTextColor={colors.textMuted}
          selectionColor={colors.accent}
          {...props}
          onFocus={(e) => { animateTo(1); onFocus?.(e); }}
          onBlur={(e) => { animateTo(0); onBlur?.(e); }}
          style={[
            type.body,
            { color: colors.text, minHeight: 52, paddingHorizontal: space.md, paddingVertical: space.sm },
            props.multiline ? { minHeight: 140, textAlignVertical: 'top' } : null,
            style,
          ]}
        />
        <Animated.View
          pointerEvents="none"
          style={[
            { position: 'absolute', top: -1, left: -1, right: -1, bottom: -1, borderRadius: radius.md, borderWidth: 2, borderColor: colors.accent },
            line,
          ]}
        />
      </View>
    </View>
  );
}
