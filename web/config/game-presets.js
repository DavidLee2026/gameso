/* ==========================================================================
   Gameso 音效预设配置（数据驱动）
   --------------------------------------------------------------------------
   1. 新增游戏类型：往 gameTypes 里追加一项。
      - ready: true  会出现在顶部游戏类型栏，点击可切换；
      - ready: false 显示“敬请期待”，点击提示正在调优。
   2. 新增音效：往对应类型的 groups[].events[] 里追加事件即可。
      事件字段与现有 16 条完全一致：id / label / recipeDesc / vibes / genParams。
      id 建议全局唯一（不同游戏类型也不要重复），导出映射与选用记录都靠它。
   3. 事件会自动渲染左栏、快捷标签、AI 调音动作清单，不需要改页面布局代码。
   ========================================================================== */
window.GAMESO_GAME_PRESETS = {
  version: 1,
  defaultType: "action",
  gameTypes: [
    {
      id: "action",
      label: "动作 / 肉鸽",
      libraryTitle: "游戏动作库",
      ready: true,
      groups: [
        {
          id: "combat", label: "战斗 Combat", color: "#D68A54",
          events: [
            {
              id: "attack", label: "普通攻击", recipeDesc: "步进噪波 + 下坠方波 + 高通滤波",
              vibes: ["标准挥砍", "金属破风", "轻脆刀锋", "连环快斩"],
              genParams: () => ({
                wave: pick([0, 1, 3]), baseFreq: rnd(0.28, 0.56), minFreq: 0.05,
                slide: rnd(-0.55, -0.25), deltaSlide: rnd(-0.15, 0),
                attack: 0, sustain: rnd(0.03, 0.10), punch: rnd(0.35, 0.65), decay: rnd(0.10, 0.22),
                duty: rnd(0.2, 0.65), dutySweep: rnd(-0.2, 0.2),
                arpMod: 0, arpSpeed: 0, vibDepth: 0, vibSpeed: 0,
                lpFilter: rnd(0.65, 1.0), hpFilter: rnd(0.12, 0.30),
                phaser: rnd(-0.1, 0.1), phaserSweep: 0, repeat: 0
              })
            },
            {
              id: "heavy", label: "重击爆炸", recipeDesc: "低频步进噪波 + 相位器 + 低通滚降",
              vibes: ["重剑破甲", "低频轰击", "震屏巨爆", "闷雷砸地"],
              genParams: () => ({
                wave: 3, baseFreq: rnd(0.08, 0.24), minFreq: 0,
                slide: rnd(-0.35, -0.05), deltaSlide: rnd(-0.1, 0.05),
                attack: 0, sustain: rnd(0.12, 0.30), punch: rnd(0.5, 0.85), decay: rnd(0.32, 0.58),
                duty: 0.5, dutySweep: 0,
                arpMod: 0, arpSpeed: 0, vibDepth: rnd(0, 0.25), vibSpeed: rnd(0, 0.3),
                lpFilter: rnd(0.35, 0.75), hpFilter: 0,
                phaser: rnd(-0.35, 0.35), phaserSweep: rnd(-0.25, 0.1), repeat: chance(0.5) ? rnd(0.3, 0.6) : 0
              })
            },
            {
              id: "shoot", label: "远程射击", recipeDesc: "可变占空比方波 + 高速下滑扫频",
              vibes: ["清脆频闪", "破空锐响", "轻快连射", "高频掠过"],
              genParams: () => ({
                wave: pick([0, 1]), baseFreq: rnd(0.45, 0.85), minFreq: rnd(0.08, 0.2),
                slide: rnd(-0.55, -0.22), deltaSlide: rnd(-0.25, -0.05),
                attack: 0, sustain: rnd(0.08, 0.18), punch: rnd(0.1, 0.35), decay: rnd(0.12, 0.28),
                duty: rnd(0.15, 0.6), dutySweep: rnd(-0.3, 0.3),
                arpMod: 0, arpSpeed: 0, vibDepth: 0, vibSpeed: 0,
                lpFilter: 1.0, hpFilter: rnd(0.05, 0.22), phaser: 0, phaserSweep: 0, repeat: 0
              })
            },
            {
              id: "block", label: "格挡弹反", recipeDesc: "高频金属方波 + 瞬间上扬琶音",
              vibes: ["金属格挡", "叮当反弹", "硬质盾撞", "清脆回弹"],
              genParams: () => ({
                wave: pick([0, 4]), baseFreq: rnd(0.48, 0.78), minFreq: 0.1,
                slide: rnd(-0.12, 0.10), deltaSlide: 0,
                attack: 0, sustain: rnd(0.04, 0.09), punch: rnd(0.4, 0.7), decay: rnd(0.15, 0.32),
                duty: rnd(0.12, 0.35), dutySweep: 0.15,
                arpMod: rnd(0.28, 0.55), arpSpeed: rnd(0.68, 0.85),
                vibDepth: 0, vibSpeed: 0, lpFilter: 1.0, hpFilter: rnd(0.25, 0.45),
                phaser: 0, phaserSweep: 0, repeat: 0
              })
            }
          ]
        },
        {
          id: "move", label: "移动 Movement", color: "#4B8B6F",
          events: [
            {
              id: "jump", label: "跳跃", recipeDesc: "纯净方波 + 平滑上扬滑音",
              vibes: ["经典弹跳", "轻盈二段跳", "喷气推进", "短促利落"],
              genParams: () => ({
                wave: 0, baseFreq: rnd(0.22, 0.42), minFreq: 0,
                slide: rnd(0.18, 0.38), deltaSlide: rnd(0, 0.08),
                attack: 0, sustain: rnd(0.08, 0.20), punch: 0, decay: rnd(0.14, 0.28),
                duty: rnd(0.22, 0.55), dutySweep: rnd(-0.1, 0.1),
                arpMod: 0, arpSpeed: 0, vibDepth: 0, vibSpeed: 0,
                lpFilter: rnd(0.75, 1.0), hpFilter: rnd(0, 0.1), phaser: 0, phaserSweep: 0, repeat: 0
              })
            },
            {
              id: "land", label: "落地", recipeDesc: "极短促低通滤波闷响",
              vibes: ["闷响着地", "尘土震颤", "轻巧落定", "重靴砸地"],
              genParams: () => ({
                wave: 3, baseFreq: rnd(0.10, 0.22), minFreq: 0,
                slide: rnd(-0.4, -0.15), deltaSlide: 0,
                attack: 0, sustain: rnd(0.01, 0.04), punch: rnd(0.3, 0.5), decay: rnd(0.07, 0.14),
                duty: 0.5, dutySweep: 0, arpMod: 0, arpSpeed: 0, vibDepth: 0, vibSpeed: 0,
                lpFilter: rnd(0.18, 0.38), hpFilter: 0, phaser: 0, phaserSweep: 0, repeat: 0
              })
            },
            {
              id: "dash", label: "冲刺闪避", recipeDesc: "高通气流噪波 + 急速扫频",
              vibes: ["破空疾掠", "气流撕裂", "风声残留", "短促冲刺"],
              genParams: () => ({
                wave: 3, baseFreq: rnd(0.45, 0.75), minFreq: 0.1,
                slide: rnd(-0.35, 0.25), deltaSlide: -0.1,
                attack: rnd(0.01, 0.04), sustain: rnd(0.05, 0.12), punch: 0.2, decay: rnd(0.12, 0.22),
                duty: 0.5, dutySweep: 0, arpMod: 0, arpSpeed: 0, vibDepth: 0, vibSpeed: 0,
                lpFilter: 0.9, hpFilter: rnd(0.35, 0.60), phaser: rnd(0.1, 0.3), phaserSweep: -0.2, repeat: 0
              })
            },
            {
              id: "footstep", label: "脚步奔跑", recipeDesc: "极短低频噪波 + 快速衰减",
              vibes: ["轻快脚步", "沙土摩擦", "厚重踏步", "草叶沙响"],
              genParams: () => ({
                wave: 3, baseFreq: rnd(0.10, 0.20), minFreq: 0,
                slide: rnd(-0.24, -0.10), deltaSlide: 0,
                attack: 0, sustain: rnd(0.004, 0.014), punch: rnd(0.15, 0.35), decay: rnd(0.04, 0.09),
                duty: 0.5, dutySweep: 0, arpMod: 0, arpSpeed: 0, vibDepth: 0, vibSpeed: 0,
                lpFilter: rnd(0.18, 0.36), hpFilter: 0, phaser: 0, phaserSweep: 0, repeat: 0
              })
            }
          ]
        },
        {
          id: "magic", label: "状态与魔法 MAGIC", color: "#8E78B8",
          events: [
            {
              id: "magic", label: "魔法释放", recipeDesc: "三角/正弦波 + 强颤音 + 相位扫频",
              vibes: ["奥术嗡鸣", "咏唱升调", "秘法迸发", "幽紫回响"],
              genParams: () => ({
                wave: pick([2, 4, 0]), baseFreq: rnd(0.32, 0.62), minFreq: 0.08,
                slide: rnd(-0.18, 0.22), deltaSlide: rnd(-0.08, 0.08),
                attack: rnd(0.02, 0.08), sustain: rnd(0.18, 0.34), punch: rnd(0.15, 0.4), decay: rnd(0.25, 0.48),
                duty: rnd(0.3, 0.6), dutySweep: 0.2,
                arpMod: chance(0.6) ? rnd(0.15, 0.4) : 0, arpSpeed: rnd(0.45, 0.7),
                vibDepth: rnd(0.25, 0.6), vibSpeed: rnd(0.35, 0.7),
                lpFilter: rnd(0.65, 1.0), hpFilter: 0.05, phaser: rnd(0.15, 0.4), phaserSweep: rnd(-0.2, 0.2), repeat: 0
              })
            },
            {
              id: "heal", label: "治疗回复", recipeDesc: "温暖正弦波 + 上行琶音 + 轻柔颤音",
              vibes: ["温暖回升", "柔和泛音", "泉涌清亮", "圣光扩散"],
              genParams: () => ({
                wave: pick([2, 4]), baseFreq: rnd(0.38, 0.56), minFreq: 0,
                slide: rnd(0.08, 0.22), deltaSlide: 0,
                attack: rnd(0.04, 0.10), sustain: rnd(0.18, 0.32), punch: 0, decay: rnd(0.28, 0.46),
                duty: 0.5, dutySweep: 0, arpMod: rnd(0.22, 0.42), arpSpeed: rnd(0.48, 0.68),
                vibDepth: rnd(0.12, 0.28), vibSpeed: rnd(0.3, 0.55),
                lpFilter: 0.9, hpFilter: 0, phaser: 0, phaserSweep: 0, repeat: 0
              })
            },
            {
              id: "hurt", label: "角色受伤", recipeDesc: "锯齿/噪波混合 + 陡峭下坠",
              vibes: ["短促痛呼", "沉闷受击", "尖锐刺入", "闷哼倒退"],
              genParams: () => ({
                wave: pick([1, 3]), baseFreq: rnd(0.26, 0.52), minFreq: 0.04,
                slide: rnd(-0.65, -0.32), deltaSlide: -0.1,
                attack: 0, sustain: rnd(0.04, 0.10), punch: rnd(0.45, 0.75), decay: rnd(0.12, 0.24),
                duty: rnd(0.2, 0.5), dutySweep: 0, arpMod: 0, arpSpeed: 0, vibDepth: 0, vibSpeed: 0,
                lpFilter: rnd(0.55, 0.95), hpFilter: rnd(0.08, 0.2), phaser: 0, phaserSweep: 0, repeat: 0
              })
            },
            {
              id: "death", label: "角色阵亡", recipeDesc: "低频下行长滑音 + 缓慢崩解",
              vibes: ["长音下坠", "崩解消散", "悲壮收尾", "沉重落幕"],
              genParams: () => ({
                wave: pick([1, 3]), baseFreq: rnd(0.34, 0.52), minFreq: 0,
                slide: rnd(-0.56, -0.34), deltaSlide: rnd(-0.12, -0.04),
                attack: 0, sustain: rnd(0.20, 0.36), punch: rnd(0.10, 0.30), decay: rnd(0.45, 0.75),
                duty: rnd(0.3, 0.5), dutySweep: 0, arpMod: 0, arpSpeed: 0, vibDepth: rnd(0, 0.2), vibSpeed: rnd(0.2, 0.4),
                lpFilter: rnd(0.38, 0.68), hpFilter: 0, phaser: 0, phaserSweep: 0, repeat: 0
              })
            }
          ]
        },
        {
          id: "feedback", label: "反馈与界面 FEEDBACK", color: "#D2A83E",
          events: [
            {
              id: "coin", label: "金币拾取", recipeDesc: "8-Bit 方波 + 二段上行琶音跳频",
              vibes: ["双音叮当", "宝石高音", "街机加分", "温暖提示"],
              genParams: () => ({
                wave: 0, baseFreq: rnd(0.52, 0.78), minFreq: 0, slide: 0, deltaSlide: 0,
                attack: 0, sustain: rnd(0.04, 0.12), punch: rnd(0.25, 0.55), decay: rnd(0.18, 0.38),
                duty: rnd(0.35, 0.55), dutySweep: 0,
                arpMod: rnd(0.28, 0.55), arpSpeed: rnd(0.55, 0.75),
                vibDepth: 0, vibSpeed: 0, lpFilter: 1.0, hpFilter: 0, phaser: 0, phaserSweep: 0, repeat: 0
              })
            },
            {
              id: "powerup", label: "升级开箱", recipeDesc: "方波上行滑音 + 高频重触发闪烁",
              vibes: ["升级号角", "金色上扬", "光环扩散", "华丽收束"],
              genParams: () => ({
                wave: pick([0, 4]), baseFreq: rnd(0.26, 0.48), minFreq: 0,
                slide: rnd(0.16, 0.36), deltaSlide: 0.04,
                attack: 0, sustain: rnd(0.18, 0.34), punch: rnd(0.2, 0.45), decay: rnd(0.22, 0.42),
                duty: rnd(0.25, 0.55), dutySweep: 0.15,
                arpMod: rnd(0.25, 0.5), arpSpeed: rnd(0.45, 0.65),
                vibDepth: rnd(0.08, 0.22), vibSpeed: rnd(0.4, 0.65),
                lpFilter: 1.0, hpFilter: 0, phaser: 0, phaserSweep: 0, repeat: rnd(0.42, 0.68)
              })
            },
            {
              id: "kill", label: "怪物击杀", recipeDesc: "噪波爆点 + 快速下坠 + 短促闪烁",
              vibes: ["清脆击杀", "爆点收束", "爽快终结", "砰然消散"],
              genParams: () => ({
                wave: 3, baseFreq: rnd(0.42, 0.70), minFreq: 0.05,
                slide: rnd(-0.50, -0.20), deltaSlide: -0.08,
                attack: 0, sustain: rnd(0.02, 0.06), punch: rnd(0.50, 0.80), decay: rnd(0.10, 0.22),
                duty: 0.5, dutySweep: 0, arpMod: rnd(0, 0.25), arpSpeed: rnd(0.50, 0.70),
                vibDepth: 0, vibSpeed: 0,
                lpFilter: rnd(0.70, 1.0), hpFilter: rnd(0.15, 0.35), phaser: 0, phaserSweep: 0, repeat: 0
              })
            },
            {
              id: "ui", label: "UI 按钮确认", recipeDesc: "极短方波 + 单段上行跳频",
              vibes: ["清脆确认", "8-Bit 点击", "轻快选择", "界面反馈"],
              genParams: () => ({
                wave: 0, baseFreq: rnd(0.55, 0.80), minFreq: 0, slide: 0, deltaSlide: 0,
                attack: 0, sustain: rnd(0.015, 0.040), punch: rnd(0.10, 0.30), decay: rnd(0.04, 0.09),
                duty: 0.25, dutySweep: 0, arpMod: rnd(0.30, 0.50), arpSpeed: rnd(0.70, 0.90),
                vibDepth: 0, vibSpeed: 0, lpFilter: 1.0, hpFilter: 0, phaser: 0, phaserSweep: 0, repeat: 0
              })
            }
          ]
        }
      ]
    },
    {
      id: "card",
      label: "像素卡牌",
      libraryTitle: "卡牌音效库",
      ready: false,
      badge: "敬请期待",
      comingSoonTip: "正在调优中，欢迎在反馈区许愿",
      groups: []
    },
    {
      id: "sandbox",
      label: "沙盒挖矿",
      libraryTitle: "挖矿音效库",
      ready: false,
      badge: "敬请期待",
      comingSoonTip: "正在调优中，欢迎在反馈区许愿",
      groups: []
    }
  ]
};

/* --------------------------------------------------------------------------
   追加事件示例（复制到对应类型的 groups[].events[] 里即可）：

   {
     id: "card_shuffle", label: "洗牌", recipeDesc: "纸牌摩擦 + 短促颗粒噪波",
     vibes: ["纸牌摩擦", "清脆洗牌", "厚牌堆", "快速切牌"],
     genParams: () => ({
       wave: 3, baseFreq: rnd(0.18, 0.36), minFreq: 0,
       slide: rnd(-0.12, 0.08), deltaSlide: 0,
       attack: 0, sustain: rnd(0.03, 0.09), punch: rnd(0.15, 0.35), decay: rnd(0.08, 0.18),
       duty: 0.5, dutySweep: 0, arpMod: 0, arpSpeed: 0,
       vibDepth: 0, vibSpeed: 0, lpFilter: rnd(0.45, 0.8), hpFilter: rnd(0.05, 0.2),
       phaser: 0, phaserSweep: 0, repeat: 0
     })
   }
   -------------------------------------------------------------------------- */
