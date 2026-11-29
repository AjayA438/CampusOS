/**
 * ============================================================================
 *  CAMPUSOS — FILE 7 OF 12: THE GATEKEEPER (which screen shows?)
 * ============================================================================
 *
 *  PLAIN ENGLISH: One question decides the entire screen tree:
 *
 *      Is the user logged in?
 *        ├─ not yet (ready=false)  → spinner
 *        ├─ no  (user=null)        → <LoginScreen />
 *        └─ yes                    → the real app (the Drawer)
 *
 *  This is called a "route guard" or "auth gate". It's why no screen ever
 *  needs to check "am I logged in?" — the gate already answered it.
 *
 *  NAVIGATION STRUCTURE (ONE navigator — the side drawer):
 *
 *    RootNavigator (this file)
 *      └── Drawer.Navigator              ← the slide-out "burger" menu
 *            ├── "Dashboard"   (initial)  ← was the Home tab
 *            ├── "Schedule"                ← was the Calendar tab
 *            ├── "Classroom"               ← was the Classes tab
 *            ├── "Profile"
 *            ├── "Settings"
 *            ├── "ClassDetail"  (reached from Classroom, needs classId)
 *            └── "ClassForm"    (reached from ClassDetail)
 *
 *  EVERY screen lives in the drawer — the burger menu is the only
 *  navigation. Tasks/Notes are not screens: they're modals opened by the
 *  floating action button (FAB).
 *
 *  Tapping a drawer item closes the burger automatically — see the
 *  explicit navigation.closeDrawer() in DrawerContent.js.
 *
 *  HOW NAVIGATION ACTUALLY WORKS: screens don't navigate by navigating.
 *  They set state — when AuthContext's `user` flips from null → object,
 *  THIS component re-renders and returns a completely different tree.
 *  React unmounts LoginScreen and mounts the navigator. Same idea as a
 *  train switch: change the track, the train goes elsewhere.
 */
import React from 'react';
import { View, ActivityIndicator } from 'react-native';
import { NavigationContainer, DefaultTheme } from '@react-navigation/native';
import { createDrawerNavigator } from '@react-navigation/drawer';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import LoginScreen from '../pages/LoginScreen';
import DashboardScreen from '../pages/DashboardScreen';
import ScheduleScreen from '../pages/ScheduleScreen';
import ClassroomScreen from '../pages/ClassroomScreen';
import ProfileScreen from '../pages/ProfileScreen';
import SettingsScreen from '../pages/SettingsScreen';
import ClassDetailScreen from '../pages/ClassDetailScreen';
import ClassFormScreen from '../pages/ClassFormScreen';
import DrawerContent from './DrawerContent';

const Drawer = createDrawerNavigator();

/**
 * Route guards live here:
 *  - unauthenticated users always land on Login
 *  - role-restricted screens (ClassForm) redirect inside the screen itself
 */
export default function RootNavigator() {
  // Pull the two values that decide everything:
  //   ready = boot finished?  user = who is logged in (null = nobody)
  const { ready, user } = useAuth();
  const { t } = useTheme(); // current theme colors (light/dark)

  // PHASE: still booting → spinner (never flash the login screen at a
  // user who is actually about to be restored as logged-in)
  if (!ready) {
    return (
      <View className="flex-1 items-center justify-center" style={{ backgroundColor: t.page }}>
        <ActivityIndicator size="large" color="#1B4332" />
      </View>
    );
  }

  // THE GATE: no user → the ONLY screen is Login. No drawer at all.
  if (!user) return <LoginScreen />;

  // Logged in → the real app. NavigationContainer is required by
  // react-navigation (it owns the URL/history); we override its default
  // theme so navigation elements (headers, links) match OUR palette.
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
        initialRouteName="Dashboard"
        drawerContent={(props) => <DrawerContent {...props} />}
        screenOptions={{
          headerShown: false,
          drawerType: 'front',
          drawerStyle: { width: '76%', backgroundColor: '#FFFFFF' },
          overlayColor: 'rgba(22,36,28,0.5)',
          swipeEnabled: true,
        }}
      >
        {/* The three former bottom-tab screens are now direct drawer
            routes — navigating to any of them switches screens AND the
            drawer router auto-closes the burger (route index changed).
            DrawerContent also calls closeDrawer() explicitly so tapping
            the CURRENT screen's entry still closes the menu. */}
        <Drawer.Screen name="Dashboard" component={DashboardScreen} />
        <Drawer.Screen name="Schedule" component={ScheduleScreen} />
        <Drawer.Screen name="Classroom" component={ClassroomScreen} />
        <Drawer.Screen name="Profile" component={ProfileScreen} />
        <Drawer.Screen name="Settings" component={SettingsScreen} />
        <Drawer.Screen name="ClassDetail" component={ClassDetailScreen} />
        <Drawer.Screen name="ClassForm" component={ClassFormScreen} />
      </Drawer.Navigator>
    </NavigationContainer>
  );
}
