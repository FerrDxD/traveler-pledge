import { Text } from 'pixi.js';
import { colors, fonts, fontSizes } from './tokens';

export interface UiTextOptions {
  color?: number;
  size?: number;
  font?: string;
  width?: number;
  align?: 'left' | 'center' | 'right';
  lineHeight?: number;
}

/** Builds a Text node with the mock's typography defaults (body 14 / meta 12). */
export function uiText(text: string, options: UiTextOptions = {}): Text {
  const size = options.size ?? fontSizes.body;
  const wordWrap = options.width !== undefined;
  return new Text({
    text,
    style: {
      fontFamily: options.font ?? fonts.body,
      fontSize: size,
      fill: options.color ?? colors.fg,
      align: options.align ?? 'left',
      lineHeight: options.lineHeight ?? Math.round(size * 1.2),
      wordWrap,
      wordWrapWidth: options.width ?? 0,
    },
  });
}
