import React from 'react';
import Svg, { Path } from 'react-native-svg';

/**
 * Folded hands for the prayer reaction:
 * outlined by default, filled with JenLow magenta when selected.
 * The optional filled prop allows a non-magenta filled hands in static counters.
 */
export function PrayerIcon({
  size = 24,
  muted = false,
  active = false,
  filled = false,
  color,
}: {
  size?: number;
  muted?: boolean;
  active?: boolean;
  filled?: boolean;
  color?: string;
}) {
  const ink = active ? '#CB245C' : muted ? '#999' : (color || '#252525');
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 3.1c-1.1-.7-2.2.2-2.7 1.5L6 12.2c-.5 1.2-.6 2.4-.2 3.6L3.8 19l4 2.2 3.1-4.1c.7-.9 1.1-2 1.1-3.1V3.1ZM12 3.1c1.1-.7 2.2.2 2.7 1.5l3.3 7.6c.5 1.2.6 2.4.2 3.6l2 3.2-4 2.2-3.1-4.1c-.7-.9-1.1-2-1.1-3.1V3.1Z"
        stroke={ink}
        strokeWidth="1.55"
        strokeLinejoin="round"
        fill={active ? '#CB245C' : filled ? ink : 'none'}
      />
    </Svg>
  );
}
