import React from 'react';
import Svg, { Path, Rect } from 'react-native-svg';
import { IconProps } from './BoltIcon';

interface BrandLogoIconProps extends IconProps {
  accentColor: string;
  bgColor?: string;
}

export const BrandLogoIcon: React.FC<BrandLogoIconProps> = ({
  color,
  accentColor,
  bgColor,
  size = 28,
}) => (
  <Svg width={size} height={size} viewBox="0 0 32 32" fill="none">
    {bgColor ? <Rect width="32" height="32" rx="8" fill={bgColor} /> : null}
    <Path
      d="M5.5 24.5V7.5H9.6L16 15.8L22.4 7.5H26.5V24.5H22.6V13.8L16 22.2L9.4 13.8V24.5H5.5Z"
      fill={color}
    />
    <Path
      d="M17.4 4.5L13.2 14.8H16.8L14.6 27.5L21.4 13.8H17.5L19.6 4.5H17.4Z"
      fill={accentColor}
    />
  </Svg>
);
