import React from 'react';
import { View, ActivityIndicator } from 'react-native';
import { NavigationContainer, DefaultTheme } from '@react-navigation/native';
import { createDrawerNavigator } from '@react-navigation/drawer';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import LoginScreen from '../pages/LoginScreen';
import ProfileScreen from '../pages/ProfileScreen';
import SettingsScreen from '../pages/SettingsScreen';
import ClassDetailScreen from '../pages/ClassDetailScreen';
import ClassFormScreen from '../pages/ClassFormScreen';
import BottomTabs from './BottomTabs';
import DrawerContent from './DrawerContent';

const Drawer = createDrawerNavigator();

/**
 * Route guards live here:
 *  - unauthenticated users always land on Login
 *  - role-restricted screens (ClassForm) redirect inside the screen itself
 */
export default function RootNavigator() {
  const { ready, user } = useAuth();
  const { t } = useTheme();

  if (!ready) {
    return (
      <View className="flex-1 items-center justify-center" style={{ backgroundColor: t.page }}>
        <ActivityIndicator size="large" color="#1B4332" />
      </View>
    );
  }

  if (!user) return <LoginScreen />;

  return (
    <NavigationContainer
      theme={{
        ...DefaultTheme,
        colors: {
          ...DefaultTheme.colors,
          primary: '#1B4332',
          background: t.page,
          card: t.bar,
          text: t.text,
          border: t.line,
        },
      }}
    >
      <Drawer.Navigator
        initialRouteName="Main"
        drawerContent={(props) => <DrawerContent {...props} />}
        screenOptions={{
          headerShown: false,
          drawerType: 'front',
          drawerStyle: { width: '76%', backgroundColor: '#FFFFFF' },
          overlayColor: 'rgba(22,36,28,0.5)',
          swipeEnabled: true,
        }}
      >
        <Drawer.Screen name="Main" component={BottomTabs} />
        <Drawer.Screen name="Profile" component={ProfileScreen} />
        <Drawer.Screen name="Settings" component={SettingsScreen} />
        <Drawer.Screen name="ClassDetail" component={ClassDetailScreen} />
        <Drawer.Screen name="ClassForm" component={ClassFormScreen} />
      </Drawer.Navigator>
    </NavigationContainer>
  );
}
