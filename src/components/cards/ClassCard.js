import React from 'react';
import { View, Text, Pressable } from 'react-native';
import { Copy, Hash } from 'lucide-react-native';
import { useTheme } from '../../context/ThemeContext';

const DAY_ABBR = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/**
 * Classroom card from the design: outlined professor strip → huge cream
 * course name → room + term footer. Faculty see the join code row.
 */
export default function ClassCard({ cls, professorName, onPress, onCopyCode, showCode }) {
  const { t } = useTheme();

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Open ${cls.courseName}`}
      className="mb-5 overflow-hidden rounded-3xl border-2 border-line active:opacity-95"
      style={{
        backgroundColor: '#1B4332',
        shadowColor: '#081C15',
        shadowOpacity: 0.18,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 5 },
        elevation: 4,
      }}
    >
      {/* professor strip */}
      <View
        className="self-stretch border-b-[2.5px] border-line px-4 py-2.5"
        style={{ backgroundColor: '#2D6A4F' }}
      >
        <Text
          numberOfLines={1}
          className="text-[15px] font-extrabold uppercase tracking-wide"
          style={{ color: '#FFFFFF' }}
        >
          {professorName || 'Professor TBA'}
        </Text>
      </View>

      {/* course name */}
      <View className="px-4 pb-4 pt-5">
        <Text
          className="text-[30px] font-extrabold uppercase leading-9"
          style={{ color: '#FFFFFF' }}
          numberOfLines={2}
        >
          {cls.courseName}
        </Text>
        <Text
          className="mt-1 text-[12.5px] font-semibold"
          style={{ color: '#F1F7F2' }}
        >
          {cls.days.map((d) => DAY_ABBR[d - 1]).join(' · ')}
        </Text>
      </View>

      {/* room | term footer */}
      <View className="flex-row items-center justify-between px-4 pb-3">
        <Text className="text-[12.5px] font-bold uppercase" style={{ color: '#FFFFFF' }}>
          {cls.room}
        </Text>
        <Text className="text-[12.5px] font-semibold" style={{ color: '#FFFFFF' }}>
          {cls.term}
        </Text>
      </View>

      {/* join code (faculty) */}
      {showCode && (
        <Pressable
          onPress={onCopyCode}
          accessibilityRole="button"
          accessibilityLabel={`Copy join code ${cls.joinCode}`}
          className="flex-row items-center justify-between border-t-2 border-line px-4 py-2.5"
          style={{ backgroundColor: '#B7E4C7' }}
        >
          <View className="flex-row items-center">
            <Hash size={15} color="#0F172A" />
            <Text className="ml-1.5 text-[13px] font-extrabold tracking-widest text-ink">
              {cls.joinCode}
            </Text>
          </View>
          <View className="flex-row items-center">
            <Text className="mr-1.5 text-[12px] font-bold text-ink">Copy</Text>
            <Copy size={14} color="#0F172A" />
          </View>
        </Pressable>
      )}
    </Pressable>
  );
}
