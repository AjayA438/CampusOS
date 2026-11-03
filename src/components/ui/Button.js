import React from 'react';
import { Pressable, Text, ActivityIndicator, View } from 'react-native';

/**
 * Pill button. Variants: primary | outline | ghost | danger | light | butter
 */
export default function Button({
  label,
  onPress,
  variant = 'primary',
  loading,
  disabled,
  icon: Icon,
  className = '',
  small,
  ...props
}) {
  const isDisabled = disabled || loading;

  const variants = {
    primary: 'bg-forest',
    outline: 'bg-transparent border-2 border-line',
    ghost: 'bg-sagebg',
    danger: 'bg-danger',
    light: 'bg-white border-2 border-line',
    butter: 'bg-butter border-2 border-line',
  };

  const textColors = {
    primary: 'text-cream',
    outline: 'text-ink',
    ghost: 'text-forest',
    danger: 'text-white',
    light: 'text-ink',
    butter: 'text-ink',
  };

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      className={[
        'flex-row items-center justify-center rounded-2xl',
        small ? 'px-4 py-2.5' : 'px-6 py-4',
        variants[variant],
        isDisabled ? 'opacity-50' : 'active:opacity-85',
        className,
      ].join(' ')}
      {...props}
    >
      {loading ? (
        <ActivityIndicator
          color={variant === 'primary' || variant === 'danger' ? '#FFFFFF' : '#1B4332'}
        />
      ) : (
        <View className="flex-row items-center">
          {!!Icon && (
            <Icon
              size={small ? 15 : 18}
              color={
                variant === 'primary' || variant === 'danger' ? '#FFFFFF' : '#0F172A'
              }
              style={{ marginRight: 8 }}
            />
          )}
          <Text
            className={[
              'font-semibold',
              small ? 'text-[13px]' : 'text-[15px]',
              textColors[variant],
            ].join(' ')}
          >
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}
