// The three places you can race. Each one is a whole tiny planet with its own look and its own trouble on the road.
export const PLANETS = [
  {
    id: 'accra',
    name: 'Accra',
    line: 'Trotros, okadas, goats and the sea breeze.',
    seed: 11,
    R: 120,
    shape: { a1: 0.34, a2: 0.17, p1: 0.4, p2: 1.9 },
    sea: true,
    hills: 3.2,
    colors: {
      grass: ['#6aa344', '#7cb04c', '#5b9640'], earth: '#b4643a', sand: '#e3c993', shoulder: '#a85a35',
      road: '#9f5634', roadDark: '#7d4228', kerb: ['#ce1126', '#fcd116', '#006b3f'], water: '#2a8fb8',
      skyTop: '#2f7fd0', skyHorizon: '#cfe9f5', fog: '#cfe6ef', sun: '#fff1d6', hemiSky: '#cfe8ff', hemiGround: '#8a6a40'
    },
    trees: [['palm', 230], ['broad', 90], ['bush', 160]],
    houses: { count: 300, kind: 'box', walls: ['#f2e6c9', '#7fb8e0', '#f0b8c4', '#f6d36b', '#e9eef0', '#9fd3a8', '#f2a35e'], roofs: ['#8c8f93', '#a44e2a', '#6e7378', '#b5612f'] },
    landmarks: ['gate', 'lighthouse', 'market'],
    hazards: [['trotro', 3], ['okada', 3], ['goat', 3], ['gutter', 3], ['pothole', 3], ['ramp', 3], ['pad', 2]]
  },
  {
    id: 'kumasi',
    name: 'Kumasi',
    line: 'The Garden City. Giant trees, a busy market and fallen logs.',
    seed: 23,
    R: 126,
    shape: { a1: 0.42, a2: 0.2, p1: 2.2, p2: 0.3 },
    sea: false,
    hills: 6,
    colors: {
      grass: ['#3f8a35', '#4a9a3b', '#357a2d'], earth: '#9a4a2a', sand: '#b98a5a', shoulder: '#8c4426',
      road: '#8e432a', roadDark: '#6c321f', kerb: ['#fcd116', '#111111', '#006b3f'], water: '#3a7f8c',
      skyTop: '#4a86c4', skyHorizon: '#d7e6e0', fog: '#cfe0d6', sun: '#fff3dc', hemiSky: '#d6eadc', hemiGround: '#5a4a2a'
    },
    trees: [['kapok', 55], ['broad', 260], ['bush', 200], ['palm', 60]],
    houses: { count: 220, kind: 'box', walls: ['#d99a62', '#e8c7a0', '#c9714a', '#f0e2c8', '#b8d4a0'], roofs: ['#2e8b57', '#7a7f84', '#a44e2a', '#2e8b57'] },
    landmarks: ['forest', 'kejetia'],
    hazards: [['trotro', 3], ['okada', 2], ['chicken', 3], ['log', 3], ['puddle', 3], ['ramp', 3], ['pad', 2]]
  },
  {
    id: 'tamale',
    name: 'Tamale',
    line: 'Harmattan haze, motorbikes everywhere and cattle on the road.',
    seed: 37,
    R: 132,
    shape: { a1: 0.3, a2: 0.24, p1: 1.1, p2: 2.6 },
    sea: false,
    hills: 2.2,
    colors: {
      grass: ['#c4a45c', '#b89650', '#cfb06a'], earth: '#c4733e', sand: '#e0b98a', shoulder: '#b86a3a',
      road: '#c07a48', roadDark: '#a0623a', kerb: ['#ce1126', '#fcd116', '#006b3f'], water: '#6a9aa0',
      skyTop: '#8fb3d0', skyHorizon: '#f0dcb8', fog: '#ead6b4', sun: '#ffe9c4', hemiSky: '#f4e6cc', hemiGround: '#8a5a30'
    },
    trees: [['baobab', 55], ['shea', 200], ['bush', 120], ['rock', 90]],
    houses: { count: 260, kind: 'hut', walls: ['#c98b56', '#b8784a', '#d49a66', '#c28050'], roofs: ['#c9a85a', '#b8954a', '#d4b46a'] },
    landmarks: ['mosque', 'market'],
    hazards: [['moto', 4], ['cow', 3], ['gutter', 2], ['sand', 3], ['pothole', 2], ['ramp', 3], ['pad', 2]]
  }
];
