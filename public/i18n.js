// 中英文案。原則：句子短、語氣克制、不誇大；交易相關只陳述功能與安全邊界，不談報酬。
// 頁面元素用 data-i18n（純文字）、data-i18n-html（含 <br>）、data-i18n-ph（placeholder）、data-i18n-aria（aria-label）。
export const BOTS = [
  {
    url: 'https://bot.store/bots/tradingview',
    zh: { part: '光學感測', where: '頭部 · 光學感測器', name: 'TradingView 盯盤員',
      desc: '持續注視你指定的美股走勢，把觀察整理成研究筆記，每一筆數據都標明來源與時間。',
      safe: '只做研究，不連接券商或交易所' },
    en: { part: 'Optical Array', where: 'Head · Optical sensor', name: 'TradingView Watcher',
      desc: 'Keeps watch on the US equities you choose and turns what it sees into research notes, with every figure sourced and timestamped.',
      safe: 'Research only. Never connects to a broker or exchange.' },
  },
  {
    url: 'https://bot.store/bots/hyperliquid-trading-assistant',
    zh: { part: '執行核心', where: '胸腔 · 執行核心', name: 'Hyperliquid Trading Assistant',
      desc: '查詢餘額、篩選標的。經你確認後，以僅限交易的 API 錢包執行小額短線單，並同時設定止盈止損。',
      safe: '每一筆下單，都需要你親自確認' },
    en: { part: 'Execution Core', where: 'Chest · Execution core', name: 'Hyperliquid Trading Assistant',
      desc: 'Checks balances and screens markets. Once you confirm, it places small short-term orders through a trade-only API wallet, with take-profit and stop-loss set in the same move.',
      safe: 'Every order waits for your confirmation.' },
  },
  {
    url: 'https://bot.store/bots/trade-review-coach',
    zh: { part: '記憶陣列', where: '腹腔 · 記憶陣列', name: 'Trade Review Coach',
      desc: '讀取幣安或 Hyperliquid 的交易紀錄，為每一輪交易評分，指出值得修正的習慣。',
      safe: '只做復盤，不下單、不撤單' },
    en: { part: 'Memory Bank', where: 'Abdomen · Memory bank', name: 'Trade Review Coach',
      desc: 'Reads your Binance or Hyperliquid history, scores each round of trading, and points to the habits worth changing.',
      safe: 'Review only. Never places or cancels orders.' },
  },
  {
    url: 'https://bot.store/bots/youtube-topic-desk',
    zh: { part: '雷達單元', where: '背部 · 雷達單元', name: 'Airdrop Radar',
      desc: '追蹤空投與積分活動：截止時間、待辦事項、到點提醒。',
      safe: '只提醒，不連接錢包、不簽名' },
    en: { part: 'Radar Unit', where: 'Back · Radar unit', name: 'Airdrop Radar',
      desc: 'Tracks airdrops and points campaigns: deadlines, to-dos, and reminders on time.',
      safe: 'Reminders only. No wallet access, no signatures.' },
  },
];

export const STR = {
  zh: {
    'doc.title': 'BT-4 · 四種交易能力，一具機身',
    'doc.playTitle': 'BT-4 · 試玩',
    'nav.modules': '模組', 'nav.xray': '透視', 'nav.teardown': '拆解', 'nav.live': '行情', 'nav.specs': '規格', 'nav.play': '試玩',
    'cta.notify': '上架通知',
    'hero.label': '四種交易能力 · 一具機身',
    'hero.sub': '盯盤、執行、復盤、追蹤，<br>各司其職，同在一身。',
    'hero.note': '拖曳旋轉',
    'tk.live': 'Live', 'tk.connecting': '連線中', 'tk.offline': '暫時無法連線',
    'mod.safe': '安全邊界', 'mod.price': '價格', 'mod.cta': '前往 Bot Store',
    'xray.label': '透視',
    'xray.title': '外殼之下，<br>每一個零件都真實存在。',
    'xray.body': '骨架、關節、管線與四個模組，各自獨立建模。這不是一張渲染圖，而是一台可以拆開的機器。',
    'tear.label': '拆解',
    'tear.body': '繼續向下，零件依序分離。',
    'live.label': '即時行情',
    'live.title': '它的心跳，<br>來自真實市場。',
    'live.tps': '每秒成交', 'live.tpsUnit': '筆', 'live.rpm': '核心轉速',
    'live.body': '胸口齒輪的轉速，隨 BTC 每秒成交筆數變化；地面那一圈，是過去 24 小時的價格軌跡。',
    'live.src': '資料來源：Binance 公開行情', 'live.upd': '更新', 'live.disc': '僅呈現數據，不構成投資建議',
    'play.label': '親手體驗',
    'play.title': '親手，<br>把它拆開。',
    'play.body': '切換燈光與光色、透視外殼、一件件分離零件。四個模組，任你細看。',
    'play.cta': '進入試玩',
    'specs.title': '四個模組，同一價格',
    'specs.no': 'No.', 'specs.module': '模組', 'specs.what': '功能', 'specs.safe': '安全邊界', 'specs.price': '價格',
    'specs.note': '每個 Bot 均於 Bot Store 單獨上架，售價 US$5。購買前，請先確認各自的安全邊界。',
    'notify.label': '上架通知',
    'notify.title': '下一個模組上架時，<br>第一時間通知你。',
    'notify.ph': '電子郵件', 'notify.btn': '通知我',
    'notify.fine': '僅用於上架通知。',
    'notify.ok': '已登記。下一個模組上架時通知你。', 'notify.sending': '送出中…', 'notify.err': '暫時無法送出，請稍後再試。', 'notify.bad': '電子郵件格式似乎不正確。',
    'foot.disc': 'Grok、xAI、Bot Store、Binance 為其各自所有者之名稱，本頁與其無任何合作關係。',
    // 試玩頁
    'pl.back': '返回', 'pl.title': '試玩',
    'pl.tab.light': '燈光', 'pl.tab.xray': '透視', 'pl.tab.tear': '拆解', 'pl.tab.mod': '模組',
    'pl.scene': '場景', 'pl.angle': '主燈角度', 'pl.glow': '光色', 'pl.pulse': '模組脈動',
    'pl.l.studio': '攝影棚', 'pl.l.showroom': '白色展廳', 'pl.l.dusk': '暮光', 'pl.l.spot': '暗場聚光',
    'pl.g.green': '翡翠', 'pl.g.ice': '冰藍', 'pl.g.amber': '琥珀', 'pl.g.white': '素白',
    'pl.xray': '外殼透明度', 'pl.tear': '分離程度', 'pl.auto': '自動演示', 'pl.stop': '停止',
    'pl.reset': '重設視角', 'pl.spin': '自動旋轉',
    'pl.hint': '拖曳旋轉 · 滾輪或雙指縮放 · 點模組查看',
    'pl.parts': '已分離', 'pl.core': '核心轉速',
    'pl.on': '開', 'pl.off': '關',
  },
  en: {
    'doc.title': 'BT-4 · Four trading disciplines, one chassis',
    'doc.playTitle': 'BT-4 · Play',
    'nav.modules': 'Modules', 'nav.xray': 'X-Ray', 'nav.teardown': 'Teardown', 'nav.live': 'Live', 'nav.specs': 'Specs', 'nav.play': 'Play',
    'cta.notify': 'Get notified',
    'hero.label': 'Four trading disciplines · One chassis',
    'hero.sub': 'Watch. Execute. Review. Track.<br>Four roles, one body.',
    'hero.note': 'Drag to rotate',
    'tk.live': 'Live', 'tk.connecting': 'Connecting', 'tk.offline': 'Offline',
    'mod.safe': 'Safeguard', 'mod.price': 'Price', 'mod.cta': 'View on Bot Store',
    'xray.label': 'See inside',
    'xray.title': 'Beneath the shell,<br>every part is real.',
    'xray.body': 'Frame, joints, conduits and four modules, each modelled on its own. Not a render, but a machine you can take apart.',
    'tear.label': 'Part by part',
    'tear.body': 'Keep scrolling. Parts release in sequence.',
    'live.label': 'Live market',
    'live.title': 'Its pulse comes<br>from the market.',
    'live.tps': 'Trades / sec', 'live.tpsUnit': '', 'live.rpm': 'Core speed',
    'live.body': 'The chest gear turns with BTC trades per second. The ring on the floor traces the last 24 hours of price.',
    'live.src': 'Source: Binance public market data', 'live.upd': 'updated', 'live.disc': 'Data only. Not investment advice.',
    'play.label': 'Hands-on',
    'play.title': 'Take it apart<br>yourself.',
    'play.body': 'Change the light and its colour, see through the shell, release every part. Four modules, up close.',
    'play.cta': 'Enter Play',
    'specs.title': 'Four modules. One price.',
    'specs.no': 'No.', 'specs.module': 'Module', 'specs.what': 'Function', 'specs.safe': 'Safeguard', 'specs.price': 'Price',
    'specs.note': 'Each bot is listed separately on Bot Store at US$5. Review its safeguards before you buy.',
    'notify.label': 'Launch notice',
    'notify.title': 'Be the first to know<br>when the next module lands.',
    'notify.ph': 'Email address', 'notify.btn': 'Notify me',
    'notify.fine': 'Used only for launch notices.',
    'notify.ok': 'You’re on the list. We’ll write when the next module lands.', 'notify.sending': 'Sending…', 'notify.err': 'Couldn’t send just now. Please try again shortly.', 'notify.bad': 'That email address doesn’t look right.',
    'foot.disc': 'Grok, xAI, Bot Store and Binance are names of their respective owners. This page is not affiliated with them.',
    'pl.back': 'Back', 'pl.title': 'Play',
    'pl.tab.light': 'Lighting', 'pl.tab.xray': 'X-Ray', 'pl.tab.tear': 'Teardown', 'pl.tab.mod': 'Modules',
    'pl.scene': 'Scene', 'pl.angle': 'Key light', 'pl.glow': 'Glow', 'pl.pulse': 'Module pulse',
    'pl.l.studio': 'Studio', 'pl.l.showroom': 'Showroom', 'pl.l.dusk': 'Dusk', 'pl.l.spot': 'Spotlight',
    'pl.g.green': 'Emerald', 'pl.g.ice': 'Ice', 'pl.g.amber': 'Amber', 'pl.g.white': 'White',
    'pl.xray': 'Shell opacity', 'pl.tear': 'Separation', 'pl.auto': 'Auto demo', 'pl.stop': 'Stop',
    'pl.reset': 'Reset view', 'pl.spin': 'Auto-rotate',
    'pl.hint': 'Drag to rotate · Scroll or pinch to zoom · Tap a module',
    'pl.parts': 'Released', 'pl.core': 'Core speed',
    'pl.on': 'On', 'pl.off': 'Off',
  },
};

const KEY = 'bt4-lang';
const q = new URLSearchParams(location.search).get('lang');
let lang = q === 'en' || q === 'zh' ? q : (() => { try { return localStorage.getItem(KEY); } catch { return null; } })() || 'zh';
if (lang !== 'zh' && lang !== 'en') lang = 'zh';

export const t = (k) => STR[lang][k] ?? STR.zh[k] ?? k;
export const getLang = () => lang;
export const bot = (i) => ({ ...BOTS[i][lang], url: BOTS[i].url });

export function applyLang() {
  const root = document.documentElement;
  root.lang = lang === 'zh' ? 'zh-Hant' : 'en';
  root.dataset.lang = lang;
  document.title = t(document.body.dataset.mode === 'play' ? 'doc.playTitle' : 'doc.title');
  document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll('[data-i18n-html]').forEach((el) => { el.innerHTML = t(el.dataset.i18nHtml); });
  document.querySelectorAll('[data-i18n-ph]').forEach((el) => { el.placeholder = t(el.dataset.i18nPh); });
  document.querySelectorAll('[data-i18n-aria]').forEach((el) => { el.setAttribute('aria-label', t(el.dataset.i18nAria)); });
  document.querySelectorAll('.lang button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.lang === lang));
  document.dispatchEvent(new CustomEvent('langchange', { detail: lang }));
}
export function setLang(l) {
  if (l === lang) return;
  lang = l;
  try { localStorage.setItem(KEY, l); } catch { /* 私密模式存不了也沒關係 */ }
  applyLang();
}
document.addEventListener('click', (ev) => {
  const b = ev.target.closest('.lang button');
  if (b) setLang(b.dataset.lang);
});
