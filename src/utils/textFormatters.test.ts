import test from 'node:test';
import assert from 'node:assert/strict';
import { parseStorySegments } from './textFormatters';

test('parseStorySegments preserves prose, PBUH markers, single quotes, and multi-ayah * quotes', () => {
  const input =
    'قام موسى عليه السلام وقال: {وَٱجْعَل لِّى وَزِيرًا مِّنْ أَهْلِى * هَٰرُونَ أَخِى} ثم دعا: {إِنِّىٓ أَعْلَمُ مَا لَا تَعْلَمُونَ}.';

  const segments = parseStorySegments(input);

  assert.deepEqual(segments, [
    { type: 'text', value: 'قام موسى ' },
    { type: 'pbuh' },
    { type: 'text', value: ' وقال: ' },
    {
      type: 'quran',
      ayahs: ['وَٱجْعَل لِّى وَزِيرًا مِّنْ أَهْلِى', 'هَٰرُونَ أَخِى'],
    },
    { type: 'text', value: ' ثم دعا: ' },
    {
      type: 'quran',
      ayahs: ['إِنِّىٓ أَعْلَمُ مَا لَا تَعْلَمُونَ'],
    },
    { type: 'text', value: '.' },
  ]);
});

test('parseStorySegments returns empty array for empty or undefined input', () => {
  assert.deepEqual(parseStorySegments(undefined), []);
  assert.deepEqual(parseStorySegments(''), []);
});
