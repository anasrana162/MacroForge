import React from 'react';
import Svg, { Line } from 'react-native-svg';
import { IconProps } from './BoltIcon';

export const ListIcon: React.FC<IconProps> = ({ color, size = 22 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Line x1="8" y1="6" x2="20" y2="6" stroke={color} strokeWidth={2} strokeLinecap="round" />
    <Line x1="8" y1="12" x2="20" y2="12" stroke={color} strokeWidth={2} strokeLinecap="round" />
    <Line x1="8" y1="18" x2="20" y2="18" stroke={color} strokeWidth={2} strokeLinecap="round" />
    <Line x1="4" y1="6" x2="4.01" y2="6" stroke={color} strokeWidth={2.5} strokeLinecap="round" />
    <Line x1="4" y1="12" x2="4.01" y2="12" stroke={color} strokeWidth={2.5} strokeLinecap="round" />
    <Line x1="4" y1="18" x2="4.01" y2="18" stroke={color} strokeWidth={2.5} strokeLinecap="round" />
  </Svg>
);
