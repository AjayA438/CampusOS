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
    <View className="mx-4 w-[92%] flex-row items-center rounded-2xl border-2 border-line bg-cream px-4 py-3 shadow-soft">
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
  const [fontsLoaded] = useFonts({
    Poppins_400Regular,
    Poppins_500Medium,
    Poppins_600SemiBold,
    Poppins_700Bold,
  });

  if (!fontsLoaded) {
    return (
      <View className="flex-1 items-center justify-center bg-sagebg">
        <ActivityIndicator size="large" color="#1B4332" />
      </View>
    );
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider>
          <AuthProvider>
            <DialogProvider>
              <View className="flex-1 bg-sagebg">
                <StatusBar style="dark" backgroundColor="#FFFFFF" />
                <RootNavigator />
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
