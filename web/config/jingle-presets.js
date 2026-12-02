/* ==========================================================================
   Gameso RPG 彩蛋旋律配置
   --------------------------------------------------------------------------
   这里放的是原创的经典 RPG 风格短序列，不是任何游戏的原始录音或原曲复刻。
   触发后由本地方波序列合成器即时生成，可试听、可选用、可导出。

   新增彩蛋：往 JINGLES 里追加一项即可。
   - keywords：输入框包含这些词时触发；
   - exact：输入框完全等于这些词时触发（适合 FF / DQ 这类短缩写）；
   - notes：freq 为赫兹，dur 为秒；
   - anim：victory / powerup / coin，对应舞台演示动作。
   ========================================================================== */
window.GAMESO_JINGLES = [
  {
    id: "rpg_victory",
    label: "RPG 胜利号角",
    tip: "致敬经典 RPG 胜利号角（程序化即时合成，非原曲采样）",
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
    label: "RPG 升级琶音",
    tip: "致敬经典 RPG 升级旋律（程序化即时合成，非原曲采样）",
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
    label: "RPG 宝箱开启",
    tip: "致敬经典 RPG 宝箱音效（程序化即时合成，非原曲采样）",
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
  }
];
