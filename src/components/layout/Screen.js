import React from 'react';
import { View, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ScreenHeader from './ScreenHeader';
import Watermark from './Watermark';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { alertCount } from '../../services/tasks';
import { getSettings } from '../../services/settings';
import { todayISO } from '../../utils/dates';

/**
 * Standard page frame: safe-area top, top bar, watermark behind the
 * content, and a scrollable body. Optional `fab` floats above the bottom
 * edge (there is no bottom tab bar — the drawer is the only navigation).
 */
export default function Screen({
  title,
  onMenu,
  onBack,
  onAvatar,
  scroll = true,
  contentClassName = '',
  children,
  fab,
}) {
  const insets = useSafeAreaInsets();
  const { t } = useTheme();
  const { user } = useAuth();
  const settings = getSettings();
  const dots = user ? alertCount(user, todayISO()) : 0;

  const header = (
    <ScreenHeader
      title={title}
      user={user}
      onMenu={onMenu}
      onBack={onBack}
      onAvatar={onAvatar}
      alertCount={dots}
      notificationsOn={settings.notifications}
    />
  );

  const body = (
    <View className="relative flex-1">
      <Watermark />
      <View className={`relative flex-1 ${contentClassName}`}>
        {scroll ? (
          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: 40, flexGrow: 1 }}
          >
            {children}
          </ScrollView>
        ) : (
          children
        )}
      </View>
      {fab}
    </View>
  );

  return (
    <View
      className="flex-1"
      style={{ backgroundColor: t.page, paddingTop: insets.top }}
    >
      {header}
      {body}
    </View>
  );
}
