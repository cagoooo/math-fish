import type { CharacterId } from './characters';

/** 角色在遊戲中會出現的情境 */
export type ReactionKind =
  | 'start' // 倒數結束、開撈
  | 'correct' // 撈對一般魚
  | 'fast' // 撈對而且很快
  | 'combo' // 連擊中
  | 'golden' // 撈到黃金活魚
  | 'wrong' // 撈錯
  | 'shield' // 撈錯但被護盾擋下
  | 'netbreak' // 紙網破了
  | 'powerup' // 撈到道具（台詞由道具自己提供）
  | 'rival' // 對手得分
  | 'taunt' // 對手撈錯
  | 'fever' // 最後 10 秒衝刺
  | 'idle' // 一陣子沒事做
  | 'win'
  | 'lose'
  | 'draw'
  | 'select' // 大廳選角
  | 'poke'; // 大廳點角色

/** 角色身上的動作 */
export type MotionName = 'jump' | 'cheer' | 'spin' | 'shake' | 'droop' | 'wiggle' | 'pulse' | 'dance' | 'none';

export interface CharMood {
  id: number;
  kind: ReactionKind;
  emoji: string;
  line: string;
  motion: MotionName;
}

interface KindMeta {
  motion: MotionName;
  /** 數字越大越不容易被別的反應蓋掉 */
  priority: number;
  /** 對話框停留秒數 */
  holdSec: number;
  emojis: string[];
}

export const KIND_META: Record<ReactionKind, KindMeta> = {
  start: { motion: 'cheer', priority: 3, holdSec: 1.5, emojis: ['🎣', '💪', '🔥'] },
  correct: { motion: 'jump', priority: 2, holdSec: 1.3, emojis: ['😆', '😄', '🥳', '😊'] },
  fast: { motion: 'spin', priority: 3, holdSec: 1.4, emojis: ['⚡', '🤩', '😎'] },
  combo: { motion: 'dance', priority: 3, holdSec: 1.5, emojis: ['🔥', '🤩', '💥'] },
  golden: { motion: 'spin', priority: 4, holdSec: 1.8, emojis: ['✨', '🤑', '🌟'] },
  wrong: { motion: 'shake', priority: 3, holdSec: 1.3, emojis: ['😵', '😖', '😅', '🙈'] },
  shield: { motion: 'pulse', priority: 3, holdSec: 1.4, emojis: ['🛡️', '😮‍💨', '😌'] },
  netbreak: { motion: 'droop', priority: 4, holdSec: 1.6, emojis: ['😭', '😱', '💦'] },
  powerup: { motion: 'cheer', priority: 3, holdSec: 1.5, emojis: ['🎁'] },
  rival: { motion: 'wiggle', priority: 1, holdSec: 1.1, emojis: ['😮', '😤', '👀'] },
  taunt: { motion: 'wiggle', priority: 1, holdSec: 1.2, emojis: ['😏', '🤭', '😉'] },
  fever: { motion: 'dance', priority: 4, holdSec: 1.8, emojis: ['🔥', '⏰', '💨'] },
  idle: { motion: 'wiggle', priority: 0, holdSec: 1.6, emojis: ['🙂', '🤔', '😋', '🎵'] },
  win: { motion: 'dance', priority: 5, holdSec: 2.4, emojis: ['🏆', '🥳', '🎉'] },
  lose: { motion: 'droop', priority: 5, holdSec: 2.4, emojis: ['🥲', '😢', '😤'] },
  draw: { motion: 'cheer', priority: 5, holdSec: 2.4, emojis: ['🤝', '😄'] },
  select: { motion: 'cheer', priority: 3, holdSec: 2.6, emojis: ['😎', '🤩', '😄'] },
  poke: { motion: 'jump', priority: 2, holdSec: 1.8, emojis: ['😆', '🤭', '😝', '🥰'] },
};

type LineBook = Partial<Record<ReactionKind, string[]>>;

/** 每個角色專屬的口頭禪；{n} 會換成連擊數 */
const CHARACTER_LINES: Record<CharacterId, LineBook> = {
  'fish-captain': {
    start: ['石門活魚隊，出發！', '來撈一大碗囉！'],
    correct: ['撈到啦！', '漂亮！', '這條是我的！', '數學小事一樁～'],
    fast: ['比水流還快！', '一眨眼就撈到！'],
    combo: ['{n} 連擊！停不下來！', '手感來了！{n} 連！', '隊長火力全開！'],
    golden: ['黃金活魚加倍啦！', '閃閃發亮的大豐收！'],
    wrong: ['哎呀，算錯了！', '再算一次！', '手滑了啦～'],
    shield: ['好險，護盾救我！', '呼～沒事沒事'],
    netbreak: ['紙網破掉了！', '老闆換網～'],
    rival: ['對手也不賴！', '不能輸給他！'],
    taunt: ['別灰心～再來！', '嘿嘿，我要追上囉'],
    fever: ['最後衝刺！', '拚了！決勝時刻！'],
    idle: ['這題是多少呢…', '魚兒游好快呀', '石門夜市最好玩！'],
    win: ['石門活魚隊大獲全勝！', '我們贏啦！'],
    lose: ['下次一定贏回來！', '再來一局！'],
    draw: ['平手！好精彩！'],
    select: ['石門夜市最強活魚隊，出發！', '選我就對了！'],
    poke: ['嘿！別戳我啦～', '要不要一起撈魚？', '今天也要大豐收！'],
  },
  'night-grandpa': {
    start: ['來來來，撈魚囉～', '老闆上工！'],
    correct: ['好哇好哇！', '穩穩的～', '阿公的手藝啦！', '呵呵，撈到了'],
    fast: ['嘿！阿公手腳還快吧！', '姜還是老的辣！'],
    combo: ['{n} 連擊！阿公年輕十歲！', '寶刀未老！{n} 連！', '越撈越順手～'],
    golden: ['哇！金魚王啦！', '這尾值錢咧！'],
    wrong: ['哎唷，看錯了啦', '老花眼！重算重算', '慢慢來慢慢來～'],
    shield: ['厚紙網最耐用！', '呼，沒破沒破'],
    netbreak: ['啊！我的紙網！', '換一支新的～'],
    rival: ['年輕人手腳快哦！', '嗯，這孩子厲害'],
    taunt: ['沒關係啦，再來～', '呵呵，慢慢算'],
    fever: ['最後囉！加把勁！', '阿公也要衝啦！'],
    idle: ['夜市的風真舒服～', '來碗豆花好了…', '慢慢算穩穩撈～'],
    win: ['贏啦！請你吃豆花！', '阿公開心啦～'],
    lose: ['輸給年輕人囉，下次再來', '好好好，你們厲害'],
    draw: ['平手，大家都棒！'],
    select: ['慢慢算、穩穩撈，阿公的紙網最耐用！', '來，坐下來撈魚～'],
    poke: ['哎唷，別搖我的攤子～', '要買魚嗎？', '呵呵，小朋友真可愛'],
  },
  'math-fox': {
    start: ['心算全速啟動！', '狐狸出擊！'],
    correct: ['答案很明顯～', '簡單！', '早就算好了！', '這題我會！'],
    fast: ['秒算！', '腦袋比水流還快！'],
    combo: ['{n} 連擊！疾風！', '連擊停不下來！{n}！', '狐火燃燒～{n} 連！'],
    golden: ['金魚也逃不出我手心！', '黃金魚到手！'],
    wrong: ['咦？算錯了？', '失誤！再來！', '可惡，粗心了…'],
    shield: ['差一點！還好有護盾', '嚇我一跳！'],
    netbreak: ['紙網報銷了！', '嗚…換網換網'],
    rival: ['哼，我也不會輸！', '好快！我要加速了'],
    taunt: ['要不要我教你算？', '嘿嘿，我超前囉'],
    fever: ['決勝心算時間！', '最後十秒，全力衝刺！'],
    idle: ['7×8…56！', '來考我吧～', '狐狸耳朵動一動'],
    win: ['神算小狐，完勝！', '算得準、撈得快！'],
    lose: ['這次算我粗心…', '下一局絕對不輸！'],
    draw: ['勢均力敵！'],
    select: ['心算速度比水流還快，連擊停不下來！', '讓你看看狐狸的速度！'],
    poke: ['別摸我的耳朵啦！', '要考我心算嗎？', '嘿～被你發現了'],
  },
  'robo-cat': {
    start: ['喵星運算，啟動！', '目標鎖定中…'],
    correct: ['鎖定成功！', '運算完畢，撈取！', '喵～命中！'],
    fast: ['光速計算完成！', '處理器過熱中！'],
    combo: ['{n} 連擊！充能完畢！', '喵喵連線！{n} 連！', '招財模式全開～{n}！'],
    golden: ['偵測到黃金目標！', '招財喵，財運滾滾！'],
    wrong: ['運算錯誤！重新計算…', '喵？數據不符！', 'ERROR…重試中'],
    shield: ['護盾啟動！安全！', '防護罩吸收傷害'],
    netbreak: ['警告：紙網損毀！', '修復程序啟動…'],
    rival: ['偵測到強敵！', '分析對手行動中…'],
    taunt: ['建議：重新計算', '喵哈哈，機會來了'],
    fever: ['超頻！最後衝刺！', '倒數十秒，全速運轉！'],
    idle: ['待機中…喵～', '正在計算魚群軌跡', '伸個懶腰～'],
    win: ['任務完成！勝利！', '招財機甲貓，大獲全勝！'],
    lose: ['戰敗，資料已存檔', '重新充電，再戰！'],
    draw: ['雙方數據相同！'],
    select: ['已鎖定正確答案魚，喵星運算全速啟動！', '機甲貓上線～'],
    poke: ['喵？請勿觸摸機身！', '嗶嗶，正在撒嬌', '喵嗚～開機啦'],
  },
};

/** 每個角色沒有專屬台詞時的備用說法 */
const FALLBACK_LINES: Partial<Record<ReactionKind, string[]>> = {
  correct: ['答對了！'],
  wrong: ['哎呀！'],
  idle: ['好玩～'],
};

let moodSeq = 1;

function pickFrom<T>(items: T[], rng: () => number): T {
  return items[Math.floor(rng() * items.length) % items.length];
}

/** 抽一個角色反應。comboCount 會填進台詞的 {n} */
export function pickReaction(
  characterId: CharacterId,
  kind: ReactionKind,
  options: { comboCount?: number; line?: string; emoji?: string; rng?: () => number } = {},
): CharMood {
  const rng = options.rng ?? Math.random;
  const meta = KIND_META[kind];
  const lines = CHARACTER_LINES[characterId]?.[kind] ?? FALLBACK_LINES[kind] ?? ['～'];
  const rawLine = options.line ?? pickFrom(lines, rng);
  return {
    id: moodSeq++,
    kind,
    emoji: options.emoji ?? pickFrom(meta.emojis, rng),
    line: rawLine.replace('{n}', String(options.comboCount ?? 0)),
    motion: meta.motion,
  };
}

/** 反應之間的優先順序：低優先的不能蓋掉還沒講完的高優先反應 */
export function reactionPriority(kind: ReactionKind): number {
  return KIND_META[kind].priority;
}

export function reactionHoldSec(kind: ReactionKind): number {
  return KIND_META[kind].holdSec;
}

/** 這一次撈對該用哪一種反應（連擊、速度、黃金魚） */
export function chooseCorrectKind(params: { isGolden: boolean; combo: number; reactionMs: number }): ReactionKind {
  if (params.isGolden) return 'golden';
  if (params.combo >= 3) return 'combo';
  if (params.reactionMs < 1800) return 'fast';
  return 'correct';
}
