import { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  AppText, Button, Chip, EmptyState, FadeIn, Header, ListRow, Screen, useMainContest, useStartStudy,
} from '../../src/components';
import { useApp } from '../../src/data/store';
import type { StudyMode } from '../../src/domain/types';
import { useTheme } from '../../src/theme';

const MODE: Record<StudyMode, string> = {
  rapida: 'Prova Rápida', completa: 'Prova Completa', materia: 'Por matéria',
  personalizado: 'Personalizado', revisao: 'Revisão',
};

export default function Simulados() {
  const { colors, space } = useTheme();
  const { content, history, resultOf } = useApp();
  const router = useRouter();
  const startStudy = useStartStudy();
  const main = useMainContest();
  const [timed, setTimed] = useState(true);
  const [all, setAll] = useState(false);

  const has = content.questions.length > 0;
  const contests = content.contests.filter((c) => content.questions.some((q) => q.contestId === c.id));
  const subjects = main
    ? content.subjects
        .map((s) => ({ ...s, count: content.questions.filter((q) => q.contestId === main.id && q.subjectId === s.id).length }))
        .filter((s) => s.count > 0)
    : [];
  const shown = all ? history : history.slice(0, 6);

  return (
    <Screen>
      <Header title="Simulados" subtitle="Treine no ritmo da prova." />

      {!has ? (
        <EmptyState
          icon="clock"
          title="Nenhum simulado disponível"
          message="Os simulados são montados com as questões cadastradas. Importe um conteúdo autorizado para liberar."
          actionLabel="Importar questões"
          onAction={() => router.push('/importar')}
        />
      ) : (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            <Chip label="Com tempo" selected={timed} onPress={() => setTimed(true)} />
            <Chip label="Sem tempo" selected={!timed} onPress={() => setTimed(false)} />
          </View>

          <AppText variant="heading">Por concurso</AppText>
          <View>
            {contests.map((c, i) => (
              <FadeIn key={c.id} delay={Math.min(i, 6) * 50}>
                <ListRow
                  icon="award" title={c.name}
                  subtitle={`${c.totalQuestions} questões${timed ? ` · ${c.durationMinutes} min` : ' · sem limite'}`}
                  onPress={() =>
                    startStudy({
                      mode: 'completa', contestId: c.id, count: c.totalQuestions,
                      durationSeconds: timed ? c.durationMinutes * 60 : null, feedback: 'final', scoring: c.scoring,
                    })
                  }
                />
              </FadeIn>
            ))}
          </View>

          {main && subjects.length ? (
            <>
              <AppText variant="heading" style={{ marginTop: space.md }}>Por matéria</AppText>
              <AppText variant="caption" muted>{main.name}</AppText>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
                {subjects.map((s) => {
                  const count = Math.min(20, s.count);
                  return (
                    <Chip
                      key={s.id}
                      label={`${s.name} · ${count}`}
                      onPress={() =>
                        startStudy({
                          mode: 'materia', contestId: main.id, subjectIds: [s.id], count,
                          durationSeconds: timed ? count * 180 : null, feedback: 'final', scoring: main.scoring,
                        })
                      }
                    />
                  );
                })}
              </View>
            </>
          ) : null}

          <Button title="Montar simulado personalizado" icon="sliders" onPress={() => router.push('/simulado-novo')} />
        </>
      )}

      <AppText variant="heading" style={{ marginTop: space.md }}>Histórico</AppText>
      {history.length ? (
        <View>
          {shown.map((s) => {
            const r = resultOf(s);
            const name = content.contests.find((c) => c.id === s.config.contestId)?.name;
            const date = new Date(s.finishedAt ?? s.startedAt).toLocaleDateString('pt-BR');
            return (
              <ListRow
                key={s.id}
                title={name ?? MODE[s.config.mode]}
                subtitle={`${MODE[s.config.mode]} · ${date} · ${r.correct} de ${r.total}`}
                right={
                  <AppText variant="heading" color={r.percent >= 70 ? colors.success : colors.text}>
                    {Math.round(r.percent)}%
                  </AppText>
                }
                onPress={() => router.push(`/resultado/${s.id}`)}
              />
            );
          })}
          {history.length > 6 ? (
            <Button variant="ghost" title={all ? 'Mostrar menos' : `Ver todos (${history.length})`} onPress={() => setAll(!all)} />
          ) : null}
        </View>
      ) : (
        <AppText muted>Os simulados que você finalizar aparecem aqui.</AppText>
      )}
    </Screen>
  );
}
