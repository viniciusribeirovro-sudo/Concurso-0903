/**
 * Estado do usuário: leitura tolerante a corrupção e merge entre aparelhos.
 * Merge: sessões unidas por id (respostas unidas, a mais recente vence);
 * favoritas/revisão com marca de tempo por item (remoção também se propaga);
 * perfil = o editado por último; sessão ativa = a mexida por último, e a outra,
 * se tiver respostas, vai para o histórico em vez de se perder.
 */
import type { Answer, AnswerKey, Profile, Session, SessionConfig, StudyMode } from './types';
import { parseContest, parseQuestion, parseSubject, type Imported } from './content';
import { has, isObject, num, str } from './util';

export const MAX_HISTORY = 500;
export interface Flag { on: boolean; at: string; }
export type Flags = Record<string, Flag>;
export interface UserState {
  schema: 1;
  sessions: Session[];
  active: { session: Session | null; at: string };
  favorites: Flags;
  review: Flags;
  profile: Profile;
  profileAt: string;
  imported: Imported;
}

export const defaultProfile = (): Profile => ({ name: '', email: '', contestId: null, desiredRole: '', dailyGoal: 20 });

export const emptyState = (): UserState => ({
  schema: 1, sessions: [], active: { session: null, at: '' }, favorites: {}, review: {},
  profile: defaultProfile(), profileAt: '', imported: { subjects: [], contests: [], questions: [] },
});

export const activeFlags = (f: Flags): string[] =>
  Object.keys(f).filter((k) => f[k]?.on).sort((a, b) => (f[b] as Flag).at.localeCompare((f[a] as Flag).at));

export function hasData(s: UserState): boolean {
  return (
    s.sessions.length > 0 || s.active.session !== null || Object.keys(s.favorites).length > 0 ||
    Object.keys(s.review).length > 0 || s.profileAt !== '' || s.imported.questions.length > 0
  );
}

const CHOICES: readonly unknown[] = ['A', 'B', 'C', 'D', 'E', null];
const MODES: readonly unknown[] = ['rapida', 'completa', 'materia', 'personalizado', 'revisao'];

function parseSession(v: unknown): Session | null {
  if (!isObject(v) || !str(v.id) || !Array.isArray(v.questionIds) || !isObject(v.config)) return null;
  const questionIds = v.questionIds.filter((x): x is string => typeof x === 'string');
  const c = v.config;
  if (!MODES.includes(c.mode) || !isObject(c.scoring) || questionIds.length === 0) return null;
  const config: SessionConfig = {
    ...(c as unknown as SessionConfig),
    mode: c.mode as StudyMode,
    contestId: str(c.contestId),
    durationSeconds: typeof c.durationSeconds === 'number' && c.durationSeconds > 0 ? c.durationSeconds : null,
    feedback: c.feedback === 'imediato' ? 'imediato' : 'final',
    scoring: { correct: num(c.scoring.correct, 1), wrong: num(c.scoring.wrong, 0), blank: num(c.scoring.blank, 0) },
  };
  const answers: Record<string, Answer> = {};
  if (isObject(v.answers)) {
    for (const [id, a] of Object.entries(v.answers)) {
      if (!isObject(a) || !CHOICES.includes(a.choice) || !questionIds.includes(id)) continue;
      answers[id] = {
        questionId: id,
        choice: a.choice as AnswerKey | null,
        correct: typeof a.correct === 'boolean' ? a.correct : null,
        seconds: Math.max(0, num(a.seconds, 0)),
        answeredAt: str(a.answeredAt),
        ...(str(a.subjectId) ? { subjectId: str(a.subjectId) } : {}),
        ...(str(a.topic) ? { topic: str(a.topic) } : {}),
      };
    }
  }
  const questionSeconds: Record<string, number> = {};
  if (isObject(v.questionSeconds)) {
    for (const [id, n] of Object.entries(v.questionSeconds)) questionSeconds[id] = Math.max(0, num(n, 0));
  }
  return {
    id: str(v.id), config, questionIds, answers, questionSeconds,
    currentIndex: Math.min(Math.max(0, Math.floor(num(v.currentIndex, 0))), questionIds.length - 1),
    startedAt: str(v.startedAt),
    finishedAt: str(v.finishedAt) || null,
    elapsedSeconds: Math.max(0, num(v.elapsedSeconds, 0)),
  };
}

function parseFlags(v: unknown): Flags {
  const out: Flags = {};
  if (isObject(v)) {
    for (const [k, f] of Object.entries(v)) {
      if (k !== '__proto__' && isObject(f) && typeof f.on === 'boolean') out[k] = { on: f.on, at: str(f.at) };
    }
  }
  return out;
}

export function parseState(raw: unknown): UserState {
  const s = emptyState();
  if (!isObject(raw)) return s;
  if (Array.isArray(raw.sessions)) {
    s.sessions = raw.sessions.flatMap((x) => {
      const p = parseSession(x);
      return p && p.finishedAt ? [p] : [];
    });
  }
  if (isObject(raw.active)) {
    s.active = { session: parseSession(raw.active.session), at: str(raw.active.at) };
  }
  s.favorites = parseFlags(raw.favorites);
  s.review = parseFlags(raw.review);
  if (isObject(raw.profile)) {
    const p = raw.profile;
    s.profile = {
      name: str(p.name), email: str(p.email), contestId: str(p.contestId) || null,
      desiredRole: str(p.desiredRole), dailyGoal: Math.max(1, num(p.dailyGoal, 20)),
    };
    s.profileAt = str(raw.profileAt);
  }
  if (isObject(raw.imported)) {
    const i = raw.imported;
    const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
    s.imported.subjects = arr(i.subjects).flatMap((x) => parseSubject(x) ?? []);
    s.imported.contests = arr(i.contests).flatMap((x) => parseContest(x) ?? []);
    // Importadas já foram validadas contra o conteúdo da época; revalida só a forma.
    s.imported.questions = arr(i.questions).flatMap((x) => {
      if (!isObject(x)) return [];
      const c = parseContest({ id: x.contestId, name: 'x', year: x.year, board: x.board });
      if (!c) return [];
      const r = parseQuestion(x, new Map([[c.id, c]]), new Set([str(x.subjectId)]));
      return 'question' in r ? [r.question] : [];
    });
  }
  return s;
}

function mergeSession(a: Session, b: Session): Session {
  const [base, other] =
    !!a.finishedAt !== !!b.finishedAt
      ? a.finishedAt ? [a, b] : [b, a]
      : Object.keys(a.answers).length >= Object.keys(b.answers).length ? [a, b] : [b, a];
  const answers = { ...base.answers };
  for (const [id, x] of Object.entries(other.answers)) {
    const y = has(answers, id) ? answers[id] : undefined;
    if (!y || x.answeredAt > y.answeredAt) answers[id] = x;
  }
  const questionSeconds = { ...base.questionSeconds };
  for (const [id, n] of Object.entries(other.questionSeconds ?? {})) {
    questionSeconds[id] = Math.max(n, questionSeconds[id] ?? 0);
  }
  return { ...base, answers, questionSeconds, elapsedSeconds: Math.max(a.elapsedSeconds, b.elapsedSeconds) };
}

const answeredCount = (s: Session): number => Object.values(s.answers).filter((a) => a.choice !== null).length;

function mergeFlags(a: Flags, b: Flags): Flags {
  const out: Flags = { ...a };
  for (const [k, f] of Object.entries(b)) {
    const cur = has(out, k) ? out[k] : undefined;
    if (!cur || f.at > cur.at) out[k] = f;
  }
  return out;
}

const unionById = <T extends { id: string }>(a: T[], b: T[]): T[] => {
  const ids = new Set(a.map((x) => x.id));
  return [...a, ...b.filter((x) => !ids.has(x.id))];
};

export const sortHistory = (list: Session[]): Session[] =>
  list.sort((a, b) => (b.finishedAt ?? '').localeCompare(a.finishedAt ?? '')).slice(0, MAX_HISTORY);

export function mergeStates(a: UserState, b: UserState): UserState {
  const sessions = new Map<string, Session>();
  const put = (s: Session) => {
    const cur = sessions.get(s.id);
    sessions.set(s.id, cur ? mergeSession(cur, s) : s);
  };
  a.sessions.forEach(put);
  b.sessions.forEach(put);

  const [newer, older] = a.active.at >= b.active.at ? [a.active, b.active] : [b.active, a.active];
  let session = newer.session;
  const loser = older.session;
  if (loser) {
    if (session && loser.id === session.id) session = mergeSession(session, loser);
    else if (sessions.has(loser.id)) put(loser);
    else if (answeredCount(loser) > 0) put({ ...loser, finishedAt: older.at || loser.startedAt });
  }
  if (session && sessions.has(session.id)) {
    put(session);
    session = null;
  }

  const profileFromB = b.profileAt > a.profileAt;
  return {
    schema: 1,
    sessions: sortHistory([...sessions.values()]),
    active: { session, at: newer.at },
    favorites: mergeFlags(a.favorites, b.favorites),
    review: mergeFlags(a.review, b.review),
    profile: profileFromB ? b.profile : a.profile,
    profileAt: profileFromB ? b.profileAt : a.profileAt,
    imported: {
      subjects: unionById(a.imported.subjects, b.imported.subjects),
      contests: unionById(a.imported.contests, b.imported.contests),
      questions: unionById(a.imported.questions, b.imported.questions),
    },
  };
}
