import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, Modal, ScrollView, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Feather } from '@expo/vector-icons';
import Animated, { FadeInRight, useReducedMotion } from 'react-native-reanimated';
import { AppText, Button, EmptyState, Header, PressableScale, ProgressBar, Screen } from '../src/components';
import { formatDuration } from '../src/domain/timer';
import { useApp } from '../src/data/store';
import type { Choice, Question } from '../src/domain/types';
import { useTheme } from '../src/theme';

export default function SessaoScreen() {
  const app = useApp();
  const { activeSession: session, content, answer, goTo, tick, finishSession, favorites, toggleFavorite, reviewList, toggleReview } = app;
  const { colors, space, radius } = useTheme();
  const reduceMotion = useReducedMotion();
  const [supportOpen, setSupportOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState('');
  const done = useRef(false);

  // Cronômetro: conta só com a tela focada e o app em primeiro plano, a partir de timestamps.
  const tickRef = useRef(tick);
  tickRef.current = tick;
  const since = useRef<number | null>(null);
  const flush = useCallback(() => {
    if (since.current === null || done.current) return;
    const secs = Math.floor((Date.now() - since.current) / 1000);
    if (secs > 0) {
      since.current += secs * 1000;
      tickRef.current(secs);
    }
  }, []);
  useFocusEffect(
    useCallback(() => {
      since.current = AppState.currentState === 'active' ? Date.now() : null;
      const timer = setInterval(flush, 1000);
      const sub = AppState.addEventListener('change', (state) => {
        if (state === 'active') {
          if (since.current === null) since.current = Date.now();
        } else {
          flush();
          since.current = null;
        }
      });
      return () => {
        flush();
        since.current = null;
        clearInterval(timer);
        sub.remove();
      };
    }, [flush]),
  );

  const finish = useCallback(() => {
    if (done.current) return;
    flush();
    done.current = true;
    setConfirming(false);
    try {
      const s = finishSession();
      router.replace({ pathname: '/resultado/[id]', params: { id: s.id } });
    } catch (e) {
      done.current = false;
      setError(e instanceof Error ? e.message : 'Não foi possível finalizar.');
    }
  }, [finishSession, flush]);

  const limit = session?.config.durationSeconds ?? null;
  const elapsed = session?.elapsedSeconds ?? 0;
  useEffect(() => {
    if (session && limit !== null && elapsed >= limit) finish();
  }, [session, limit, elapsed, finish]);

  const qid = session ? session.questionIds[session.currentIndex] : undefined;
  useEffect(() => setSupportOpen(false), [qid]);

  if (done.current) return <Screen>{null}</Screen>;

  const question = content.questions.find((q) => q.id === qid);
  if (!session || !question) {
    return (
      <Screen>
        <Header title="Questões" back />
        <EmptyState icon="book-open" title="Nenhuma sessão em andamento" message="Escolha um treino para começar."
          actionLabel="Ir para o início" onAction={() => router.replace('/')} />
      </Screen>
    );
  }

  const total = session.questionIds.length;
  const index = session.currentIndex;
  const given = session.answers[question.id];
  const immediate = session.config.feedback === 'imediato';
  const revealed = immediate && !!given;
  const answeredCount = Object.keys(session.answers).length;
  const markedCount = Object.values(session.answers).filter((a) => a.choice !== null).length;
  const contest = content.contests.find((c) => c.id === question.contestId);
  const subject = content.subjects.find((s) => s.id === question.subjectId)?.name ?? '';
  const remaining = limit === null ? null : Math.max(0, limit - elapsed);
  const fav = favorites.includes(question.id);
  const marked = reviewList.includes(question.id);

  const choose = (choice: Choice) => {
    if (revealed) return;
    flush();
    answer(choice);
    if (immediate && choice !== null && question.answer !== null) {
      Haptics.notificationAsync(
        choice === question.answer ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error,
      ).catch(() => {});
    }
  };
  const move = (i: number) => {
    flush();
    goTo(i);
  };

  const options: { key: Choice; label: string; text: string; icon?: 'check' | 'x' }[] =
    question.format === 'certo_errado'
      ? [
          { key: 'C', label: 'CERTO', text: '', icon: 'check' },
          { key: 'E', label: 'ERRADO', text: '', icon: 'x' },
        ]
      : question.options.map((o) => ({ key: o.key, label: o.key, text: o.text }));

  const tone = (key: Choice) => {
    const chosen = !!given && given.choice === key;
    const base = question.format === 'certo_errado' ? (key === 'C' ? colors.success : colors.danger) : colors.primary;
    if (revealed && question.answer !== null) {
      if (key === question.answer) return { border: colors.success, bg: colors.successSoft, fg: colors.success };
      if (chosen) return { border: colors.danger, bg: colors.dangerSoft, fg: colors.danger };
      return { border: colors.border, bg: colors.surface, fg: colors.textMuted };
    }
    if (chosen) {
      return { border: base, bg: key === 'C' && question.format === 'certo_errado' ? colors.successSoft : key === 'E' && question.format === 'certo_errado' ? colors.dangerSoft : colors.surfaceAlt, fg: base };
    }
    return { border: colors.border, bg: colors.surface, fg: question.format === 'certo_errado' ? base : colors.text };
  };

  const footer = (
    <View style={{ flexDirection: 'row', gap: space.sm }}>
      <View style={{ flex: 1 }}>
        <Button title="Anterior" variant="ghost" icon="chevron-left" disabled={index === 0} onPress={() => move(index - 1)} />
      </View>
      <View style={{ flex: 1 }}>
        {index === total - 1 ? (
          <Button title="Finalizar" icon="flag" onPress={() => setConfirming(true)} />
        ) : (
          <Button title="Próxima" icon="chevron-right" variant={given ? 'primary' : 'secondary'} onPress={() => move(index + 1)} />
        )}
      </View>
    </View>
  );

  return (
    <Screen scroll={false} footer={footer}>
      <Header
        title={`${index + 1} de ${total}`}
        subtitle={subject}
        right={
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
            <AppText variant="caption" muted={remaining === null || remaining > 60} color={remaining !== null && remaining <= 60 ? colors.danger : undefined}
              style={{ fontVariant: ['tabular-nums'] }}>
              {formatDuration(remaining ?? elapsed)}
            </AppText>
            <PressableScale accessibilityLabel="Sair e continuar depois" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={{ padding: space.sm }}>
              <Feather name="x" size={22} color={colors.textMuted} />
            </PressableScale>
            <PressableScale accessibilityLabel="Finalizar sessão" onPress={() => setConfirming(true)} style={{ padding: space.sm }}>
              <Feather name="flag" size={20} color={colors.textMuted} />
            </PressableScale>
          </View>
        }
      />
      <ProgressBar value={answeredCount / Math.max(1, total)} />
      {error ? <AppText color={colors.danger}>{error}</AppText> : null}

      {/* key: cada questão começa do topo */}
      <ScrollView key={question.id} style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: space.lg }} showsVerticalScrollIndicator={false}>
      <Animated.View key={question.id} entering={reduceMotion ? undefined : FadeInRight.duration(220)} style={{ gap: space.md, paddingTop: space.lg }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <AppText variant="display" color={colors.primary}>{String(index + 1).padStart(2, '0')}</AppText>
          <View style={{ flex: 1 }}>
            <AppText variant="caption" muted>{[question.board, question.year, contest?.name].filter(Boolean).join(' · ')}</AppText>
            <AppText variant="caption" muted>{question.topic}</AppText>
          </View>
          <PressableScale accessibilityLabel={fav ? 'Remover dos favoritos' : 'Favoritar'} onPress={() => toggleFavorite(question.id)} style={{ padding: space.sm }}>
            <Feather name="star" size={22} color={fav ? colors.warning : colors.textMuted} />
          </PressableScale>
          <PressableScale accessibilityLabel={marked ? 'Remover da revisão' : 'Marcar para revisar'} onPress={() => toggleReview(question.id)} style={{ padding: space.sm }}>
            <Feather name="bookmark" size={22} color={marked ? colors.accent : colors.textMuted} />
          </PressableScale>
        </View>

        {question.supportText ? (
          <View style={{ borderLeftWidth: 3, borderLeftColor: colors.border, paddingLeft: space.md }}>
            <PressableScale accessibilityLabel="Mostrar ou ocultar texto de apoio" onPress={() => setSupportOpen((v) => !v)}
              style={{ flexDirection: 'row', gap: space.sm, alignItems: 'center', paddingVertical: space.sm }}>
              <AppText variant="caption" color={colors.primary}>{supportOpen ? 'Recolher texto de apoio' : 'Ler texto de apoio'}</AppText>
              <Feather name={supportOpen ? 'chevron-up' : 'chevron-down'} size={16} color={colors.primary} />
            </PressableScale>
            {supportOpen ? <AppText muted style={{ lineHeight: 25 }}>{question.supportText}</AppText> : null}
          </View>
        ) : null}

        <AppText style={{ fontSize: 19, lineHeight: 30 }}>{question.statement}</AppText>

        <View style={{ flexDirection: question.format === 'certo_errado' ? 'row' : 'column', gap: space.sm, marginTop: space.sm }}>
          {options.map((o) => {
            const t = tone(o.key);
            const big = question.format === 'certo_errado';
            return (
              <View key={o.label} style={big ? { flex: 1 } : undefined}>
                <PressableScale accessibilityLabel={big ? o.label : `Alternativa ${o.label}: ${o.text}`} onPress={() => choose(o.key)}
                  style={{
                    borderWidth: 2, borderColor: t.border, backgroundColor: t.bg, borderRadius: radius.md, padding: space.md,
                    flexDirection: big ? 'column' : 'row', alignItems: 'center', justifyContent: big ? 'center' : 'flex-start',
                    gap: space.sm, minHeight: big ? 96 : 60,
                  }}>
                  {o.icon ? <Feather name={o.icon} size={30} color={t.fg} /> : null}
                  <AppText variant="heading" color={t.fg}>{o.label}</AppText>
                  {o.text ? <AppText style={{ flex: 1, lineHeight: 23 }}>{o.text}</AppText> : null}
                </PressableScale>
              </View>
            );
          })}
        </View>

        {!revealed ? (
          <PressableScale accessibilityLabel="Deixar em branco" onPress={() => choose(null)}
            style={{
              borderWidth: 1, borderStyle: 'dashed', borderRadius: radius.pill, padding: space.md, alignItems: 'center',
              borderColor: given && given.choice === null ? colors.warning : colors.border,
            }}>
            <AppText color={given && given.choice === null ? colors.warning : colors.textMuted}>
              {given && given.choice === null ? 'Em branco' : 'Deixar em branco'}
            </AppText>
          </PressableScale>
        ) : (
          <Feedback question={question} choice={given.choice} contestName={contest?.name} />
        )}
      </Animated.View>
      </ScrollView>

      <Modal visible={confirming} transparent animationType={reduceMotion ? 'none' : 'fade'} onRequestClose={() => setConfirming(false)}>
        <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.55)' }}>
          <View style={{ backgroundColor: colors.surface, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, padding: space.lg, paddingBottom: space.xl, gap: space.md, maxHeight: '80%' }}>
            <ScrollView>
              <AppText variant="title">Finalizar agora?</AppText>
              <AppText muted>
                {markedCount} de {total} respondidas.{total > markedCount ? ` ${total - markedCount} contarão como em branco.` : ''}
              </AppText>
            </ScrollView>
            <Button title="Finalizar e ver resultado" onPress={finish} />
            <Button title="Continuar respondendo" variant="ghost" onPress={() => setConfirming(false)} />
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

function Feedback({ question, choice, contestName }: { question: Question; choice: Choice; contestName?: string }) {
  const { colors, space } = useTheme();
  const label = (k: Choice) => (k === null ? 'em branco' : question.format === 'certo_errado' ? (k === 'C' ? 'CERTO' : 'ERRADO') : k);
  const open = question.answer === null;
  const ok = !open && choice === question.answer;
  const color = open || choice === null ? colors.warning : ok ? colors.success : colors.danger;
  const title = question.status === 'anulada' ? 'Questão anulada' : open ? 'Gabarito pendente' : choice === null ? 'Em branco' : ok ? 'Você acertou' : 'Você errou';
  const status = {
    valida: 'Questão válida',
    anulada: 'Anulada pela banca: o ponto é atribuído a todos',
    retificada: 'Gabarito retificado pela banca',
    pendente: 'Gabarito ainda não confirmado',
  }[question.status];
  return (
    <View accessibilityLiveRegion="polite" style={{ borderTopWidth: 3, borderTopColor: color, paddingTop: space.md, gap: space.sm }}>
      <AppText variant="title" color={color}>{title}</AppText>
      {!open ? <AppText variant="heading">Gabarito: {label(question.answer)}</AppText> : null}
      {question.explanation ? <AppText style={{ lineHeight: 25 }}>{question.explanation}</AppText> : <AppText muted>Sem comentário para esta questão.</AppText>}
      <AppText variant="caption" muted>
        {[question.board, question.year, contestName, question.number !== null ? `questão ${question.number}` : null].filter(Boolean).join(' · ')}
      </AppText>
      <AppText variant="caption" color={question.status === 'valida' ? colors.textMuted : colors.warning}>Situação: {status}</AppText>
      {question.sourceUrl ? (
        <Button title="Abrir fonte oficial" variant="ghost" icon="external-link" onPress={() => { Linking.openURL(question.sourceUrl).catch(() => {}); }} />
      ) : null}
    </View>
  );
}
