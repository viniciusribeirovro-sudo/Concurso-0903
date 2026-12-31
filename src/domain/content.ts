/** Validação de conteúdo (embutido, remoto, cache e importado). Nunca lança. */
import type { AnswerKey, Block, Contest, ContentBundle, Difficulty, Question, QuestionStatus, ScoringRule, Subject } from './types';
import { defaultScoringForBoard } from './scoring';
import { hash, isObject, num, str } from './util';

export const EMPTY_BUNDLE: ContentBundle = { version: 0, subjects: [], contests: [], questions: [] };
const KEYS: readonly AnswerKey[] = ['A', 'B', 'C', 'D', 'E'];
const STATUSES: readonly QuestionStatus[] = ['valida', 'anulada', 'retificada', 'pendente'];
const DIFFICULTIES: readonly Difficulty[] = ['facil', 'media', 'dificil'];
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

export function parseSubject(v: unknown): Subject | null {
  if (!isObject(v) || !str(v.id) || !str(v.name)) return null;
  return { id: str(v.id), name: str(v.name) };
}

export function parseContest(v: unknown): Contest | null {
  if (!isObject(v) || !str(v.id) || !str(v.name)) return null;
  const distribution = list(v.distribution).flatMap((d) => {
    if (!isObject(d) || !str(d.subjectId) || num(d.count, 0) <= 0) return [];
    const block: Block = d.block === 'especificos' ? 'especificos' : 'basicos';
    return [{ subjectId: str(d.subjectId), block, count: Math.floor(num(d.count, 0)) }];
  });
  const board = str(v.board);
  const s = v.scoring;
  const scoring: ScoringRule =
    isObject(s) && typeof s.correct === 'number'
      ? { correct: num(s.correct, 1), wrong: num(s.wrong, 0), blank: num(s.blank, 0) }
      : defaultScoringForBoard(board);
  const subjectIds = list(v.subjectIds).map(str).filter(Boolean);
  return {
    id: str(v.id), name: str(v.name), agency: str(v.agency), role: str(v.role),
    education: v.education === 'superior' ? 'superior' : 'medio',
    board, year: num(v.year, 0),
    subjectIds: subjectIds.length ? subjectIds : [...new Set(distribution.map((d) => d.subjectId))],
    scoring,
    totalQuestions: num(v.totalQuestions, distribution.reduce((n, d) => n + d.count, 0)),
    durationMinutes: num(v.durationMinutes, 0),
    distribution,
    ...(v.featured === true ? { featured: true } : {}),
  };
}

export type QuestionParse = { question: Question } | { error: string };

export function parseQuestion(v: unknown, contests: ReadonlyMap<string, Contest>, subjects: ReadonlySet<string>): QuestionParse {
  if (!isObject(v)) return { error: 'não é um objeto' };
  const statement = str(v.statement);
  if (!statement) return { error: 'sem enunciado (statement)' };
  const sourceUrl = str(v.sourceUrl);
  if (!/^https?:\/\/[^\s/]+\.[^\s]+$/i.test(sourceUrl)) return { error: 'sem fonte válida (sourceUrl com http/https)' };
  const contestId = str(v.contestId);
  const contest = contests.get(contestId);
  if (!contest) return { error: `concurso desconhecido (contestId "${contestId}")` };
  const subjectId = str(v.subjectId);
  if (!subjects.has(subjectId)) return { error: `matéria desconhecida (subjectId "${subjectId}")` };

  let options: Question['options'] = [];
  const rawOptions = list(v.options);
  const format = v.format ?? (rawOptions.length ? 'multipla_escolha' : 'certo_errado');
  if (format !== 'certo_errado' && format !== 'multipla_escolha') return { error: 'format inválido' };
  if (format === 'multipla_escolha') {
    for (const o of rawOptions) {
      const key = isObject(o) ? (str(o.key).toUpperCase() as AnswerKey) : null;
      const text = isObject(o) ? str(o.text) : '';
      if (!key || !KEYS.includes(key) || !text || options.some((x) => x.key === key)) {
        return { error: 'alternativa inválida ou repetida' };
      }
      options.push({ key, text });
    }
    if (options.length < 2) return { error: 'múltipla escolha precisa de ao menos 2 alternativas' };
  }

  const rawStatus = v.status ?? 'valida';
  if (!STATUSES.includes(rawStatus as QuestionStatus)) return { error: 'status inválido' };
  const status = rawStatus as QuestionStatus;
  let answer: AnswerKey | null = null;
  if (v.answer !== null && v.answer !== undefined && v.answer !== '') {
    const a = str(v.answer).toUpperCase() as AnswerKey;
    const ok = format === 'certo_errado' ? a === 'C' || a === 'E' : options.some((o) => o.key === a);
    if (!ok) return { error: 'gabarito (answer) incompatível com o formato' };
    answer = a;
  } else if (status !== 'anulada' && status !== 'pendente') {
    return { error: 'sem gabarito (use status "pendente" ou "anulada")' };
  }

  const fallbackBlock = contest.distribution.find((d) => d.subjectId === subjectId)?.block ?? 'basicos';
  const supportText = str(v.supportText);
  return {
    question: {
      id: str(v.id) || `imp_${hash(`${contestId}|${statement}`)}`,
      contestId, subjectId,
      topic: str(v.topic) || 'Geral',
      year: num(v.year, contest.year),
      board: str(v.board) || contest.board,
      number: typeof v.number === 'number' && Number.isFinite(v.number) ? v.number : null,
      block: v.block === 'basicos' || v.block === 'especificos' ? v.block : fallbackBlock,
      difficulty: DIFFICULTIES.includes(v.difficulty as Difficulty) ? (v.difficulty as Difficulty) : null,
      format, statement,
      ...(supportText ? { supportText } : {}),
      options, answer,
      explanation: str(v.explanation), sourceUrl, status,
    },
  };
}

/** Itens inválidos são descartados em silêncio. */
export function parseBundle(raw: unknown): ContentBundle {
  if (!isObject(raw)) return EMPTY_BUNDLE;
  const subjects = list(raw.subjects).flatMap((s) => parseSubject(s) ?? []);
  const contests = list(raw.contests).flatMap((c) => parseContest(c) ?? []);
  const contestMap = new Map(contests.map((c) => [c.id, c]));
  const subjectSet = new Set(subjects.map((s) => s.id));
  const ids = new Set<string>();
  const questions: Question[] = [];
  for (const q of list(raw.questions)) {
    const r = parseQuestion(q, contestMap, subjectSet);
    if ('question' in r && !ids.has(r.question.id)) {
      ids.add(r.question.id);
      questions.push(r.question);
    }
  }
  return { version: num(raw.version, 0), subjects, contests, questions };
}

/**
 * Remoto substitui o embutido se não for mais antigo. Sem questões no remoto, os
 * concursos/matérias novos valem e as questões que já existem são mantidas.
 */
export function chooseBase(bundled: ContentBundle, remote: ContentBundle | null): ContentBundle {
  if (!remote || remote.version < bundled.version || !remote.contests.length) return bundled;
  return keepQuestions(remote, bundled);
}

/** `next` sem questões herda as de `previous` (e as matérias/concursos que elas usam). */
export function keepQuestions(next: ContentBundle, previous: ContentBundle): ContentBundle {
  if (next.questions.length || !previous.questions.length) return next;
  const union = <T extends { id: string }>(a: T[], b: T[]) => [...a, ...b.filter((x) => !a.some((y) => y.id === x.id))];
  return {
    ...next,
    subjects: union(next.subjects, previous.subjects),
    contests: union(next.contests, previous.contests),
    questions: previous.questions,
  };
}

export interface Imported { subjects: Subject[]; contests: Contest[]; questions: Question[]; }

/** Importados só acrescentam; nunca sobrescrevem o conteúdo oficial. */
export function withImported(base: ContentBundle, imp: Imported): ContentBundle {
  if (!imp.subjects.length && !imp.contests.length && !imp.questions.length) return base;
  const add = <T extends { id: string }>(a: T[], b: T[]) => {
    const ids = new Set(a.map((x) => x.id));
    return [...a, ...b.filter((x) => !ids.has(x.id))];
  };
  return {
    version: base.version,
    subjects: add(base.subjects, imp.subjects),
    contests: add(base.contests, imp.contests),
    questions: add(base.questions, imp.questions),
  };
}
