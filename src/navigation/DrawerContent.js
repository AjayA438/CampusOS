import React from 'react';
import { View, Text, Pressable } from 'react-native';
import { DrawerContentScrollView } from '@react-navigation/drawer';
import {
  LayoutDashboard, CalendarRange, BookOpen, User, Settings, LogOut,
} from 'lucide-react-native';
import Logo from '../components/layout/Logo';
import { useTheme } from '../context/ThemeContext';
import { useDialog } from '../context/DialogContext';
import { useAuth } from '../context/AuthContext';

/**
 * Left slide-in drawer: CampusOs wordmark, rule, big menu items, rule,
 * Logout. Tapping an item navigates and closes the drawer.
 *
 * WHY AN EXPLICIT closeDrawer(): react-navigation's DrawerRouter only
 * auto-closes when a NAVIGATE action changes the focused route index.
 * Two cases slip through:
 *   • tapping the entry for the screen you're ALREADY on (no change),
 *   • nested navigation (the old `Main` wrapper — route stayed put).
 * So every item runs `navigate()` then `closeDrawer()` — the second call
 * is a no-op if the router already closed it (closing is idempotent).
 */
export default function DrawerContent({ navigation }) {
  const { t } = useTheme();
  const { confirm } = useDialog();
  const { logout } = useAuth();

  /** Navigate to a drawer route, then always shut the burger menu. */
  const go = (fn) => {
    fn();
    navigation.closeDrawer();
  };

  const items = [
    { label: 'Dashboard', icon: LayoutDashboard, go: () => navigation.navigate('Dashboard') },
    { label: 'Schedule', icon: CalendarRange, go: () => navigation.navigate('Schedule') },
    { label: 'Classroom', icon: BookOpen, go: () => navigation.navigate('Classroom') },
    { label: 'Profile', icon: User, go: () => navigation.navigate('Profile') },
    { label: 'Settings', icon: Settings, go: () => navigation.navigate('Settings') },
  ];

  const handleLogout = async () => {
    const ok = await confirm({
      title: 'Log out?',
      message: 'You can log back in anytime with your ID and password.',
      confirmLabel: 'Log out',
      destructive: true,
    });
    if (ok) await logout();
  };

  return (
    <DrawerContentScrollView
      contentContainerStyle={{ flexGrow: 1 }}
      style={{ backgroundColor: '#FFFFFF' }}
    >
      <View className="flex-1 px-6 pt-4">
        <View className="flex-row items-center">
          <Logo size={44} />
          <Text className="ml-3 text-[22px] font-bold text-forest">CampusOs</Text>
        </View>

        <View className="my-5 h-0.5 w-full bg-line" />

        {items.map((item) => (
          <Pressable
            key={item.label}
            onPress={() => go(item.go)}
            accessibilityRole="button"
            accessibilityLabel={item.label}
            className="flex-row items-center rounded-2xl py-3 pl-1 active:bg-sagebg"
          >
            <item.icon size={20} color="#1B4332" />
            <Text className="ml-3 text-[20px] font-semibold text-forest">{item.label}</Text>
          </Pressable>
        ))}

        <View className="mt-auto mb-4">
          <View className="mb-4 h-0.5 w-full bg-line" />
          <Pressable
            onPress={handleLogout}
            accessibilityRole="button"
            accessibilityLabel="Log out"
            className="flex-row items-center rounded-2xl py-3 pl-1 active:bg-sagebg"
          >
            <LogOut size={20} color="#DC2626" />
            <Text className="ml-3 text-[20px] font-semibold text-danger">Logout</Text>
          </Pressable>
        </View>
      </View>
    </DrawerContentScrollView>
  );
}
