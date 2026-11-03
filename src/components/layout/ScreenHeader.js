import React from 'react';
import { View, Text, Pressable, Image } from 'react-native';
import { ChevronLeft, User } from 'lucide-react-native';
import Logo from './Logo';
import { useTheme } from '../../context/ThemeContext';

/**
 * Top bar: logo (opens drawer) or back arrow, "Hi {firstName}!" with the
 * page label beneath, and a profile avatar button with a notification dot.
 */
export default function ScreenHeader({
  title,
  user,
  onMenu,
  onAvatar,
  onBack,
  alertCount = 0,
  notificationsOn = true,
}) {
  const { t } = useTheme();
  const firstName = (user?.name || 'there').split(' ')[0];
  const dot = notificationsOn && alertCount > 0;
  const initials = (user?.name || '?')
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <View
      className="flex-row items-center justify-between border-b-2 px-4 pb-3 pt-3"
      style={{ backgroundColor: t.bar, borderColor: t.line }}
    >
      <View className="flex-row items-center" style={{ minWidth: 0 }}>
        {onBack ? (
          <Pressable
            onPress={onBack}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            className="mr-2 rounded-full p-1 active:opacity-70"
          >
            <ChevronLeft size={26} color={t.text} />
          </Pressable>
        ) : (
          <View className="mr-3">
            <Logo size={42} onPress={onMenu} />
          </View>
        )}

        <View style={{ minWidth: 0 }}>
          <Text
            numberOfLines={1}
            className="text-[21px] font-bold leading-tight"
            style={{ color: '#1B4332' }}
          >
            Hi {firstName}!
          </Text>
          <Text
            numberOfLines={1}
            className="text-[13px] font-semibold uppercase tracking-wide"
            style={{ color: t.sub }}
          >
            {title}
          </Text>
        </View>
      </View>

      <Pressable
        onPress={onAvatar}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel="Open profile"
        className="relative items-center justify-center rounded-full border-2 active:opacity-80"
        style={{
          width: 44,
          height: 44,
          borderColor: t.line,
          backgroundColor: '#D8F3DC',
        }}
      >
        {user?.avatar ? (
          <Image
            source={{ uri: user.avatar }}
            style={{ width: 40, height: 40, borderRadius: 20 }}
          />
        ) : (
          <Text className="text-[14px] font-bold text-forest">{initials}</Text>
        )}

        {dot && (
          <View
            accessibilityLabel={`${alertCount} tasks due`}
            className="absolute -right-1 -top-1 h-5 min-w-5 items-center justify-center rounded-full border-2 px-1"
            style={{
              backgroundColor: '#DC2626',
              borderColor: t.bar,
            }}
          >
            <Text className="text-[10px] font-bold text-white">
              {alertCount > 9 ? '9+' : alertCount}
            </Text>
          </View>
        )}
      </Pressable>
    </View>
  );
}
