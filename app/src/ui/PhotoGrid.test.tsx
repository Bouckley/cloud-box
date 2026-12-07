import { groupItems, type ItemView } from '@cloudbox/core';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { photo } from '../../test/photos';
import type { Thumbs } from '../thumbs';
import { PhotoGrid, columnsFor } from './PhotoGrid';

const NOW = new Date('2026-11-03T15:00:00Z');
const thumbs: Thumbs = { get: async () => null, peek: () => undefined, size: () => 0 };

function photos(n: number): ItemView[] {
  return Array.from({ length: n }, (_, i) =>
    photo(`p${i}`, new Date(NOW.getTime() - i * 3_600_000).toISOString()),
  );
}

describe('PhotoGrid', () => {
  it('a 10,000-photo grid mounts fewer than 300 tiles', async () => {
    const groups = groupItems(photos(10_000), 'days', { now: NOW, timeZone: 'UTC' });
    await render(
      <PhotoGrid groups={groups} grouping="days" width={390} thumbs={thumbs} onOpen={() => {}} />,
    );
    const tiles = screen.getAllByRole('imagebutton');
    expect(tiles.length).toBeGreaterThan(0);
    expect(tiles.length).toBeLessThan(300);
  });

  it('each tile is labelled with what it is and when, and opens the photo', async () => {
    const onOpen = jest.fn();
    const items = [
      photo('a', '2026-11-03T14:00:00Z'),
      photo('b', '2026-11-03T13:00:00Z', {}, { mime: 'video/mp4', durationMs: 65_000 }),
    ];
    await render(
      <PhotoGrid
        groups={groupItems(items, 'days', { now: NOW, timeZone: 'UTC' })}
        grouping="days"
        width={390}
        thumbs={thumbs}
        onOpen={onOpen}
      />,
    );
    expect(screen.getByRole('header', { name: /Today/ })).toBeOnTheScreen();
    const video = screen.getByLabelText(/^Video, November 3, 2026/);
    expect(screen.getByText('1:05')).toBeOnTheScreen();
    await fireEvent.press(video);
    expect(onOpen).toHaveBeenCalledWith(items[1]);
  });

  it('columns: 3 / 5 / 7 on a 390 pt iPhone, tiles never under 48 pt', () => {
    expect(columnsFor('days', 390)).toBe(3);
    expect(columnsFor('months', 390)).toBe(5);
    expect(columnsFor('years', 390)).toBe(7);
    expect(columnsFor('years', 320)).toBe(6);
    expect(columnsFor('days', 1024)).toBe(8);
  });

  it('selecting: chosen tiles are marked selected for screen readers', async () => {
    const items = [photo('a', '2026-11-03T14:00:00Z'), photo('b', '2026-11-03T13:00:00Z')];
    const groups = groupItems(items, 'days', { now: NOW, timeZone: 'UTC' });
    const onOpen = jest.fn();
    await render(
      <PhotoGrid
        groups={groups}
        grouping="days"
        width={390}
        thumbs={thumbs}
        onOpen={onOpen}
        selected={new Set(['a'])}
      />,
    );
    const [a, b] = screen.getAllByRole('imagebutton');
    expect(a).toBeSelected();
    expect(b).not.toBeSelected();
    await fireEvent.press(b!);
    expect(onOpen).toHaveBeenCalledWith(items[1]);
  });
});
