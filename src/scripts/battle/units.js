// Sizes and speeds are in field pixels; the field is 390 wide.
export const UNITS = {
  knight:    { tab: 'Army', name: 'Knight', model: 'knight', hp: 100, speed: 22, reach: 3, hit: 12, every: 0.9, r: 5.4 },
  barbarian: { tab: 'Army', name: 'Barbarian', model: 'barbarian', hp: 65, speed: 32, reach: 3, hit: 20, every: 0.9, r: 5.4 },
  ninja:     { tab: 'Army', name: 'Ninja', model: 'ninja', hp: 36, speed: 58, reach: 3, hit: 9, every: 0.4, r: 5 },
  archer:    { tab: 'Army', name: 'Archer', model: 'archer', hp: 30, speed: 20, reach: 110, hit: 11, every: 1.5, r: 5, shot: 'arrow' },
  mage:      { tab: 'Army', name: 'Mage', model: 'mage', hp: 32, speed: 18, reach: 85, hit: 18, every: 2.4, r: 5.2, shot: 'orb', splash: 16 },
  skeleton:  { tab: 'Mythical', name: 'Skeleton', model: 'skeleton', hp: 30, speed: 34, reach: 3, hit: 7, every: 0.7, r: 4.8 },
  warrior:   { tab: 'Mythical', name: 'Bone guard', model: 'warrior', hp: 150, speed: 18, reach: 3, hit: 14, every: 1.1, r: 5.8, size: 1.12 },
  lich:      { tab: 'Mythical', name: 'Fire lich', model: 'lich', hp: 55, speed: 20, reach: 34, hit: 7, every: 0.25, r: 5.4, shot: 'flame', splash: 11 },
  giant:     { tab: 'Mythical', name: 'Giant', model: 'barbarian', hp: 1800, speed: 18, reach: 5, hit: 80, every: 1.4, r: 15, size: 2.8, splash: 20, knock: 130 }
};

export const TERRAIN = {
  wall:   { name: 'Wall', colour: '#6d6a64' },
  water:  { name: 'Water', colour: '#6cc0ee' },
  ice:    { name: 'Ice', colour: '#d5f1fb' },
  tree:   { name: 'Tree', colour: '#3f8a3d' },
  barrel: { name: 'Barrel', colour: '#d4492f' }
};

export const TEAMS = [
  { name: 'Red', colour: '#e8412f' },
  { name: 'Blue', colour: '#2f72e8' }
];

export const TEAM_LIMIT = 600;
