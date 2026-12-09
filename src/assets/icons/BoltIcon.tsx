import React from 'react';
import Svg, { Path } from 'react-native-svg';

export interface IconProps {
  color: string;
  size?: number;
}

export const BoltIcon: React.FC<IconProps> = ({ color, size = 22 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path
      d="M13 2L4.5 13.5H11.5L10.5 22L19.5 10.5H12.5L13 2Z"
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);
