import React from 'react';
import Svg, { Polyline, Line } from 'react-native-svg';
import { IconProps } from './BoltIcon';

export const TerminalIcon: React.FC<IconProps> = ({ color, size = 22 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Polyline
      points="4,17 10,11 4,5"
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <Line x1="12" y1="19" x2="20" y2="19" stroke={color} strokeWidth={2} strokeLinecap="round" />
  </Svg>
);
