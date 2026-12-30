import { useEffect, useRef, useState } from 'react';
import { Sprout, Coins, Droplets, Plus, X, Clock3, CheckCircle2, Sparkles, Trophy, Wheat, Loader2 } from 'lucide-react';
import { apiGet, apiPut } from '../api';
import { WordQuizModal, type GameProps, type GameWord, formatNum } from './shared';
import { audio } from '../audio';

const CROPS = [
  { id: 'wheat', name: '小麦', glyph: '麦', cost: 2, growMs: 12000, reward: 8, color: '#eab308' },
  { id: 'carrot', name: '胡萝卜', glyph: '萝', cost: 4, growMs: 18000, reward: 14, color: '#f97316' },
  { id: 'berry', name: '草莓', glyph: '莓', cost: 6, growMs: 25000, reward: 22, color: '#f43f5e' },
  { id: 'sunflower', name: '向日葵', glyph: '葵', cost: 9, growMs: 34000, reward: 34, color: '#e0a12e' },
  { id: 'corn', name: '玉米', glyph: '玉', cost: 13, growMs: 46000, reward: 48, color: '#f59e0b' },
] as const;
type CropId = typeof CROPS[number]['id'];
interface Plot { crop: CropId | null; plantedAt: number; readyAt: number; watered: boolean }
interface FarmState { coins: number; plots: Plot[]; harvested: number; totalEarned: number }
const emptyPlot = (): Plot => ({ crop: null, plantedAt: 0, readyAt: 0, watered: false });
const freshFarm = (): FarmState => ({ coins: 18, plots: Array.from({ length: 6 }, emptyPlot), harvested: 0, totalEarned: 0 });
const cropById = (id: string) => CROPS.find((c) => c.id === id);

function normalize(raw: any): FarmState {
  const base = freshFarm();
  if (!raw || typeof raw !== 'object') return base;
  const plotsRaw = Array.isArray(raw.plots) ? raw.plots.slice(0, 9) : [];
  const plots: Plot[] = [];
  for (let i = 0; i < Math.max(6, plotsRaw.length); i += 1) {
    const p = plotsRaw[i];
    if (p && typeof p === 'object' && cropById(p.crop)) plots.push({ crop: p.crop, plantedAt: Number(p.plantedAt) || Date.now(), readyAt: Number(p.readyAt) || Date.now(), watered: !!p.watered });
    else plots.push(emptyPlot());
  }
  return { coins: Math.max(0, Math.round(Number(raw.coins) || 0)), plots: plots.slice(0, 9), harvested: Math.max(0, Math.round(Number(raw.harvested) || 0)), totalEarned: Math.max(0, Math.round(Number(raw.totalEarned) || 0)) };
}

export default function FarmGame({ pack, onFinish }: GameProps) {
  const [farm, setFarm] = useState<FarmState | null>(null);
  const farmRef = useRef<FarmState | null>(null);
  const [now, setNow] = useState(Date.now());
  const [seedFor, setSeedFor] = useState<number | null>(null);
  const [harvest, setHarvest] = useState<{ plotIdx: number; crop: typeof CROPS[number]; word: GameWord } | null>(null);
  const [flash, setFlash] = useState('');
  const [saving, setSaving] = useState(false);
  const statsRef = useRef({ correct: 0, total: 0, seen: new Set<string>() });
  const finishSent = useRef(false);
  const sessionEarnedRef = useRef(0);
  const startRef = useRef(Date.now());
  const packRef = useRef(pack); packRef.current = pack;
  const onFinishRef = useRef(onFinish); onFinishRef.current = onFinish;
  const timers = useRef<any[]>([]);

  useEffect(() => {
    let alive = true;
    apiGet('/api/games/farm').then((d) => { if (!alive) return; const f = normalize(d?.state); farmRef.current = f; setFarm(f); startRef.current = Date.now(); }).catch(() => { const f = freshFarm(); farmRef.current = f; setFarm(f); });
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => { alive = false; clearInterval(t); timers.current.forEach((x) => clearTimeout(x)); };
  }, []);

  const flashMsg = (msg: string, ms = 2200) => { setFlash(msg); const t = setTimeout(() => setFlash(''), ms); timers.current.push(t); };
  const persist = (next: FarmState) => {
    farmRef.current = next; setFarm(next); setSaving(true);
    apiPut('/api/games/farm', { state: next }).catch(() => {}).finally(() => setSaving(false));
  };
  const update = (patch: Partial<FarmState>) => { const cur = farmRef.current; if (!cur) return; persist({ ...cur, ...patch }); };
  const wordForCrop = (idx: number): GameWord => packRef.current[idx % Math.max(1, packRef.current.length)] || ({ id: `crop${idx}`, w: 'word', zh: '单词', zhShort: '单词' } as GameWord);

  const plant = (plotIdx: number, cropId: CropId) => {
    const cur = farmRef.current; const crop = cropById(cropId); if (!cur || !crop) return;
    if (cur.plots[plotIdx]?.crop) return;
    if (cur.coins < crop.cost) { flashMsg('金币不够，先收获已有的作物'); return; }
    const ts = Date.now();
    const plots = cur.plots.map((p, i) => (i === plotIdx ? { crop: cropId, plantedAt: ts, readyAt: ts + crop.growMs, watered: false } : p));
    const w = wordForCrop(CROPS.findIndex((c) => c.id === cropId));
    if (w?.id) statsRef.current.seen.add(w.id);
    update({ plots, coins: cur.coins - crop.cost });
    setSeedFor(null);
    audio.sfx('flip', { vol: 0.7 });
    flashMsg(`种下${crop.name}（${w.w} ${w.zhShort}）· ${Math.round(crop.growMs / 1000)} 秒后成熟`);
  };

  const water = (plotIdx: number) => {
    const cur = farmRef.current; if (!cur) return; const p = cur.plots[plotIdx]; if (!p?.crop || p.watered) return;
    const ts = Date.now(); if (p.readyAt <= ts) return;
    const nri = Math.max(ts + 1000, p.readyAt - 4000);
    const plots = cur.plots.map((x, i) => (i === plotIdx ? { ...x, readyAt: nri, watered: true } : x));
    update({ plots }); audio.sfx('tick', { vol: 0.5 }); flashMsg('浇水完成，成熟时间缩短 4 秒');
  };

  const openHarvest = (plotIdx: number) => {
    const cur = farmRef.current; if (!cur) return; const p = cur.plots[plotIdx]; if (!p?.crop) return; if (p.readyAt > now) return;
    const crop = cropById(p.crop); if (!crop) return;
    const w = wordForCrop(CROPS.findIndex((c) => c.id === crop.id));
    setHarvest({ plotIdx, crop, word: w });
  };

  const harvestDone = (correct: boolean, w: GameWord) => {
    const h = harvest; setHarvest(null); const cur = farmRef.current; if (!h || !cur) return;
    const s = statsRef.current; s.total += 1; if (correct) s.correct += 1; if (w?.id) s.seen.add(w.id);
    const bonus = correct ? 4 : 0; const gain = h.crop.reward + bonus;
    sessionEarnedRef.current += gain;
    const plots = cur.plots.map((p, i) => (i === h.plotIdx ? emptyPlot() : p));
    update({ plots, coins: cur.coins + gain, harvested: cur.harvested + 1, totalEarned: cur.totalEarned + gain });
    audio.sfx(correct ? 'coin' : 'correct', { vol: 0.8 });
    flashMsg(`收获${h.crop.name} +${gain} 金币${correct ? '（词义答对 +4）' : ''}`);
  };

  const expandCost = farm ? 20 + Math.max(0, farm.plots.length - 6) * 10 : 0;
  const expand = () => {
    const cur = farmRef.current; if (!cur || cur.plots.length >= 9) return;
    if (cur.coins < expandCost) { flashMsg(`扩建需要 ${expandCost} 金币，再去收获几轮吧`); return; }
    update({ plots: [...cur.plots, emptyPlot()], coins: cur.coins - expandCost });
    audio.sfx('coin');
    flashMsg(`新土地开垦完成！现在有 ${cur.plots.length + 1} 块地`);
  };

  const finish = () => {
    if (finishSent.current) return; finishSent.current = true;
    const cur = farmRef.current || freshFarm(); const s = statsRef.current;
    onFinishRef.current({ score: sessionEarnedRef.current + s.correct * 10, correct: s.correct, total: s.total, words: [...s.seen], durationMs: Date.now() - startRef.current });
  };

  if (!farm) return <div className="farm-loading"><Loader2 size={18} className="spin" /> 正在读取你的农场存档…</div>;

  const ripeCount = farm.plots.filter((p) => p.crop && p.readyAt <= now).length;
  const growingCount = farm.plots.filter((p) => p.crop && p.readyAt > now).length;

  return (
    <div className="farm-wrap">
      <div className="farm-hud">
        <div className="farm-stat coins"><span><Coins size={15} /> 金币</span><b>{formatNum(farm.coins)}</b></div>
        <div className="farm-stat"><span><Trophy size={15} /> 累计收获</span><b>{farm.harvested} 次</b></div>
        <div className="farm-stat"><span><Sparkles size={15} /> 词义检测</span><b>{statsRef.current.correct}/{statsRef.current.total}</b></div>
        <div className="farm-stat"><span><Sprout size={15} /> 土地</span><b>{farm.plots.length} / 9 块</b><small>{growingCount} 生长 · {ripeCount} 可收</small></div>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          {farm.plots.length < 9 && <button className="btn btn-soft btn-sm" onClick={expand}><Plus size={14} /> 扩建土地（{expandCost} 金币）</button>}
          <button className="btn btn-primary btn-sm" onClick={finish}><CheckCircle2 size={14} /> 收工并记录成绩</button>
        </div>
      </div>

      <div className="farm-scene">
        <div className="farm-sky"><span className="farm-sun" /><span className="farm-cloud c1" /><span className="farm-cloud c2" /><span className="farm-hills" /></div>
        <div className="farm-field">
          {farm.plots.map((p, i) => {
            const crop = p.crop ? cropById(p.crop) : null;
            const word = crop ? wordForCrop(CROPS.findIndex((c) => c.id === crop.id)) : null;
            const done = !!p.crop && p.readyAt <= now;
            const ratio = p.crop && crop ? Math.max(0, Math.min(1, (now - p.plantedAt) / Math.max(1, p.readyAt - p.plantedAt))) : 0;
            const remain = p.crop ? Math.max(0, Math.ceil((p.readyAt - now) / 1000)) : 0;
            return (
              <div key={i} className={`farm-plot ${p.crop ? 'planted' : 'empty'} ${done ? 'ripe' : ''}`}>
                <div className="farm-plot-soil" />
                {!p.crop ? (
                  <button className="plot-empty-btn" onClick={() => setSeedFor(i)}><Plus size={20} /><span>播种</span></button>
                ) : (
                  <>
                    <div className="plot-word">{word?.w}</div>
                    <div className={`crop-visual ${done ? 'ripe' : ''}`} style={{ background: `radial-gradient(circle at 35% 30%, #fff8, ${crop!.color} 46%, ${crop!.color}dd)` }}>{crop!.glyph}</div>
                    <div className="plot-crop-name">{crop!.name} <span>{word?.zhShort}</span></div>
                    {!done ? (
                      <>
                        <div className="plot-progress"><div style={{ width: `${ratio * 100}%` }} /></div>
                        <div className="plot-row">
                          <span className="plot-time"><Clock3 size={12} /> {remain}s</span>
                          <button className="plot-water" onClick={() => water(i)} disabled={p.watered} title="缩短 4 秒成熟时间"><Droplets size={13} /> {p.watered ? '已浇水' : '浇水'}</button>
                        </div>
                      </>
                    ) : (
                      <button className="btn btn-primary btn-sm plot-harvest" onClick={() => openHarvest(i)}><Wheat size={14} /> 收获</button>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="farm-foot">
        {flash ? <div className="goose-flash"><Sparkles size={15} /> {flash}</div> : <div className="tiny muted">点击空地选种子种下；可浇水缩短 4 秒；成熟后收获，收获前要答对作物对应单词的词义（答对 +4 金币）。进度自动保存，下次打开继续长。</div>}
        <div className="tiny muted" style={{ marginTop: 6 }}><b>单词在哪里：</b>每种作物绑定本局词包里的一个词——{CROPS.map((c, i) => `${c.name}=${wordForCrop(i).w}（${wordForCrop(i).zhShort}）`).join('、')}。种下、浇水、等待、收获四个动作都会看到它。</div>
        {saving && <div className="tiny muted" style={{ marginTop: 4 }}><Loader2 size={11} className="spin" style={{ verticalAlign: -1 }} /> 正在保存农场…</div>}
      </div>

      {seedFor !== null && (
        <div className="seed-mask" onClick={() => setSeedFor(null)}>
          <div className="seed-card" onClick={(e) => e.stopPropagation()}>
            <div className="row between">
              <div><div className="card-title"><Sprout size={17} /> 选择种子</div><div className="card-sub">每个作物绑定一个本局单词；越贵的作物成熟越久、收益越高。收获时还要通过词义检测。</div></div>
              <button className="icon-btn" onClick={() => setSeedFor(null)}><X size={18} /></button>
            </div>
            <div className="seed-grid">
              {CROPS.map((c, ci) => {
                const w = wordForCrop(ci); const afford = farm.coins >= c.cost;
                return (
                  <button key={c.id} className="seed-item" disabled={!afford} onClick={() => plant(seedFor, c.id)}>
                    <div className="seed-glyph" style={{ background: `linear-gradient(145deg, ${c.color}, ${c.color}bb)` }}>{c.glyph}</div>
                    <div className="seed-name">{c.name}</div>
                    <div className="seed-word"><b>{w.w}</b><span>{w.zhShort}</span></div>
                    <div className="seed-meta"><span><Coins size={12} /> {c.cost}</span><span>{Math.round(c.growMs / 1000)}s</span><span>+{c.reward}</span></div>
                    {!afford && <div className="seed-no">金币不足</div>}
                  </button>
                );
              })}
            </div>
            <div className="row between mt-2">
              <span className="tiny muted">当前金币：<b>{farm.coins}</b> · 选一个种子种在 {seedFor + 1} 号地</span>
              <button className="btn btn-ghost btn-sm" onClick={() => setSeedFor(null)}>取消</button>
            </div>
          </div>
        </div>
      )}

      <WordQuizModal word={harvest ? harvest.word : null} pack={pack} title="收获词义检测" hint="答对 +4 金币；答错也能收获，但只拿基础收益" onDone={harvestDone} />
    </div>
  );
}
