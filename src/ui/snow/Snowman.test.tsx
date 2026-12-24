import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { PARTS, Snowman } from './Snowman';

const onDay = (day: number) => renderToStaticMarkup(<Snowman day={day} />);

it('gets one more part for each day of the streak, until it is whole', () => {
  expect(onDay(0)).toBe('');
  PARTS.forEach((_, i) => expect(onDay(i + 1).length).toBeGreaterThan(onDay(i).length));
  expect(onDay(PARTS.length + 1)).toBe(onDay(PARTS.length));
});
