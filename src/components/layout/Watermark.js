import React from 'react';
import { View, StyleSheet } from 'react-native';
import Svg, { Circle, Path, G, Text as SvgText, Ellipse } from 'react-native-svg';

/**
 * Neutral school-emblem watermark (generic placeholder — NOT any official
 * seal): twin rings, an open book, laurel sprigs and "EST. 1995".
 * Rendered faint and centered behind page content.
 */
export default function Watermark({ size = 300 }) {
  return (
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFillObject, styles.wrap]}
      accessibilityElementsHidden
      importantForAccessibility="no"
    >
      <Svg width={size} height={size} viewBox="0 0 200 200">
        <G opacity="1">
          {/* rings */}
          <Circle cx="100" cy="100" r="94" stroke="#B45309" strokeWidth="5" fill="none" />
          <Circle cx="100" cy="100" r="84" stroke="#74C69D" strokeWidth="2" fill="none" />
          <Circle cx="100" cy="100" r="70" stroke="#74C69D" strokeWidth="1.5" fill="none" />

          {/* upper arc text */}
          <SvgText
            x="100"
            y="46"
            fill="#94A3B8"
            fontSize="13"
            fontWeight="bold"
            textAnchor="middle"
            letterSpacing="2"
          >
            CAMPUS
          </SvgText>
          <SvgText
            x="100"
            y="171"
            fill="#94A3B8"
            fontSize="10"
            textAnchor="middle"
            letterSpacing="1.5"
          >
            EST. 1995
          </SvgText>

          {/* open book */}
          <Path
            d="M55 95 Q75 82 98 92 Q121 82 145 95 L145 128 Q121 116 98 126 Q75 116 55 128 Z"
            fill="#FFFFFF"
            stroke="#0F172A"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <Path d="M98 92 L98 126" stroke="#0F172A" strokeWidth="3" />
          <Path d="M66 101 Q80 94 92 99" stroke="#74C69D" strokeWidth="2" fill="none" />
          <Path d="M66 110 Q80 104 92 108" stroke="#74C69D" strokeWidth="2" fill="none" />
          <Path d="M104 99 Q116 94 134 101" stroke="#74C69D" strokeWidth="2" fill="none" />
          <Path d="M104 108 Q116 104 134 110" stroke="#74C69D" strokeWidth="2" fill="none" />

          {/* laurel sprigs */}
          <Path d="M40 138 Q52 152 74 158" stroke="#74C69D" strokeWidth="3" fill="none" strokeLinecap="round" />
          <Ellipse cx="46" cy="142" rx="7" ry="3.5" fill="#74C69D" transform="rotate(-30 46 142)" />
          <Ellipse cx="56" cy="150" rx="7" ry="3.5" fill="#74C69D" transform="rotate(-20 56 150)" />
          <Ellipse cx="67" cy="156" rx="7" ry="3.5" fill="#74C69D" transform="rotate(-10 67 156)" />
          <Path d="M160 138 Q148 152 126 158" stroke="#74C69D" strokeWidth="3" fill="none" strokeLinecap="round" />
          <Ellipse cx="154" cy="142" rx="7" ry="3.5" fill="#74C69D" transform="rotate(30 154 142)" />
          <Ellipse cx="144" cy="150" rx="7" ry="3.5" fill="#74C69D" transform="rotate(20 144 150)" />
          <Ellipse cx="133" cy="156" rx="7" ry="3.5" fill="#74C69D" transform="rotate(10 133 156)" />
        </G>
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
    opacity: 0.14,
  },
});
