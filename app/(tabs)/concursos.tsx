import { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { AppText, Chip, EmptyState, FadeIn, Field, Header, PressableScale, Screen } from '../../src/components';
import { useApp } from '../../src/data/store';
import { useTheme } from '../../src/theme';

const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const LEVELS = [
  { id: 'todos', label: 'Todos' },
  { id: 'medio', label: 'Nível médio' },
  { id: 'superior', label: 'Nível superior' },
] as const;

export default function Concursos() {
  const { colors, space, radius } = useTheme();
  const { content, profile } = useApp();
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [level, setLevel] = useState<(typeof LEVELS)[number]['id']>('todos');

  const list = content.contests.filter(
    (c) =>
      (level === 'todos' || c.education === level) &&
      fold(`${c.name} ${c.agency} ${c.role} ${c.board}`).includes(fold(query.trim())),
  );

  return (
    <Screen>
      <Header title="Concursos" subtitle="Escolha onde você quer chegar." />
      <Field label="Buscar" placeholder="Órgão, cargo ou banca" value={query} onChangeText={setQuery} autoCorrect={false} returnKeyType="search" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        {LEVELS.map((l) => (
          <Chip key={l.id} label={l.label} selected={level === l.id} onPress={() => setLevel(l.id)} />
        ))}
      </View>

      {!list.length ? (
        <EmptyState
          icon="search"
          title={content.contests.length ? 'Nada encontrado' : 'Nenhum concurso ainda'}
          message={content.contests.length ? 'Tente outro termo ou nível.' : 'Importe um conteúdo autorizado para ver concursos aqui.'}
          actionLabel={content.contests.length ? undefined : 'Importar conteúdo'}
          onAction={content.contests.length ? undefined : () => router.push('/importar')}
        />
      ) : null}

      <View>
        {list.map((c, i) => {
          const count = content.questions.filter((q) => q.contestId === c.id).length;
          const mine = c.id === profile.contestId;
          return (
            <FadeIn key={c.id} delay={Math.min(i, 8) * 45}>
              <PressableScale
                accessibilityLabel={`${c.name}, ${c.role}, ${count} questões${mine ? ', seu concurso' : ''}`}
                onPress={() => router.push(`/concurso/${c.id}`)}
                style={{ flexDirection: 'row', gap: space.md, paddingVertical: space.md, borderBottomWidth: 1, borderBottomColor: colors.border }}
              >
                <View
                  style={{
                    width: 56, height: 64, borderRadius: radius.md, borderTopRightRadius: 28, alignItems: 'center', justifyContent: 'center',
                    backgroundColor: mine ? colors.primary : colors.surfaceAlt, padding: 4,
                  }}
                >
                  <AppText
                    variant="caption" numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.1}
                    color={mine ? colors.onAccent : colors.primary} style={{ fontWeight: '900' }}
                  >
                    {c.agency}
                  </AppText>
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <AppText variant="heading">{c.name}</AppText>
                  <AppText variant="caption" muted>{c.role}</AppText>
                  <AppText variant="caption" color={colors.primary}>
                    {c.board} · {c.year} · {count ? `${count} questões` : 'sem questões ainda'}
                  </AppText>
                </View>
                <Feather name="chevron-right" size={20} color={colors.textMuted} style={{ alignSelf: 'center' }} />
              </PressableScale>
            </FadeIn>
          );
        })}
      </View>
    </Screen>
  );
}
