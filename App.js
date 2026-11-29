/**
 * ============================================================================
 *  CAMPUSOS — FILE 2 OF 12: THE PROVIDER "ONION"
 * ============================================================================
 *
 *  PLAIN ENGLISH: This file wraps the whole app in layers of "providers".
 *  A Provider is just a React component that makes something available to
 *  EVERY component underneath it — without passing props down by hand.
 *
 *  ANALOGY — getting dressed in layers:
 *    You put on clothes in an order, and each layer serves everyone outside.
 *    Here the app puts on layers in this exact order (OUTSIDE → IN):
 *
 *    ┌─ GestureHandlerRootView ── lets every child use swipe gestures
 *    │ ┌─ SafeAreaProvider ────── keeps UI away from notches/camera holes
 *    │ │ ┌─ ThemeProvider ─────── gives colors (light/dark) to all screens
 *    │ │ │ ┌─ AuthProvider ────── gives { user, login, logout } to all
 *    │ │ │ │ ┌─ DialogProvider ── gives confirm/alert dialogs to all
 *    │ │ │ │ │
 *    │ │ │ │ │   <RootNavigator />  ← THE ACTUAL APP (screens)
 *    │ │ │ │ │   <Toast />          ← pop-up messages
 *    │ │ │ │ └─────────────────────
 *
 *  WHY NESTING MATTERS: the order is not random. AuthProvider sits INSIDE
 *  ThemeProvider because auth screens render with theme colors. DialogProvider
 *  is innermost so dialogs can use auth (e.g. "log out?" needs the user).
 *  If you swap layers, something deeper loses access to what it needs.
 *
 *  ALSO HERE: font loading. The app uses the Poppins font; until it's loaded
 *  we show a spinner instead of the app, so users never see unstyled text
 *  flash on screen (the "FOUT" problem).
 */
import React from 'react';
import { View, Text, ActivityIndicator } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';
import {
  useFonts,
  Poppins_400Regular,
  Poppins_500Medium,
  Poppins_600SemiBold,
  Poppins_700Bold,
} from '@expo-google-fonts/poppins';

import './global.css';
import { AuthProvider } from './src/context/AuthContext';
import { ThemeProvider } from './src/context/ThemeContext';
import { DialogProvider } from './src/context/DialogContext';
import RootNavigator from './src/navigation/RootNavigator';

/** Cream toast card with a coloured accent dot (design palette). */
function ToastCard({ text1, text2, dotColor, ringColor }) {
  return (
    <View className="mx-4 w-[92%] flex-row items-center rounded-2xl border border-line bg-cream px-4 py-3 shadow-soft">
      <View
        className="h-9 w-9 items-center justify-center rounded-full"
        style={{ backgroundColor: ringColor }}
      >
        <View className="h-3 w-3 rounded-full" style={{ backgroundColor: dotColor }} />
      </View>
      <View className="ml-3 flex-1">
        {!!text1 && (
          <Text className="text-[14px] font-bold text-ink" numberOfLines={1}>
            {text1}
          </Text>
        )}
        {!!text2 && (
          <Text className="mt-0.5 text-[12.5px] text-muted" numberOfLines={3}>
            {text2}
          </Text>
        )}
      </View>
    </View>
  );
}

const toastConfig = {
  success: (props) => <ToastCard {...props} dotColor="#1B4332" ringColor="#F1F7F2" />,
  error: (props) => <ToastCard {...props} dotColor="#DC2626" ringColor="#FEE2E2" />,
  info: (props) => <ToastCard {...props} dotColor="#F59E0B" ringColor="#B7E4C7" />,
};

export default function App() {
  // Load 4 weights of Poppins (regular → bold). useFonts returns
  // [fontsLoaded, error]. fontsLoaded === false means "keep waiting".
  const [fontsLoaded] = useFonts({
    Poppins_400Regular,
    Poppins_500Medium,
    Poppins_600SemiBold,
    Poppins_700Bold,
  });

  // Gate: don't render ANY app UI until fonts are ready.
  // (A plain <View> spinner — this code runs before the providers exist.)
  if (!fontsLoaded) {
    return (
      <View className="flex-1 items-center justify-center bg-sagebg">
        <ActivityIndicator size="large" color="#1B4332" />
      </View>
    );
  }

  // ── THE PROVIDER ONION (outer → inner). Each layer adds a superpower
  //    that every screen below can use via a custom hook:
  //      ThemeProvider  → useTheme()   (colors)
  //      AuthProvider   → useAuth()    (user, login, logout)
  //      DialogProvider → useDialog()  (confirm boxes, alerts)
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider>
          <AuthProvider>
            <DialogProvider>
              <View className="flex-1 bg-sagebg">
                <StatusBar style="dark" backgroundColor="#FFFFFF" />
                {/* The real app: decides Login vs main tabs (file 7) */}
                <RootNavigator />
                {/* Global toast system — any screen can call
                    toast('Saved!') via src/utils/toast.js */}
                <Toast
                  position="top"
                  topOffset={60}
                  visibilityTime={2600}
                  config={toastConfig}
                />
              </View>
            </DialogProvider>
          </AuthProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
