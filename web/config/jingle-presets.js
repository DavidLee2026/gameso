/* ==========================================================================
   Gameso 像素游戏彩蛋旋律配置
   --------------------------------------------------------------------------
   十款游戏，十种气质。每首都按通用音阶原创，借的是节奏手势、音色与音区，
   不抄任何名曲的动机，也不使用任何游戏的原始录音。

   新增彩蛋：往 JINGLES 里追加一项即可。
   - keywords：输入框包含这些词时触发；
   - exact：输入框完全等于这些词时触发（适合 FF / DQ 这类短缩写）；
   - notes：freq 为赫兹，dur 为秒，duty 为占空比，vol 为音量；
   - anim：victory / powerup / coin / jump / shoot / attack / ui，对应舞台演示动作。

   音色靠 duty 区分，这是让十首不像同一个人的关键：
   - 0.5   空心圆润，像号角与木管；
   - 0.25  明亮干脆，像平台跳跃游戏的方波主旋律；
   - 0.125 细薄尖锐，像钟楼与高频闪烁。
   ========================================================================== */
window.GAMESO_JINGLES = [
  {
    id: "rpg_victory",
    label: "最终幻想 胜利号角",
    tip: "致敬传统 RPG 胜利号角，原创 F 大调上行号角（程序化即时合成，非原曲采样）",
    keywords: ["最终幻想", "胜利号角", "战斗胜利", "fanfare", "ff7", "ff14", "ff16"],
    exact: ["ff"],
    anim: "victory",
    notes: [
      { freq: 698.46, dur: 0.10, duty: 0.5 },
      { freq: 880.00, dur: 0.10, duty: 0.5 },
      { freq: 1046.50, dur: 0.10, duty: 0.5, vol: 0.9 },
      { freq: 1396.91, dur: 0.20, duty: 0.5 },
      { freq: 1046.50, dur: 0.10, duty: 0.5, vol: 0.8 },
      { freq: 1396.91, dur: 0.42, duty: 0.5 }
    ]
  },
  {
    id: "rpg_levelup",
    label: "勇者斗恶龙 升级琶音",
    tip: "致敬传统 RPG 升级琶音，原创跨两个八度的快速上行（程序化即时合成，非原曲采样）",
    keywords: ["勇者斗恶龙", "升级旋律", "levelup", "level up", "成长旋律"],
    exact: ["dq", "升级"],
    anim: "powerup",
    notes: [
      { freq: 523.25, dur: 0.06, duty: 0.25 },
      { freq: 659.25, dur: 0.06, duty: 0.25 },
      { freq: 783.99, dur: 0.06, duty: 0.25 },
      { freq: 1046.50, dur: 0.06, duty: 0.25 },
      { freq: 1318.51, dur: 0.06, duty: 0.25 },
      { freq: 1567.98, dur: 0.06, duty: 0.25, vol: 0.9 },
      { freq: 2093.00, dur: 0.32, duty: 0.25 }
    ]
  },
  {
    id: "rpg_chest",
    label: "塞尔达 宝箱开启",
    tip: "致敬解谜冒险的开箱瞬间，原创极高频闪烁（程序化即时合成，非原曲采样）",
    keywords: ["塞尔达", "宝箱", "开宝箱", "解谜成功"],
    exact: [],
    anim: "coin",
    notes: [
      { freq: 1046.50, dur: 0.05, duty: 0.125 },
      { freq: 1318.51, dur: 0.05, duty: 0.125 },
      { freq: 1567.98, dur: 0.05, duty: 0.125 },
      { freq: 2093.00, dur: 0.05, duty: 0.125, vol: 0.85 },
      { freq: 1567.98, dur: 0.05, duty: 0.125, vol: 0.8 },
      { freq: 2093.00, dur: 0.28, duty: 0.125 }
    ]
  },
  {
    id: "stardew_harvest",
    label: "星露谷 田园小曲",
    tip: "致敬田园农场气质，原创 G 大调五声慢起句（程序化即时合成，非原曲采样）",
    keywords: ["星露谷", "星露谷物语", "stardew"],
    exact: [],
    anim: "powerup",
    notes: [
      { freq: 783.99, dur: 0.18, duty: 0.5 },
      { freq: 880.00, dur: 0.18, duty: 0.5 },
      { freq: 987.77, dur: 0.18, duty: 0.5 },
      { freq: 1174.66, dur: 0.30, duty: 0.5 },
      { freq: 987.77, dur: 0.18, duty: 0.5, vol: 0.85 },
      { freq: 880.00, dur: 0.18, duty: 0.5, vol: 0.85 },
      { freq: 783.99, dur: 0.46, duty: 0.5, vol: 0.9 }
    ]
  },
  {
    id: "terraria_cave",
    label: "泰拉瑞亚 洞穴回响",
    tip: "致敬挖矿探索的洞穴回响，原创 D 小调稀疏琶音（程序化即时合成，非原曲采样）",
    keywords: ["泰拉瑞亚", "terraria"],
    exact: [],
    anim: "coin",
    notes: [
      { freq: 293.66, dur: 0.16, duty: 0.25 },
      { freq: 440.00, dur: 0.16, duty: 0.25 },
      { freq: 587.33, dur: 0.30, duty: 0.25 },
      { freq: 523.25, dur: 0.16, duty: 0.25, vol: 0.8 },
      { freq: 440.00, dur: 0.48, duty: 0.25, vol: 0.9 }
    ]
  },
  {
    id: "castlevania_bell",
    label: "恶魔城 钟楼下行",
    tip: "致敬哥特城寨的钟楼感，原创 A 小调半音下行（程序化即时合成，非原曲采样）",
    keywords: ["恶魔城", "castlevania", "德古拉"],
    exact: [],
    anim: "attack",
    notes: [
      { freq: 659.25, dur: 0.09, duty: 0.125 },
      { freq: 622.25, dur: 0.09, duty: 0.125 },
      { freq: 587.33, dur: 0.09, duty: 0.125 },
      { freq: 554.37, dur: 0.09, duty: 0.125 },
      { freq: 523.25, dur: 0.11, duty: 0.125 },
      { freq: 493.88, dur: 0.11, duty: 0.125 },
      { freq: 440.00, dur: 0.11, duty: 0.125, vol: 0.9 },
      { freq: 329.63, dur: 0.52, duty: 0.5, vol: 0.95 }
    ]
  },
  {
    id: "mario_jump",
    label: "超级马里奥 跳跃音符",
    tip: "致敬平台跳跃的弹跳感，原创 E 调八度蹦跳句（程序化即时合成，非原曲采样）",
    keywords: ["马里奥", "超级马里奥", "mario", "马里奥兄弟"],
    exact: [],
    anim: "jump",
    notes: [
      { freq: 659.25, dur: 0.07, duty: 0.25 },
      { freq: 1318.51, dur: 0.07, duty: 0.25 },
      { freq: 1046.50, dur: 0.08, duty: 0.25, vol: 0.85 },
      { freq: 880.00, dur: 0.08, duty: 0.25, vol: 0.85 },
      { freq: 987.77, dur: 0.08, duty: 0.25, vol: 0.9 },
      { freq: 1318.51, dur: 0.34, duty: 0.25 }
    ]
  },
  {
    id: "tank_pulse",
    label: "坦克大战 基地脉冲",
    tip: "致敬守卫基地的机械脉冲，原创低音长短句（程序化即时合成，非原曲采样）",
    keywords: ["坦克大战", "坦克", "battle city", "battlecity"],
    exact: [],
    anim: "shoot",
    notes: [
      { freq: 164.81, dur: 0.06, duty: 0.5 },
      { freq: 164.81, dur: 0.04, duty: 0.5, vol: 0.75 },
      { freq: 196.00, dur: 0.06, duty: 0.5 },
      { freq: 164.81, dur: 0.04, duty: 0.5, vol: 0.75 },
      { freq: 246.94, dur: 0.06, duty: 0.5 },
      { freq: 164.81, dur: 0.04, duty: 0.5, vol: 0.75 },
      { freq: 220.00, dur: 0.30, duty: 0.5, vol: 0.9 }
    ]
  },
  {
    id: "balatro_shuffle",
    label: "小丑牌 洗牌切分",
    tip: "致敬牌桌爵士感，原创 F 蓝调切分句（程序化即时合成，非原曲采样）",
    keywords: ["小丑牌", "balatro", "洗牌"],
    exact: [],
    anim: "ui",
    notes: [
      { freq: 349.23, dur: 0.08, duty: 0.5 },
      { freq: 415.30, dur: 0.08, duty: 0.5 },
      { freq: 466.16, dur: 0.08, duty: 0.5 },
      { freq: 523.25, dur: 0.10, duty: 0.5 },
      { freq: 622.25, dur: 0.20, duty: 0.5, vol: 0.9 },
      { freq: 523.25, dur: 0.08, duty: 0.5, vol: 0.8 },
      { freq: 466.16, dur: 0.08, duty: 0.5, vol: 0.8 },
      { freq: 415.30, dur: 0.08, duty: 0.5, vol: 0.8 },
      { freq: 349.23, dur: 0.34, duty: 0.5, vol: 0.85 }
    ]
  },
  {
    id: "pokemon_encounter",
    label: "宝可梦 野外遭遇",
    tip: "致敬野外遭遇的开场号角，原创 C 调四度上行（程序化即时合成，非原曲采样）",
    keywords: ["宝可梦", "精灵宝可梦", "pokemon", "皮卡丘"],
    exact: [],
    anim: "victory",
    notes: [
      { freq: 392.00, dur: 0.07, duty: 0.5 },
      { freq: 523.25, dur: 0.07, duty: 0.5 },
      { freq: 698.46, dur: 0.07, duty: 0.5, vol: 0.9 },
      { freq: 783.99, dur: 0.10, duty: 0.5 },
      { freq: 1046.50, dur: 0.24, duty: 0.5 },
      { freq: 783.99, dur: 0.07, duty: 0.5, vol: 0.8 },
      { freq: 1046.50, dur: 0.40, duty: 0.5 }
    ]
  }
];
