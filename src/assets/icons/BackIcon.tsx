import React from 'react';
import Svg, { Polyline, Line } from 'react-native-svg';
import { IconProps } from './BoltIcon';

export const BackIcon: React.FC<IconProps> = ({ color, size = 22 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Line x1="19" y1="12" x2="5" y2="12" stroke={color} strokeWidth={2} strokeLinecap="round" />
    <Polyline
      points="12,19 5,12 12,5"
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);
