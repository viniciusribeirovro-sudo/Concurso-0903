import { useState } from 'react';
import { Linking, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { AppText, Button, Chip, EmptyState, FadeIn, Header, PressableScale, ProgressBar, ProgressRing, Screen } from '../../src/components';
import { useApp } from '../../src/data/store';
import { answerOutcome } from '../../src/domain/scoring';
import { formatDuration } from '../../src/domain/timer';
import type { Choice, Question } from '../../src/domain/types';
import { useTheme } from '../../src/theme';

type Outcome = 'acerto' | 'erro' | 'branco' | 'anulada';

export default function ResultadoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { history, content, resultOf, favorites, toggleFavorite, reviewList, toggleReview } = useApp();
  const { colors, space } = useTheme();
  const [filter, setFilter] = useState<Outcome | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const session = history.find((s) => s.id === id);

  if (!session) {
    return (
      <Screen>
        <Header title="Resultado" back />
        <EmptyState icon="bar-chart-2" title="Resultado não encontrado" message="Finalize uma sessão para ver o resultado." actionLabel="Ir para o início" onAction={() => router.replace('/')} />
      </Screen>
    );
  }

  const r = resultOf(session);
  const items = session.questionIds.map((qid, i) => {
    const q = content.questions.find((x) => x.id === qid);
    const a = session.answers[qid];
    const outcome: Outcome = ({ correct: 'acerto', wrong: 'erro', blank: 'branco', annulled: 'anulada' } as const)[answerOutcome(q, a)];
    return { n: i + 1, qid, q, choice: a?.choice ?? null, outcome };
  });
  const subjects = Array.from(new Set(items.map((i) => i.q?.subjectId).filter((s): s is string => !!s))).map((sid) => {
    const mine = items.filter((i) => i.q?.subjectId === sid && i.outcome !== 'anulada');
    const hits = mine.filter((i) => i.outcome === 'acerto').length;
    return { sid, name: content.subjects.find((s) => s.id === sid)?.name ?? sid, hits, total: mine.length };
  });

  const color: Record<Outcome, string> = { acerto: colors.success, erro: colors.danger, branco: colors.warning, anulada: colors.textMuted };
  const icon = { acerto: 'check', erro: 'x', branco: 'minus', anulada: 'slash' } as const;
  const num = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
  const time = formatDuration(r.seconds);

  return (
    <Screen>
      <Header title="Resultado" subtitle={`Tempo: ${time}`} back />
      <FadeIn>
        <View style={{ alignItems: 'center', gap: space.md, paddingVertical: space.lg }}>
          <ProgressRing value={r.percent / 100} size={180} stroke={14}>
            <AppText variant="display">{Math.round(r.percent)}%</AppText>
          </ProgressRing>
          <AppText variant="heading">Nota líquida: {num(r.netScore)}</AppText>
          <AppText muted>{r.total} questões em {time}</AppText>
        </View>
      </FadeIn>
      <View style={{ flexDirection: 'row', justifyContent: 'space-around', marginBottom: space.xl }}>
        {([['Acertos', r.correct, colors.success], ['Erros', r.wrong, colors.danger], ['Brancos', r.blank, colors.warning], ['Anuladas', r.annulled, colors.textMuted]] as const).map(([label, value, c]) => (
          <View key={label} style={{ alignItems: 'center' }}>
            <AppText variant="title" color={c}>{value}</AppText>
            <AppText variant="caption" muted>{label}</AppText>
          </View>
        ))}
      </View>

      <AppText variant="heading">Por matéria</AppText>
      <View style={{ gap: space.md, marginVertical: space.md }}>
        {subjects.map((s) => (
          <View key={s.sid} style={{ gap: space.xs }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.sm }}>
              <AppText style={{ flex: 1 }}>{s.name}</AppText>
              <AppText muted>{s.hits}/{s.total}</AppText>
            </View>
            <ProgressBar value={s.total ? s.hits / s.total : 0} />
          </View>
        ))}
      </View>

      <AppText variant="heading">Revisão das questões</AppText>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginVertical: space.sm }}>
        <Chip label="Todas" selected={filter === null} onPress={() => setFilter(null)} />
        {(['erro', 'branco', 'acerto', 'anulada'] as const).map((o) => (
          <Chip key={o} label={{ erro: 'Erros', branco: 'Brancos', acerto: 'Acertos', anulada: 'Anuladas' }[o]} selected={filter === o} onPress={() => setFilter(o)} />
        ))}
      </View>
      {items.filter((i) => filter === null || i.outcome === filter).map((i) => (
        <View key={i.qid} style={{ borderBottomWidth: 1, borderBottomColor: colors.border, paddingVertical: space.md, gap: space.sm }}>
          <PressableScale accessibilityLabel={`Questão ${i.n}, ${i.outcome}`} onPress={() => setOpenId(openId === i.qid ? null : i.qid)}
            style={{ flexDirection: 'row', gap: space.md, alignItems: 'flex-start' }}>
            <Feather name={icon[i.outcome]} size={20} color={color[i.outcome]} />
            <AppText style={{ flex: 1 }}>{i.n}. {openId === i.qid ? '' : `${(i.q?.statement ?? 'Questão indisponível').slice(0, 90)}…`}</AppText>
            <Feather name={openId === i.qid ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textMuted} />
          </PressableScale>
          {openId === i.qid && i.q ? (
            <Detail q={i.q} choice={i.choice} contestName={content.contests.find((c) => c.id === i.q?.contestId)?.name}
              fav={favorites.includes(i.qid)} marked={reviewList.includes(i.qid)}
              onFav={() => toggleFavorite(i.qid)} onMark={() => toggleReview(i.qid)} />
          ) : null}
        </View>
      ))}
      <View style={{ gap: space.sm, marginTop: space.lg }}>
        <Button title="Ver meu desempenho" icon="trending-up" onPress={() => router.push('/desempenho')} />
        <Button title="Voltar ao início" variant="ghost" onPress={() => router.replace('/')} />
      </View>
    </Screen>
  );
}

function Detail({ q, choice, contestName, fav, marked, onFav, onMark }: {
  q: Question; choice: Choice; contestName?: string; fav: boolean; marked: boolean; onFav(): void; onMark(): void;
}) {
  const { colors, space } = useTheme();
  const label = (k: Choice) => (k === null ? 'em branco' : q.format === 'certo_errado' ? (k === 'C' ? 'CERTO' : 'ERRADO') : k);
  const status = { valida: 'Válida', anulada: 'Anulada', retificada: 'Gabarito retificado', pendente: 'Gabarito pendente' }[q.status];
  return (
    <View style={{ gap: space.sm }}>
      {q.supportText ? <AppText muted>{q.supportText}</AppText> : null}
      <AppText style={{ lineHeight: 25 }}>{q.statement}</AppText>
      {q.options.map((o) => (
        <AppText key={o.key} color={o.key === q.answer ? colors.success : o.key === choice ? colors.danger : undefined}>{o.key}) {o.text}</AppText>
      ))}
      <AppText variant="heading">Sua resposta: {label(choice)}{q.answer !== null ? ` · Gabarito: ${label(q.answer)}` : ''}</AppText>
      {q.explanation ? <AppText style={{ lineHeight: 25 }}>{q.explanation}</AppText> : null}
      <AppText variant="caption" muted>{[q.board, q.year, contestName, `Situação: ${status}`].filter(Boolean).join(' · ')}</AppText>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        <Chip label={fav ? 'Favorita' : 'Favoritar'} selected={fav} onPress={onFav} />
        <Chip label={marked ? 'Na lista de revisão' : 'Marcar para revisar'} selected={marked} onPress={onMark} />
        {q.sourceUrl ? <Chip label="Fonte" onPress={() => { Linking.openURL(q.sourceUrl).catch(() => {}); }} /> : null}
      </View>
    </View>
  );
}
