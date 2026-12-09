import React from 'react';
import Svg, { Line, Circle } from 'react-native-svg';
import { IconProps } from './BoltIcon';

export const SlidersIcon: React.FC<IconProps> = ({ color, size = 22 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Line x1="4" y1="6" x2="20" y2="6" stroke={color} strokeWidth={2} strokeLinecap="round" />
    <Circle cx="9" cy="6" r="2.2" fill={color} />
    <Line x1="4" y1="12" x2="20" y2="12" stroke={color} strokeWidth={2} strokeLinecap="round" />
    <Circle cx="15" cy="12" r="2.2" fill={color} />
    <Line x1="4" y1="18" x2="20" y2="18" stroke={color} strokeWidth={2} strokeLinecap="round" />
    <Circle cx="11" cy="18" r="2.2" fill={color} />
  </Svg>
);
