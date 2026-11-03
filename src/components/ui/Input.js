import React from 'react';
import { View, Text, TextInput } from 'react-native';
import { useTheme } from '../../context/ThemeContext';

/**
 * Labelled text field with inline error message.
 * `error` shows beneath the field in danger colour.
 */
export default function Input({
  label,
  error,
  className = '',
  style,
  ...props
}) {
  const { t } = useTheme();
  return (
    <View className={`mb-4 ${className}`}>
      {!!label && (
        <Text
          className="mb-1.5 text-[13px] font-semibold"
          style={{ color: t.text }}
        >
          {label}
        </Text>
      )}
      <TextInput
        placeholderTextColor="#64748B"
        accessibilityLabel={label}
        className="rounded-2xl border-2 px-4 py-3.5 text-[15px]"
        style={[
          {
            borderColor: error ? '#DC2626' : t.line + '55',
            backgroundColor: t.input,
            color: t.text,
          },
          style,
        ]}
        {...props}
      />
      {!!error && (
        <Text className="mt-1 text-[12px] font-medium text-danger">{error}</Text>
      )}
    </View>
  );
}
