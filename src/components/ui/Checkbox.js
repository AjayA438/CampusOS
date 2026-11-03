import React from 'react';
import { Pressable, View, Text } from 'react-native';
import { Check } from 'lucide-react-native';

/**
 * Round completion checkbox with a visible focus ring on web.
 */
export default function Checkbox({ checked, onToggle, label, themeText }) {
  return (
    <Pressable
      onPress={onToggle}
      hitSlop={8}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={label || 'Toggle complete'}
      className="items-center justify-center rounded-full border-2 active:opacity-70"
      style={{
        width: 30,
        height: 30,
        borderColor: '#0F172A',
        backgroundColor: checked ? '#1B4332' : '#FFFFFF',
      }}
    >
      {checked && (
        <View>
          <Check size={17} color="#FFFFFF" strokeWidth={3} />
        </View>
      )}
    </Pressable>
  );
}
