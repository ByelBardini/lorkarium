/** The reference `.lkmap` of the import contract, with the fields of `changes` on top. */
export function lkmapText(changes: Record<string, unknown> = {}): string {
  return JSON.stringify({
    format: 'lorkarium-map',
    formatVersion: 1,
    name: 'Cripta do Rei Afogado',
    grid: { widthCells: 12, heightCells: 8, visible: true, opacity: 25 },
    vision: 'dark',
    background: {
      type: 'image/webp',
      data: 'UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=',
    },
    walls: [
      wall('wall', 'freehand', [1, 1, 10, 6], null, [
        [0, 0],
        [10, 0],
        [10, 6],
      ]),
      wall('door', 'line', [5.5, 7, 1, 0], 'open', [
        [0, 0],
        [1, 0],
      ]),
      wall('grate', 'line', [1, 3, 0, 1], null, [
        [0, 0],
        [0, 1],
      ]),
    ],
    lights: [{ x: 6, y: 4, bright: 2, dim: 2, color: '#ffd9a0' }],
    ...changes,
  });
}

function wall(
  kind: string,
  shape: string,
  [x, y, width, height]: [number, number, number, number],
  doorState: string | null,
  points: [number, number][],
) {
  return { kind, shape, x, y, width, height, points, doorState };
}

/** The reference file as the browser hands it over from the file picker. */
export function lkmapFile(text: string = lkmapText(), name = 'cripta.lkmap'): File {
  return new File([text], name, { type: 'application/json' });
}
