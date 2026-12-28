import { useId } from 'react';

interface Props {
  word: string;
  scene?: string;
  palette?: string[];
  caption?: string;
  className?: string;
  rounded?: boolean;
  showLabel?: boolean;
}

function splitCaption(text: string, max = 15): string[] {
  const s = String(text || '').replace(/\s+/g, ' ').trim();
  if (!s) return [];
  if (s.length <= max) return [s];
  const cut = s.slice(0, max);
  const rest = s.slice(max);
  return rest.length > max ? [cut, `${rest.slice(0, max - 1)}…`] : [cut, rest];
}

export default function WordArt({ word, scene = 'spark', palette, caption = '', className = '', rounded = true, showLabel = true }: Props) {
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9]/g, '');
  const bg = palette?.[0] || '#12172b';
  const a = palette?.[1] || '#ff5b36';
  const l = palette?.[2] || '#ffd166';
  const w = String(word || '').toUpperCase().slice(0, 12);
  const capLines = splitCaption(caption);
  const capW = Math.min(392, Math.max(150, ...capLines.map((s) => s.length * 17 + 32)));
  const capH = capLines.length > 1 ? 68 : 42;

  const star = (cx: number, cy: number, r: number, fill = l, opacity = 1) => {
    const pts: string[] = [];
    for (let i = 0; i < 10; i += 1) {
      const ang = (Math.PI / 5) * i - Math.PI / 2;
      const rr = i % 2 === 0 ? r : r * 0.42;
      pts.push(`${(cx + Math.cos(ang) * rr).toFixed(1)},${(cy + Math.sin(ang) * rr).toFixed(1)}`);
    }
    return <polygon points={pts.join(' ')} fill={fill} opacity={opacity} />;
  };
  const sparkDots = (pts: [number, number, number][], color = l) => pts.map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} fill={color} opacity={0.55 + (i % 3) * 0.15} />);

  let art: React.ReactNode = null;
  switch (scene) {
    case 'station':
      art = (
        <g>
          <circle cx="485" cy="178" r="102" fill={l} opacity="0.95" />
          <circle cx="485" cy="178" r="138" fill="none" stroke={l} strokeWidth="1.5" opacity="0.35" />
          <circle cx="485" cy="178" r="170" fill="none" stroke={l} strokeWidth="1" opacity="0.16" />
          <path d="M0 330 L150 285 L270 318 L400 276 L560 310 L640 288 L640 480 L0 480 Z" fill="#070b16" opacity="0.62" />
          <path d="M40 420 L420 320 M120 468 L455 325" stroke={l} strokeWidth="2" opacity="0.55" />
          {[0, 1, 2, 3, 4].map((i) => <line key={i} x1={80 + i * 72} y1={468 - i * 22} x2={150 + i * 72} y2={442 - i * 22} stroke={l} strokeWidth="3" opacity="0.38" />)}
          <g>
            <path d="M330 292 L330 274 Q370 244 410 274 L410 292" fill="none" stroke={l} strokeWidth="8" strokeLinecap="round" />
            <rect x="292" y="288" width="104" height="126" rx="16" fill="#0b1020" stroke={l} strokeWidth="3" />
            <line x1="310" y1="318" x2="378" y2="318" stroke={l} strokeWidth="4" opacity="0.55" />
            <rect x="316" y="334" width="26" height="18" rx="4" fill={a} transform="rotate(-8 329 343)" />
            <circle cx="372" cy="376" r="13" fill="none" stroke={l} strokeWidth="2" opacity="0.7" />
            <path d="M302 414 L386 414" stroke={l} strokeWidth="3" opacity="0.45" />
          </g>
          <g opacity="0.92">
            <circle cx="540" cy="300" r="11" fill="#0b1020" />
            <path d="M534 314 Q540 306 546 314 L550 352 L540 386 L530 386 L534 352 L526 330 Z" fill="#0b1020" />
            <path d="M540 386 L506 438 L518 438 L540 398 L562 438 L574 438 L540 386 Z" fill="#0b1020" opacity="0.55" />
          </g>
          <path d="M70 228 q18 -16 36 0 q18 -16 36 0" fill="none" stroke={l} strokeWidth="2.5" opacity="0.65" />
          <path d="M150 258 q13 -11 26 0 q13 -11 26 0" fill="none" stroke={l} strokeWidth="2" opacity="0.45" />
        </g>
      );
      break;
    case 'summit':
      art = (
        <g>
          <polygon points="120,440 360,150 620,440" fill="#070b16" opacity="0.62" stroke={l} strokeWidth="2" />
          <polygon points="270,440 430,230 600,440" fill={a} opacity="0.18" />
          <polygon points="360,150 320,200 360,190 380,212 406,184" fill={l} opacity="0.9" />
          {[0, 1, 2, 3, 4, 5].map((i) => <rect key={i} x={40 + i * 44} y={432 - i * 30} width="58" height="14" rx="3" fill={i < 3 ? l : a} opacity={0.92 - i * 0.1} />)}
          <line x1="401" y1="150" x2="401" y2="82" stroke={l} strokeWidth="4" />
          <polygon points="403,84 456,100 403,118" fill={a} />
          {star(468, 118, 19)}
          <circle cx="468" cy="118" r="34" fill="none" stroke={l} strokeWidth="1.5" opacity="0.4" />
          <g transform="translate(412 330)">
            <circle cx="18" cy="6" r="11" fill="#0b1020" />
            <path d="M8 22 Q18 14 28 22 L34 76 L24 122 L12 122 L16 76 L2 42 Z" fill="#0b1020" />
            <path d="M28 28 L58 4" stroke="#0b1020" strokeWidth="8" strokeLinecap="round" />
          </g>
          {sparkDots([[520, 200, 3], [548, 300, 2], [210, 120, 2.5], [590, 120, 2]])}
        </g>
      );
      break;
    case 'sea':
      art = (
        <g>
          <circle cx="476" cy="142" r="62" fill={l} opacity="0.92" />
          <path d="M0 300 Q110 262 220 300 T440 300 T660 300 L660 480 L0 480 Z" fill={a} opacity="0.3" />
          <path d="M0 348 Q120 306 240 348 T480 348 T720 348 L720 480 L0 480 Z" fill="#06121a" opacity="0.72" />
          <path d="M0 396 Q140 356 280 396 T560 396 T820 396 L820 480 L0 480 Z" fill={a} opacity="0.38" />
          <g>
            <path d="M330 340 L470 340 L440 378 L360 378 Z" fill="#081018" />
            <polygon points="402,338 402,244 462,320 406,320" fill={l} />
            <line x1="402" y1="244" x2="402" y2="342" stroke="#081018" strokeWidth="4" />
          </g>
          <circle cx="566" cy="300" r="78" fill="none" stroke={l} strokeWidth="3" opacity="0.65" />
          <path d="M500 270 L632 330 M566 222 L566 378 M502 330 L630 270" stroke={l} strokeWidth="1.5" opacity="0.4" />
          {[0, 1, 2, 3, 4].map((i) => <path key={i} d={`M${354 + i * 24} 356 q10 14 20 0 q10 -14 20 0`} fill="none" stroke={l} strokeWidth="2.5" opacity="0.8" />)}
          <path d="M120 410 q24 -18 48 0 M180 430 q20 -14 40 0 M80 438 q18 -12 36 0" fill="none" stroke={l} strokeWidth="2.5" opacity="0.55" />
          {sparkDots([[250, 180, 2.5], [320, 130, 2], [560, 110, 3], [590, 200, 2]])}
        </g>
      );
      break;
    case 'ladder':
      art = (
        <g>
          <ellipse cx="200" cy="170" rx="96" ry="34" fill={l} opacity="0.16" />
          <ellipse cx="270" cy="190" rx="66" ry="24" fill={l} opacity="0.12" />
          <line x1="300" y1="440" x2="438" y2="86" stroke={l} strokeWidth="9" />
          <line x1="352" y1="440" x2="490" y2="86" stroke={l} strokeWidth="9" />
          {[0, 1, 2, 3, 4, 5, 6].map((i) => {
            const t = i / 6;
            const x1 = 300 + t * 138; const y1 = 440 - t * 354;
            const x2 = 352 + t * 138; const y2 = 440 - t * 354;
            return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={a} strokeWidth="7" strokeLinecap="round" opacity={i > 3 ? 1 : 0.7} />;
          })}
          {star(464, 78, 26)}
          <circle cx="464" cy="78" r="46" fill="none" stroke={l} strokeWidth="1.5" opacity="0.4" />
          <g transform="translate(372 250) rotate(-21)">
            <circle cx="0" cy="-22" r="11" fill="#0b1020" />
            <path d="M-9 -8 Q0 -16 9 -8 L12 30 L-12 30 Z" fill="#0b1020" />
            <path d="M-11 2 L-30 -12 M11 2 L30 -14" stroke="#0b1020" strokeWidth="7" strokeLinecap="round" />
          </g>
          {sparkDots([[220, 300, 2.5], [560, 180, 3], [580, 320, 2]], l)}
        </g>
      );
      break;
    case 'key':
      art = (
        <g>
          <rect x="452" y="104" width="128" height="290" rx="14" fill="#070b16" opacity="0.62" stroke={l} strokeWidth="3" />
          <circle cx="516" cy="236" r="19" fill={l} />
          <path d="M508 250 L500 302 L532 302 L524 250 Z" fill={l} />
          <path d="M492 236 L430 236 M546 236 L640 236 M516 104 L516 62" stroke={l} strokeWidth="2" opacity="0.45" />
          <g transform="rotate(-18 280 290)">
            <circle cx="156" cy="290" r="40" fill="none" stroke={a} strokeWidth="17" />
            <rect x="190" y="280" width="150" height="20" rx="8" fill={a} />
            <rect x="292" y="300" width="18" height="34" rx="4" fill={a} />
            <rect x="322" y="300" width="18" height="48" rx="4" fill={a} />
          </g>
          <path d="M120 200 l24 -20 M100 370 l34 8" stroke={l} strokeWidth="2" opacity="0.5" />
          {sparkDots([[180, 130, 3], [250, 160, 2], [430, 380, 2.5], [590, 360, 2]], l)}
        </g>
      );
      break;
    case 'eye':
      art = (
        <g>
          <path d="M138 244 Q400 74 632 244 Q400 414 138 244 Z" fill="#070b16" opacity="0.66" stroke={l} strokeWidth="5" />
          <circle cx="400" cy="244" r="88" fill={a} />
          <circle cx="400" cy="244" r="88" fill="none" stroke={l} strokeWidth="3" opacity="0.7" />
          <circle cx="400" cy="244" r="38" fill="#070b16" />
          <circle cx="428" cy="216" r="14" fill={l} opacity="0.9" />
          <circle cx="372" cy="270" r="6" fill={l} opacity="0.55" />
          <path d="M400 76 L400 40 M210 140 L186 112 M590 140 L614 112 M122 244 L82 244 M678 244 L638 244" stroke={l} strokeWidth="2" opacity="0.45" />
          <text x="102" y="150" fontFamily="Georgia, serif" fontStyle="italic" fontSize="54" fill={a} opacity="0.9">?</text>
          <text x="552" y="386" fontFamily="Georgia, serif" fontStyle="italic" fontSize="46" fill={l} opacity="0.8">!</text>
          {sparkDots([[260, 360, 3], [540, 120, 3], [590, 330, 2], [180, 330, 2]], l)}
        </g>
      );
      break;
    case 'spark':
      art = (
        <g>
          <circle cx="405" cy="238" r="132" fill="none" stroke={l} strokeWidth="1.5" opacity="0.28" />
          <circle cx="405" cy="238" r="172" fill="none" stroke={l} strokeWidth="1" opacity="0.13" />
          <polygon points="438,94 326,258 396,258 356,396 504,206 430,206 476,94" fill={l} stroke="#fff7e6" strokeWidth="2" />
          <polygon points="438,94 476,94 430,206 504,206 440,296 448,210 386,210" fill={a} opacity="0.6" />
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
            const ang = (Math.PI * 2 * i) / 8 + 0.2;
            return <line key={i} x1={405 + Math.cos(ang) * 144} y1={238 + Math.sin(ang) * 144} x2={405 + Math.cos(ang) * 178} y2={238 + Math.sin(ang) * 178} stroke={l} strokeWidth="3" opacity="0.55" strokeLinecap="round" />;
          })}
          {star(568, 140, 18)}{star(232, 328, 14, a)}{sparkDots([[556, 340, 3], [248, 140, 3], [600, 240, 2], [190, 230, 2]], l)}
        </g>
      );
      break;
    case 'bridge':
      art = (
        <g>
          <circle cx="524" cy="128" r="52" fill={l} opacity="0.9" />
          <path d="M0 250 L0 480 L210 480 L228 310 L0 250 Z" fill="#070b16" opacity="0.8" />
          <path d="M640 250 L640 480 L430 480 L412 310 L640 250 Z" fill="#070b16" opacity="0.8" />
          <path d="M150 356 Q320 236 490 356" fill="none" stroke={a} strokeWidth="9" />
          <line x1="150" y1="356" x2="490" y2="356" stroke={l} strokeWidth="3" opacity="0.6" />
          {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => {
            const x = 160 + i * 40; const t = (x - 150) / 340;
            const yArch = 356 - 4 * 120 * t * (1 - t);
            return <line key={i} x1={x} y1="356" x2={x} y2={yArch} stroke={l} strokeWidth="2" opacity="0.55" />;
          })}
          <circle cx="320" cy="276" r="28" fill={l} opacity="0.22" />
          <circle cx="320" cy="276" r="9" fill={l} />
          <g transform="translate(316 274)">
            <circle cx="0" cy="-22" r="10" fill="#0b1020" />
            <path d="M-8 -10 Q0 -16 8 -10 L11 26 L-11 26 Z" fill="#0b1020" />
          </g>
          {star(200, 140, 12)}{star(590, 210, 14, a)}{sparkDots([[260, 120, 2.5], [450, 110, 2], [130, 220, 2]], l)}
        </g>
      );
      break;
    case 'magnet':
      art = (
        <g>
          <path d="M268 128 L268 262 A80 80 0 0 0 428 262 L428 128" fill="none" stroke={a} strokeWidth="46" strokeLinecap="butt" />
          <rect x="245" y="96" width="46" height="42" rx="6" fill={l} />
          <rect x="405" y="96" width="46" height="42" rx="6" fill={l} />
          <path d="M500 158 A110 110 0 0 1 600 300" fill="none" stroke={l} strokeWidth="2" opacity="0.45" strokeDasharray="6 9" />
          <path d="M520 120 A150 150 0 0 1 636 310" fill="none" stroke={l} strokeWidth="2" opacity="0.25" strokeDasharray="4 10" />
          <g fill={l}>
            <rect x="476" y="168" width="56" height="26" rx="7" opacity="0.92" transform="rotate(14 504 181)" />
            <rect x="530" y="230" width="62" height="26" rx="7" fill={a} opacity="0.92" transform="rotate(-10 561 243)" />
            <rect x="470" y="286" width="52" height="24" rx="7" opacity="0.8" transform="rotate(8 496 298)" />
          </g>
          <text x="486" y="187" fontSize="15" fontFamily="Georgia, serif" fontStyle="italic" fill="#12172b" transform="rotate(14 504 181)">word</text>
          <text x="544" y="249" fontSize="14" fontFamily="Georgia, serif" fontStyle="italic" fill="#12172b" transform="rotate(-10 561 243)">focus</text>
          <text x="480" y="304" fontSize="14" fontFamily="Georgia, serif" fontStyle="italic" fill="#12172b" transform="rotate(8 496 298)">memory</text>
          {sparkDots([[240, 350, 3], [600, 360, 2.5], [350, 410, 2]], l)}
        </g>
      );
      break;
    case 'mirror':
      art = (
        <g>
          <ellipse cx="404" cy="244" rx="112" ry="158" fill="#070b16" opacity="0.58" stroke={a} strokeWidth="9" />
          <ellipse cx="404" cy="244" rx="92" ry="136" fill="none" stroke={l} strokeWidth="2" opacity="0.4" />
          <path d="M404 92 L438 208 L400 250 L446 320 L410 396" fill="none" stroke={l} strokeWidth="2" opacity="0.55" />
          <g opacity="0.86">
            <circle cx="330" cy="226" r="34" fill="#070b16" opacity="0.5" />
            <circle cx="486" cy="226" r="34" fill={l} opacity="0.22" />
            <circle cx="330" cy="226" r="20" fill="#070b16" />
            <circle cx="486" cy="226" r="20" fill={l} opacity="0.72" />
            <path d="M288 344 Q330 286 372 344 L372 384 L288 384 Z" fill="#070b16" opacity="0.55" />
            <path d="M444 344 Q486 286 528 344 L528 384 L444 384 Z" fill={l} opacity="0.22" />
          </g>
          {star(558, 122, 18)}{star(236, 336, 13, a)}{sparkDots([[190, 170, 2.5], [590, 330, 3], [560, 140, 2]], l)}
        </g>
      );
      break;
    case 'clock':
      art = (
        <g>
          <circle cx="404" cy="244" r="128" fill="#070b16" opacity="0.62" stroke={l} strokeWidth="8" />
          <circle cx="404" cy="244" r="102" fill="none" stroke={l} strokeWidth="1.5" opacity="0.35" />
          {Array.from({ length: 12 }).map((_, i) => {
            const ang = (Math.PI * 2 * i) / 12;
            return <line key={i} x1={404 + Math.cos(ang) * 110} y1={244 + Math.sin(ang) * 110} x2={404 + Math.cos(ang) * 122} y2={244 + Math.sin(ang) * 122} stroke={l} strokeWidth={i % 3 === 0 ? 5 : 2.5} opacity="0.75" />;
          })}
          <line x1="404" y1="244" x2="404" y2="158" stroke={l} strokeWidth="7" strokeLinecap="round" />
          <line x1="404" y1="244" x2="470" y2="286" stroke={a} strokeWidth="7" strokeLinecap="round" />
          <circle cx="404" cy="244" r="10" fill={l} />
          <path d="M230 146 A190 190 0 0 0 170 320" fill="none" stroke={a} strokeWidth="4" opacity="0.6" strokeLinecap="round" />
          <path d="M568 350 A184 184 0 0 0 604 268" fill="none" stroke={l} strokeWidth="3" opacity="0.45" strokeLinecap="round" />
          {sparkDots([[226, 190, 3], [598, 170, 2], [560, 404, 2.5]], l)}
        </g>
      );
      break;
    case 'hand':
    case 'gift': {
      if (scene === 'hand') {
        art = (
          <g>
            <circle cx="404" cy="236" r="140" fill="none" stroke={l} strokeWidth="1.5" opacity="0.25" />
            <circle cx="404" cy="236" r="112" fill="none" stroke={a} strokeWidth="2" opacity="0.4" strokeDasharray="5 10" />
            <path d="M404 350 C286 264 294 144 404 206 C514 144 522 264 404 350 Z" fill={a} />
            <path d="M404 322 C322 260 328 180 404 224 C480 180 486 260 404 322 Z" fill={l} opacity="0.9" />
            <path d="M250 372 Q328 410 404 362 Q480 410 560 372" fill="none" stroke={l} strokeWidth="7" strokeLinecap="round" opacity="0.75" />
            {sparkDots([[240, 180, 3], [566, 160, 2.5], [584, 324, 2], [220, 300, 2]], l)}
          </g>
        );
      } else {
        art = (
          <g>
            <circle cx="404" cy="248" r="142" fill="#070b16" opacity="0.4" />
            <rect x="306" y="252" width="196" height="150" rx="12" fill={a} />
            <rect x="292" y="222" width="224" height="46" rx="10" fill={l} />
            <rect x="388" y="222" width="32" height="180" fill="#12172b" opacity="0.82" />
            <ellipse cx="364" cy="206" rx="34" ry="24" fill="none" stroke={l} strokeWidth="9" />
            <ellipse cx="446" cy="206" rx="34" ry="24" fill="none" stroke={l} strokeWidth="9" />
            <path d="M404 220 Q372 170 350 190 M404 220 Q436 170 458 190" fill="none" stroke={l} strokeWidth="8" strokeLinecap="round" />
            <path d="M270 150 L286 186 M548 132 L530 172 M580 230 L548 236 M234 240 L270 250" stroke={l} strokeWidth="3" opacity="0.6" strokeLinecap="round" />
            {star(250, 122, 18)}{star(570, 360, 14, l)}{sparkDots([[520, 160, 3], [260, 330, 2.5], [588, 290, 2]], l)}
          </g>
        );
      }
      break;
    }
    case 'tree':
      art = (
        <g>
          <path d="M398 430 L398 258 Q360 230 340 188 M400 290 Q442 250 470 218 M372 320 Q330 310 298 280" fill="none" stroke={l} strokeWidth="10" strokeLinecap="round" opacity="0.85" />
          <path d="M398 430 L398 470 M398 440 Q360 452 334 468 M400 440 Q440 452 466 468" fill="none" stroke={l} strokeWidth="4" opacity="0.45" strokeLinecap="round" />
          <circle cx="396" cy="176" r="92" fill={a} opacity="0.5" />
          <circle cx="326" cy="204" r="64" fill={a} opacity="0.42" />
          <circle cx="472" cy="204" r="68" fill={l} opacity="0.28" />
          <circle cx="438" cy="134" r="54" fill={l} opacity="0.22" />
          <circle cx="346" cy="140" r="46" fill="none" stroke={l} strokeWidth="2" opacity="0.4" />
          <path d="M150 300 Q230 260 268 300 M168 350 Q252 312 292 350" fill="none" stroke={l} strokeWidth="2.5" opacity="0.42" strokeLinecap="round" />
          {sparkDots([[240, 170, 2.5], [560, 280, 3], [588, 150, 2], [196, 390, 2]], l)}
        </g>
      );
      break;
    case 'storm':
      art = (
        <g>
          <ellipse cx="340" cy="150" rx="120" ry="42" fill="#070b16" opacity="0.72" />
          <ellipse cx="470" cy="136" rx="96" ry="38" fill="#070b16" opacity="0.62" />
          <ellipse cx="556" cy="176" rx="72" ry="28" fill="#070b16" opacity="0.5" />
          {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => {
            const x = 250 + (i % 3) * 100 + (i > 5 ? 40 : 0); const y = 198 + Math.floor(i / 3) * 34;
            return <line key={i} x1={x} y1={y} x2={x - 22} y2={y + 28} stroke={l} strokeWidth="3" opacity="0.55" strokeLinecap="round" />;
          })}
          <polygon points="494,196 470,246 492,246 476,290 520,232 496,232 510,196" fill={l} />
          <path d="M300 300 Q404 224 508 300 Z" fill={a} opacity="0.92" />
          <path d="M508 300 Q508 356 484 356 Q462 356 462 334" fill="none" stroke={l} strokeWidth="6" strokeLinecap="round" />
          <ellipse cx="420" cy="410" rx="132" ry="20" fill={l} opacity="0.16" />
          <ellipse cx="420" cy="410" rx="70" ry="11" fill="none" stroke={l} strokeWidth="2.5" opacity="0.55" />
          <ellipse cx="420" cy="410" rx="112" ry="17" fill="none" stroke={l} strokeWidth="2" opacity="0.32" />
          <path d="M330 300 Q404 252 478 300" fill="none" stroke={l} strokeWidth="3" opacity="0.6" />
        </g>
      );
      break;
    case 'fire':
      art = (
        <g>
          <circle cx="404" cy="260" r="150" fill={a} opacity="0.12" />
          <path d="M404 390 C300 390 286 300 330 250 C338 288 360 292 366 262 C350 196 404 142 424 92 C428 158 484 190 478 266 C496 244 506 224 504 204 C534 264 512 390 404 390 Z" fill={a} />
          <path d="M404 368 C350 368 344 316 370 286 C376 306 390 308 394 292 C390 252 420 226 432 196 C436 236 464 258 458 300 C470 286 476 274 476 262 C492 304 468 368 404 368 Z" fill={l} />
          <rect x="322" y="386" width="164" height="18" rx="9" fill="#0b1020" opacity="0.8" transform="rotate(-8 404 395)" />
          <rect x="322" y="386" width="164" height="18" rx="9" fill="#0b1020" opacity="0.65" transform="rotate(8 404 395)" />
          {sparkDots([[308, 154, 3], [512, 136, 2.5], [556, 228, 2], [260, 250, 2], [446, 62, 2]], l)}
        </g>
      );
      break;
    case 'orbit':
      art = (
        <g>
          <ellipse cx="404" cy="244" rx="164" ry="50" fill="none" stroke={l} strokeWidth="3" opacity="0.62" transform="rotate(-18 404 244)" />
          <ellipse cx="404" cy="244" rx="204" ry="64" fill="none" stroke={l} strokeWidth="1.5" opacity="0.28" strokeDasharray="5 10" transform="rotate(-18 404 244)" />
          <circle cx="404" cy="236" r="88" fill={a} />
          <circle cx="404" cy="236" r="88" fill="none" stroke={l} strokeWidth="3" opacity="0.55" />
          <path d="M342 210 Q404 250 466 210 M334 248 Q404 288 474 248 M360 172 Q404 196 448 172" fill="none" stroke={l} strokeWidth="3" opacity="0.45" />
          <circle cx="560" cy="160" r="21" fill={l} />
          <circle cx="558" cy="160" r="31" fill="none" stroke={l} strokeWidth="1.5" opacity="0.4" />
          {star(262, 142, 16)}{star(590, 320, 12, a)}{sparkDots([[226, 306, 2.5], [340, 102, 2], [520, 366, 2.5], [180, 220, 2]], l)}
        </g>
      );
      break;
    case 'split':
      art = (
        <g>
          <circle cx="486" cy="134" r="50" fill={l} opacity="0.9" />
          <path d="M0 420 Q160 380 320 420 T640 420 L640 480 L0 480 Z" fill="#070b16" opacity="0.7" />
          <path d="M320 440 Q280 350 206 288 Q160 250 172 170" fill="none" stroke="#6b7280" strokeWidth="16" opacity="0.45" strokeLinecap="round" />
          <path d="M320 440 Q370 348 438 292 Q480 254 472 168" fill="none" stroke={a} strokeWidth="18" strokeLinecap="round" />
          <path d="M320 440 Q370 348 438 292 Q480 254 472 168" fill="none" stroke={l} strokeWidth="3" opacity="0.7" strokeDasharray="8 12" />
          <line x1="320" y1="432" x2="320" y2="286" stroke={l} strokeWidth="6" strokeLinecap="round" />
          <polygon points="324,292 396,310 324,330" fill={a} />
          <polygon points="316,292 244,310 316,330" fill="#6b7280" opacity="0.6" />
          <circle cx="472" cy="160" r="26" fill="none" stroke={l} strokeWidth="2.5" opacity="0.6" />
          {sparkDots([[236, 190, 2.5], [560, 220, 3], [400, 130, 2], [540, 360, 2]], l)}
        </g>
      );
      break;
    default:
      art = (
        <g>
          <circle cx="404" cy="238" r="124" fill="none" stroke={l} strokeWidth="2" opacity="0.4" />
          <circle cx="404" cy="238" r="86" fill={a} opacity="0.55" />
          {star(404, 238, 54)}
          {sparkDots([[250, 150, 3], [560, 160, 2.5], [580, 326, 2], [230, 338, 2]], l)}
        </g>
      );
  }

  return (
    <div className={`wordart ${rounded ? 'wordart-rounded' : ''} ${className}`}>
      <svg viewBox="0 0 640 480" preserveAspectRatio="xMidYMid slice" role="img" aria-label={`${word} 图景记忆`}>
        <defs>
          <radialGradient id={`glow-${uid}`} cx="68%" cy="34%" r="70%">
            <stop offset="0%" stopColor={a} stopOpacity="0.5" />
            <stop offset="100%" stopColor={bg} stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`bg-${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={bg} />
            <stop offset="100%" stopColor="#050810" />
          </linearGradient>
          <pattern id={`grain-${uid}`} width="16" height="16" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r="1" fill="#ffffff" opacity="0.07" />
            <circle cx="10" cy="9" r="0.8" fill="#ffffff" opacity="0.05" />
          </pattern>
        </defs>
        <rect width="640" height="480" fill={`url(#bg-${uid})`} />
        <rect width="640" height="480" fill={`url(#glow-${uid})`} />
        <polygon points="640,0 640,190 420,0" fill={a} opacity="0.12" />
        <polygon points="640,0 640,120 510,0" fill={l} opacity="0.1" />
        <text x="-6" y="112" fontFamily="Georgia, 'Times New Roman', serif" fontStyle="italic" fontWeight="700" fontSize={w.length > 9 ? 72 : 92} fill="none" stroke={l} strokeWidth="1.6" opacity="0.38" letterSpacing="-2">{w}</text>
        <text x="18" y="176" fontFamily="Georgia, 'Times New Roman', serif" fontStyle="italic" fontSize="19" fill={l} opacity="0.78">“{String(word || '').toLowerCase()}”</text>
        {art}
        <rect width="640" height="480" fill={`url(#grain-${uid})`} />
        {showLabel && (
          <g>
            <circle cx="36" cy="34" r="6" fill={a} />
            <text x="50" y="39" fontFamily="Arial, sans-serif" fontWeight="700" fontSize="12" fill={l} opacity="0.86" letterSpacing="2.2">WORD PICTURE</text>
            {palette && <text x="604" y="39" textAnchor="end" fontFamily="Arial, sans-serif" fontWeight="700" fontSize="11" fill={l} opacity="0.6" letterSpacing="1.6">GAOKAO · 3500</text>}
          </g>
        )}
        {capLines.length > 0 && (
          <g transform={`translate(24 ${456 - capH})`}>
            <rect width={capW} height={capH} rx="13" fill="#070b16" opacity="0.78" stroke={l} strokeOpacity="0.24" />
            <rect x="12" y="14" width="4" height={capH - 28} rx="2" fill={a} />
            {capLines.map((line, i) => (
              <text key={i} x="26" y={i === 0 ? 28 : 52} fontFamily="'Microsoft YaHei', 'PingFang SC', sans-serif" fontSize="16" fontWeight="600" fill="#fff8ec">{line}</text>
            ))}
          </g>
        )}
      </svg>
    </div>
  );
}
