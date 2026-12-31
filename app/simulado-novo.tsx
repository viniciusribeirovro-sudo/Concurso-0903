import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { AppText, Button, Chip, EmptyState, Header, Screen, useStartStudy } from '../src/components';
import { isScorable } from '../src/domain/scoring';
import { useApp } from '../src/data/store';
import { useTheme } from '../src/theme';

export default function SimuladoNovoScreen() {
  const { content, profile } = useApp();
  const startStudy = useStartStudy();
  const { space } = useTheme();
  const [contestId, setContestId] = useState<string | null>(null);
  const [subjects, setSubjects] = useState<string[]>([]);
  const [count, setCount] = useState(20);
  const [minutes, setMinutes] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<'imediato' | 'final'>('final');
  const [penalty, setPenalty] = useState(true);

  const contest = content.contests.find((c) => c.id === (contestId ?? profile.contestId)) ?? content.contests[0];
  if (!contest) {
    return (
      <Screen>
        <Header title="Simulado personalizado" back />
        <EmptyState icon="inbox" title="Sem concursos" message="Importe questões ou atualize o conteúdo." actionLabel="Importar" onAction={() => router.push('/importar')} />
      </Screen>
    );
  }

  const pool = content.questions.filter((q) => q.contestId === contest.id && isScorable(q));
  const available = pool.filter((q) => !subjects.length || subjects.includes(q.subjectId)).length;
  const effective = Math.min(count, available);

  const start = () =>
    startStudy({
      mode: 'personalizado', contestId: contest.id, subjectIds: subjects.length ? subjects : undefined, count: effective,
      durationSeconds: minutes === null ? null : minutes * 60, feedback,
      scoring: penalty ? contest.scoring : { correct: 1, wrong: 0, blank: 0 },
    });

  const Group = (title: string, children: ReactNode) => (
    <View style={{ marginBottom: space.lg, gap: space.sm }}>
      <AppText variant="heading">{title}</AppText>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>{children}</View>
    </View>
  );

  return (
    <Screen footer={<Button title={`Começar (${effective} questões)`} icon="play" disabled={!effective} onPress={start} />}>
      <Header title="Simulado personalizado" subtitle="Monte do seu jeito" back />
      {Group('Concurso', content.contests.map((c) => (
        <Chip key={c.id} label={c.name} selected={c.id === contest.id} onPress={() => { setContestId(c.id); setSubjects([]); }} />
      )))}
      {Group('Matérias', <>
        <Chip label="Todas" selected={!subjects.length} onPress={() => setSubjects([])} />
        {content.subjects.filter((s) => pool.some((q) => q.subjectId === s.id)).map((s) => (
          <Chip key={s.id} label={s.name} selected={subjects.includes(s.id)}
            onPress={() => setSubjects((v) => (v.includes(s.id) ? v.filter((x) => x !== s.id) : [...v, s.id]))} />
        ))}
      </>)}
      {Group('Quantidade', [10, 20, 50, 120].map((n) => <Chip key={n} label={`${n}`} selected={count === n} onPress={() => setCount(n)} />))}
      <AppText variant="caption" muted>{available} questões disponíveis nesta seleção.</AppText>
      {Group('Tempo', [null, 15, 30, 60, 120, contest.durationMinutes].filter((v, i, a) => a.indexOf(v) === i).map((m) => (
        <Chip key={String(m)} label={m === null ? 'Sem limite' : `${m} min`} selected={minutes === m} onPress={() => setMinutes(m)} />
      )))}
      {Group('Correção', <>
        <Chip label="Só no final" selected={feedback === 'final'} onPress={() => setFeedback('final')} />
        <Chip label="A cada questão" selected={feedback === 'imediato'} onPress={() => setFeedback('imediato')} />
      </>)}
      {Group('Pontuação', <>
        <Chip label="Regra do edital" selected={penalty} onPress={() => setPenalty(true)} />
        <Chip label="Sem penalidade" selected={!penalty} onPress={() => setPenalty(false)} />
      </>)}
    </Screen>
  );
}
