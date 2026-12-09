import React from 'react';
import Svg, { Path } from 'react-native-svg';
import { IconProps } from './BoltIcon';

export const ShieldIcon: React.FC<IconProps> = ({ color, size = 22 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path
      d="M12 3L4 6.5V11.5C4 16.5 7.4 20.7 12 22C16.6 20.7 20 16.5 20 11.5V6.5L12 3Z"
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);
