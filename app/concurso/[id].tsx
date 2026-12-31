import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { AppText, Button, Chip, EmptyState, FadeIn, Header, ListRow, ProgressBar, Screen, useStartStudy } from '../../src/components';
import { useApp } from '../../src/data/store';
import { isScorable } from '../../src/domain/scoring';
import type { SessionConfig } from '../../src/domain/types';
import { useTheme } from '../../src/theme';

export default function ConcursoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { content, profile, updateProfile } = useApp();
  const startStudy = useStartStudy();
  const { space } = useTheme();
  const contest = content.contests.find((c) => c.id === id);

  if (!contest) {
    return (
      <Screen>
        <Header title="Concurso" back />
        <EmptyState icon="search" title="Concurso não encontrado" message="Ele pode ter sido removido na última atualização." />
      </Screen>
    );
  }

  const pool = content.questions.filter((q) => q.contestId === contest.id && isScorable(q));
  const nameOf = (sid: string) => content.subjects.find((s) => s.id === sid)?.name ?? sid;

  const start = (extra: Partial<SessionConfig>) =>
    startStudy({ mode: 'rapida', contestId: contest.id, count: 10, durationSeconds: null, feedback: 'imediato', scoring: contest.scoring, ...extra });

  const { correct, wrong, blank } = contest.scoring;
  const fmt = (n: number) => (n > 0 ? `+${n}` : `${n}`).replace('.', ',');

  return (
    <Screen>
      <Header title={contest.name} subtitle={`${contest.agency} · ${contest.board} · ${contest.year}`} back />
      <FadeIn>
        <View style={{ gap: space.xs, marginBottom: space.lg }}>
          <AppText variant="title">{contest.role}</AppText>
          <AppText muted>Nível {contest.education === 'medio' ? 'médio' : 'superior'} · {contest.totalQuestions} questões · {contest.durationMinutes} min</AppText>
          <AppText muted>Certa {fmt(correct)} · Errada {fmt(wrong)} · Branco {fmt(blank)}</AppText>
          <AppText variant="caption" muted>{pool.length} questões disponíveis no app</AppText>
        </View>
      </FadeIn>

      <View style={{ gap: space.sm, marginBottom: space.xl }}>
        <Button title="Treino rápido (10 questões)" icon="zap" onPress={() => start({})} />
        <Button title="Simulado no formato do edital" icon="clock" variant="secondary"
          onPress={() => start({ mode: 'completa', count: contest.totalQuestions, durationSeconds: contest.durationMinutes * 60, feedback: 'final' })} />
        <Button
          title={profile.contestId === contest.id ? 'Este é o seu concurso' : 'Definir como meu concurso'}
          icon={profile.contestId === contest.id ? 'check' : 'target'} variant="ghost" disabled={profile.contestId === contest.id}
          onPress={() => { updateProfile({ contestId: contest.id, desiredRole: contest.role }).catch(() => {}); }} />
        {pool.length < contest.totalQuestions ? (
          <AppText variant="caption" muted>O banco ainda não cobre a prova inteira: o simulado terá menos questões que o edital.</AppText>
        ) : null}
      </View>

      {(['basicos', 'especificos'] as const).map((block) => {
        const rows = contest.distribution.filter((d) => d.block === block);
        if (!rows.length) return null;
        return (
          <View key={block} style={{ marginBottom: space.lg }}>
            <AppText variant="heading">{block === 'basicos' ? 'Conhecimentos básicos' : 'Conhecimentos específicos'}</AppText>
            {rows.map((d) => (
              <View key={d.subjectId}>
                <ListRow title={nameOf(d.subjectId)} subtitle={`${d.count} no edital · toque para treinar`}
                  onPress={() => start({ mode: 'materia', subjectIds: [d.subjectId] })} />
                <ProgressBar value={d.count / Math.max(1, contest.totalQuestions)} />
              </View>
            ))}
          </View>
        );
      })}
      <Chip label="Montar simulado personalizado" onPress={() => router.push('/simulado-novo')} />
    </Screen>
  );
}
