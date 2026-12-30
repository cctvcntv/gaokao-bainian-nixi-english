// 12 款游戏的原创 SVG 场景封面（用于首页卡片、开场过场与结算面板）
import { useId } from 'react';

const T = (id: string) => `cover-${id}`;

export default function GameCover({ id, className = '' }: { id: string; className?: string }) {
  const raw = useId(); const uid = raw.replace(/[^a-zA-Z0-9]/g, '');
  const g = (k: string) => `${k}-${uid}`;
  let body: React.ReactNode = null;
  let bg1 = '#0f1f4d'; let bg2 = '#1e3a8a';

  switch (id) {
    case 'tetris':
      bg1 = '#1e1b4b'; bg2 = '#4c1d95';
      body = (
        <g>
          <circle cx="268" cy="34" r="26" fill="#fde68a" opacity=".16" />
          {[[70, 118, '#f87171'], [104, 118, '#fbbf24'], [138, 118, '#34d399'], [104, 84, '#60a5fa']].map(([x, y, c], i) => (
            <rect key={i} x={x as number} y={y as number} width="30" height="30" rx="7" fill={c as string} stroke="#fff" strokeOpacity=".55" strokeWidth="2" />
          ))}
          {[[172, 118, '#c084fc'], [172, 84, '#f472b6']].map(([x, y, c], i) => <rect key={i} x={x as number} y={y as number} width="30" height="30" rx="7" fill={c as string} stroke="#fff" strokeOpacity=".55" strokeWidth="2" />)}
          <g transform="translate(240 78) rotate(14)">
            <rect x="0" y="0" width="26" height="26" rx="6" fill="#fbbf24" stroke="#fff" strokeOpacity=".6" strokeWidth="2" />
            <rect x="0" y="26" width="26" height="26" rx="6" fill="#fbbf24" stroke="#fff" strokeOpacity=".6" strokeWidth="2" />
            <rect x="26" y="26" width="26" height="26" rx="6" fill="#fbbf24" stroke="#fff" strokeOpacity=".6" strokeWidth="2" />
          </g>
          <path d="M48 60 l4 9 10 1 -8 7 2 10 -8 -5 -8 5 2 -10 -8 -7 10 -1z" fill="#fde68a" opacity=".8" />
          <text x="258" y="138" fontFamily="Georgia, serif" fontStyle="italic" fontSize="14" fill="#fff" opacity=".72">Aa</text>
        </g>
      ); break;
    case 'sokoban':
      bg1 = '#7c2d12'; bg2 = '#f59e0b';
      body = (
        <g>
          <rect x="0" y="122" width="320" height="48" fill="#000" opacity=".18" />
          {[[62, 92], [120, 92], [178, 92]].map(([x, y], i) => (
            <g key={i}>
              <rect x={x} y={y} width="42" height="42" rx="9" fill="#fed7aa" stroke="#fff" strokeWidth="2.5" strokeOpacity=".8" />
              <rect x={x + 8} y={y + 8} width="26" height="26" rx="5" fill="none" stroke="#b45309" strokeWidth="2.5" />
              <path d={`M${x + 15} ${y + 21} l9 9 m0 -9 l-9 9`} stroke="#b45309" strokeWidth="2.5" strokeLinecap="round" />
            </g>
          ))}
          {[[62, 138], [178, 138], [240, 92]].map(([x, y], i) => (
            <g key={i}><circle cx={x} cy={y + 12} r="12" fill="#fff" opacity=".22" /><circle cx={x} cy={y + 12} r="5" fill="#fde68a" stroke="#fff" strokeWidth="2" /></g>
          ))}
          <g transform="translate(232 30)">
            <circle cx="24" cy="26" r="22" fill="#fff" opacity=".92" />
            <circle cx="16" cy="22" r="4.5" fill="#7c2d12" /><circle cx="32" cy="22" r="4.5" fill="#7c2d12" />
            <path d="M16 36 q8 7 16 0" fill="none" stroke="#7c2d12" strokeWidth="3" strokeLinecap="round" />
            <path d="M2 26 q-8 -8 2 -12 M46 26 q8 -8 -2 -12" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
          </g>
          <text x="258" y="146" fontFamily="Georgia, serif" fontSize="30" fontWeight="700" fill="#fff" opacity=".8">?</text>
        </g>
      ); break;
    case 'raiden':
      bg1 = '#082f49'; bg2 = '#0e7490';
      body = (
        <g>
          {[[40, 34, 1.5], [90, 18, 1], [140, 48, 2], [228, 26, 1.4], [286, 62, 1.2], [62, 70, 1]].map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} fill="#e0f2fe" opacity=".8" />)}
          <g transform="translate(150 70)">
            <path d="M0 -26 L20 0 L44 16 L14 12 L10 34 L0 26 L-10 34 L-14 12 L-44 16 L-20 0 Z" fill="#e0f2fe" stroke="#7dd3fc" strokeWidth="2.5" strokeLinejoin="round" />
            <circle cx="0" cy="-4" r="8" fill="#f97316" />
            <path d="M-8 34 Q0 52 8 34" fill="#fb923c" opacity=".85" />
          </g>
          {[[58, 44], [252, 52]].map(([x, y], i) => (
            <g key={i} transform={`translate(${x} ${y})`}>
              <ellipse cx="0" cy="0" rx="22" ry="12" fill="#c084fc" stroke="#fff" strokeWidth="2" opacity=".9" />
              <circle cx="0" cy="-8" r="8" fill="#e9d5ff" opacity=".85" />
              <circle cx="-5" cy="0" r="2" fill="#1e293b" /><circle cx="5" cy="0" r="2" fill="#1e293b" />
            </g>
          ))}
          <path d="M132 66 L128 20 M174 66 L178 20" stroke="#fde68a" strokeWidth="4" strokeLinecap="round" opacity=".9" />
        </g>
      ); break;
    case 'match3':
      bg1 = '#831843'; bg2 = '#db2777';
      body = (
        <g>
          {[[96, 34], [224, 40], [160, 132]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="18" fill="#fbcfe8" opacity=".18" />)}
          {[[66, 42, '#f472b6', '◆'], [106, 42, '#fbbf24', '●'], [146, 42, '#34d399', '▲'], [66, 84, '#60a5fa', '■'], [106, 84, '#f472b6', '◆'], [146, 84, '#c084fc', '★'], [66, 126, '#fbbf24', '●'], [106, 126, '#60a5fa', '■'], [146, 126, '#f472b6', '◆']].map(([x, y, c, ch], i) => (
            <g key={i} transform={`translate(${x} ${y})`}>
              <rect x="-17" y="-17" width="34" height="34" rx="9" fill={c as string} stroke="#fff" strokeWidth="2" strokeOpacity=".7" />
              <text x="0" y="6" textAnchor="middle" fontSize="17" fill="#fff" opacity=".92">{ch}</text>
            </g>
          ))}
          {[208, 244, 280].map((x, i) => (
            <g key={i} transform={`translate(${x} ${i === 1 ? 96 : 64})`}>
              <rect x="-17" y="-17" width="34" height="34" rx="9" fill={['#f472b6', '#34d399', '#fbbf24'][i]} stroke="#fff" strokeWidth="2" strokeOpacity=".7" />
              <text x="0" y="6" textAnchor="middle" fontSize="17" fill="#fff">{[`?`, `!`, `♥`][i]}</text>
            </g>
          ))}
          <path d="M160 68 l6 12 13 2 -9 9 2 13 -12 -6 -12 6 2 -13 -9 -9 13 -2z" fill="#fde68a" />
        </g>
      ); break;
    case 'iq250':
      bg1 = '#3b0764'; bg2 = '#7c3aed';
      body = (
        <g>
          <circle cx="160" cy="84" r="46" fill="#fde68a" opacity=".92" />
          <circle cx="160" cy="84" r="46" fill="none" stroke="#fff" strokeWidth="3" opacity=".6" />
          <path d="M148 130 h24 v12 a8 8 0 0 1 -8 8 h-8 a8 8 0 0 1 -8 -8z" fill="#e2e8f0" />
          <rect x="146" y="142" width="28" height="6" rx="3" fill="#94a3b8" />
          <path d="M160 58 q-14 14 0 26 q14 -12 0 -26z" fill="#f59e0b" />
          <path d="M160 84 q-10 12 0 20 q10 -8 0 -20z" fill="#fbbf24" />
          {[[92, 52, '?', '#34d399'], [228, 50, 'IQ', '#f472b6'], [86, 112, '!', '#60a5fa'], [236, 112, '250', '#fde68a']].map(([x, y, s, c], i) => (
            <text key={i} x={x as number} y={y as number} textAnchor="middle" fontFamily="Georgia, serif" fontWeight="700" fontSize={s === 'IQ' || s === '250' ? 22 : 30} fill={c as string} opacity=".92">{s}</text>
          ))}
          {[[56, 86], [264, 86], [160, 22]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="4" fill="#fff" opacity=".6" />)}
        </g>
      ); break;
    case 'watermelon':
      bg1 = '#14532d'; bg2 = '#16a34a';
      body = (
        <g>
          <circle cx="160" cy="118" r="52" fill="#15803d" stroke="#052e16" strokeWidth="6" />
          <path d="M108 118 a52 52 0 0 1 104 0z" fill="#f87171" />
          <path d="M124 112 a36 36 0 0 1 72 0z" fill="#fca5a5" />
          {[[136, 104], [158, 94], [180, 106], [166, 112], [146, 114]].map(([x, y], i) => <ellipse key={i} cx={x} cy={y} rx="2.6" ry="4" fill="#1e293b" />)}
          {[[56, 62, 16, '#fbbf24'], [92, 38, 12, '#fb923c'], [236, 46, 18, '#a3e635'], [268, 82, 12, '#f472b6'], [48, 100, 10, '#60a5fa']].map(([x, y, r, c], i) => (
            <g key={i}><circle cx={x as number} cy={y as number} r={r as number} fill={c as string} stroke="#fff" strokeWidth="2" strokeOpacity=".7" /><circle cx={(x as number) - 3} cy={(y as number) - 4} r="2.5" fill="#fff" opacity=".6" /></g>
          ))}
          <path d="M146 26 l5 10 11 2 -8 8 2 11 -10 -5 -10 5 2 -11 -8 -8 11 -2z" fill="#fde68a" />
          <text x="160" y="164" textAnchor="middle" fontFamily="Georgia, serif" fontSize="12" fill="#ecfdf5" opacity=".75">merge & grow</text>
        </g>
      ); break;
    case 'goose':
      bg1 = '#9a3412'; bg2 = '#fb923c';
      body = (
        <g>
          <circle cx="268" cy="34" r="24" fill="#fde68a" opacity=".85" />
          <path d="M0 134 Q80 112 160 128 T320 124 L320 170 L0 170Z" fill="#166534" opacity=".75" />
          <g transform="translate(140 84)">
            <ellipse cx="0" cy="10" rx="52" ry="42" fill="#fff" stroke="#e2e8f0" strokeWidth="3" />
            <path d="M22 -8 Q30 -48 54 -44 Q72 -40 64 -14 Q58 4 40 6" fill="#fff" stroke="#e2e8f0" strokeWidth="3" />
            <circle cx="50" cy="-34" r="4" fill="#1e293b" />
            <path d="M64 -30 L86 -24 L64 -18 Z" fill="#f97316" />
            <ellipse cx="-8" cy="14" rx="26" ry="16" fill="#fef3c7" opacity=".8" />
            <text x="-8" y="19" textAnchor="middle" fontWeight="800" fontSize="14" fill="#b45309" fontFamily="Georgia, serif">word</text>
            <circle cx="-24" cy="-16" r="5" fill="#fda4af" opacity=".8" />
          </g>
          {[[42, 120], [250, 132], [286, 112]].map(([x, y], i) => <path key={i} d={`M${x} ${y} q6 -12 12 0 q6 -12 12 0`} fill="none" stroke="#bbf7d0" strokeWidth="3" strokeLinecap="round" opacity=".8" />)}
        </g>
      ); break;
    case 'farm':
      bg1 = '#3f6212'; bg2 = '#65a30d';
      body = (
        <g>
          <circle cx="264" cy="36" r="24" fill="#fde68a" />
          <path d="M0 110 Q70 76 150 104 T320 96 L320 170 L0 170Z" fill="#15803d" opacity=".9" />
          <path d="M0 132 Q90 108 190 130 T320 126 L320 170 L0 170Z" fill="#166534" />
          {[[70, 128, '🌱'], [124, 134, '🥕'], [180, 130, '🌽'], [236, 136, '🍅']].map(([x, y, emo], i) => (
            <g key={i}>
              <ellipse cx={x as number} cy={(y as number) + 18} rx="26" ry="10" fill="#7c2d12" opacity=".55" />
              <text x={x as number} y={(y as number) + 8} textAnchor="middle" fontSize="30">{emo}</text>
            </g>
          ))}
          <g transform="translate(160 44)">
            <rect x="-36" y="-16" width="72" height="30" rx="9" fill="#fff" opacity=".92" />
            <text x="0" y="5" textAnchor="middle" fontWeight="800" fontSize="13" fill="#3f6212" fontFamily="Georgia, serif">harvest Aa</text>
          </g>
          <path d="M28 92 h40 M28 80 h40 M28 104 v-34 M68 104 v-34" stroke="#fde68a" strokeWidth="4" strokeLinecap="round" opacity=".8" />
        </g>
      ); break;
    case 'jet':
      bg1 = '#0b1640'; bg2 = '#1d4ed8';
      body = (
        <g>
          {[[36, 28], [96, 18], [186, 30], [270, 22], [290, 78], [30, 92], [120, 58]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i % 3 === 0 ? 1.8 : 1.1} fill="#e0f2fe" opacity=".85" />)}
          <circle cx="266" cy="120" r="34" fill="#38bdf8" opacity=".2" />
          <g transform="translate(160 102)">
            <path d="M-14 30 Q0 66 14 30" fill="#fb923c" opacity=".9" />
            <path d="M0 -38 L16 -8 L44 18 L16 14 L12 34 L0 26 L-12 34 L-16 14 L-44 18 L-16 -8 Z" fill="#e0f2fe" stroke="#7dd3fc" strokeWidth="3" strokeLinejoin="round" />
            <circle cx="0" cy="-8" r="9" fill="#0ea5e9" stroke="#fff" strokeWidth="2" />
          </g>
          {[[64, 62, 'apple'], [248, 52, 'dream']].map(([x, y, t], i) => (
            <g key={i} transform={`translate(${x} ${y})`}>
              <rect x="-34" y="-15" width="68" height="30" rx="15" fill="#0e7490" stroke="#7dd3fc" strokeWidth="2" />
              <circle cx="-24" cy="0" r="4" fill="#fde68a" /><circle cx="24" cy="0" r="4" fill="#fde68a" />
              <text x="0" y="4" textAnchor="middle" fontWeight="800" fontSize="12" fill="#f8fafc">{t as string}</text>
            </g>
          ))}
          <path d="M138 46 L122 8 M182 46 L198 8" stroke="#fde68a" strokeWidth="4" strokeLinecap="round" opacity=".9" />
        </g>
      ); break;
    case 'dash':
      bg1 = '#134e4a'; bg2 = '#0e7490';
      body = (
        <g>
          <circle cx="262" cy="40" r="26" fill="#fde68a" />
          <path d="M0 96 Q80 70 160 92 T320 84 L320 170 L0 170Z" fill="#065f46" opacity=".85" />
          <path d="M96 170 L128 78 L192 78 L224 170Z" fill="#1e293b" />
          <path d="M160 78 L160 170" stroke="#facc15" strokeWidth="6" strokeDasharray="16 14" />
          <path d="M108 170 L136 92 M212 170 L184 92" stroke="#e2e8f0" strokeWidth="4" opacity=".85" />
          {[[84, 74], [236, 74]].map(([x, y], i) => (
            <g key={i} transform={`translate(${x} ${y})`}>
              <rect x="-30" y="-16" width="60" height="30" rx="10" fill="#2563eb" stroke="#93c5fd" strokeWidth="2.5" />
              <text x="0" y="4" textAnchor="middle" fontWeight="800" fontSize="13" fill="#fff" fontFamily="Georgia, serif">{i === 0 ? 'fast' : 'goal'}</text>
            </g>
          ))}
          <g transform="translate(160 132)">
            <rect x="-25" y="-26" width="50" height="54" rx="12" fill="#f43f5e" stroke="#fecdd3" strokeWidth="2.5" />
            <rect x="-17" y="-16" width="34" height="18" rx="6" fill="#bae6fd" />
            <rect x="-5" y="8" width="10" height="16" rx="4" fill="#fef08a" />
            <rect x="-32" y="-14" width="9" height="18" rx="4" fill="#0f172a" /><rect x="23" y="-14" width="9" height="18" rx="4" fill="#0f172a" />
            <rect x="-32" y="10" width="9" height="18" rx="4" fill="#0f172a" /><rect x="23" y="10" width="9" height="18" rx="4" fill="#0f172a" />
          </g>
        </g>
      ); break;
    case 'clash':
      bg1 = '#4a1d5e'; bg2 = '#c2410c';
      body = (
        <g>
          <circle cx="160" cy="86" r="62" fill="#fde68a" opacity=".14" />
          {Array.from({ length: 10 }).map((_, i) => { const a = (Math.PI * 2 * i) / 10; return <line key={i} x1={160 + Math.cos(a) * 46} y1={86 + Math.sin(a) * 46} x2={160 + Math.cos(a) * 60} y2={86 + Math.sin(a) * 60} stroke="#fde68a" strokeWidth="4" strokeLinecap="round" opacity=".75" />; })}
          <text x="160" y="98" textAnchor="middle" fontFamily="Georgia, serif" fontWeight="900" fontSize="32" fill="#fff">VS</text>
          {[[82, 78, '#f97316', '🐯'], [238, 78, '#38bdf8', '🐻']].map(([x, y, c, emo], i) => (
            <g key={i} transform={`translate(${x} ${y})`}>
              <circle cx="0" cy="0" r="34" fill="#fff" stroke={c as string} strokeWidth="5" />
              <text x="0" y="13" textAnchor="middle" fontSize="38">{emo}</text>
              <path d={i === 0 ? 'M24 14 q26 -10 36 -30' : 'M-24 14 q-26 -10 -36 -30'} fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity=".7" />
            </g>
          ))}
          <text x="160" y="160" textAnchor="middle" fontFamily="Georgia, serif" fontSize="13" fill="#fff" opacity=".78">listen · block · spell</text>
        </g>
      ); break;
    case 'keep':
      bg1 = '#172554'; bg2 = '#1e40af';
      body = (
        <g>
          <circle cx="54" cy="36" r="20" fill="#fde68a" />
          {[[110, 24], [186, 40], [276, 30], [30, 82]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="1.6" fill="#e0f2fe" opacity=".8" />)}
          <path d="M0 128 Q86 104 170 122 T320 112 L320 170 L0 170Z" fill="#166534" opacity=".85" />
          <g transform="translate(238 104)">
            <rect x="-40" y="-44" width="80" height="64" rx="6" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="2.5" />
            <rect x="-46" y="-64" width="20" height="22" rx="4" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="2.5" />
            <rect x="-10" y="-70" width="20" height="28" rx="4" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="2.5" />
            <rect x="26" y="-64" width="20" height="22" rx="4" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="2.5" />
            <path d="M-11 20 v-26 a11 11 0 0 1 22 0 v26z" fill="#7c2d12" />
            <path d="M-4 -76 L0 -94 L4 -76" fill="#f87171" stroke="#fca5a5" strokeWidth="2" />
          </g>
          {[[70, 110, '👾', 'adapt'], [118, 86, '🐲', 'brave']].map(([x, y, emo, t], i) => (
            <g key={i} transform={`translate(${x} ${y})`}>
              <text x="0" y="-12" textAnchor="middle" fontSize="30">{emo}</text>
              <rect x="-30" y="0" width="60" height="24" rx="8" fill="#fff" stroke="#38bdf8" strokeWidth="2" />
              <text x="0" y="17" textAnchor="middle" fontWeight="800" fontSize="12" fill="#1e293b" fontFamily="Georgia, serif">{t as string}</text>
            </g>
          ))}
        </g>
      ); break;
    default:
      body = <text x="160" y="96" textAnchor="middle" fontSize="42">🎮</text>;
  }

  return (
    <svg className={`gcover ${className}`} viewBox="0 0 320 170" preserveAspectRatio="xMidYMid slice" role="img" aria-label={`${id} 封面插画`}>
      <defs>
        <linearGradient id={g('bg')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={bg1} /><stop offset="100%" stopColor={bg2} />
        </linearGradient>
        <radialGradient id={g('shine')} cx="24%" cy="16%" r="80%">
          <stop offset="0%" stopColor="#fff" stopOpacity=".28" /><stop offset="55%" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="320" height="170" fill={`url(#${g('bg')})`} />
      <rect width="320" height="170" fill={`url(#${g('shine')})`} />
      {body}
    </svg>
  );
}

export const GAME_BGM: Record<string, 'arcade' | 'puzzle' | 'calm'> = {
  jet: 'arcade', dash: 'arcade', clash: 'arcade', keep: 'arcade', raiden: 'arcade', tetris: 'arcade', goose: 'arcade', iq250: 'arcade',
  match3: 'puzzle', watermelon: 'puzzle', sokoban: 'puzzle',
  farm: 'calm',
};

export const GAME_CATEGORY: Record<string, string> = {
  tetris: '经典益智', sokoban: '经典益智', match3: '经典益智', iq250: '经典益智', watermelon: '经典益智',
  jet: '听音竞技', dash: '听音竞技', goose: '听音竞技',
  clash: '拼写对战', keep: '拼写对战',
  raiden: '动作闯关', farm: '收集经营',
};
