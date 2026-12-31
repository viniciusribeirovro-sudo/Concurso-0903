import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import {
  AppText, Chip, EmptyState, Header, ListRow, PressableScale, ProgressBar, Screen,
  useMainContest, useStartStudy,
} from '../../src/components';
import { useApp } from '../../src/data/store';
import { useTheme } from '../../src/theme';

export default function Questoes() {
  const { colors, space, radius } = useTheme();
  const { content, stats } = useApp();
  const router = useRouter();
  const startStudy = useStartStudy();
  const main = useMainContest();
  const [picked, setPicked] = useState<string | null>(null);
  const contest = content.contests.find((c) => c.id === picked) ?? main;

  if (!content.questions.length || !contest) {
    return (
      <Screen>
        <Header title="Questões" />
        <EmptyState
          icon="book-open"
          title="Seu banco está esperando"
          message="Ainda não há questões cadastradas. Importe um conteúdo autorizado para começar a praticar."
          actionLabel="Importar questões"
          onAction={() => router.push('/importar')}
        />
      </Screen>
    );
  }

  const questions = content.questions.filter((q) => q.contestId === contest.id);
  const base = { contestId: contest.id, scoring: contest.scoring };
  const quick = () => startStudy({ ...base, mode: 'rapida', count: 10, durationSeconds: null, feedback: 'imediato' });
  const full = () =>
    startStudy({
      ...base, mode: 'completa', count: contest.totalQuestions,
      durationSeconds: contest.durationMinutes * 60, feedback: 'final',
    });
  const bySubject = (id: string) =>
    startStudy({ ...base, mode: 'materia', subjectIds: [id], count: 20, durationSeconds: null, feedback: 'imediato' });

  const rows = contest.subjectIds.map((id) => ({
    id,
    name: content.subjects.find((s) => s.id === id)?.name ?? id,
    count: questions.filter((q) => q.subjectId === id).length,
    stat: stats.bySubject.find((s) => s.subjectId === id),
  }));

  return (
    <Screen>
      <Header title="Questões" subtitle={contest.name} />
      {content.contests.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -space.md, flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: space.md, gap: space.sm }}>
          {content.contests.map((c) => (
            <Chip key={c.id} label={c.name} selected={c.id === contest.id} onPress={() => setPicked(c.id)} />
          ))}
        </ScrollView>
      ) : null}

      <PressableScale onPress={quick} accessibilityLabel="Prova Rápida: 10 questões com correção imediata">
        <LinearGradient
          colors={colors.heroGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
          style={{ borderRadius: radius.lg, borderTopRightRadius: 56, padding: space.lg, gap: space.sm }}
        >
          <Feather name="zap" size={26} color="#5CE5A8" />
          <AppText variant="title" color="#FFFFFF">Prova Rápida</AppText>
          <AppText color="#D3DEFF">10 questões com correção na hora.</AppText>
        </LinearGradient>
      </PressableScale>

      <ListRow
        icon="file-text" title="Prova Completa"
        subtitle={`${contest.totalQuestions} questões · ${contest.durationMinutes} min · correção no final`}
        onPress={full}
      />

      <AppText variant="heading" style={{ marginTop: space.md }}>Por matéria</AppText>
      <View>
        {rows.map((r) => (
          <PressableScale
            key={r.id}
            disabled={!r.count}
            onPress={() => bySubject(r.id)}
            accessibilityLabel={`${r.name}, ${r.count} questões`}
            style={{ paddingVertical: space.md, gap: space.sm, borderBottomWidth: 1, borderBottomColor: colors.border, opacity: r.count ? 1 : 0.55 }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
              <View style={{ flex: 1 }}>
                <AppText style={{ fontWeight: '700' }}>{r.name}</AppText>
                <AppText variant="caption" muted>
                  {r.count ? `${r.count} questões` : 'Sem questões ainda'}
                  {r.stat?.answered ? ` · ${Math.round(r.stat.percent)}% de acertos` : ''}
                </AppText>
              </View>
              {r.count ? <Feather name="play-circle" size={26} color={colors.primary} /> : null}
            </View>
            {r.stat?.answered ? <ProgressBar value={r.stat.percent / 100} /> : null}
          </PressableScale>
        ))}
      </View>
    </Screen>
  );
}
