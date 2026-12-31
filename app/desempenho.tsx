import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { AppText, BarChart, Button, Chip, EmptyState, FadeIn, Header, ProgressBar, ProgressRing, Screen, useStartStudy } from '../src/components';
import { useApp } from '../src/data/store';
import { useTheme } from '../src/theme';

export default function DesempenhoScreen() {
  const { stats, content, profile } = useApp();
  const startStudy = useStartStudy();
  const { colors, space } = useTheme();
  const [period, setPeriod] = useState<'weekly' | 'monthly'>('weekly');
  const [metric, setMetric] = useState<'answered' | 'percent'>('answered');
  const [error, setError] = useState('');
  const nameOf = (sid: string) => content.subjects.find((s) => s.id === sid)?.name ?? sid;

  if (!stats.answered) {
    return (
      <Screen>
        <Header title="Desempenho" back />
        <EmptyState icon="activity" title="Ainda sem dados" message="Responda algumas questões e suas métricas aparecem aqui."
          actionLabel="Começar a estudar" onAction={() => router.replace('/questoes')} />
      </Screen>
    );
  }

  const weak = stats.recommendedSubjectIds[0];

  const train = (subjectId: string) => {
    const has = (cid: string) => content.questions.some((q) => q.contestId === cid && q.subjectId === subjectId);
    const contest = content.contests.find((c) => c.id === profile.contestId && has(c.id)) ?? content.contests.find((c) => has(c.id));
    if (!contest) return setError('Não há questões disponíveis para essa matéria.');
    setError('');
    startStudy({ mode: 'materia', contestId: contest.id, subjectIds: [subjectId], count: 10, durationSeconds: null, feedback: 'imediato', scoring: contest.scoring });
  };

  return (
    <Screen>
      <Header title="Desempenho" back />
      <FadeIn>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.lg, paddingVertical: space.md }}>
          <ProgressRing value={stats.percent / 100} size={130} stroke={12}>
            <AppText variant="title">{Math.round(stats.percent)}%</AppText>
          </ProgressRing>
          <View style={{ flex: 1, gap: space.xs }}>
            <AppText variant="heading">{stats.answered} respondidas</AppText>
            <AppText color={colors.success}>{stats.correct} acertos</AppText>
            <AppText color={colors.danger}>{stats.wrong} erros</AppText>
            <AppText muted>{Math.round(stats.avgSeconds)} s por questão</AppText>
          </View>
        </View>
        <AppText muted>Sequência de {stats.streak} {stats.streak === 1 ? 'dia' : 'dias'} · hoje {stats.todayCount} de {profile.dailyGoal}</AppText>
        <ProgressBar value={profile.dailyGoal ? Math.min(1, stats.todayCount / profile.dailyGoal) : 0} />
      </FadeIn>

      {weak ? (
        <View style={{ borderLeftWidth: 4, borderLeftColor: colors.accent, paddingLeft: space.md, marginVertical: space.lg, gap: space.sm }}>
          <AppText variant="caption" muted>RECOMENDAÇÃO</AppText>
          <AppText variant="title">Reforce {nameOf(weak)}</AppText>
          <Button title="Treinar essa matéria" icon="target" onPress={() => train(weak)} />
        </View>
      ) : null}
      {error ? <AppText color={colors.danger}>{error}</AppText> : null}

      <AppText variant="heading" style={{ marginTop: space.lg }}>Evolução</AppText>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginVertical: space.sm }}>
        <Chip label="7 dias" selected={period === 'weekly'} onPress={() => setPeriod('weekly')} />
        <Chip label="6 meses" selected={period === 'monthly'} onPress={() => setPeriod('monthly')} />
        <Chip label="Questões" selected={metric === 'answered'} onPress={() => setMetric('answered')} />
        <Chip label="% de acerto" selected={metric === 'percent'} onPress={() => setMetric('percent')} />
      </View>
      <BarChart data={stats[period].map((d) => ({ label: d.label, value: Math.round(d[metric]) }))} max={metric === 'percent' ? 100 : undefined} />

      <AppText variant="heading" style={{ marginTop: space.xl }}>Por matéria</AppText>
      {stats.bySubject.map((s) => (
        <View key={s.subjectId} style={{ marginTop: space.md, gap: space.xs }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.sm }}>
            <AppText style={{ flex: 1 }}>{nameOf(s.subjectId)}</AppText>
            <AppText muted>{Math.round(s.percent)}% · {s.correct}/{s.answered}</AppText>
          </View>
          <ProgressBar value={s.percent / 100} />
        </View>
      ))}

      {stats.weakTopics.length ? (
        <>
          <AppText variant="heading" style={{ marginTop: space.xl }}>Assuntos para revisar</AppText>
          {stats.weakTopics.map((t) => (
            <View key={`${t.subjectId}-${t.topic}`} style={{ flexDirection: 'row', gap: space.md, paddingVertical: space.sm, borderBottomWidth: 1, borderBottomColor: colors.border }}>
              <View style={{ flex: 1 }}>
                <AppText>{t.topic}</AppText>
                <AppText variant="caption" muted>{nameOf(t.subjectId)} · {t.answered} respondidas</AppText>
              </View>
              <AppText variant="heading" color={colors.danger}>{Math.round(t.percent)}%</AppText>
            </View>
          ))}
        </>
      ) : null}
    </Screen>
  );
}
