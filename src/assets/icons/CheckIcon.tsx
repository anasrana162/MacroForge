import React from 'react';
import Svg, { Polyline } from 'react-native-svg';
import { IconProps } from './BoltIcon';

export const CheckIcon: React.FC<IconProps> = ({ color, size = 20 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Polyline
      points="20,6 9,17 4,12"
      stroke={color}
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);
