// The three places you can race. Each one is a whole tiny planet with its own look and its own trouble on the road.
export const PLANETS = [
  {
    id: 'accra',
    name: 'Accra',
    line: 'Red dirt, trotros at every junction, goats and the sea breeze.',
    seed: 11,
    R: 118,
    shape: { a1: 0.34, a2: 0.17, p1: 0.4, p2: 1.9 },
    sea: true,
    hills: 3.4,
    course: [['table', 4], ['gap', 4], ['rollers', 3], ['crossing', 2], ['herd', 2], ['holes', 2], ['gutter', 2]],
    herd: 'goat', hole: 'pothole', gutter: 'gutter',
    colors: {
      grassTint: '#f2ffe6', sand: '#e6cf9c', water: '#1f86b3',
      skyTop: '#2f7fd6', skyHorizon: '#c4e2f6', fog: '#c8e0ee', sun: '#fff0d4', hemiSky: '#d4ecff', hemiGround: '#8a6038', dust: '#c98a5c'
    },
    trees: [['palm', 330], ['tropical', 260], ['bush', 260]],
    rocks: 50, outcrops: 5, tufts: 4200,
    houses: { count: 300, kind: 'box', walls: ['#f2e6c9', '#7fb8e0', '#f0b8c4', '#f6d36b', '#e9eef0', '#9fd3a8', '#f2a35e'], roofs: ['#8c8f93', '#a44e2a', '#6e7378', '#b5612f'] },
    landmarks: ['gate', 'lighthouse', 'market'],
    traffic: ['trotro', 'taxi', 'okada', 'trotro', 'taxi']
  },
  {
    id: 'kumasi',
    name: 'Kumasi',
    line: 'The Garden City. Rainforest, a rock cave, a busy market and fallen logs.',
    seed: 23,
    R: 124,
    shape: { a1: 0.42, a2: 0.2, p1: 2.2, p2: 0.3 },
    sea: false,
    hills: 7,
    course: [['table', 4], ['gap', 5], ['rollers', 3], ['crossing', 1], ['herd', 2], ['holes', 2], ['gutter', 2]],
    herd: 'chicken', hole: 'puddle', gutter: 'log',
    colors: {
      grassTint: '#c9e6bb', sand: '#b98a5a', water: '#3a7f8c',
      skyTop: '#3a7cc4', skyHorizon: '#cfe3e6', fog: '#c6dcd6', sun: '#fff3dc', hemiSky: '#d6eadc', hemiGround: '#4f4428', dust: '#a8603a'
    },
    trees: [['forest', 360], ['tropical', 280], ['palm', 60], ['bush', 330]],
    rocks: 90, outcrops: 9, tufts: 5200,
    houses: { count: 190, kind: 'box', walls: ['#d99a62', '#e8c7a0', '#c9714a', '#f0e2c8', '#b8d4a0'], roofs: ['#2e8b57', '#7a7f84', '#a44e2a', '#2e8b57'] },
    landmarks: ['kejetia'],
    traffic: ['trotro', 'taxi', 'okada']
  },
  {
    id: 'tamale',
    name: 'Tamale',
    line: 'Harmattan haze, motorbikes everywhere and cattle crossing the road.',
    seed: 37,
    R: 128,
    shape: { a1: 0.3, a2: 0.24, p1: 1.1, p2: 2.6 },
    sea: false,
    hills: 2.4,
    course: [['table', 4], ['gap', 4], ['rollers', 3], ['crossing', 2], ['herd', 2], ['holes', 2], ['gutter', 2]],
    herd: 'cow', hole: 'sand', gutter: 'gutter',
    colors: {
      grassTint: '#ffe0a0', sand: '#e0b98a', water: '#6a9aa0',
      skyTop: '#93b5d2', skyHorizon: '#f2dfbd', fog: '#ecd9b8', sun: '#ffe7c2', hemiSky: '#f6e8cf', hemiGround: '#8a5a30', dust: '#d29a66'
    },
    trees: [['baobab', 70], ['savanna', 320], ['bush', 180]],
    rocks: 80, outcrops: 7, tufts: 3800,
    houses: { count: 240, kind: 'hut', walls: ['#c98b56', '#b8784a', '#d49a66', '#c28050'], roofs: ['#c9a85a', '#b8954a', '#d4b46a'] },
    landmarks: ['mosque', 'market'],
    traffic: ['moto', 'okada', 'moto', 'taxi', 'trotro']
  }
];
