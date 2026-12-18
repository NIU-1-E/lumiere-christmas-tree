/* ==========================================================================
   Palettes & art direction
   Midnight ink (70%) · frost-teal (22%) · warm gold / candle ember (8%)
   ========================================================================== */

const THEMES = {
  midnight: {
    name: '午夜金',
    en: 'MIDNIGHT GILT',
    note: '香槟金 · 经典',
    css: {
      accent: '#F2D3A0',
      accent2: '#FFB27B',
      jade: '#5BDDAE',
      swatch: 'linear-gradient(135deg,#f8e2b9 0%,#d39a55 48%,#236552 100%)',
    },
    sky: {
      top: '#01050A', mid: '#041218', fog: '#06161A', cloud: '#0D2B32',
      auroraA: '#1C7F78', auroraB: '#5E69A0', auroraAmt: 0.82,
    },
    fx: {
      accent: '#F3C986', accent2: '#FF9E70', jade: '#41D7A1', cool: '#8FC9D9', warm: '#FFB35C',
      star: '#FFE0A0', star2: '#FFF5DB',
      groundA: '#0A2226', groundB: '#17494B',
    },
    garland: ['#FFD38A', '#FFE9BD', '#FFA078'],
    ornaments: ['#B5263F', '#D39B45', '#EADFC6', '#1E8762', '#246498', '#D7586F', '#F0C977', '#2A9CA1'],
    ornamentWeights: [20, 20, 17, 12, 11, 9, 8, 3],
    firework: ['#FFCB6B', '#FFE7B5', '#FF8E52', '#4AE2A7', '#77C8FF'],
    foliage: ['#083F35', '#0B5643', '#166F56', '#39AA7A', '#74C0C1'],
    ember: '#FFAA58',
  },
  aurora: {
    name: '极光青',
    en: 'AURORA JADE',
    note: '翡翠绿 · 澄澈',
    css: {
      accent: '#A7F3D9',
      accent2: '#7BCFFF',
      jade: '#56F0C8',
      swatch: 'linear-gradient(135deg,#d5fff4 0%,#52dfc4 45%,#225f8e 100%)',
    },
    sky: {
      top: '#010810', mid: '#041A22', fog: '#061B21', cloud: '#0B2E36',
      auroraA: '#1ED6B1', auroraB: '#4B88DF', auroraAmt: 1.0,
    },
    fx: {
      accent: '#8DF4DB', accent2: '#75CFFF', jade: '#35F4C1', cool: '#8DE5EE', warm: '#FFDA9C',
      star: '#C8FFF1', star2: '#F0FFFF',
      groundA: '#061E25', groundB: '#0D3F46',
    },
    garland: ['#A6F9E2', '#D9FFF4', '#67CEF0'],
    ornaments: ['#2466B1', '#27A68D', '#ECF6E8', '#9551B8', '#2A9CA1', '#DFC782', '#D85070', '#6B95E8'],
    ornamentWeights: [18, 15, 16, 10, 14, 12, 7, 8],
    firework: ['#8CFFE0', '#E0FFF8', '#58C7FF', '#FFE0A0', '#8F8CFF'],
    foliage: ['#073E37', '#0A574D', '#117A69', '#3CBC99', '#7BC9C7'],
    ember: '#FFD18D',
  },
  rose: {
    name: '绯红夜',
    en: 'ROSE NOËL',
    note: '玫瑰金 · 浪漫',
    css: {
      accent: '#FFC0B0',
      accent2: '#FF7E96',
      jade: '#58D5A5',
      swatch: 'linear-gradient(135deg,#ffe0c8 0%,#e26e7f 48%,#4a1b34 100%)',
    },
    sky: {
      top: '#080308', mid: '#180B13', fog: '#170D18', cloud: '#2B1521',
      auroraA: '#8F396D', auroraB: '#5C4EA6', auroraAmt: 0.80,
    },
    fx: {
      accent: '#F8B5A1', accent2: '#FF7F96', jade: '#4DCDA2', cool: '#D3A5C7', warm: '#FFC06D',
      star: '#FFE0BC', star2: '#FFF2E2',
      groundA: '#1B101A', groundB: '#3A1C29',
    },
    garland: ['#FFC3AA', '#FFE1C7', '#FF8A99'],
    ornaments: ['#B82D4D', '#D1A05A', '#F1E1CE', '#2C8A70', '#7B4D9A', '#E56C88', '#FFB77A', '#2D9CA7'],
    ornamentWeights: [20, 18, 16, 10, 10, 12, 10, 4],
    firework: ['#FFB79F', '#FFE6D7', '#FF6F8D', '#FFD178', '#77D9C0'],
    foliage: ['#083C34', '#0D5748', '#18745F', '#3DB08A', '#80BDB7'],
    ember: '#FFAB68',
  },
  glacier: {
    name: '冰晶蓝',
    en: 'GLACIER BLUE',
    note: '月光银 · 清冷',
    css: {
      accent: '#BFE1FF',
      accent2: '#85C7FF',
      jade: '#7CE8E3',
      swatch: 'linear-gradient(135deg,#eefaff 0%,#8dc9f7 46%,#274c80 100%)',
    },
    sky: {
      top: '#010614', mid: '#07162C', fog: '#091828', cloud: '#10273C',
      auroraA: '#3C82D9', auroraB: '#7BB8F2', auroraAmt: 0.88,
    },
    fx: {
      accent: '#B7DDFF', accent2: '#7FC7FF', jade: '#6BE8E4', cool: '#9DC8FF', warm: '#FFE2B0',
      star: '#D6EEFF', star2: '#FFFFFF',
      groundA: '#081A2B', groundB: '#13324C',
    },
    garland: ['#B9E4FF', '#EAF8FF', '#82BFFF'],
    ornaments: ['#22569A', '#2D93A7', '#F0F6FF', '#6D60B6', '#2D8F7C', '#E7CC88', '#C64E6C', '#5DA6E8'],
    ornamentWeights: [19, 13, 18, 10, 9, 13, 6, 12],
    firework: ['#ACD9FF', '#F1FAFF', '#6CB7FF', '#FFE0A0', '#70E4E0'],
    foliage: ['#07373E', '#0B4E55', '#126E6C', '#3EB3AD', '#88C9D4'],
    ember: '#FFD49B',
  },
};

const THEME_ORDER = ['midnight', 'aurora', 'rose', 'glacier'];

/* Convert the CSS-friendly theme into linear-light vectors used by shaders. */
function compileTheme(theme) {
  const lin = (hex, k = 1) => hexToLinear(hex, k);
  return {
    sky: {
      top: lin(theme.sky.top), mid: lin(theme.sky.mid), fog: lin(theme.sky.fog), cloud: lin(theme.sky.cloud),
      auroraA: lin(theme.sky.auroraA), auroraB: lin(theme.sky.auroraB), auroraAmt: theme.sky.auroraAmt,
    },
    fx: {
      accent: lin(theme.fx.accent), accent2: lin(theme.fx.accent2), jade: lin(theme.fx.jade),
      cool: lin(theme.fx.cool), warm: lin(theme.fx.warm),
      star: lin(theme.fx.star), star2: lin(theme.fx.star2),
      groundA: lin(theme.fx.groundA), groundB: lin(theme.fx.groundB),
    },
    garland: theme.garland.map((h) => lin(h)),
    ornaments: theme.ornaments.map((h) => lin(h)),
    firework: theme.firework.map((h) => lin(h, 2.4)),
    foliage: theme.foliage.map((h) => lin(h)),
    ember: lin(theme.ember),
  };
}

const DEFAULT_SETTINGS = {
  theme: 'midnight',
  bloom: 60,
  snow: 70,
  orbit: 38,
  autoRotate: true,
  aurora: true,
  mirror: true,
  sound: false,
};
