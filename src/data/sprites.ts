import { CELL_COUNT, GRID_SIZE } from '../types/game.ts';
import type { PaletteColor, SpriteTemplate } from '../types/game.ts';

/**
 * 12-color pop palette (index 0 is always background white / destroyed pixel).
 */
export const PALETTE: PaletteColor[] = [
  { id: 0, name: 'Background', hex: '#FFFFFF', rgb: [255, 255, 255] },
  { id: 1, name: 'Charcoal', hex: '#1E2433', rgb: [30, 36, 51] },
  { id: 2, name: 'Crimson', hex: '#FF3B5C', rgb: [255, 59, 92] },
  { id: 3, name: 'Tangerine', hex: '#FF8A2B', rgb: [255, 138, 43] },
  { id: 4, name: 'Sunbeam', hex: '#FFD43B', rgb: [255, 212, 59] },
  { id: 5, name: 'Emerald', hex: '#1FD18B', rgb: [31, 209, 139] },
  { id: 6, name: 'Aqua', hex: '#22D3EE', rgb: [34, 211, 238] },
  { id: 7, name: 'Cobalt', hex: '#3B82F6', rgb: [59, 130, 246] },
  { id: 8, name: 'Violet', hex: '#9B5DE5', rgb: [155, 93, 229] },
  { id: 9, name: 'Sakura', hex: '#FF85A2', rgb: [255, 133, 162] },
  { id: 10, name: 'Chestnut', hex: '#8D5524', rgb: [141, 85, 36] },
  { id: 11, name: 'Silver', hex: '#CBD5E1', rgb: [203, 213, 225] },
];

const CHAR_TO_PALETTE: Record<string, number> = {
  '.': 0,
  K: 1,
  R: 2,
  O: 3,
  Y: 4,
  G: 5,
  C: 6,
  B: 7,
  P: 8,
  M: 9,
  N: 10,
  S: 11,
};

function parseSprite(rows: string[]): number[] {
  if (rows.length !== GRID_SIZE) {
    throw new Error(`Expected ${GRID_SIZE} rows, got ${rows.length}`);
  }
  const grid: number[] = new Array(CELL_COUNT);
  for (let r = 0; r < GRID_SIZE; r++) {
    const row = rows[r];
    if (row.length !== GRID_SIZE) {
      throw new Error(`Row ${r} expected length ${GRID_SIZE}, got ${row.length}`);
    }
    for (let c = 0; c < GRID_SIZE; c++) {
      const ch = row[c];
      const id = CHAR_TO_PALETTE[ch];
      if (id === undefined) {
        throw new Error(`Unknown palette char '${ch}' at (${r}, ${c})`);
      }
      grid[r * GRID_SIZE + c] = id;
    }
  }
  return grid;
}

export const SPRITES: SpriteTemplate[] = [
  {
    id: 'apple',
    name: 'リンゴ',
    emoji: '🍎',
    tagline: 'ヘタと葉っぱが目印の真っ赤な果実',
    grid: parseSprite([
      '........NN......',
      '........N.GG....',
      '.......N.GGGG...',
      '.......N.GG.....',
      '....RRRR.RRRR...',
      '...RRRRRRRRRRR..',
      '..RRRMMRRRRRRRR.',
      '..RRMMRRRRRRRRR.',
      '..RRRRRRRRRRRRR.',
      '..RRRRRRRRRRRRR.',
      '..RRRRRRRRRRRRR.',
      '...RRRRRRRRRRR..',
      '...RRRRRRRRRRR..',
      '....RRRRRRRRR...',
      '.....RRR.RRR....',
      '................',
    ]),
  },
  {
    id: 'bomb',
    name: '爆弾',
    emoji: '💣',
    tagline: '導火線と火花が危険な黒鉄球',
    grid: parseSprite([
      '...........Y.O..',
      '..........OYO...',
      '.........N..Y...',
      '........N.......',
      '......SSSS......',
      '.....KKKKKK.....',
      '....KKKKKKKK....',
      '...KKSSKKKKKK...',
      '...KSSKKKKKKK...',
      '...KKKKKKKKKK...',
      '...KKKKKKKKKK...',
      '...KKKKKKKKKK...',
      '....KKKKKKKK....',
      '.....KKKKKK.....',
      '......KKKK......',
      '................',
    ]),
  },
  {
    id: 'cat',
    name: 'ネコ',
    emoji: '🐱',
    tagline: '三角の耳とヒゲがキュートな猫フェイス',
    grid: parseSprite([
      '................',
      '..OO........OO..',
      '..OMO......OMO..',
      '..OOMO....OMOO..',
      '..OOOOOOOOOOOO..',
      '..OOOOOOOOOOOO..',
      '..OOOKOOOOOKOO..',
      '.KOOOKOOOOOKOOOK',
      '..OOOOOOOOOOOO..',
      '.KOOOOOOMOOOOOOK',
      '..OOOOOKKOOOOO..',
      '...OOOOOOOOOO...',
      '....OOOOOOOO....',
      '.....OOOOOO.....',
      '................',
      '................',
    ]),
  },
  {
    id: 'smile',
    name: 'スマイル',
    emoji: '😊',
    tagline: 'ニコニコ目と大きな笑顔の定番アイコン',
    grid: parseSprite([
      '................',
      '.....YYYYYY.....',
      '...YYYYYYYYYY...',
      '..YYYYYYYYYYYY..',
      '..YYYYYYYYYYYY..',
      '.YYYYKYYYYKYYYY.',
      '.YYYYKYYYYKYYYY.',
      '.YYYYYYYYYYYYYY.',
      '.YYMMYYYYYYMMYY.',
      '.YYYYKYYYYKYYYY.',
      '..YYYYKKKKYYYY..',
      '..YYYYYYYYYYYY..',
      '...YYYYYYYYYY...',
      '.....YYYYYY.....',
      '................',
      '................',
    ]),
  },
  {
    id: 'ghost',
    name: 'オバケ',
    emoji: '👻',
    tagline: '大きな瞳とヒラヒラ裾のオバケちゃん',
    grid: parseSprite([
      '................',
      '.....SSSSSS.....',
      '....SSSSSSSS....',
      '...SSSSSSSSSS...',
      '...SSSSSSSSSS...',
      '..SSSKKSSKKSSS..',
      '..SSSKKSSKKSSS..',
      '..SSSMSSSSMSSS..',
      '..SSSSSSSSSSSS..',
      '..SSSSSKKSSSSS..',
      '..SSSSSSSSSSSS..',
      '..SSSSSSSSSSSS..',
      '..SSSSSSSSSSSS..',
      '..SS..SSSS..SS..',
      '..S....SS....S..',
      '................',
    ]),
  },
  {
    id: 'heart',
    name: 'ハート',
    emoji: '❤️',
    tagline: '左右対称のくびれと尖った先端',
    grid: parseSprite([
      '................',
      '................',
      '...RRR....RRR...',
      '..RRRRR..RRRRR..',
      '.RRMMRRRRRRRRRR.',
      '.RRMRRRRRRRRRRR.',
      '.RRRRRRRRRRRRRR.',
      '.RRRRRRRRRRRRRR.',
      '..RRRRRRRRRRRR..',
      '...RRRRRRRRRR...',
      '....RRRRRRRR....',
      '.....RRRRRR.....',
      '......RRRR......',
      '.......RR.......',
      '................',
      '................',
    ]),
  },
  {
    id: 'house',
    name: '家',
    emoji: '🏠',
    tagline: '赤い三角屋根と青い窓・茶色いドア',
    grid: parseSprite([
      '................',
      '.......RR.......',
      '......RRRR......',
      '.....RRRRRR.....',
      '....RRRRRRRR..N.',
      '...RRRRRRRRRR.N.',
      '..RRRRRRRRRRRRN.',
      '.RRRRRRRRRRRRRR.',
      '..YYYYYYYYYYYY..',
      '..YYCCYYYYCCYY..',
      '..YYCCYYYYCCYY..',
      '..YYYYYNNYYYYY..',
      '..YYYYYNNYYYYY..',
      '..YYYYYNNYYYYY..',
      '.GGGGGGGGGGGGGG.',
      '................',
    ]),
  },
  {
    id: 'gem',
    name: '宝石',
    emoji: '💎',
    tagline: '多面カットで輝くブルーダイヤモンド',
    grid: parseSprite([
      '................',
      '................',
      '....CCCCCCCC....',
      '...CCSSCCBBCC...',
      '..CCSSCCBBBBCC..',
      '.CCCCBBBBBBBBCC.',
      '.BBBBBBBBBBBBBB.',
      '..BBBBBBBBBBBB..',
      '...BBBBCCBBBB...',
      '....BBBCCBBB....',
      '.....BBCCBB.....',
      '......BBBB......',
      '.......BB.......',
      '................',
      '................',
      '................',
    ]),
  },
  {
    id: 'rocket',
    name: 'ロケット',
    emoji: '🚀',
    tagline: '赤いノーズ・丸窓・翼と噴射炎',
    grid: parseSprite([
      '.......RR.......',
      '......RRRR......',
      '.....RRRRRR.....',
      '.....SSSSSS.....',
      '.....SSCCSS.....',
      '.....SSCCSS.....',
      '.....SSSSSS.....',
      '....SSSSSSSS....',
      '...RSSSSSSSSRR..',
      '..RRSSSSSSSSRRR.',
      '..R..SSSSSS..R..',
      '.....KKKKKK.....',
      '......OOOO......',
      '.....OOYYOO.....',
      '......YYYY......',
      '.......YY.......',
    ]),
  },
  {
    id: 'crown',
    name: '王冠',
    emoji: '👑',
    tagline: '3つの尖塔と宝石が輝く黄金の王冠',
    grid: parseSprite([
      '................',
      '................',
      '.......YY.......',
      '..Y....YY....Y..',
      '..YY..YYYY..YY..',
      '..YYY.YYYY.YYY..',
      '..YYYYYYYYYYYY..',
      '..YYYYYYYYYYYY..',
      '..YYRYYBYYYRYY..',
      '..YYYYYYYYYYYY..',
      '..OOOOOOOOOOOO..',
      '..YYYYYYYYYYYY..',
      '..OOOOOOOOOOOO..',
      '................',
      '................',
      '................',
    ]),
  },
];

export const PALETTE_BY_ID: Record<number, PaletteColor> = Object.fromEntries(
  PALETTE.map((c) => [c.id, c])
);
