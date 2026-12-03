/* ==========================================================================
   Gameso 像素游戏彩蛋旋律配置
   --------------------------------------------------------------------------
   这里放的是原创的短序列，写给各款像素游戏的气质，不是任何游戏的原始
   录音或原曲复刻。触发后由本地方波序列合成器即时生成，可试听、可选用、可导出。

   新增彩蛋：往 JINGLES 里追加一项即可。
   - keywords：输入框包含这些词时触发；
   - exact：输入框完全等于这些词时触发（适合 FF / DQ 这类短缩写）；
   - notes：freq 为赫兹，dur 为秒；
   - anim：victory / powerup / coin / jump / shoot / attack / ui，对应舞台演示动作。

   全部旋律按通用音阶写成，最多借一点节奏气质与配器习惯，不照抄任何名曲动机。
   ========================================================================== */
window.GAMESO_JINGLES = [
  {
    id: "rpg_victory",
    label: "最终幻想 胜利号角",
    tip: "致敬传统 RPG 胜利号角，原创上行三和弦（程序化即时合成，非原曲采样）",
    keywords: ["最终幻想", "胜利号角", "战斗胜利", "fanfare", "ff7", "ff14", "ff16"],
    exact: ["ff"],
    anim: "victory",
    notes: [
      { freq: 523.25, dur: 0.10 },
      { freq: 659.25, dur: 0.10 },
      { freq: 783.99, dur: 0.10 },
      { freq: 1046.50, dur: 0.26 },
      { freq: 783.99, dur: 0.10 },
      { freq: 1046.50, dur: 0.42 }
    ]
  },
  {
    id: "rpg_levelup",
    label: "勇者斗恶龙 升级琶音",
    tip: "致敬传统 RPG 升级琶音，原创七音上行（程序化即时合成，非原曲采样）",
    keywords: ["勇者斗恶龙", "升级旋律", "levelup", "level up", "成长旋律"],
    exact: ["dq", "升级"],
    anim: "powerup",
    notes: [
      { freq: 523.25, dur: 0.07 },
      { freq: 587.33, dur: 0.07 },
      { freq: 659.25, dur: 0.07 },
      { freq: 783.99, dur: 0.07 },
      { freq: 880.00, dur: 0.07 },
      { freq: 1046.50, dur: 0.07 },
      { freq: 1318.51, dur: 0.32 }
    ]
  },
  {
    id: "rpg_chest",
    label: "塞尔达 宝箱开启",
    tip: "致敬解谜冒险的开箱瞬间，原创高频闪烁（程序化即时合成，非原曲采样）",
    keywords: ["塞尔达", "宝箱", "开宝箱", "解谜成功"],
    exact: [],
    anim: "coin",
    notes: [
      { freq: 783.99, dur: 0.06 },
      { freq: 1046.50, dur: 0.06 },
      { freq: 1318.51, dur: 0.06 },
      { freq: 1567.98, dur: 0.06 },
      { freq: 1318.51, dur: 0.06 },
      { freq: 1567.98, dur: 0.30 }
    ]
  },
  {
    id: "stardew_harvest",
    label: "星露谷 田园小曲",
    tip: "致敬田园农场气质，原创五声音阶慢起句（程序化即时合成，非原曲采样）",
    keywords: ["星露谷", "星露谷物语", "stardew"],
    exact: [],
    anim: "powerup",
    notes: [
      { freq: 523.25, dur: 0.12 },
      { freq: 587.33, dur: 0.12 },
      { freq: 659.25, dur: 0.12 },
      { freq: 783.99, dur: 0.16 },
      { freq: 880.00, dur: 0.16 },
      { freq: 783.99, dur: 0.12 },
      { freq: 659.25, dur: 0.34 }
    ]
  },
  {
    id: "terraria_cave",
    label: "泰拉瑞亚 洞穴回响",
    tip: "致敬挖矿探索的洞穴回响，原创小调琶音（程序化即时合成，非原曲采样）",
    keywords: ["泰拉瑞亚", "terraria"],
    exact: [],
    anim: "coin",
    notes: [
      { freq: 440.00, dur: 0.09 },
      { freq: 523.25, dur: 0.09 },
      { freq: 659.25, dur: 0.09 },
      { freq: 880.00, dur: 0.14 },
      { freq: 783.99, dur: 0.09 },
      { freq: 659.25, dur: 0.09 },
      { freq: 587.33, dur: 0.30 }
    ]
  },
  {
    id: "castlevania_bell",
    label: "恶魔城 钟楼下行",
    tip: "致敬哥特城寨的钟楼感，原创半音下行（程序化即时合成，非原曲采样）",
    keywords: ["恶魔城", "castlevania", "德古拉"],
    exact: [],
    anim: "attack",
    notes: [
      { freq: 659.25, dur: 0.08 },
      { freq: 622.25, dur: 0.08 },
      { freq: 587.33, dur: 0.08 },
      { freq: 554.37, dur: 0.08 },
      { freq: 523.25, dur: 0.08 },
      { freq: 466.16, dur: 0.10 },
      { freq: 329.63, dur: 0.40 }
    ]
  },
  {
    id: "mario_jump",
    label: "超级马里奥 跳跃音符",
    tip: "致敬平台跳跃的弹跳感，原创上行三度（程序化即时合成，非原曲采样）",
    keywords: ["马里奥", "超级马里奥", "mario", "马里奥兄弟"],
    exact: [],
    anim: "jump",
    notes: [
      { freq: 392.00, dur: 0.08 },
      { freq: 523.25, dur: 0.08 },
      { freq: 659.25, dur: 0.08 },
      { freq: 783.99, dur: 0.10 },
      { freq: 659.25, dur: 0.08 },
      { freq: 523.25, dur: 0.08 },
      { freq: 783.99, dur: 0.30 }
    ]
  },
  {
    id: "tank_pulse",
    label: "坦克大战 基地脉冲",
    tip: "致敬守卫基地的机械脉冲，原创低音重复句（程序化即时合成，非原曲采样）",
    keywords: ["坦克大战", "坦克", "battle city", "battlecity"],
    exact: [],
    anim: "shoot",
    notes: [
      { freq: 164.81, dur: 0.10 },
      { freq: 164.81, dur: 0.06 },
      { freq: 196.00, dur: 0.10 },
      { freq: 164.81, dur: 0.06 },
      { freq: 246.94, dur: 0.10 },
      { freq: 164.81, dur: 0.22 }
    ]
  },
  {
    id: "balatro_shuffle",
    label: "小丑牌 洗牌切分",
    tip: "致敬牌桌爵士感，原创蓝调切分句（程序化即时合成，非原曲采样）",
    keywords: ["小丑牌", "balatro", "洗牌"],
    exact: [],
    anim: "ui",
    notes: [
      { freq: 523.25, dur: 0.10 },
      { freq: 622.25, dur: 0.10 },
      { freq: 698.46, dur: 0.10 },
      { freq: 783.99, dur: 0.10 },
      { freq: 932.33, dur: 0.12 },
      { freq: 783.99, dur: 0.10 },
      { freq: 698.46, dur: 0.28 }
    ]
  },
  {
    id: "pokemon_encounter",
    label: "宝可梦 野外遭遇",
    tip: "致敬野外遭遇的开场号角，原创上行四音（程序化即时合成，非原曲采样）",
    keywords: ["宝可梦", "精灵宝可梦", "pokemon", "皮卡丘"],
    exact: [],
    anim: "victory",
    notes: [
      { freq: 523.25, dur: 0.08 },
      { freq: 659.25, dur: 0.08 },
      { freq: 783.99, dur: 0.08 },
      { freq: 1046.50, dur: 0.16 },
      { freq: 783.99, dur: 0.08 },
      { freq: 1046.50, dur: 0.36 }
    ]
  }
];
