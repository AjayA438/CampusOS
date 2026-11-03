import React from 'react';
import { View, Text, Pressable } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { BookOpen, Home, CalendarDays } from 'lucide-react-native';
import { useTheme } from '../context/ThemeContext';

import DashboardScreen from '../pages/DashboardScreen';
import ClassroomScreen from '../pages/ClassroomScreen';
import ScheduleScreen from '../pages/ScheduleScreen';

const Tab = createBottomTabNavigator();

function TabIcon({ Icon, focused, label, raised }) {
  const { t } = useTheme();

  if (raised) {
    // Center "Home" button sits in a raised white circle notch.
    return (
      <View
        className="items-center justify-center rounded-full border-[3px] border-line"
        style={{
          width: 58,
          height: 58,
          marginTop: -30,
          backgroundColor: focused ? '#B7E4C7' : '#FFFFFF',
          shadowColor: '#081C15',
          shadowOpacity: 0.25,
          shadowRadius: 8,
          shadowOffset: { width: 0, height: 4 },
          elevation: 6,
        }}
      >
        <Icon size={26} color="#0F172A" strokeWidth={2.4} />
      </View>
    );
  }

  return (
    <View
      className="items-center justify-center rounded-full px-3 py-1"
      style={{ backgroundColor: focused ? '#D8F3DC' : 'transparent' }}
    >
      <Icon size={23} color={focused ? '#1B4332' : t.sub} strokeWidth={2.2} />
      <Text
        className="mt-0.5 text-[10.5px] font-bold"
        style={{ color: focused ? '#1B4332' : t.sub }}
      >
        {label}
      </Text>
    </View>
  );
}

/** Bottom nav: Classes (book) · Home (center, raised) · Calendar. */
export default function BottomTabs() {
  const { t } = useTheme();

  return (
    <Tab.Navigator
      initialRouteName="Home"
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: t.nav,
          borderTopWidth: 2,
          borderTopColor: t.line,
          height: 78,
          paddingTop: 8,
          paddingBottom: 14,
        },
        tabBarShowLabel: false,
      }}
    >
      <Tab.Screen
        name="Classes"
        component={ClassroomScreen}
        options={{
          tabBarAccessibilityLabel: 'Classes',
          tabBarIcon: ({ focused }) => <TabIcon Icon={BookOpen} focused={focused} label="Classes" />,
        }}
      />
      <Tab.Screen
        name="Home"
        component={DashboardScreen}
        options={{
          tabBarAccessibilityLabel: 'Home dashboard',
          tabBarIcon: ({ focused }) => <TabIcon Icon={Home} focused={focused} raised />,
        }}
      />
      <Tab.Screen
        name="Calendar"
        component={ScheduleScreen}
        options={{
          tabBarAccessibilityLabel: 'Calendar schedule',
          tabBarIcon: ({ focused }) => <TabIcon Icon={CalendarDays} focused={focused} label="Calendar" />,
        }}
      />
    </Tab.Navigator>
  );
}
