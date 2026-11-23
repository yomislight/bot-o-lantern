// 幣安公開行情（只讀、免 key）：BTC／ETH 報價、BTC 每秒成交筆數、BTC 24 小時走勢（15 分鐘 K 線 96 根）。
// 用 binance.vision 的「純行情」網域：不碰帳戶，也不需要登入。
// 連不上時 market.status = 'offline'，畫面照常運轉，只是不顯示行情。
const REST = 'https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=15m&limit=96';
const WS = 'wss://data-stream.binance.vision/stream?streams=btcusdt@trade/btcusdt@miniTicker/ethusdt@miniTicker/btcusdt@kline_15m';

export const market = {
  status: 'connecting', // connecting | live | offline
  btc: null, // { price, chg }  chg：24 小時漲跌 %
  eth: null,
  tps: 0, // 最近 5 秒平均每秒成交筆數
  series: [], // 24 小時收盤價（舊 → 新），最後一根即時更新
  updatedAt: 0, // 最後收到資料的時間（ms）
  version: 0, // series 改變時 +1，畫面用來判斷要不要重畫走勢線
};

const trades = []; // 最近成交的時間戳
let ws = null, retry = 0, lastBarOpen = 0;

async function loadHistory() {
  const r = await fetch(REST);
  if (!r.ok) throw new Error('klines ' + r.status);
  const rows = await r.json();
  market.series = rows.map((k) => +k[4]);
  lastBarOpen = rows.length ? rows[rows.length - 1][0] : 0;
  market.version++;
}

function onMessage(ev) {
  const { stream, data } = JSON.parse(ev.data);
  market.updatedAt = Date.now();
  market.status = 'live';
  retry = 0;
  if (stream === 'btcusdt@trade') {
    trades.push(Date.now()); // 用本機收到的時間，避免跟交易所時鐘有差
  } else if (stream.endsWith('@miniTicker')) {
    const price = +data.c, open = +data.o;
    const v = { price, chg: open ? ((price - open) / open) * 100 : 0 };
    if (data.s === 'BTCUSDT') market.btc = v; else market.eth = v;
  } else if (stream === 'btcusdt@kline_15m') {
    const k = data.k;
    if (!market.series.length) return;
    if (k.t > lastBarOpen) { // 新的一根：整條往前推
      market.series.push(+k.c);
      if (market.series.length > 96) market.series.shift();
      lastBarOpen = k.t;
    } else {
      market.series[market.series.length - 1] = +k.c;
    }
    market.version++;
  }
}

function connect() {
  market.status = market.updatedAt ? market.status : 'connecting';
  try { ws = new WebSocket(WS); } catch { return scheduleRetry(); }
  ws.onmessage = onMessage;
  ws.onclose = scheduleRetry;
  ws.onerror = () => ws.close();
}

function scheduleRetry() {
  ws = null;
  retry++;
  if (retry >= 3) market.status = 'offline';
  setTimeout(connect, Math.min(30000, 1500 * 2 ** retry));
}

// 每 0.5 秒算一次成交速度；超過 10 秒沒資料就當作斷線
setInterval(() => {
  const now = Date.now();
  while (trades.length && trades[0] < now - 5000) trades.shift();
  market.tps = trades.length / 5;
  if (market.status === 'live' && now - market.updatedAt > 10000) market.status = 'offline';
}, 500);

loadHistory().catch(() => {}).finally(connect);
