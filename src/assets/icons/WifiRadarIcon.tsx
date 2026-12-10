import React from 'react';
import Svg, { Circle, Path } from 'react-native-svg';
import { IconProps } from './BoltIcon';

export const WifiRadarIcon: React.FC<IconProps> = ({ color, size = 20 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path
      d="M2.5 9.5C5.2 6.8 8.4 5.5 12 5.5C15.6 5.5 18.8 6.8 21.5 9.5"
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
    />
    <Path
      d="M5.8 13C7.5 11.3 9.6 10.4 12 10.4C14.4 10.4 16.5 11.3 18.2 13"
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
    />
    <Path
      d="M9 16.3C9.8 15.5 10.8 15.1 12 15.1C13.2 15.1 14.2 15.5 15 16.3"
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
    />
    <Circle cx={12} cy={19.3} r={1.6} fill={color} />
  </Svg>
);
