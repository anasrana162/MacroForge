import React from 'react';
import Svg, { Path } from 'react-native-svg';
import { IconProps } from './BoltIcon';

export const PinIcon: React.FC<IconProps> = ({ color, size = 18 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path
      d="M16 3L21 8L18 11L19 15L14 14L10 18L6 14L10 10L9 5L13 6L16 3Z"
      stroke={color}
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <Path d="M4 20L9 15" stroke={color} strokeWidth={1.9} strokeLinecap="round" />
  </Svg>
);
