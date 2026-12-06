export type CharacterId = 'fish-captain' | 'night-grandpa' | 'math-fox' | 'robo-cat';

export interface CharacterDef {
  id: CharacterId;
  name: string;
  title: string;
  themeColor: string;
  accentColor: string;
  glbPath: string;
  sheetImage: string;
  maxNetHp: number;
  goldenBonusMultiplier: number;
  comboStepSize: number;
  scoopRadiusMultiplier: number;
  passiveTitle: string;
  passiveDesc: string;
  introQuote: string;
}

export const CHARACTERS: CharacterDef[] = [
  {
    id: 'fish-captain',
    name: '小鱻魚隊長',
    title: '石門活魚達人',
    themeColor: '#0ea5e9',
    accentColor: '#facc15',
    glbPath: './models/char_fish_captain.glb',
    sheetImage: './assets/char_fish_captain_sheet.jpg',
    maxNetHp: 3,
    goldenBonusMultiplier: 1.2,
    comboStepSize: 4,
    scoopRadiusMultiplier: 1.0,
    passiveTitle: '黃金活魚加倍術',
    passiveDesc: '撈到「石門黃金活魚」額外 +20% 分數！',
    introQuote: '石門夜市最強活魚隊出發，一起用數學大豐收！',
  },
  {
    id: 'night-grandpa',
    name: '夜市阿公',
    title: '撈金魚神手攤主',
    themeColor: '#f97316',
    accentColor: '#fef3c7',
    glbPath: './models/char_grandpa.glb',
    sheetImage: './assets/char_grandpa_sheet.jpg',
    maxNetHp: 4,
    goldenBonusMultiplier: 1.0,
    comboStepSize: 4,
    scoopRadiusMultiplier: 1.0,
    passiveTitle: '古早厚紙網',
    passiveDesc: '紙網耐力上限 4 格（一般角色為 3 格），更不怕手滑！',
    introQuote: '慢慢算、穩穩撈，阿公的紙網最耐用啦！',
  },
  {
    id: 'math-fox',
    name: '神算小狐',
    title: '祭典狐面少年',
    themeColor: '#ef4444',
    accentColor: '#fbbf24',
    glbPath: './models/char_math_fox.glb',
    sheetImage: './assets/char_math_fox_sheet.jpg',
    maxNetHp: 3,
    goldenBonusMultiplier: 1.0,
    comboStepSize: 3,
    scoopRadiusMultiplier: 1.0,
    passiveTitle: '疾風連擊心算',
    passiveDesc: '每 3 連擊就升級加分倍率（一般為 4 連擊）！',
    introQuote: '心算速度比水流還快，連擊停不下來！',
  },
  {
    id: 'robo-cat',
    name: 'AI 招財機甲貓',
    title: '未來夜市夥伴',
    themeColor: '#6366f1',
    accentColor: '#38bdf8',
    glbPath: './models/char_robo_cat.glb',
    sheetImage: './assets/char_robo_cat_sheet.jpg',
    maxNetHp: 3,
    goldenBonusMultiplier: 1.0,
    comboStepSize: 4,
    scoopRadiusMultiplier: 1.15,
    passiveTitle: '磁力精準撈網',
    passiveDesc: '紙網有效感應與吸附範圍 +15%，手殘救星！',
    introQuote: '已鎖定正確答案魚，喵星運算全速啟動！',
  },
];

export function getCharacterById(id: CharacterId): CharacterDef {
  return CHARACTERS.find((c) => c.id === id) ?? CHARACTERS[0];
}
