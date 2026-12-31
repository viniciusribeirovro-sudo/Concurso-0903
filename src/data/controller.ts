/**
 * Toda a lógica do app, sem React. `store.tsx` é só a casca.
 * Cada usuário tem sua própria chave de armazenamento; "guest" é o uso sem login.
 */
import type { Choice, Contest, ContentBundle, Profile, Question, Session, SessionConfig, SessionResult, Stats } from '../domain/types';
import { chooseBase, keepQuestions, parseBundle, withImported } from '../domain/content';
import { importContent } from '../domain/importer';
import { computeResult, defaultScoringForBoard, isValidChoice, judge } from '../domain/scoring';
import { selectQuestions, topicKey } from '../domain/selection';
import { collectAttempts, computeStats, dayKey, wrongFromAttempts } from '../domain/stats';
import { isTimeUp } from '../domain/timer';
import { activeFlags, emptyState, hasData, mergeStates, parseState, sortHistory, type Flags, type UserState } from '../domain/userState';
import { has, type Rng } from '../domain/util';
import { chunked, type KV } from './kv';
import type { Remote, RemoteUser } from './remote';

const PREFIX = 'aprova:v1';
const K = {
  owner: `${PREFIX}:owner`,
  theme: `${PREFIX}:theme`,
  content: `${PREFIX}:content`,
  data: (userId: string | null) => `${PREFIX}:data:${userId ? `u:${userId}` : 'guest'}`,
};
export type ThemePref = 'system' | 'light' | 'dark';

export interface Deps {
  kv: KV;
  bundled: unknown;
  remote: Remote | null;
  now?: () => Date;
  rng?: Rng;
  /** atraso da sincronização automática; negativo desliga */
  syncDelayMs?: number;
}

export interface Snapshot {
  ready: boolean;
  content: ContentBundle;
  profile: Profile;
  userEmail: string | null;
  themePref: ThemePref;
  stats: Stats;
  history: Session[];
  activeSession: Session | null;
  favorites: string[];
  reviewList: string[];
  wrongIds: string[];
}

export function createController(deps: Deps) {
  const kv = chunked(deps.kv);
  const now = deps.now ?? (() => new Date());
  const rng = deps.rng ?? Math.random;
  const remote = deps.remote;
  const bundled = parseBundle(deps.bundled);

  let ready = false;
  let user: RemoteUser | null = null;
  let state: UserState = emptyState();
  let remoteContent: ContentBundle | null = null;
  let themePref: ThemePref = 'system';
  let content: ContentBundle = bundled;
  let byId = new Map<string, Question>();
  let lastFinished: Session | null = null;
  let unsavedSeconds = 0;
  let syncTimer: ReturnType<typeof setTimeout> | undefined;
  let syncing: Promise<boolean> | null = null;
  let epoch = 0; // muda a cada troca de usuário; sincronizações antigas são descartadas

  const listeners = new Set<() => void>();
  let snapshot: Snapshot | null = null;
  let snapshotDay = '';

  const emit = () => {
    snapshot = null;
    listeners.forEach((l) => l());
  };
  const rebuildContent = () => {
    content = withImported(chooseBase(bundled, remoteContent), state.imported);
    byId = new Map(content.questions.map((q) => [q.id, q]));
  };
  rebuildContent();

  // ---- persistência (fila única para as gravações não se atropelarem) ----
  let queue: Promise<unknown> = Promise.resolve();
  const enqueue = (op: () => Promise<unknown>): Promise<void> => {
    const next = queue.then(op).then(() => undefined, (e) => console.warn('Falha ao gravar no aparelho', e));
    queue = next;
    return next;
  };
  const save = (): Promise<void> => {
    const key = K.data(user?.id ?? null);
    const json = JSON.stringify(state);
    unsavedSeconds = 0;
    return enqueue(() => kv.setItem(key, json));
  };
  const load = async (userId: string | null): Promise<UserState> => {
    await queue;
    const key = K.data(userId);
    let raw: string | null = null;
    try {
      raw = await kv.getItem(key);
      return raw === null ? emptyState() : parseState(JSON.parse(raw));
    } catch {
      // corrompido: guarda uma cópia antes de recomeçar
      if (raw !== null) await enqueue(() => kv.setItem(`${key}:corrupt`, raw as string));
      return emptyState();
    }
  };

  const scheduleSync = () => {
    const delay = deps.syncDelayMs ?? 4000;
    if (!remote || !user || delay < 0) return;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => void sync(), delay);
  };
  /** grava, avisa a tela e agenda a sincronização */
  const commit = (sync_ = true) => {
    emit();
    void save();
    if (sync_) scheduleSync();
  };

  // ---- sincronização ----
  const doSync = async (): Promise<boolean> => {
    if (!remote || !user) return false;
    const mine = epoch;
    const id = user.id;
    try {
      for (let attempt = 0; attempt < 3; attempt++) {
        const row = await remote.pull(id);
        if (mine !== epoch) return false;
        if (row) {
          state = mergeStates(state, parseState(row.data));
          rebuildContent();
          emit();
          await save();
          if (mine !== epoch) return false;
        }
        if (await remote.push(id, JSON.parse(JSON.stringify(state)), row?.updatedAt ?? null)) return true;
        if (mine !== epoch) return false;
      }
    } catch (e) {
      console.warn('Sincronização falhou; o progresso continua no aparelho', e);
    }
    return false;
  };
  const sync = async (): Promise<boolean> => {
    while (syncing) await syncing;
    syncing = doSync().finally(() => {
      syncing = null;
    });
    return syncing;
  };

  // ---- troca de usuário (serializada) ----
  let switching: Promise<unknown> = Promise.resolve();
  const exclusive = <T>(op: () => Promise<T>): Promise<T> => {
    const next = switching.then(op);
    switching = next.catch(() => undefined);
    return next;
  };

  const switchTo = async (next: RemoteUser | null): Promise<void> => {
    if ((next?.id ?? null) === (user?.id ?? null)) {
      if (next) user = next;
      return;
    }
    clearTimeout(syncTimer);
    epoch++;
    await save();
    let loaded = await load(next?.id ?? null);
    let guest: UserState | null = null;
    if (next) {
      // o que foi feito sem login passa para a conta, uma única vez
      guest = await load(null);
      // o perfil de visitante só preenche uma conta sem perfil, nunca sobrescreve
      if (hasData(guest)) loaded = mergeStates(loaded, { ...guest, profileAt: guest.profileAt ? '0' : '' });
    }
    user = next;
    state = loaded;
    lastFinished = null;
    rebuildContent();
    await save();
    if (guest && hasData(guest)) await enqueue(() => kv.removeItem(K.data(null)));
    await enqueue(() => (next ? kv.setItem(K.owner, JSON.stringify(next)) : kv.removeItem(K.owner)));
    emit();
  };

  // ---- derivados ----
  const contestOf = (id: string | null | undefined): Contest | undefined => content.contests.find((c) => c.id === id);
  const attempts = () => collectAttempts(state.sessions, state.active.session, byId);
  /** mantém `answer.correct` das telas em dia com o gabarito atual (retificação/anulação) */
  const rejudge = (s: Session): Session => {
    let answers: Session['answers'] | null = null;
    for (const [id, a] of Object.entries(s.answers)) {
      const q = byId.get(id);
      if (!q) continue;
      const correct = judge(q, a.choice);
      if (correct !== a.correct) (answers ??= { ...s.answers })[id] = { ...a, correct };
    }
    return answers ? { ...s, answers } : s;
  };
  const buildSnapshot = (): Snapshot => {
    const list = attempts();
    return {
      ready,
      content,
      profile: user
        ? { ...state.profile, email: user.email, name: state.profile.name || user.name || '' }
        : state.profile,
      userEmail: user?.email ?? null,
      themePref,
      stats: computeStats(list, contestOf(state.profile.contestId), now()),
      history: state.sessions.map(rejudge),
      activeSession: state.active.session,
      favorites: activeFlags(state.favorites),
      reviewList: activeFlags(state.review),
      wrongIds: wrongFromAttempts(list),
    };
  };
  const getSnapshot = (): Snapshot => {
    const today = dayKey(now());
    if (!snapshot || today !== snapshotDay) {
      snapshot = buildSnapshot();
      snapshotDay = today;
    }
    return snapshot;
  };

  const setActive = (session: Session | null) => {
    state = { ...state, active: { session, at: now().toISOString() } };
  };
  const archive = (s: Session) => {
    state = { ...state, sessions: sortHistory([s, ...state.sessions.filter((x) => x.id !== s.id)]) };
  };

  const toggle = (which: 'favorites' | 'review', id: string) => {
    if (!ready || !id) return;
    const flags: Flags = state[which];
    const on = !(has(flags, id) && flags[id]?.on);
    state = { ...state, [which]: { ...flags, [id]: { on, at: now().toISOString() } } };
    commit();
  };

  const refreshContent = async (): Promise<void> => {
    if (!remote) return;
    let raw: unknown;
    try {
      raw = await remote.fetchContent();
    } catch {
      throw new Error('Não foi possível atualizar o conteúdo. Verifique sua conexão.');
    }
    const parsed = parseBundle(raw);
    if (!parsed.contests.length) return; // vazio ou inválido: mantém o que já tem
    const next = remoteContent ? keepQuestions(parsed, remoteContent) : parsed;
    remoteContent = next;
    rebuildContent();
    emit();
    await enqueue(() => kv.setItem(K.content, JSON.stringify(next)));
  };

  let initPromise: Promise<void> | null = null;
  let unsubscribeAuth: (() => void) | undefined;
  const init = (): Promise<void> =>
    (initPromise ??= (async () => {
      const read = async (key: string): Promise<unknown> => {
        try {
          const raw = await kv.getItem(key);
          return raw === null ? null : JSON.parse(raw);
        } catch {
          return null;
        }
      };
      const theme = await read(K.theme);
      if (theme === 'light' || theme === 'dark') themePref = theme;
      const cached = await read(K.content);
      if (cached) remoteContent = parseBundle(cached);
      const owner = (await read(K.owner)) as RemoteUser | null;
      if (remote && owner && typeof owner.id === 'string') user = owner;
      state = await load(user?.id ?? null);
      rebuildContent();
      ready = true;
      emit();
      if (!remote) return;
      // rede em segundo plano: o app já está utilizável
      void (async () => {
        const current = await remote.currentUser();
        if (current !== undefined) await exclusive(() => switchTo(current));
        await sync();
        await refreshContent().catch(() => undefined);
      })().catch((e) => console.warn('Inicialização online falhou', e));
    })());

  const requireRemote = (): Remote => {
    if (!remote) throw new Error('Login indisponível: o app está funcionando apenas neste aparelho.');
    return remote;
  };
  const enter = async (next: RemoteUser) => {
    await exclusive(() => switchTo(next));
    await sync();
  };

  return {
    init,
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    getSnapshot,
    /** liga o aviso de login/logout vindo do Supabase; devolve a função que desliga */
    watchAuth(): () => void {
      unsubscribeAuth?.();
      unsubscribeAuth = remote?.onAuthChange((u) => {
        void init().then(() => exclusive(() => switchTo(u))).then(() => (u ? sync() : false))
          .catch((e) => console.warn('Troca de usuário falhou', e));
      });
      return () => unsubscribeAuth?.();
    },
    sync,
    /** grava o que estiver pendente (app indo para segundo plano) */
    async flush(): Promise<void> {
      if (ready) await save();
    },

    refreshContent,
    async importQuestions(json: string): Promise<{ added: number; errors: string[] }> {
      await init();
      const r = importContent(json, content);
      if (r.added > 0) {
        const i = state.imported;
        state = {
          ...state,
          imported: {
            subjects: [...i.subjects, ...r.imported.subjects],
            contests: [...i.contests, ...r.imported.contests],
            questions: [...i.questions, ...r.imported.questions],
          },
        };
        rebuildContent();
        commit();
      }
      return { added: r.added, errors: r.errors };
    },

    async updateProfile(p: Partial<Profile>): Promise<void> {
      await init();
      const next = { ...state.profile, ...p };
      next.dailyGoal = Number.isFinite(next.dailyGoal) ? Math.min(500, Math.max(1, Math.round(next.dailyGoal))) : state.profile.dailyGoal;
      if (user) next.email = user.email;
      // as telas salvam ao perder o foco: sem mudança, não marca como editado
      if ((Object.keys(next) as (keyof Profile)[]).every((k) => next[k] === state.profile[k])) return;
      state = { ...state, profile: next, profileAt: now().toISOString() };
      commit();
    },

    setThemePref(v: ThemePref): void {
      themePref = v;
      emit();
      void enqueue(() => kv.setItem(K.theme, JSON.stringify(v)));
    },

    auth: {
      configured: remote !== null,
      async signIn(email: string, password: string): Promise<void> {
        const r = requireRemote();
        if (!email.trim() || !password) throw new Error('Informe e-mail e senha.');
        await init();
        await enter(await r.signIn(email.trim(), password));
      },
      async signUp(name: string, email: string, password: string): Promise<void> {
        const r = requireRemote();
        if (!name.trim()) throw new Error('Informe seu nome.');
        if (!email.trim() || !password) throw new Error('Informe e-mail e senha.');
        await init();
        const created = await r.signUp(name.trim(), email.trim(), password);
        if (!created) return; // falta confirmar o e-mail: userEmail segue null e a tela avisa
        await enter({ ...created, name: name.trim() });
      },
      async signOut(): Promise<void> {
        const r = requireRemote();
        await init();
        const leaving = user?.id;
        const synced = await sync();
        await r.signOut();
        await exclusive(() => switchTo(null));
        // com tudo na nuvem, não deixa cópia no aparelho; offline, guarda para o próximo login
        if (synced && leaving) await enqueue(() => kv.removeItem(K.data(leaving)));
      },
      async resetPassword(email: string): Promise<void> {
        const r = requireRemote();
        if (!email.trim()) throw new Error('Informe seu e-mail.');
        await r.resetPassword(email.trim());
      },
    },

    startSession(config: SessionConfig): Session {
      if (!ready) throw new Error('Aguarde o carregamento do app.');
      const contest = contestOf(config.contestId);
      if (config.contestId && !contest) throw new Error('Concurso não encontrado.');
      if (config.mode === 'materia' && !config.subjectIds?.length) throw new Error('Escolha uma matéria.');
      const list = attempts();
      const stats = computeStats(list, contest, now());
      const questionIds = selectQuestions({
        config, contest,
        questions: content.questions,
        recommendedSubjectIds: stats.recommendedSubjectIds,
        weakTopicKeys: new Set(stats.weakTopics.map((t) => topicKey(t.subjectId, t.topic))),
        seenIds: new Set(list.map((a) => a.questionId)),
        wrongIds: wrongFromAttempts(list),
        reviewIds: activeFlags(state.review),
        favoriteIds: activeFlags(state.favorites),
        rng,
      });
      if (questionIds.length === 0) {
        throw new Error(config.mode === 'revisao'
          ? 'Não há questões para revisar no momento.'
          : 'Ainda não há questões para esta seleção.');
      }
      const prev = state.active.session;
      if (prev && Object.values(prev.answers).some((a) => a.choice !== null)) {
        archive({ ...prev, finishedAt: now().toISOString() }); // não perde o que já foi respondido
      }
      const at = now();
      const session: Session = {
        id: `s_${at.getTime().toString(36)}_${Math.floor(rng() * 1e9).toString(36)}`,
        config: {
          ...config,
          durationSeconds: config.durationSeconds !== null && config.durationSeconds > 0 ? config.durationSeconds : null,
          scoring: { ...(config.scoring ?? contest?.scoring ?? defaultScoringForBoard('')) },
        },
        questionIds, answers: {}, questionSeconds: {}, currentIndex: 0,
        startedAt: at.toISOString(), finishedAt: null, elapsedSeconds: 0,
      };
      lastFinished = null;
      setActive(session);
      commit();
      return session;
    },

    /**
     * Ignora alternativa inexistente, tempo esgotado e, no gabarito imediato,
     * tentativa de trocar uma resposta já revelada. null limpa a resposta.
     */
    answer(choice: Choice): void {
      const s = state.active.session;
      if (!s || isTimeUp(s)) return;
      const id = s.questionIds[s.currentIndex] as string;
      const q = byId.get(id);
      if (!q || !isValidChoice(q, choice)) return;
      if (s.config.feedback === 'imediato' && s.answers[id]) return; // em branco também revela o gabarito
      setActive({
        ...s,
        answers: {
          ...s.answers,
          [id]: {
            questionId: id, choice, correct: judge(q, choice),
            seconds: s.questionSeconds?.[id] ?? 0,
            answeredAt: now().toISOString(), subjectId: q.subjectId, topic: q.topic,
          },
        },
      });
      commit();
    },

    goTo(index: number): void {
      const s = state.active.session;
      if (!s || !Number.isFinite(index)) return;
      const currentIndex = Math.min(Math.max(0, Math.floor(index)), s.questionIds.length - 1);
      if (currentIndex === s.currentIndex) return;
      setActive({ ...s, currentIndex });
      commit(false);
    },

    tick(seconds: number): void {
      const s = state.active.session;
      if (!s || !Number.isFinite(seconds) || seconds <= 0) return;
      const limit = s.config.durationSeconds;
      const add = limit === null ? seconds : Math.min(seconds, Math.max(0, limit - s.elapsedSeconds));
      if (add === 0) return;
      const id = s.questionIds[s.currentIndex] as string;
      const a = s.answers[id];
      // depois de revelado o gabarito, o tempo lendo a explicação não conta na questão
      const frozen = s.config.feedback === 'imediato' && !!a;
      const spent = (s.questionSeconds?.[id] ?? 0) + (frozen ? 0 : add);
      setActive({
        ...s,
        elapsedSeconds: s.elapsedSeconds + add,
        questionSeconds: { ...s.questionSeconds, [id]: spent },
        answers: a && !frozen ? { ...s.answers, [id]: { ...a, seconds: spent } } : s.answers,
      });
      emit();
      unsavedSeconds += add;
      if (unsavedSeconds >= 5) void save();
    },

    finishSession(): Session {
      const s = state.active.session;
      if (!s) {
        if (lastFinished) return lastFinished; // toque duplo ou fim do tempo junto com o botão
        throw new Error('Não há sessão em andamento.');
      }
      const done: Session = { ...s, finishedAt: now().toISOString() };
      archive(done);
      setActive(null);
      lastFinished = done;
      commit();
      return done;
    },

    resultOf: (s: Session): SessionResult => computeResult(s, byId),
    toggleFavorite: (id: string) => toggle('favorites', id),
    toggleReview: (id: string) => toggle('review', id),
  };
}
export type Controller = ReturnType<typeof createController>;
