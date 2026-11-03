import React from 'react';
import { View, Text } from 'react-native';

/** Cream stat tile used on the Profile hero card (Done / Due / Course). */
export default function StatCard({ value, label, tint }) {
  return (
    <View
      className="flex-1 items-center justify-between rounded-2xl border-2 border-line px-2 py-4"
      style={{ backgroundColor: tint || '#FFFFFF', minHeight: 96 }}
    >
      <Text
        className="text-[30px] font-extrabold leading-none"
        style={{ color: '#1B4332' }}
      >
        {String(value)}
      </Text>
      <Text className="mt-2 text-[13px] font-bold uppercase tracking-wide text-ink">
        {label}
      </Text>
    </View>
  );
}
