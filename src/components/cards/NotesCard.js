import React from 'react';
import { View, Text, Pressable } from 'react-native';
import { CheckCircle2, Pencil } from 'lucide-react-native';
import { useTheme } from '../../context/ThemeContext';

/**
 * Dashboard "Notes" card — cream body with the thick-outlined pill header
 * from the design. Shows the most recent note, tap to edit inline.
 */
export default function NotesCard({ note, onEdit, onAdd }) {
  const { t } = useTheme();

  return (
    <View className="mb-5">
      {/* outlined pill header */}
      <View
        className="flex-row items-center self-start rounded-full border-[2.5px] px-4 py-2"
        style={{ borderColor: t.line, backgroundColor: t.card, marginLeft: 8 }}
      >
        <CheckCircle2 size={18} color="#1B4332" />
        <Text className="ml-2 text-[14px] font-bold" style={{ color: '#1B4332' }}>
          Notes
        </Text>
      </View>

      {/* body */}
      <Pressable
        onPress={note ? onEdit : onAdd}
        accessibilityRole="button"
        accessibilityLabel={note ? 'Edit your latest note' : 'Add a note'}
        className="-mt-3 rounded-3xl border-2 border-line px-5 pb-5 pt-6 active:opacity-95"
        style={{ backgroundColor: '#FFFFFF', shadowColor: '#081C15', shadowOpacity: 0.1, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 3 }}
      >
        <View className="flex-row items-start justify-between">
          <Text
            className="flex-1 text-[14.5px] leading-6"
            style={{ color: '#0F172A' }}
          >
            {note ? note.text : 'Tap here to write your first note…'}
          </Text>
          <View className="ml-3 rounded-full border-2 border-line bg-sagebg p-2">
            <Pencil size={15} color="#0F172A" />
          </View>
        </View>
      </Pressable>
    </View>
  );
}
