import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { AppState } from 'react-native';
import bundle from '../../content/bundle.json';
import type { Choice, ContentBundle, Profile, Session, SessionConfig, SessionResult, Stats } from '../domain/types';
import { createController, type ThemePref } from './controller';
import { createRemote } from './supabase';

export interface AppApi {
  ready: boolean;
  content: ContentBundle;
  refreshContent(): Promise<void>;
  importQuestions(json: string): Promise<{ added: number; errors: string[] }>;
  profile: Profile;
  updateProfile(p: Partial<Profile>): Promise<void>;
  auth: {
    configured: boolean;
    userEmail: string | null;
    signIn(email: string, password: string): Promise<void>;
    signUp(name: string, email: string, password: string): Promise<void>;
    signOut(): Promise<void>;
    resetPassword(email: string): Promise<void>;
  };
  themePref: ThemePref;
  setThemePref(v: ThemePref): void;
  stats: Stats;
  history: Session[];
  activeSession: Session | null;
  startSession(c: SessionConfig): Session;
  answer(choice: Choice): void;
  goTo(index: number): void;
  tick(seconds: number): void;
  finishSession(): Session;
  resultOf(s: Session): SessionResult;
  favorites: string[];
  toggleFavorite(id: string): void;
  reviewList: string[];
  toggleReview(id: string): void;
  wrongIds: string[];
}

const Ctx = createContext<AppApi | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [app] = useState(() => createController({ kv: AsyncStorage, bundled: bundle, remote: createRemote() }));
  const snap = useSyncExternalStore(app.subscribe, app.getSnapshot, app.getSnapshot);

  useEffect(() => {
    void app.init();
    const stopAuth = app.watchAuth();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void app.sync();
      else void app.flush().then(() => app.sync());
    });
    return () => {
      stopAuth();
      sub.remove();
      void app.flush();
    };
  }, [app]);

  const value = useMemo<AppApi>(() => {
    const { userEmail, ...data } = snap;
    return {
      ...data,
      auth: { ...app.auth, userEmail },
      refreshContent: app.refreshContent,
      importQuestions: app.importQuestions,
      updateProfile: app.updateProfile,
      setThemePref: app.setThemePref,
      startSession: app.startSession,
      answer: app.answer,
      goTo: app.goTo,
      tick: app.tick,
      finishSession: app.finishSession,
      resultOf: app.resultOf,
      toggleFavorite: app.toggleFavorite,
      toggleReview: app.toggleReview,
    };
  }, [app, snap]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppApi {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp precisa estar dentro de <AppProvider>.');
  return v;
}
