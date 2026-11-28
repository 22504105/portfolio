import Svg, { Circle, Path } from 'react-native-svg';

import { useTheme } from '@/theme';

export type EntityKind = 'event' | 'task' | 'projectDeadline' | 'goalDeadline' | 'habit';

/** Colour + shape markers, so colour is never the only signal (SPEC §6.2). */
export function EntityMarker({ kind, size = 10 }: { kind: EntityKind; size?: number }) {
  const { colors } = useTheme();
  const s = size;
  const c = s / 2;
  return (
    <Svg width={s} height={s} accessibilityElementsHidden importantForAccessibility="no">
      {kind === 'event' ? <Circle cx={c} cy={c} r={c} fill={colors.rosewood} /> : null}
      {kind === 'task' ? (
        <Circle cx={c} cy={c} r={c - 0.75} fill="none" stroke={colors.text} strokeWidth={1.5} />
      ) : null}
      {kind === 'projectDeadline' ? (
        <Path
          d={`M${c} 0.75 L${s - 0.75} ${c} L${c} ${s - 0.75} L0.75 ${c} Z`}
          fill={colors.blush}
          stroke={colors.rosewood}
          strokeWidth={1}
        />
      ) : null}
      {kind === 'goalDeadline' ? (
        <Path
          d={`M${c} 0.75 L${s - 0.75} ${s - 0.75} L0.75 ${s - 0.75} Z`}
          fill={colors.misty}
          stroke={colors.text}
          strokeWidth={1}
        />
      ) : null}
      {kind === 'habit' ? (
        <Circle cx={c} cy={c} r={c - 1} fill="none" stroke={colors.sage} strokeWidth={2} />
      ) : null}
    </Svg>
  );
}
