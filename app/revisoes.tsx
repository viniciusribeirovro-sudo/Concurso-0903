import { useState } from 'react';
import { View } from 'react-native';
import { AppText, Button, Chip, EmptyState, FadeIn, Header, PressableScale, Screen, useStartStudy } from '../src/components';
import { isScorable } from '../src/domain/scoring';
import { useApp } from '../src/data/store';
import { useTheme } from '../src/theme';

type Tab = 'favoritas' | 'erradas' | 'revisar';

export default function RevisoesScreen() {
  const { content, favorites, wrongIds, reviewList, toggleFavorite, toggleReview } = useApp();
  const startStudy = useStartStudy();
  const { colors, space } = useTheme();
  const [tab, setTab] = useState<Tab>('erradas');
  const [openId, setOpenId] = useState<string | null>(null);

  const ids = tab === 'favoritas' ? favorites : tab === 'erradas' ? wrongIds : reviewList;
  const questions = ids.map((id) => content.questions.find((q) => q.id === id)).filter((q): q is NonNullable<typeof q> => !!q);

  // anuladas e pendentes ficam para consulta, mas não entram no treino
  const studyable = questions.filter(isScorable);
  const study = () => {
    const contest = content.contests.find((c) => c.id === studyable[0]?.contestId);
    if (!contest) return;
    const mixed = studyable.some((q) => q.contestId !== contest.id);
    startStudy({
      mode: 'revisao', contestId: mixed ? '' : contest.id, questionIds: studyable.map((q) => q.id), count: studyable.length,
      durationSeconds: null, feedback: 'imediato', scoring: contest.scoring,
    });
  };

  return (
    <Screen footer={studyable.length ? <Button title={`Estudar esta lista (${studyable.length})`} icon="play" onPress={study} /> : undefined}>
      <Header title="Minhas revisões" back />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginBottom: space.md }}>
        <Chip label={`Erradas (${wrongIds.length})`} selected={tab === 'erradas'} onPress={() => setTab('erradas')} />
        <Chip label={`Favoritas (${favorites.length})`} selected={tab === 'favoritas'} onPress={() => setTab('favoritas')} />
        <Chip label={`Para revisar (${reviewList.length})`} selected={tab === 'revisar'} onPress={() => setTab('revisar')} />
      </View>
      {!questions.length ? (
        <EmptyState icon={tab === 'favoritas' ? 'star' : tab === 'erradas' ? 'check-circle' : 'bookmark'} title="Nada por aqui"
          message={tab === 'erradas' ? 'As questões que você errar aparecem nesta lista.' : 'Marque questões durante o estudo para encontrá-las aqui.'} />
      ) : null}
      {questions.map((q, i) => {
        const open = openId === q.id;
        const answer = q.answer === null ? null : q.format === 'certo_errado' ? (q.answer === 'C' ? 'CERTO' : 'ERRADO') : q.answer;
        return (
          <FadeIn key={q.id} delay={Math.min(i, 8) * 40}>
            <View style={{ paddingVertical: space.md, borderBottomWidth: 1, borderBottomColor: colors.border, gap: space.sm }}>
              <AppText variant="caption" muted>
                {content.subjects.find((s) => s.id === q.subjectId)?.name} · {q.board} {q.year}
              </AppText>
              <AppText style={{ lineHeight: 25 }}>{open || q.statement.length <= 140 ? q.statement : `${q.statement.slice(0, 140)}…`}</AppText>
              <PressableScale accessibilityLabel={open ? 'Ocultar comentário' : 'Consultar comentário'} onPress={() => setOpenId(open ? null : q.id)} style={{ paddingVertical: space.sm }}>
                <AppText color={colors.primary}>{open ? 'Ocultar comentário' : 'Consultar gabarito e comentário'}</AppText>
              </PressableScale>
              {open ? (
                <View style={{ gap: space.sm }}>
                  {q.supportText ? <AppText muted>{q.supportText}</AppText> : null}
                  {q.options.map((o) => <AppText key={o.key}>{o.key}) {o.text}</AppText>)}
                  <AppText variant="heading">{answer ? `Gabarito: ${answer}` : q.status === 'anulada' ? 'Questão anulada' : 'Gabarito pendente'}</AppText>
                  {q.status === 'retificada' ? <AppText color={colors.warning}>Gabarito retificado pela banca</AppText> : null}
                  <AppText>{q.explanation || 'Sem comentário para esta questão.'}</AppText>
                </View>
              ) : null}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
                <Chip label="Favorita" selected={favorites.includes(q.id)} onPress={() => toggleFavorite(q.id)} />
                <Chip label="Revisar" selected={reviewList.includes(q.id)} onPress={() => toggleReview(q.id)} />
              </View>
            </View>
          </FadeIn>
        );
      })}
    </Screen>
  );
}
