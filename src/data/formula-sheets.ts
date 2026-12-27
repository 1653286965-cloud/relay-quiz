export type FormulaSheetId = "q20" | "q21";

export interface FormulaItem {
  id: string;
  label: string;
  tag?: string;
  expression: string;
  note: string;
  example?: string;
}

export interface FormulaSection {
  id: string;
  title: string;
  items: FormulaItem[];
}

export interface FormulaSheet {
  id: FormulaSheetId;
  number: 20 | 21;
  badge: string;
  title: string;
  subtitle: string;
  mnemonic: string;
  pptPages: string;
  tone: "current" | "distance";
  examTip: string;
  sections: FormulaSection[];
}

const frac = (numerator: string, denominator: string) =>
  `<span class="frac"><span class="frac-num">${numerator}</span><span class="frac-den">${denominator}</span></span>`;

export const FORMULA_SHEETS: FormulaSheet[] = [
  {
    id: "q20",
    number: 20,
    badge: "第20题 · 电流保护",
    title: "三段式电流保护",
    subtitle: "先算短路电流，再整定三段并校验",
    mnemonic: "定值取最大 · 校验取最小",
    pptPages: "对照：第二章PPT第24、26、27、38、39、41、54、56、58页",
    tone: "current",
    examTip: "每段按“公式 → 代入 → 结果与时限 → 校验 → 是否满足”写。Ⅲ段不是用短路电流整定，而是按最大负荷、自启动和可靠返回整定。",
    sections: [
      {
        id: "q20-basic",
        title: "基础量",
        items: [
          {
            id: "q20-line-reactance",
            label: "线路电抗",
            expression: "X = z<sub>1</sub>l",
            note: "线路电抗等于单位长度电抗乘线路长度。",
            example: "X<sub>AB</sub>＝0.4×12＝4.8 Ω；X<sub>BC</sub>＝0.4×18＝7.2 Ω",
          },
          {
            id: "q20-emf",
            label: "相电动势与两相分子",
            expression:
              `E<sub>φ</sub> = ${frac("10.5", "√3")} ≈ 6.062 kV<br>${frac("√3", "2")}E<sub>φ</sub> = 5.25 kV`,
            note: "整定电流用 Eφ；最小方式两相短路的分子可直接用 5.25 kV。kV 除以 Ω 得到 kA。",
          },
          {
            id: "q20-max-three-phase",
            label: "最大方式三相短路",
            tag: "整定用",
            expression:
              `I<sub>k.max</sub><sup>(3)</sup> = ${frac("E<sub>φ</sub>", "X<sub>S.min</sub> + X<sub>Σ</sub>")}`,
            note: "最大运行方式电源电抗最小，Xs.min＝0.8 Ω；三相短路电流最大，用于确定动作电流。",
            example:
              `B母线：${frac("6.062", "0.8＋4.8")}≈1.083 kA；C母线：${frac("6.062", "0.8＋4.8＋7.2")}≈0.474 kA`,
          },
          {
            id: "q20-min-two-phase",
            label: "最小方式两相短路",
            tag: "校验用",
            expression:
              `I<sub>k.min</sub><sup>(2)</sup> = ${frac(`${frac("√3", "2")}E<sub>φ</sub>`, "X<sub>S.max</sub> + X<sub>Σ</sub>")}<br>= ${frac("5.25", "X<sub>S.max</sub> + X<sub>Σ</sub>")}`,
            note: "最小运行方式电源电抗最大，Xs.max＝1.2 Ω；两相短路电流比三相小，用于范围、灵敏系数和后备校验。",
            example: `B母线：${frac("5.25", "1.2＋4.8")}＝875.0 A`,
          },
        ],
      },
      {
        id: "q20-setting",
        title: "三段整定与时限",
        items: [
          {
            id: "q20-stage-1",
            label: "保护1 · Ⅰ段动作电流",
            tag: "瞬时速断",
            expression:
              "I<sub>op.1</sub><sup>Ⅰ</sup> = K<sub>rel</sub><sup>Ⅰ</sup>I<sub>k.B.max</sub><sup>(3)</sup>",
            note: "躲过本线路AB末端B母线最大三相短路电流；Ⅰ段可靠系数取1.2。",
            example: "1.2×1082.5≈1299 A；t<sub>1</sub><sup>Ⅰ</sup>＝0 s",
          },
          {
            id: "q20-downstream-stage-1",
            label: "下级保护2 · Ⅰ段",
            tag: "先求下级",
            expression:
              "I<sub>op.2</sub><sup>Ⅰ</sup> = K<sub>rel</sub><sup>Ⅰ</sup>I<sub>k.C.max</sub><sup>(3)</sup>",
            note: "保护2的本线路是BC，末端为C母线；这里仍用Ⅰ段可靠系数1.2。",
            example: "1.2×473.6≈568.3 A",
          },
          {
            id: "q20-stage-2",
            label: "保护1 · Ⅱ段动作电流",
            tag: "向上配合",
            expression:
              "I<sub>op.1</sub><sup>Ⅱ</sup> = K<sub>rel</sub><sup>Ⅱ</sup>I<sub>op.2</sub><sup>Ⅰ</sup>",
            note: "与下级保护2Ⅰ段配合。本题单侧电源、无分支，分支系数取1；Ⅱ段可靠系数用1.1，不是刚才的1.2。",
            example: "1.1×568.3≈625.2 A",
          },
          {
            id: "q20-time-2",
            label: "Ⅱ段动作时限",
            tag: "阶梯时限",
            expression: "t<sub>1</sub><sup>Ⅱ</sup> = t<sub>2</sub><sup>Ⅰ</sup> + Δt = 0 + 0.5 = 0.5 s",
            note: "下级保护2Ⅰ段瞬时动作，上级保护1Ⅱ段比它高一个时间级差。",
          },
          {
            id: "q20-stage-3",
            label: "保护1 · Ⅲ段动作电流",
            tag: "按负荷整定",
            expression:
              `I<sub>op.1</sub><sup>Ⅲ</sup> = ${frac("K<sub>rel</sub><sup>Ⅲ</sup>K<sub>ss</sub>", "K<sub>re</sub>")} × I<sub>L.max</sub>`,
            note: "可靠系数与自启动系数在分子，返回系数在分母。Kre＜1，位于分母也会使动作电流增大。",
            example: `${frac("1.15×1.5", "0.85")}×150≈304.4 A`,
          },
          {
            id: "q20-time-3",
            label: "Ⅲ段动作时限",
            tag: "阶梯时限",
            expression:
              't<sub>1</sub><sup>Ⅲ</sup> = t<sub>2</sub><sup>Ⅲ</sup> + Δt = 1.5 + 0.5 <span class="nowrap">= 2.0 s</span>',
            note: "与下级保护2的Ⅲ段配合，动作值低但延时最长，用来承担近后备和远后备。",
          },
        ],
      },
      {
        id: "q20-check",
        title: "保护范围、灵敏度与结论",
        items: [
          {
            id: "q20-stage-1-range",
            label: "Ⅰ段最小保护范围",
            tag: "最小方式 · 两相",
            expression:
              `I<sub>op.1</sub><sup>Ⅰ</sup> = ${frac("5.25", "X<sub>S.max</sub> + z<sub>1</sub>l<sub>min</sub>")}<br>l<sub>min</sub> = ${frac(`${frac("5.25", "I<sub>op.1</sub><sup>Ⅰ</sup>")} − X<sub>S.max</sub>`, "z<sub>1</sub>")}`,
            note: "令最小方式两相短路电流恰好等于Ⅰ段动作电流，反解边界距离。5.25 用 kV，动作电流换成 kA，算出的电抗单位才是 Ω。",
            example:
              `${frac(`${frac("5.25", "1.299")}−1.2`, "0.4")}≈7.10 km；${frac("l<sub>min</sub>", "12")}×100%≈59.2%≥15%，满足`,
          },
          {
            id: "q20-sensitivity-2",
            label: "Ⅱ段灵敏度",
            tag: "本线末端",
            expression: `K<sub>sen</sub><sup>Ⅱ</sup> = ${frac("I<sub>k.B.min</sub><sup>(2)</sup>", "I<sub>op.1</sub><sup>Ⅱ</sup>")} ≥ 1.3`,
            note: "最小运行方式下本线路AB末端B母线两相短路；这是保护范围内最不利的校验条件。",
            example: `${frac("875.0", "625.2")}≈1.40，满足`,
          },
          {
            id: "q20-sensitivity-3-near",
            label: "Ⅲ段近后备",
            tag: "本线末端",
            expression: `K<sub>sen.近</sub><sup>Ⅲ</sup> = ${frac("I<sub>k.B.min</sub><sup>(2)</sup>", "I<sub>op.1</sub><sup>Ⅲ</sup>")} ≥ 1.3`,
            note: "近后备仍看本线路AB末端B母线的最小两相短路电流，直接复用前面算出的 875.0 A。",
            example: `${frac("875.0", "304.4")}≈2.87，满足`,
          },
          {
            id: "q20-sensitivity-3-far",
            label: "Ⅲ段远后备",
            tag: "相邻线末端",
            expression: `K<sub>sen.远</sub><sup>Ⅲ</sup> = ${frac("I<sub>k.C.min</sub><sup>(2)</sup>", "I<sub>op.1</sub><sup>Ⅲ</sup>")} ≥ 1.2`,
            note: "远后备看相邻线路BC末端C母线，总电抗要串入电源、AB和BC，分子仍为 5.25 kV。",
            example:
              `I<sub>k.C.min</sub><sup>(2)</sup>＝${frac("5.25", "1.2＋4.8＋7.2")}≈0.3977 kA＝397.7 A；${frac("397.7", "304.4")}≈1.31，满足`,
          },
        ],
      },
    ],
  },
  {
    id: "q21",
    number: 21,
    badge: "第21题 · 距离保护",
    title: "二段式距离保护",
    subtitle: "先算线路阻抗，再整定与校验，最后比较测量阻抗",
    mnemonic: "Ⅰ段看本线 · Ⅱ段配下级Ⅰ段",
    pptPages: "对照：第三章PPT第59、61–64页",
    tone: "distance",
    examTip: "整定按“公式 → 代入 → 阻抗与时限”；动作分析先算 Zm，再与Ⅰ、Ⅱ段定值比较并确认正方向。本题不需要短路电流或最大、最小运行方式。",
    sections: [
      {
        id: "q21-basic",
        title: "基础量",
        items: [
          {
            id: "q21-line-impedance",
            label: "线路阻抗与测量阻抗",
            expression: "Z = z<sub>1</sub>l",
            note: "距离保护整定和动作判断都用阻抗。相间金属性短路、无过渡电阻时，测量阻抗也等于单位长度阻抗乘故障距离。",
            example: "Z<sub>AB</sub>＝0.4×50＝20.0 Ω；Z<sub>BC</sub>＝0.4×45＝18.0 Ω",
          },
        ],
      },
      {
        id: "q21-setting",
        title: "距离Ⅰ段与Ⅱ段",
        items: [
          {
            id: "q21-stage-1",
            label: "保护1 · 距离Ⅰ段",
            tag: "本线路末端",
            expression: "Z<sub>set.1</sub><sup>Ⅰ</sup> = K<sub>rel</sub><sup>Ⅰ</sup>Z<sub>AB</sub>",
            note: "躲过本线路AB末端短路；距离Ⅰ段瞬时动作。本题可靠系数取0.8。",
            example: "0.8×20.0＝16.0 Ω；t<sub>1</sub><sup>Ⅰ</sup>＝0 s",
          },
          {
            id: "q21-downstream-stage-1",
            label: "下级保护2 · 距离Ⅰ段",
            tag: "配合对象",
            expression: "Z<sub>set.2</sub><sup>Ⅰ</sup> = K<sub>rel</sub><sup>Ⅰ</sup>Z<sub>BC</sub>",
            note: "保护2的本线路是BC。它只有14.4 Ω，不能拿BC全长18 Ω直接作为保护1Ⅱ段的配合对象。",
            example: "0.8×18.0＝14.4 Ω；t<sub>2</sub><sup>Ⅰ</sup>＝0 s",
          },
          {
            id: "q21-stage-2",
            label: "保护1 · 距离Ⅱ段",
            tag: "与下级Ⅰ段配合",
            expression:
              "Z<sub>set.1</sub><sup>Ⅱ</sup> = K<sub>rel</sub><sup>Ⅱ</sup>(Z<sub>AB</sub> + K<sub>b.min</sub>Z<sub>set.2</sub><sup>Ⅰ</sup>)",
            note: "Kb.min 是分支系数电流比。本题单侧电源、无分支，Kb.min＝1；Ⅰ、Ⅱ段可靠系数均取0.8。",
            example: "0.8×(20.0＋1×14.4)＝27.52 Ω",
          },
          {
            id: "q21-time-2",
            label: "距离Ⅱ段时限",
            tag: "阶梯时限",
            expression: "t<sub>1</sub><sup>Ⅱ</sup> = t<sub>2</sub><sup>Ⅰ</sup> + Δt = 0 + 0.5 = 0.5 s",
            note: "比下级保护2距离Ⅰ段高一个时间级差，以保证下级先动作。",
          },
        ],
      },
      {
        id: "q21-check-action",
        title: "灵敏性校验与动作判断",
        items: [
          {
            id: "q21-stage-1-range",
            label: "距离Ⅰ段保护范围",
            tag: "阻抗比",
            expression: `${frac("Z<sub>set.1</sub><sup>Ⅰ</sup>", "Z<sub>AB</sub>")} × 100% ≥ 15%`,
            note: "Ⅰ段动作阻抗占本线路AB全长阻抗的百分比就是保护范围占比。",
            example: `${frac("16.0", "20.0")}×100%＝80%≥15%，满足`,
          },
          {
            id: "q21-sensitivity-2",
            label: "距离Ⅱ段灵敏度",
            tag: "覆盖本线全长",
            expression: `K<sub>sen</sub><sup>Ⅱ</sup> = ${frac("Z<sub>set.1</sub><sup>Ⅱ</sup>", "Z<sub>AB</sub>")} ≥ 1.25`,
            note: "Ⅱ段应可靠覆盖本线路AB全长。27.52 Ω大于AB全长20 Ω，还能伸入BC 7.52 Ω，但小于下级Ⅰ段14.4 Ω。",
            example: `${frac("27.52", "20.0")}＝1.376≈1.38≥1.25，满足`,
          },
          {
            id: "q21-fault-impedance",
            label: "故障测量阻抗",
            tag: "金属性短路",
            expression: "Z<sub>m</sub> = z<sub>1</sub>l<sub>k</sub>",
            note: "正方向金属性相间短路，无过渡电阻，可直接按故障距离求测量阻抗。",
            example: "距A侧45 km：Z<sub>m</sub>＝0.4×45＝18.0 Ω",
          },
          {
            id: "q21-action",
            label: "动作段别判断",
            tag: "先看方向",
            expression:
              "Z<sub>m</sub> ≤ Z<sub>set.1</sub><sup>Ⅰ</sup> → Ⅰ段瞬时动作<br>Z<sub>set.1</sub><sup>Ⅰ</sup> ＜ Z<sub>m</sub> ≤ Z<sub>set.1</sub><sup>Ⅱ</sup> → Ⅱ段延时动作<br>Z<sub>m</sub> ＞ Z<sub>set.1</sub><sup>Ⅱ</sup> → 本保护不动作",
            note: "比较前先确认是正方向故障。本题 16.0 Ω＜18.0 Ω＜27.52 Ω，落在Ⅰ段之外、Ⅱ段之内。",
            example: "距离Ⅰ段不动作；距离Ⅱ段启动，经0.5 s延时动作并跳开QF1。",
          },
        ],
      },
    ],
  },
];
