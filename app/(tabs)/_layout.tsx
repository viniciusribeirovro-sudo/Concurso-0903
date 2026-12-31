import { Tabs } from 'expo-router';
import { InTabsContext, TabBar } from '../../src/components';
import { useTheme } from '../../src/theme';

export default function TabsLayout() {
  const { colors } = useTheme();
  return (
    <InTabsContext.Provider value={true}>
      <Tabs
        screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.bg } }}
        tabBar={(props) => <TabBar {...props} />}
      >
        <Tabs.Screen name="index" options={{ title: 'Início' }} />
        <Tabs.Screen name="concursos" options={{ title: 'Concursos' }} />
        <Tabs.Screen name="questoes" options={{ title: 'Questões' }} />
        <Tabs.Screen name="simulados" options={{ title: 'Simulados' }} />
        <Tabs.Screen name="perfil" options={{ title: 'Perfil' }} />
      </Tabs>
    </InTabsContext.Provider>
  );
}
