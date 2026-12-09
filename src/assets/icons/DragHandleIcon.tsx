import React from 'react';
import Svg, { Circle } from 'react-native-svg';
import { IconProps } from './BoltIcon';

export const DragHandleIcon: React.FC<IconProps> = ({ color, size = 18 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Circle cx="9" cy="6" r="1.7" fill={color} />
    <Circle cx="15" cy="6" r="1.7" fill={color} />
    <Circle cx="9" cy="12" r="1.7" fill={color} />
    <Circle cx="15" cy="12" r="1.7" fill={color} />
    <Circle cx="9" cy="18" r="1.7" fill={color} />
    <Circle cx="15" cy="18" r="1.7" fill={color} />
  </Svg>
);
