/** The reference file of the plan's contract (the same one the Daidalos tests start from). */
export function referenceMapFile() {
  return {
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
      {
        kind: 'wall',
        shape: 'freehand',
        x: 1,
        y: 1,
        width: 10,
        height: 6,
        points: [
          [0, 0],
          [10, 0],
          [10, 6],
        ],
        doorState: null,
      },
      {
        kind: 'door',
        shape: 'line',
        x: 5.5,
        y: 7,
        width: 1,
        height: 0,
        points: [
          [0, 0],
          [1, 0],
        ],
        doorState: 'open',
      },
      {
        kind: 'grate',
        shape: 'line',
        x: 1,
        y: 3,
        width: 0,
        height: 1,
        points: [
          [0, 0],
          [0, 1],
        ],
        doorState: null,
      },
    ],
    lights: [{ x: 6, y: 4, bright: 2, dim: 2, color: '#ffd9a0' }],
  };
}
