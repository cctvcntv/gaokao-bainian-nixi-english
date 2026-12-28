// 将公开的高考英语 3500 词汇资料解析为结构化词库（data/wordbank.json）
// 源文件由 WebFetch 公开页面得到，仅保留词条事实信息（词形/音标/词性/释义）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = process.argv[2] || '';
if (!SRC) { console.error('用法: node scripts/build-wordbank.mjs <源文本>'); process.exit(1); }

const raw = fs.readFileSync(SRC, 'utf8');
const body = raw.split('## 习惯用语和固定搭配')[0];
const lines = body.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);

const POS_ONLY = '(?:(?:interj|modal|prep|pron|conj|adv|adj|aux|art|num|int|link|vt|vi|pl|ad|n|v|a)\\.?(?![A-Za-z])(?:\\s*[&/,]\\s*|\\s+)?)+';

function cleanLine(line) {
  return line
    .replace(/\$\s*/g, '')
    .replace(/\s*\$\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\*+$/g, '')
    .trim();
}

function splitLine(line) {
  // 同一行里可能挤出两条词条：前一条以中文释义结尾，后一条以 “单词 [音标]” 开头
  const parts = [];
  const re = /([\u4e00-\u9fa5）)])\s+([A-Za-z][A-Za-z'.\-]{0,24}\s*(?:\([^)]*\)\s*)?\[[^\]]+\])/g;
  let last = 0; let m;
  while ((m = re.exec(line))) {
    const cut = m.index + m[1].length;
    parts.push(line.slice(last, cut).trim());
    last = cut;
    re.lastIndex = cut;
  }
  parts.push(line.slice(last).trim());
  return parts.filter(Boolean);
}

function parseSegment(seg) {
  seg = cleanLine(seg);
  if (!seg || seg.startsWith('##')) return null;
  // 去掉行首序号/项目符号
  seg = seg.replace(/^[-•·]\s*/, '');
  let m = seg.match(/^([A-Za-z][A-Za-z0-9'.\- ]*?(?:\s*\([^)]*\))?(?:\s*\([^)]*\))?)\s*\[([^\]]+)\]\s*(.*)$/);
  if (m) {
    let head = m[1].trim();
    const phon = m[2].replace(/\s+/g, ' ').trim();
    const rest = m[3].trim();
    return build(head, phon, rest, seg);
  }
  // 无音标词条：airline n. 航空公司
  m = seg.match(new RegExp(`^([A-Za-z][A-Za-z' .\\-]{1,28}?)\\s+(${POS_ONLY})\\s*([\\u4e00-\\u9fa5].*)$`));
  if (m) return build(m[1].trim(), '', `${m[2]}${m[3]}`, seg);
  return null;
}

function build(rawHead, phon, rest, seg) {
  // 处理 “labour (美 labor)” / “a (an)” 这类并列写法：取主词形
  let head = rawHead.replace(/\s+/g, ' ').trim();
  head = head.replace(/\s*\([^)]*\)\s*/g, '').trim();
  if (!head) head = rawHead.trim();
  if (!/^[A-Za-z][A-Za-z'\- ]*$/.test(head)) return null;
  if (head.length > 28) return null;
  let pos = ''; let zh = rest;
  const pm = rest.match(new RegExp(`^(${POS_ONLY})\\s*(.*)$`));
  if (pm) { pos = pm[1].replace(/\s+/g, ' ').trim(); zh = pm[2].trim(); }
  // 去掉孤立的错误音标/英文前缀
  zh = zh.replace(/^[*\s]+/, '').replace(/\*+/g, '').trim();
  if (zh.length < 1) return null;
  return { w: head.toLowerCase(), raw: rawHead.trim(), phonetic: phon, pos, zh: zh.slice(0, 140) };
}

const map = new Map();
let dropped = 0;
for (const line of lines) {
  if (line.startsWith('##')) continue;
  for (const seg of splitLine(cleanLine(line))) {
    const e = parseSegment(seg);
    if (!e) { dropped++; continue; }
    // 只收有中文释义或在已有音标条目下补充的
    if (!/[\u4e00-\u9fa5]/.test(e.zh)) { dropped++; continue; }
    // 只保留单词词条（含连字符/撇号），过滤 OCR 挤出的短语碎片
    if (!/^[a-z][a-z'-]*$/.test(e.w) || e.w.length < 1) { dropped++; continue; }
    const key = e.w.replace(/^aamong$/, 'among');
    e.w = key;
    if (!map.has(key)) map.set(key, { ...e, order: map.size });
    else {
      const old = map.get(key);
      // 合并补充信息（例如先出现无音标版本）
      if (old.raw.length < e.raw.length || (!old.phonetic && e.phonetic)) map.set(key, { ...old, phonetic: old.phonetic || e.phonetic, pos: old.pos || e.pos, zh: old.zh.length >= e.zh.length ? old.zh : e.zh, order: old.order });
    }
  }
}

// 补全 OCR 明显缺失的常见功能词
const supplements = [
  ['a', 'ə; eɪ', 'art.', '一（个）；任一'],
  ['an', 'æn; ən', 'art.', '一（个）'],
  ['the', 'ðə; ðiː', 'art.', '这；那；定冠词'],
  ['be', 'biː', 'v.', '是；存在；成为'],
  ['am', 'æm', 'v.', '是（用于 I 后）'],
  ['is', 'ɪz', 'v.', '是（用于第三人称单数）'],
  ['are', 'ɑː(r)', 'v.', '是（用于复数或第二人称）'],
  ['was', 'wɒz', 'v.', '是（be 的过去式）'],
  ['were', 'wɜː(r)', 'v.', '是（be 的过去式复数）'],
  ['been', 'biːn', 'v.', '是（be 的过去分词）'],
  ['have', 'hæv', 'v.', '有；吃；进行'],
  ['has', 'hæz', 'v.', '有（have 的第三人称单数）'],
  ['had', 'hæd', 'v.', '有（have 的过去式/过去分词）'],
  ['do', 'duː', 'v.', '做；助动词'],
  ['does', 'dʌz', 'v.', '做（do 的第三人称单数）'],
  ['did', 'dɪd', 'v.', '做（do 的过去式）'],
  ['will', 'wɪl', 'modal v.', '将；会；愿意'],
  ['would', 'wʊd', 'modal v.', '将会；愿意；过去常常'],
  ['can', 'kæn', 'modal v.', '能；可以'],
  ['could', 'kʊd', 'modal v.', '能；可以（can 的过去式）'],
  ['may', 'meɪ', 'modal v.', '可能；可以'],
  ['might', 'maɪt', 'modal v.', '可能；也许'],
  ['must', 'mʌst', 'modal v.', '必须；一定'],
  ['shall', 'ʃæl', 'modal v.', '将；应该'],
  ['should', 'ʃʊd', 'modal v.', '应该；竟然'],
  ['it', 'ɪt', 'pron.', '它'],
  ['its', 'ɪts', 'pron.', '它的'],
  ['he', 'hiː', 'pron.', '他'],
  ['she', 'ʃiː', 'pron.', '她'],
  ['they', 'ðeɪ', 'pron.', '他们；她们；它们'],
  ['them', 'ðem', 'pron.', '他们；她们；它们（宾格）'],
  ['their', 'ðeə(r)', 'pron.', '他们的；她们的；它们的'],
  ['we', 'wiː', 'pron.', '我们'],
  ['us', 'ʌs', 'pron.', '我们（宾格）'],
  ['you', 'juː', 'pron.', '你；你们'],
  ['your', 'jɔː(r)', 'pron.', '你的；你们的'],
  ['my', 'maɪ', 'pron.', '我的'],
  ['me', 'miː', 'pron.', '我（宾格）'],
  ['his', 'hɪz', 'pron.', '他的'],
  ['her', 'hɜː(r)', 'pron.', '她的；她（宾格）'],
  ['our', 'ˈaʊə(r)', 'pron.', '我们的'],
  ['this', 'ðɪs', 'pron.', '这；这个'],
  ['that', 'ðæt', 'pron.', '那；那个'],
  ['these', 'ðiːz', 'pron.', '这些'],
  ['those', 'ðəʊz', 'pron.', '那些'],
  ['of', 'ɒv; əv', 'prep.', '……的；属于'],
  ['to', 'tuː; tə', 'prep.', '到；向；给'],
  ['in', 'ɪn', 'prep.', '在……里面；在……期间'],
  ['on', 'ɒn', 'prep.', '在……上面；关于'],
  ['at', 'æt', 'prep.', '在（某处/某时）'],
  ['for', 'fɔː(r)', 'prep.', '为了；因为；持续'],
  ['with', 'wɪð', 'prep.', '和……一起；带有'],
  ['by', 'baɪ', 'prep.', '被；通过；在……旁边'],
  ['from', 'frɒm', 'prep.', '从；来自'],
  ['as', 'æz', 'conj.', '当……时；因为；如同'],
  ['and', 'ænd', 'conj.', '和；并且'],
  ['but', 'bʌt', 'conj.', '但是'],
  ['or', 'ɔː(r)', 'conj.', '或者；否则'],
  ['not', 'nɒt', 'ad.', '不；没有'],
  ['no', 'nəʊ', 'ad.', '不；没有'],
  ['yes', 'jes', 'ad.', '是；是的'],
  ['so', 'səʊ', 'conj.', '因此；所以'],
  ['if', 'ɪf', 'conj.', '如果；是否'],
  ['because', 'bɪˈkɒz', 'conj.', '因为'],
  ['when', 'wen', 'conj.', '当……时；何时'],
  ['what', 'wɒt', 'pron.', '什么'],
  ['who', 'huː', 'pron.', '谁'],
  ['which', 'wɪtʃ', 'pron.', '哪一个；哪一些'],
  ['how', 'haʊ', 'ad.', '怎样；多么'],
  ['where', 'weə(r)', 'ad.', '在哪里'],
  ['why', 'waɪ', 'ad.', '为什么'],
  ['there', 'ðeə(r)', 'ad.', '在那里；存在'],
  ['here', 'hɪə(r)', 'ad.', '这里'],
];
for (const [w, phonetic, pos, zh] of supplements) {
  map.set(w, { w, raw: w, phonetic, pos, zh, order: map.size });
}

// 清洗 OCR/对齐造成的显然错误或串行词条（只修常见、影响使用的条目）
const OVERRIDES = {
  antarctica: { pos: 'n.', zh: '南极洲' }, arab: { pos: 'a./n.', zh: '阿拉伯的；阿拉伯人' }, asia: { pos: 'n.', zh: '亚洲' },
  australia: { pos: 'n.', zh: '澳大利亚' }, belgium: { pos: 'n.', zh: '比利时' }, china: { pos: 'n.', zh: '中国' },
  greece: { pos: 'n.', zh: '希腊' }, iceland: { pos: 'n.', zh: '冰岛' }, ireland: { pos: 'n.', zh: '爱尔兰' },
  italy: { pos: 'n.', zh: '意大利' }, japan: { pos: 'n.', zh: '日本' }, mexico: { pos: 'n.', zh: '墨西哥' },
  russia: { pos: 'n.', zh: '俄罗斯' }, scotland: { pos: 'n.', zh: '苏格兰' }, switzerland: { pos: 'n.', zh: '瑞士' },
  apartment: { pos: 'n.', zh: '公寓套房' }, cell: { pos: 'n.', zh: '细胞；单人牢房；电池' }, characteristic: { pos: 'a./n.', zh: '典型的，独特的；特征' },
  chinese: { pos: 'a./n.', zh: '中国的；中国人的；汉语' }, mask: { pos: 'n./v.', zh: '口罩；面罩；掩饰' }, moral: { pos: 'a./n.', zh: '道德的；寓意' },
  possibility: { pos: 'n.', zh: '可能，可能性' }, presentation: { pos: 'n.', zh: '展示；陈述；礼物' }, publish: { pos: 'vt.', zh: '出版，发行' },
  pump: { pos: 'n./vt.', zh: '泵；用泵抽水' }, shirt: { pos: 'n.', zh: '衬衫' }, shut: { pos: 'v.', zh: '关上，关闭' },
  shuttle: { pos: 'n./v.', zh: '航天飞机；班车；往返运送' }, south: { pos: 'n./a./ad.', zh: '南方；南方的；向南' }, sport: { pos: 'n.', zh: '体育运动' },
  swear: { pos: 'v.', zh: '咒骂；发誓' }, sweep: { pos: 'v./n.', zh: '扫除；清扫' }, swell: { pos: 'v.', zh: '肿胀；膨胀' },
  't-shirt': { pos: 'n.', zh: 'T恤衫' }, tiny: { pos: 'a.', zh: '极小的，微小的' }, yourself: { pos: 'pron.', zh: '你自己' }, yourselves: { pos: 'pron.', zh: '你们自己' },
  spread: { pos: 'v./n.', zh: '延伸；展开；传播' }, any: { pos: 'a./pron.', zh: '任何的；任何一个' },
};
for (const junk of ['anywa', 'woo', 'skipping']) map.delete(junk);
for (const [w, fix] of Object.entries(OVERRIDES)) {
  const cur = map.get(w);
  if (cur) map.set(w, { ...cur, ...fix });
  else if (WORD_EXTRA_OK(w)) map.set(w, { w, phonetic: '', pos: fix.pos, zh: fix.zh, order: map.size });
}
function WORD_EXTRA_OK(w) { return /^[a-z][a-z'-]*$/.test(w); }

const list = [...map.values()].sort((a, b) => a.w.localeCompare(b.w, 'en'));
const out = list.map(({ raw, order, ...rest }) => rest);
fs.mkdirSync(path.join(ROOT, 'data'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'data', 'wordbank.json'), JSON.stringify(out, null, 0), 'utf8');
fs.writeFileSync(path.join(ROOT, 'data', 'wordbank.meta.json'), JSON.stringify({
  count: out.length, generatedAt: new Date().toISOString(),
  source: '公开《高考英语3500词汇（带音标）》资料，经程序解析、去重并补充基础功能词',
  note: '词表仅保留词形、音标、词性与中文释义等事实信息；OCR 识别误差已做清洗，极少数生僻词条可能存在瑕疵。',
}, null, 2));
const withPhon = out.filter((e) => e.phonetic).length;
const withPos = out.filter((e) => e.pos).length;
console.log(JSON.stringify({ total: out.length, withPhon, withPos, dropped, sample: out.slice(0, 8) }, null, 2));
