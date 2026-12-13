import { useEffect } from "react";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { View, ActivityIndicator, StyleSheet } from "react-native";
import { useFonts } from "expo-font";
import { useSelector } from "@legendapp/state/react";
import { initAuth, auth$ } from "../src/lib/auth";
import { profile$, is_ready$ } from "../src/lib/store";
import { GymProvider } from "../src/hooks/useGym";
import { colors } from "../src/theme";

function RootNavigator() {
  const isReady = useSelector(is_ready$);
  const uid = useSelector(auth$.uid);
  const profile = useSelector(profile$);

  if (!isReady) {
    return (
      <View style={splashStyles.container}>
        <ActivityIndicator size="large" color={colors.accent} />
      </View>
    );
  }

  const needsAuth = uid === null;
  const needsOnboarding = !needsAuth && (profile === undefined || profile?.onboarding_complete === false);
  const ready = !needsAuth && !needsOnboarding;

  return (
    <GymProvider uid={uid}>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="auth" redirect={!needsAuth} />
        <Stack.Screen name="onboarding" redirect={!needsOnboarding} />
        <Stack.Screen name="(tabs)" redirect={!ready} />
        <Stack.Screen
          name="workout"
          options={{ presentation: "fullScreenModal", gestureEnabled: false }}
          redirect={!ready}
        />
      </Stack>
    </GymProvider>
  );
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    "Anton_400Regular": require("../assets/fonts/Anton_400Regular.ttf"),
    "BebasNeue_400Regular": require("../assets/fonts/BebasNeue_400Regular.ttf"),
    "PlusJakartaSans_400Regular": require("../assets/fonts/PlusJakartaSans_400Regular.ttf"),
    "PlusJakartaSans_500Medium": require("../assets/fonts/PlusJakartaSans_500Medium.ttf"),
    "PlusJakartaSans_600SemiBold": require("../assets/fonts/PlusJakartaSans_600SemiBold.ttf"),
    "PlusJakartaSans_700Bold": require("../assets/fonts/PlusJakartaSans_700Bold.ttf"),
    "SpaceGrotesk_400Regular": require("../assets/fonts/SpaceGrotesk_400Regular.ttf"),
    "SpaceGrotesk_500Medium": require("../assets/fonts/SpaceGrotesk_500Medium.ttf"),
    "SpaceGrotesk_600SemiBold": require("../assets/fonts/SpaceGrotesk_600SemiBold.ttf"),
    "SpaceGrotesk_700Bold": require("../assets/fonts/SpaceGrotesk_700Bold.ttf"),
    "JetBrainsMono_400Regular": require("../assets/fonts/JetBrainsMono_400Regular.ttf"),
    "JetBrainsMono_500Medium": require("../assets/fonts/JetBrainsMono_500Medium.ttf"),
    "JetBrainsMono_700Bold": require("../assets/fonts/JetBrainsMono_700Bold.ttf"),
  });

  useEffect(() => {
    let unsubscribe: (() => void) | undefined;
    initAuth().then((unsub) => {
      unsubscribe = unsub;
    });
    return () => {
      unsubscribe?.();
    };
  }, []);

  if (!fontsLoaded) {
    return (
      <View style={splashStyles.container}>
        <ActivityIndicator size="large" color={colors.accent} />
      </View>
    );
  }

  return <RootNavigator />;
}

const splashStyles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
    justifyContent: "center",
    alignItems: "center",
  },
});
