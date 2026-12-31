/** Fronteira com o Supabase. Sem dependência de React Native (testável com cliente falso). */
import { authMessage } from './authErrors';

export interface RemoteUser { id: string; email: string; name?: string; }
export interface RemoteRow { data: unknown; updatedAt: string; }

export interface Remote {
  /** undefined = não deu para saber (ex.: offline); null = sem login */
  currentUser(): Promise<RemoteUser | null | undefined>;
  onAuthChange(cb: (user: RemoteUser | null) => void): () => void;
  signIn(email: string, password: string): Promise<RemoteUser>;
  /** null = conta criada, falta confirmar o e-mail */
  signUp(name: string, email: string, password: string): Promise<RemoteUser | null>;
  signOut(): Promise<void>;
  resetPassword(email: string): Promise<void>;
  pull(userId: string): Promise<RemoteRow | null>;
  /** false = a linha mudou desde a leitura (`expected`); quem chama deve reler e mesclar */
  push(userId: string, data: unknown, expected: string | null): Promise<boolean>;
  fetchContent(): Promise<unknown>;
}

type AnyUser = { id: string; email?: string; user_metadata?: { name?: unknown } };
const toUser = (u: AnyUser): RemoteUser => ({
  id: u.id,
  email: u.email ?? '',
  ...(typeof u.user_metadata?.name === 'string' ? { name: u.user_metadata.name } : {}),
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function supabaseRemote(client: any): Remote {
  const auth = async <T>(run: () => Promise<{ data: T; error: unknown }>): Promise<T> => {
    let res: { data: T; error: unknown };
    try {
      res = await run();
    } catch (e) {
      throw new Error(authMessage(e));
    }
    if (res.error) throw new Error(authMessage(res.error));
    return res.data;
  };
  return {
    async currentUser() {
      try {
        const { data, error } = await client.auth.getSession();
        if (data?.session?.user) return toUser(data.session.user);
        return error ? undefined : null;
      } catch {
        return undefined;
      }
    },
    onAuthChange(cb) {
      const { data } = client.auth.onAuthStateChange((event: string, session: { user?: AnyUser } | null) => {
        // chamar o Supabase dentro deste callback trava o cliente: adia
        if (event === 'SIGNED_OUT') setTimeout(() => cb(null), 0);
        else if (event === 'SIGNED_IN' && session?.user) {
          const user = toUser(session.user);
          setTimeout(() => cb(user), 0);
        }
      });
      return () => data.subscription.unsubscribe();
    },
    async signIn(email, password) {
      const d = await auth<{ user: AnyUser }>(() => client.auth.signInWithPassword({ email, password }));
      return toUser(d.user);
    },
    async signUp(name, email, password) {
      const d = await auth<{ user: (AnyUser & { identities?: unknown[] }) | null; session: unknown }>(() =>
        client.auth.signUp({ email, password, options: { data: { name } } }),
      );
      // com confirmação ativa, e-mail repetido volta sem identidades
      if (d.user?.identities && d.user.identities.length === 0) throw new Error('Este e-mail já está cadastrado.');
      return d.session && d.user ? toUser(d.user) : null;
    },
    async signOut() {
      // 'local' funciona offline e não derruba os outros aparelhos
      await auth(() => client.auth.signOut({ scope: 'local' }));
    },
    async resetPassword(email) {
      await auth(() => client.auth.resetPasswordForEmail(email));
    },
    async pull(userId) {
      const { data, error } = await client.from('user_state').select('data, updated_at').eq('user_id', userId).maybeSingle();
      if (error) throw error;
      return data ? { data: data.data, updatedAt: data.updated_at } : null;
    },
    async push(userId, data, expected) {
      const row = { data, updated_at: new Date().toISOString() };
      if (expected === null) {
        const { error } = await client.from('user_state').insert({ user_id: userId, ...row });
        if (error && error.code === '23505') return false;
        if (error) throw error;
        return true;
      }
      const res = await client.from('user_state').update(row).eq('user_id', userId).eq('updated_at', expected).select('user_id');
      if (res.error) throw res.error;
      return Array.isArray(res.data) && res.data.length > 0;
    },
    async fetchContent() {
      const { data, error } = await client.rpc('get_content_bundle');
      if (error) throw error;
      return data;
    },
  };
}
