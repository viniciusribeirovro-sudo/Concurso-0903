import type { ContentBundle } from './types';
import { parseContest, parseQuestion, parseSubject, type Imported } from './content';
import { isObject } from './util';

export const MAX_IMPORT_CHARS = 5_000_000;
const MAX_ERRORS = 30;

export interface ImportResult { added: number; errors: string[]; imported: Imported; }

const norm = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();

/** Valida um JSON (ContentBundle ou {questions:[]}) e devolve só o que é novo. */
export function importContent(json: string, current: ContentBundle): ImportResult {
  const imported: Imported = { subjects: [], contests: [], questions: [] };
  const fail = (msg: string): ImportResult => ({ added: 0, errors: [msg], imported });
  if (json.length > MAX_IMPORT_CHARS) return fail('Arquivo grande demais (máximo de 5 MB).');
  let raw: unknown;
  try {
    raw = JSON.parse(json.replace(/^\uFEFF/, ''));
  } catch {
    return fail('JSON inválido: não foi possível ler o arquivo.');
  }
  if (!isObject(raw) || !Array.isArray(raw.questions)) return fail('O JSON precisa ter uma lista "questions".');
  if (raw.questions.length === 0) return fail('Nenhuma questão no arquivo.');

  const errors: string[] = [];
  const subjects = new Set(current.subjects.map((s) => s.id));
  const contests = new Map(current.contests.map((c) => [c.id, c]));
  const newSubjects = (Array.isArray(raw.subjects) ? raw.subjects : [])
    .flatMap((s) => parseSubject(s) ?? []).filter((s) => !subjects.has(s.id));
  for (const s of newSubjects) subjects.add(s.id);
  const newContests = (Array.isArray(raw.contests) ? raw.contests : [])
    .flatMap((c) => parseContest(c) ?? []).filter((c) => !contests.has(c.id));
  for (const c of newContests) contests.set(c.id, c);

  const ids = new Set(current.questions.map((q) => q.id));
  const statements = new Set(current.questions.map((q) => `${q.contestId}|${norm(q.statement)}|${norm(q.supportText ?? '')}`));
  raw.questions.forEach((item, i) => {
    const r = parseQuestion(item, contests, subjects);
    if ('error' in r) return void errors.push(`Questão ${i + 1}: ${r.error}.`);
    const q = r.question;
    const key = `${q.contestId}|${norm(q.statement)}|${norm(q.supportText ?? '')}`;
    if (ids.has(q.id) || statements.has(key)) return void errors.push(`Questão ${i + 1}: já existe (duplicada).`);
    ids.add(q.id);
    statements.add(key);
    imported.questions.push(q);
  });

  // só guarda concursos/matérias realmente usados
  imported.contests = newContests.filter((c) => imported.questions.some((q) => q.contestId === c.id));
  imported.subjects = newSubjects.filter(
    (s) => imported.questions.some((q) => q.subjectId === s.id) || imported.contests.some((c) => c.subjectIds.includes(s.id)),
  );
  const extra = errors.length - MAX_ERRORS;
  return {
    added: imported.questions.length,
    errors: extra > 0 ? [...errors.slice(0, MAX_ERRORS), `... e mais ${extra} erro(s).`] : errors,
    imported,
  };
}
