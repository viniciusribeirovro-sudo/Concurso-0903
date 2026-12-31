# Contrato entre agentes — APROVA+
Expo SDK 58 (estável; 59 ainda é beta), React Native 0.88, TypeScript estrito, Expo Router. pt-BR em toda a UI.
SEM acesso ao npm neste ambiente: não dá para instalar nada. O build real roda no GitHub Actions.
Não adicione dependências fora desta lista:
expo, expo-router, expo-status-bar, expo-constants, expo-linking, expo-splash-screen, expo-haptics,
expo-linear-gradient, react, react-native, react-native-reanimated, react-native-worklets,
react-native-gesture-handler, react-native-safe-area-context, react-native-screens, react-native-svg,
@expo/vector-icons (Feather), @react-native-async-storage/async-storage, @supabase/supabase-js, react-native-url-polyfill
Imports sempre relativos (sem alias).

## Donos (não edite pasta de outro)
- Banco: supabase/** e scripts/import-*.mjs
- Lógica: src/domain/** (types.ts já existe), src/data/**, tests/**
- Design: src/theme/**, src/components/**, app/_layout.tsx, app/(tabs)/**
- Fluxos: demais rotas em app/ (fora de (tabs) e _layout.tsx)
- Conteúdo: content/**
- APK: raiz (package.json, app.config.ts, eas.json, tsconfig.json, babel.config.js, .gitignore), assets/**, .github/**, README.md

## API de dados (src/data/store.tsx) — Lógica implementa, telas consomem
export function AppProvider({children}): JSX.Element
export function useApp(): {
  ready: boolean;
  content: ContentBundle; refreshContent(): Promise<void>;
  importQuestions(json: string): Promise<{added: number; errors: string[]}>;
  profile: Profile; updateProfile(p: Partial<Profile>): Promise<void>;
  auth: { configured: boolean; userEmail: string | null;
          signIn(email,password): Promise<void>; signUp(name,email,password): Promise<void>;
          signOut(): Promise<void>; resetPassword(email): Promise<void> };  // lançam Error com mensagem pt-BR
  themePref: 'system'|'light'|'dark'; setThemePref(v): void;
  stats: Stats;
  history: Session[];            // finalizadas, mais recente primeiro
  activeSession: Session | null;
  startSession(c: SessionConfig): Session;   // lança Error pt-BR se não houver questões
  answer(choice: Choice): void;  // questão atual
  goTo(index: number): void;
  tick(seconds: number): void;   // soma tempo de estudo da sessão/questão atual
  finishSession(): Session;
  resultOf(s: Session): SessionResult;
  favorites: string[]; toggleFavorite(id): void;
  reviewList: string[]; toggleReview(id): void;
  wrongIds: string[];
}
Funciona offline sem Supabase (auth.configured=false, progresso no aparelho).
Chaves: process.env.EXPO_PUBLIC_SUPABASE_URL e EXPO_PUBLIC_SUPABASE_ANON_KEY.
Conteúdo embutido: content/bundle.json (formato ContentBundle), sempre presente.

## Rotas (expo-router)
(tabs): index (Início), concursos, questoes (matérias e modos de estudo), simulados, perfil
Fluxos: /concurso/[id], /sessao (questão atual), /resultado/[id], /desempenho, /revisoes,
/simulado-novo (personalizado), /importar, /(auth)/entrar (login/cadastro)
Botões que iniciam estudo: startSession(...) e router.push('/sessao').

## UI (Design implementa em src/theme/index.ts e src/components/index.ts; Fluxos usa)
useTheme(): { dark:boolean; colors:{ bg, surface, surfaceAlt, text, textMuted, primary, accent, onAccent,
  success, successSoft, danger, dangerSoft, warning, border, heroGradient: readonly [string,string] };
  space:{xs:4,sm:8,md:16,lg:24,xl:32}; radius:{sm:10,md:16,lg:24,pill:999};
  type:{ display, title, heading, body, caption } (TextStyle) }
Componentes:
<Screen scroll?=true padded?=true footer?={node}>  (safe area, teclado)
<Header title subtitle? back?=boolean right?={node}/>
<AppText variant='display'|'title'|'heading'|'body'|'caption' muted? color? style?>
<Button title onPress variant?='primary'|'secondary'|'ghost'|'danger' icon?={FeatherName} disabled? loading?/>
<PressableScale onPress style? accessibilityLabel?>  (microinteração + haptic)
<ProgressBar value={0..1}/>  <ProgressRing value={0..1} size? stroke?>{centro}</ProgressRing>
<BarChart data={{label:string;value:number}[]} max?/>
<ListRow title subtitle? icon? right? onPress?/>
<Chip label selected? onPress?/>
<FadeIn delay?>  <EmptyState icon title message actionLabel? onAction?/>  <Field label ...TextInputProps/>
Todas as animações respeitam redução de movimento (useReducedMotion).
