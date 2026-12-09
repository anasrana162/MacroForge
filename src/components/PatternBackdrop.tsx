import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, Line, Pattern, Rect } from 'react-native-svg';
import { useStyles } from '../hooks/useStyles';

interface PatternBackdropProps {
  variant?: 'dots' | 'diagonal' | 'grid';
  accentCorner?: boolean;
}

export const PatternBackdrop: React.FC<PatternBackdropProps> = ({
  variant = 'dots',
  accentCorner = false,
}) => {
  const { colors } = useStyles(() => ({}));
  const patternId = `mf_pat_${variant}`;

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width="100%" height="100%">
        <Defs>
          {variant === 'dots' ? (
            <Pattern
              id={patternId}
              width="18"
              height="18"
              patternUnits="userSpaceOnUse">
              <Circle cx="2.5" cy="2.5" r="1.2" fill={colors.patternDot} />
            </Pattern>
          ) : variant === 'diagonal' ? (
            <Pattern
              id={patternId}
              width="14"
              height="14"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)">
              <Line
                x1="0"
                y1="0"
                x2="0"
                y2="14"
                stroke={colors.patternLine}
                strokeWidth="1.5"
              />
            </Pattern>
          ) : (
            <Pattern
              id={patternId}
              width="24"
              height="24"
              patternUnits="userSpaceOnUse">
              <Line
                x1="0"
                y1="0"
                x2="24"
                y2="0"
                stroke={colors.patternLine}
                strokeWidth="1"
              />
              <Line
                x1="0"
                y1="0"
                x2="0"
                y2="24"
                stroke={colors.patternLine}
                strokeWidth="1"
              />
            </Pattern>
          )}
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${patternId})`} />
        {accentCorner ? (
          <>
            <Rect x="0" y="0" width="4" height="44" fill={colors.primary} />
            <Rect x="0" y="0" width="44" height="3" fill={colors.primary} />
          </>
        ) : null}
      </Svg>
    </View>
  );
};
