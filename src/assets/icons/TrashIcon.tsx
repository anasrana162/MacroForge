import React from 'react';
import Svg, { Path, Polyline, Line } from 'react-native-svg';
import { IconProps } from './BoltIcon';

export const TrashIcon: React.FC<IconProps> = ({ color, size = 20 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Polyline points="3,6 5,6 21,6" stroke={color} strokeWidth={2} strokeLinecap="round" />
    <Path
      d="M19 6L18 20C18 21 17 22 16 22H8C7 22 6 21 6 20L5 6M10 11V17M14 11V17M9 6V4C9 3.4 9.4 3 10 3H14C14.6 3 15 3.4 15 4V6"
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);
