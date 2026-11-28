import { Text as RNText, type TextProps as RNTextProps } from 'react-native';

import { maxFontScale, useTheme, type ColorKey, type TypographyVariant } from '@/theme';

type TextColor = Extract<
  ColorKey,
  | 'text'
  | 'textSecondary'
  | 'primary'
  | 'onPrimary'
  | 'sageDeep'
  | 'mistyDeep'
  | 'rosewood'
  | 'error'
  | 'warning'
  | 'disabledText'
  | 'bg'
>;

export type TextProps = RNTextProps & {
  variant?: TypographyVariant;
  color?: TextColor;
  align?: 'left' | 'center' | 'right';
};

/** Typography primitive: every piece of text in the app goes through this. */
export function Text({
  variant = 'body',
  color = 'text',
  align,
  style,
  maxFontSizeMultiplier,
  ...rest
}: TextProps) {
  const theme = useTheme();
  return (
    <RNText
      maxFontSizeMultiplier={
        maxFontSizeMultiplier ?? (variant === 'display' ? maxFontScale.display : undefined)
      }
      style={[
        theme.typography[variant],
        { color: theme.colors[color] },
        align ? { textAlign: align } : null,
        style,
      ]}
      {...rest}
    />
  );
}
