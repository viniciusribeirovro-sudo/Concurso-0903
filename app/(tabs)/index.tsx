import { ScrollView, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import {
  AppText, BarChart, FadeIn, ListRow, Logo, PressableScale, ProgressBar, ProgressRing, Screen,
  useMainContest, useStartStudy,
} from '../../src/components';
import { useApp } from '../../src/data/store';
import { useTheme } from '../../src/theme';

const PHRASES = [
  'Constância vence talento. Uma questão de cada vez.',
  'O edital é grande, mas o passo de hoje cabe no seu dia.',
  'Errar agora é o jeito mais barato de acertar na prova.',
  'Quem revisa, lembra. Quem lembra, passa.',
  'Sua vaga é construída em dias comuns como este.',
  'Menos pressa, mais atenção ao enunciado.',
  'Faça hoje o que o seu eu aprovado agradeceria.',
];

export default function Home() {
  const { colors, space, radius } = useTheme();
  const { content, profile, stats, activeSession, reviewList, wrongIds } = useApp();
  const router = useRouter();
  const startStudy = useStartStudy();
  const contest = useMainContest();

  const now = new Date();
  const greeting = now.getHours() < 12 ? 'Bom dia' : now.getHours() < 18 ? 'Boa tarde' : 'Boa noite';
  const firstName = profile.name.trim().split(/\s+/)[0];
  const goal = Math.max(1, profile.dailyGoal);
  const hasQuestions = content.questions.length > 0;

  const featured = content.contests.filter((c) => c.featured);
  const contests = (featured.length ? featured : content.contests).slice(0, 6);
  const subjects = stats.bySubject
    .filter((s) => s.answered > 0)
    .sort((a, b) => b.answered - a.answered)
    .slice(0, 4);
  const nameOf = (id: string) => content.subjects.find((s) => s.id === id)?.name ?? 'Matéria';

  const onContinue = () => {
    if (activeSession) return router.push('/sessao');
    if (!hasQuestions || !contest) return router.push('/importar');
    startStudy({
      mode: 'rapida', contestId: contest.id, count: 10, durationSeconds: null,
      feedback: 'imediato', scoring: contest.scoring,
    });
  };
  const ctaTitle = activeSession ? 'Continuar estudando' : hasQuestions ? 'Começar Prova Rápida' : 'Importar questões';
  const ctaDetail = activeSession
    ? `Questão ${activeSession.currentIndex + 1} de ${activeSession.questionIds.length}`
    : hasQuestions ? '10 questões com correção na hora' : 'Adicione conteúdo para começar';

  const section = (title: string, link?: { label: string; onPress: () => void }) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md, marginTop: space.md }}>
      <AppText variant="heading" style={{ flexShrink: 1 }}>{title}</AppText>
      {link ? (
        <PressableScale onPress={link.onPress} accessibilityLabel={`${link.label}: ${title}`} style={{ minHeight: 44, justifyContent: 'center' }}>
          <AppText variant="caption" color={colors.primary} style={{ fontWeight: '800' }}>{link.label}</AppText>
        </PressableScale>
      ) : null}
    </View>
  );

  const metric = (value: string, label: string, flex: number) => (
    <View accessible accessibilityLabel={`${label}: ${value}`} style={{ flex }}>
      <AppText variant="title" numberOfLines={1} adjustsFontSizeToFit>{value}</AppText>
      <AppText variant="caption" muted>{label}</AppText>
    </View>
  );

  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md }}>
        <Logo />
        <PressableScale
          accessibilityLabel="Abrir perfil"
          onPress={() => router.push('/perfil')}
          style={{ width: 48, height: 48, borderRadius: radius.pill, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}
        >
          {firstName ? (
            <AppText variant="heading" color={colors.primary}>{firstName.charAt(0).toUpperCase()}</AppText>
          ) : (
            <Feather name="user" size={20} color={colors.primary} />
          )}
        </PressableScale>
      </View>

      <FadeIn>
        <AppText variant="display">{greeting}{firstName ? `,\n${firstName}` : ''}</AppText>
        <AppText muted>{PHRASES[now.getDate() % PHRASES.length]}</AppText>
      </FadeIn>

      {/* Painel da meta com botão flutuante sobreposto */}
      <FadeIn delay={80}>
        <LinearGradient
          colors={colors.heroGradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            borderTopLeftRadius: 40, borderTopRightRadius: radius.md, borderBottomLeftRadius: radius.md, borderBottomRightRadius: 40,
            padding: space.lg, paddingBottom: space.xl + 28, overflow: 'hidden',
          }}
        >
          <View pointerEvents="none" style={{ position: 'absolute', width: 220, height: 220, borderRadius: 110, right: -70, top: -90, backgroundColor: 'rgba(255,255,255,0.07)' }} />
          <View pointerEvents="none" style={{ position: 'absolute', width: 140, height: 140, borderRadius: 70, left: -40, bottom: -60, backgroundColor: 'rgba(255,255,255,0.05)' }} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.lg }}>
            <ProgressRing value={stats.todayCount / goal} size={124} stroke={12} color="#5CE5A8" trackColor="rgba(255,255,255,0.18)">
              <AppText variant="title" color="#FFFFFF" maxFontSizeMultiplier={1.1}>{stats.todayCount}</AppText>
              <AppText variant="caption" color="#D3DEFF" maxFontSizeMultiplier={1.1}>de {goal}</AppText>
            </ProgressRing>
            <View style={{ flexGrow: 1, flexBasis: 130 }}>
              <AppText variant="caption" color="#D3DEFF">META DE HOJE</AppText>
              <AppText variant="heading" color="#FFFFFF">
                {stats.todayCount >= goal ? 'Meta batida. Excelente!' : `Faltam ${goal - stats.todayCount} questões`}
              </AppText>
            </View>
          </View>
        </LinearGradient>
        <PressableScale
          onPress={onContinue}
          accessibilityLabel={`${ctaTitle}. ${ctaDetail}`}
          style={{
            marginTop: -36, marginLeft: space.lg, marginRight: space.sm, padding: space.md, borderRadius: radius.lg,
            backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, flexDirection: 'row', alignItems: 'center', gap: space.md,
            elevation: 8, shadowColor: '#061030', shadowOpacity: 0.18, shadowRadius: 18, shadowOffset: { width: 0, height: 8 },
          }}
        >
          <View style={{ width: 48, height: 48, borderRadius: radius.pill, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' }}>
            <Feather name={hasQuestions || activeSession ? 'play' : 'upload'} size={20} color={colors.onAccent} />
          </View>
          <View style={{ flex: 1 }}>
            <AppText variant="heading">{ctaTitle}</AppText>
            <AppText variant="caption" muted>{ctaDetail}</AppText>
          </View>
        </PressableScale>
      </FadeIn>

      <FadeIn delay={140} style={{ flexDirection: 'row', gap: space.md, paddingVertical: space.sm }}>
        {metric(String(stats.answered), 'resolvidas', 1.2)}
        {metric(stats.answered ? `${Math.round(stats.percent)}%` : '—', 'de acertos', 1)}
        {metric(`${stats.streak} ${stats.streak === 1 ? 'dia' : 'dias'}`, 'em sequência', 1)}
      </FadeIn>

      <View style={{ flexDirection: 'row', gap: space.sm }}>
        {([
          { label: 'Simulados', icon: 'clock', to: '/simulados', flex: 1.4 },
          { label: 'Desempenho', icon: 'bar-chart-2', to: '/desempenho', flex: 1 },
          { label: `Revisões${reviewList.length + wrongIds.length ? ` (${new Set([...reviewList, ...wrongIds]).size})` : ''}`, icon: 'repeat', to: '/revisoes', flex: 1 },
        ] as const).map((a) => (
          <PressableScale
            key={a.to}
            accessibilityLabel={a.label}
            onPress={() => router.push(a.to)}
            style={{ flex: a.flex, minHeight: 84, justifyContent: 'space-between', gap: space.sm, padding: space.md - 4, borderRadius: radius.lg, backgroundColor: colors.surfaceAlt }}
          >
            <Feather name={a.icon} size={22} color={colors.primary} />
            <AppText variant="caption" numberOfLines={1} adjustsFontSizeToFit style={{ fontWeight: '800' }}>{a.label}</AppText>
          </PressableScale>
        ))}
      </View>

      {contests.length ? (
        <>
          {section('Concursos em destaque', { label: 'Ver todos', onPress: () => router.push('/concursos') })}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -space.md }} contentContainerStyle={{ paddingHorizontal: space.md, gap: space.md }}>
            {contests.map((c, i) => (
              <PressableScale
                key={c.id}
                accessibilityLabel={`${c.name}, ${c.role}`}
                onPress={() => router.push(`/concurso/${c.id}`)}
                style={{
                  width: i === 0 ? 248 : 200, padding: space.md, gap: space.lg, justifyContent: 'space-between',
                  borderRadius: radius.lg, borderTopRightRadius: 44,
                  backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
                }}
              >
                <AppText variant="caption" color={colors.primary} style={{ fontWeight: '800' }}>{c.agency} · {c.year}</AppText>
                <View>
                  <AppText variant="heading" numberOfLines={3}>{c.name}</AppText>
                  <AppText variant="caption" muted numberOfLines={2}>{c.role}</AppText>
                </View>
              </PressableScale>
            ))}
          </ScrollView>
        </>
      ) : null}

      {section('Matérias mais estudadas')}
      {subjects.length ? (
        <View style={{ gap: space.md }}>
          {subjects.map((s) => (
            <View key={s.subjectId} style={{ gap: 6 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.md }}>
                <AppText style={{ flex: 1, fontWeight: '600' }}>{nameOf(s.subjectId)}</AppText>
                <AppText variant="caption" muted>{s.answered} resolvidas · {Math.round(s.percent)}%</AppText>
              </View>
              <ProgressBar value={s.percent / 100} />
            </View>
          ))}
        </View>
      ) : (
        <AppText muted>Resolva algumas questões e suas matérias aparecem aqui.</AppText>
      )}

      {section('Desempenho recente', { label: 'Detalhes', onPress: () => router.push('/desempenho') })}
      {stats.weekly.some((d) => d.answered > 0) ? (
        <View style={{ gap: space.sm }}>
          <AppText variant="caption" muted>Questões por dia nos últimos 7 dias</AppText>
          <BarChart data={stats.weekly.map((d) => ({ label: d.label, value: d.answered }))} />
        </View>
      ) : (
        <AppText muted>Sem atividade nos últimos 7 dias. Que tal começar hoje?</AppText>
      )}
      <ListRow title="Revisões" subtitle="Erradas e marcadas para rever" icon="repeat" onPress={() => router.push('/revisoes')} />
    </Screen>
  );
}
