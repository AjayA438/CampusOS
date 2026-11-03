import React from 'react';
import { View, Text, Pressable } from 'react-native';
import { Trash2, Megaphone } from 'lucide-react-native';
import { useTheme } from '../../context/ThemeContext';

/** Announcement row — author line, text, delete for the author. */
export default function AnnouncementItem({ item, authorName, canDelete, onDelete }) {
  const { t } = useTheme();
  const when = new Date(item.createdAt).toLocaleDateString('en-US', {
    day: 'numeric',
    month: 'short',
  });

  return (
    <View
      className="mb-3 rounded-2xl border-2 px-4 py-3"
      style={{ borderColor: t.line + '55', backgroundColor: t.card }}
    >
      <View className="flex-row items-center justify-between">
        <View className="flex-row items-center" style={{ minWidth: 0 }}>
          <Megaphone size={14} color="#1B4332" />
          <Text
            numberOfLines={1}
            className="ml-1.5 text-[12.5px] font-bold"
            style={{ color: '#1B4332' }}
          >
            {authorName || 'Faculty'}
          </Text>
          <Text className="ml-2 text-[11.5px]" style={{ color: t.sub }}>
            {when}
          </Text>
        </View>
        {canDelete && (
          <Pressable
            onPress={onDelete}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Delete announcement"
            className="rounded-full p-1.5 active:opacity-70"
          >
            <Trash2 size={15} color="#DC2626" />
          </Pressable>
        )}
      </View>
      <Text className="mt-1.5 text-[14px] leading-5" style={{ color: t.text }}>
        {item.text}
      </Text>
    </View>
  );
}
