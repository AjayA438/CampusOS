import React from 'react';
import { View, Text } from 'react-native';
import { useTheme } from '../../context/ThemeContext';

/** Friendly empty state with an icon slot and optional action. */
export default function EmptyState({ icon: Icon, title, message, children }) {
  const { t } = useTheme();
  return (
    <View
      className="items-center rounded-3xl border-2 border-dashed px-6 py-8"
      style={{ borderColor: t.line + '44', backgroundColor: t.card + 'CC' }}
    >
      {!!Icon && (
        <View
          className="mb-3 h-14 w-14 items-center justify-center rounded-full"
          style={{ backgroundColor: '#F1F7F2' }}
        >
          <Icon size={26} color="#1B4332" />
        </View>
      )}
      <Text className="text-center text-[15px] font-bold" style={{ color: t.text }}>
        {title}
      </Text>
      {!!message && (
        <Text
          className="mt-1.5 text-center text-[13px] leading-5"
          style={{ color: t.sub }}
        >
          {message}
        </Text>
      )}
      {!!children && <View className="mt-4 w-full">{children}</View>}
    </View>
  );
}
