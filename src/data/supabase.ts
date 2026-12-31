import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState } from 'react-native';
import { supabaseRemote, type Remote } from './remote';

/** null quando não há chaves: o app funciona só no aparelho. */
export function createRemote(): Remote | null {
  // referência literal: o Expo substitui estas variáveis no build
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  try {
    const client = createClient(url, key, {
      auth: { storage: AsyncStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
    });
    AppState.addEventListener('change', (s) => {
      if (s === 'active') void client.auth.startAutoRefresh();
      else void client.auth.stopAutoRefresh();
    });
    return supabaseRemote(client);
  } catch (e) {
    console.warn('Supabase mal configurado; seguindo sem login', e);
    return null;
  }
}
