import React from 'react';
import Svg, { Polygon } from 'react-native-svg';
import { IconProps } from './BoltIcon';

export const PlayIcon: React.FC<IconProps> = ({ color, size = 20 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Polygon
      points="6,4 20,12 6,20"
      stroke={color}
      strokeWidth={2}
      strokeLinejoin="round"
    />
  </Svg>
);
