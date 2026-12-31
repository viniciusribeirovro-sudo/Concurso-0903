/** Estatísticas. Todos os `percent` vão de 0 a 100. Dias no fuso local do aparelho. */
import type { Answer, Contest, Question, Session, Stats, SubjectStat } from './types';
import { answerOutcome } from './scoring';

export const WEAK_MIN_ANSWERED = 3;
export const WEAK_PERCENT = 70;

const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const MONTHS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

export const dayKey = (d: Date): string => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
const monthKey = (d: Date): string => `${d.getFullYear()}-${d.getMonth() + 1}`;
const pct = (c: number, n: number): number => (n > 0 ? Math.round((c / n) * 100) : 0);

export interface Attempt { questionId: string; subjectId: string; topic: string; correct: boolean; seconds: number; at: Date; }

/**
 * Respostas que contam: não nulas e pontuáveis. A sessão em andamento só entra se o
 * gabarito é imediato (senão as estatísticas revelariam o resultado antes do fim).
 */
export function collectAttempts(
  history: readonly Session[],
  active: Session | null,
  byId: ReadonlyMap<string, Question>,
): Attempt[] {
  const sessions = active && active.config.feedback === 'imediato' ? [...history, active] : history;
  const out: Attempt[] = [];
  for (const s of sessions) {
    for (const a of Object.values(s.answers) as Answer[]) {
      const q = byId.get(a.questionId);
      const outcome = answerOutcome(q, a);
      if (outcome !== 'correct' && outcome !== 'wrong') continue;
      const at = new Date(a.answeredAt);
      if (Number.isNaN(at.getTime())) continue;
      out.push({
        questionId: a.questionId,
        subjectId: q?.subjectId ?? a.subjectId ?? '',
        topic: q?.topic ?? a.topic ?? '',
        correct: outcome === 'correct',
        seconds: a.seconds,
        at,
      });
    }
  }
  return out.sort((a, b) => a.at.getTime() - b.at.getTime());
}

/** Erradas = a última tentativa da questão foi errada. */
export function wrongFromAttempts(attempts: readonly Attempt[]): string[] {
  const last = new Map<string, boolean>();
  for (const a of attempts) last.set(a.questionId, a.correct);
  return [...last].filter(([, ok]) => !ok).map(([id]) => id);
}

/** Dias seguidos com estudo, terminando hoje (ou ontem, se hoje ainda não estudou). */
export function computeStreak(attempts: readonly Attempt[], now: Date): number {
  const days = new Set(attempts.map((a) => dayKey(a.at)));
  const cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
  if (!days.has(dayKey(cursor))) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (days.has(dayKey(cursor))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

/**
 * Prioridade = (1 - acerto suavizado) * peso no edital. Suavização de Laplace:
 * disciplina nunca estudada vale 50% de acerto.
 */
export function recommendSubjects(bySubject: readonly SubjectStat[], contest: Contest | undefined, max = 3): string[] {
  const stat = new Map(bySubject.map((s) => [s.subjectId, s]));
  const weight = new Map<string, number>();
  if (contest) {
    for (const id of contest.subjectIds) weight.set(id, 0);
    for (const d of contest.distribution) weight.set(d.subjectId, (weight.get(d.subjectId) ?? 0) + d.count);
    if (contest.distribution.length === 0) for (const id of weight.keys()) weight.set(id, 1);
  } else {
    for (const s of bySubject) weight.set(s.subjectId, 1);
  }
  return [...weight]
    .map(([id, w]) => {
      const s = stat.get(id);
      const acc = ((s?.correct ?? 0) + 1) / ((s?.answered ?? 0) + 2);
      return { id, p: (1 - acc) * w };
    })
    .filter((x) => x.p > 0)
    .sort((a, b) => b.p - a.p || a.id.localeCompare(b.id))
    .slice(0, max)
    .map((x) => x.id);
}

export function computeStats(attempts: readonly Attempt[], contest: Contest | undefined, now: Date): Stats {
  const subjects = new Map<string, { answered: number; correct: number }>();
  const topics = new Map<string, { subjectId: string; topic: string; answered: number; correct: number }>();
  const days = new Map<string, { answered: number; correct: number }>();
  const months = new Map<string, { answered: number; correct: number }>();
  const bump = <T extends { answered: number; correct: number }>(m: Map<string, T>, k: string, init: T, ok: boolean) => {
    const v = m.get(k) ?? init;
    v.answered++;
    if (ok) v.correct++;
    m.set(k, v);
  };
  let correct = 0;
  let seconds = 0;
  for (const a of attempts) {
    if (a.correct) correct++;
    seconds += a.seconds;
    if (a.subjectId) {
      bump(subjects, a.subjectId, { answered: 0, correct: 0 }, a.correct);
      if (a.topic) {
        bump(topics, `${a.subjectId}\u0000${a.topic}`, { subjectId: a.subjectId, topic: a.topic, answered: 0, correct: 0 }, a.correct);
      }
    }
    bump(days, dayKey(a.at), { answered: 0, correct: 0 }, a.correct);
    bump(months, monthKey(a.at), { answered: 0, correct: 0 }, a.correct);
  }
  const weekly = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (6 - i), 12);
    const v = days.get(dayKey(d));
    return { label: WEEKDAYS[d.getDay()] as string, answered: v?.answered ?? 0, percent: pct(v?.correct ?? 0, v?.answered ?? 0) };
  });
  const monthly = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - (5 - i), 1, 12);
    const v = months.get(monthKey(d));
    return { label: MONTHS[d.getMonth()] as string, answered: v?.answered ?? 0, percent: pct(v?.correct ?? 0, v?.answered ?? 0) };
  });
  const bySubject = [...subjects].map(([subjectId, v]) => ({
    subjectId, answered: v.answered, correct: v.correct, percent: pct(v.correct, v.answered),
  }));
  const weakTopics = [...topics.values()]
    .map((t) => ({ subjectId: t.subjectId, topic: t.topic, percent: pct(t.correct, t.answered), answered: t.answered }))
    .filter((t) => t.answered >= WEAK_MIN_ANSWERED && t.percent < WEAK_PERCENT)
    .sort((a, b) => a.percent - b.percent || b.answered - a.answered)
    .slice(0, 5);
  return {
    answered: attempts.length,
    correct,
    wrong: attempts.length - correct,
    percent: pct(correct, attempts.length),
    avgSeconds: attempts.length ? Math.round(seconds / attempts.length) : 0,
    streak: computeStreak(attempts, now),
    todayCount: days.get(dayKey(now))?.answered ?? 0,
    bySubject,
    weekly,
    monthly,
    weakTopics,
    recommendedSubjectIds: recommendSubjects(bySubject, contest),
  };
}
