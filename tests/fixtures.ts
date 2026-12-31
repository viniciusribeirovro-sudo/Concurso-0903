import { createController, type Deps } from '../src/data/controller';
import { memoryKV } from '../src/data/kv';
import type { Remote, RemoteRow, RemoteUser } from '../src/data/remote';
import type { ContentBundle, Question, SessionConfig } from '../src/domain/types';

export const q = (id: string, subjectId = 'port', extra: Partial<Question> = {}): Question => ({
  id, contestId: 'c1', subjectId, topic: `t-${subjectId}`, year: 2022, board: 'Cebraspe', number: null,
  block: subjectId === 'prev' ? 'especificos' : 'basicos', difficulty: null, format: 'certo_errado',
  statement: `Enunciado ${id}`, options: [], answer: 'C', explanation: '', sourceUrl: 'https://exemplo.test/p.pdf',
  status: 'valida', ...extra,
});

export const many = (subject: string, n: number) => Array.from({ length: n }, (_, i) => q(`${subject}${i}`, subject));

export const bundle = (questions: Question[] = [...many('port', 30), ...many('adm', 30), ...many('prev', 80)]): ContentBundle => ({
  version: 1,
  subjects: [{ id: 'port', name: 'Português' }, { id: 'adm', name: 'Adm' }, { id: 'prev', name: 'Previdenciário' }],
  contests: [{
    id: 'c1', name: 'INSS', agency: 'INSS', role: 'Técnico', education: 'medio', board: 'Cebraspe', year: 2022,
    subjectIds: ['port', 'adm', 'prev'], scoring: { correct: 1, wrong: -1, blank: 0 }, totalQuestions: 40, durationMinutes: 60,
    distribution: [
      { subjectId: 'port', block: 'basicos', count: 12 },
      { subjectId: 'adm', block: 'basicos', count: 8 },
      { subjectId: 'prev', block: 'especificos', count: 20 },
    ],
  }],
  questions,
});

export const config = (extra: Partial<SessionConfig> = {}): SessionConfig => ({
  mode: 'rapida', contestId: 'c1', durationSeconds: null, feedback: 'imediato',
  scoring: { correct: 1, wrong: -1, blank: 0 }, ...extra,
});

export function seeded(seed = 1) {
  let s = seed;
  return () => (s = (s * 48271) % 2147483647) / 2147483647;
}

export function fakeCloud() {
  const rows = new Map<string, RemoteRow>();
  const state = { offline: false, content: null as unknown, version: 0 };
  const device = (): Remote => {
    let current: RemoteUser | null = null;
    const net = () => {
      if (state.offline) throw new Error('Network request failed');
    };
    const login = (email: string) => (current = { id: `id-${email}`, email });
    return {
      currentUser: async () => (state.offline ? undefined : current),
      onAuthChange: () => () => {},
      signIn: async (email) => (net(), login(email)),
      signUp: async (_n, email) => (net(), email.startsWith('confirmar') ? null : login(email)),
      signOut: async () => void (current = null),
      resetPassword: async () => net(),
      pull: async (id) => (net(), rows.has(id) ? structuredClone(rows.get(id)!) : null),
      push: async (id, data, expected) => {
        net();
        if ((rows.get(id)?.updatedAt ?? null) !== expected) return false;
        rows.set(id, { data: structuredClone(data), updatedAt: String(++state.version) });
        return true;
      },
      fetchContent: async () => (net(), state.content),
    };
  };
  return { rows, state, device };
}

let clock = Date.parse('2026-12-30T12:00:00Z');
export const tickingNow = () => new Date((clock += 1000));

export async function app(extra: Partial<Deps> = {}, store = new Map<string, string>()) {
  const c = createController({
    kv: memoryKV(store), bundled: bundle(), remote: null, now: tickingNow, rng: seeded(), syncDelayMs: -1, ...extra,
  });
  await c.init();
  await new Promise((r) => setTimeout(r, 0));
  return { c, store };
}
