import React from 'react';
import { View, Text, Pressable, Image } from 'react-native';

/**
 * Rounded-square CampusOs logo — the supplied CS-leaf mark on a white
 * plate with the app's signature dark outline. Used in the header, the
 * drawer and on the login screen.
 */
export default function Logo({ size = 44, onPress, withWordmark }) {
  const radius = size * 0.3;

  const square = (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        backgroundColor: '#FFFFFF',
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 2,
        borderColor: '#0F172A',
        overflow: 'hidden',
      }}
    >
      <Image
        source={require('../../../assets/logo.png')}
        style={{ width: size * 0.84, height: size * 0.84 }}
        resizeMode="contain"
        accessibilityLabel="CampusOs logo"
      />
    </View>
  );

  if (!onPress) {
    return (
      <View className="flex-row items-center">
        {square}
        {withWordmark && (
          <Text className="ml-2.5 text-[20px] font-bold text-forest">CampusOs</Text>
        )}
      </View>
    );
  }

  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel="Open menu"
      activeOpacity={0.8}
    >
      {square}
    </Pressable>
  );
}
