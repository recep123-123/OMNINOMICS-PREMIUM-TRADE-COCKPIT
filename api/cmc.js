// OMNINOMICS v5.2.0 — CoinMarketCap Market Context API
// Türkçe UI için hafif istihbarat katmanı. Karar motoruna bağlı değildir.
// Gerekli env: CMC_API_KEY veya COINMARKETCAP_API_KEY

const BASE = 'https://pro-api.coinmarketcap.com';
const UA = 'Omninomics/5.2.0 cmc-market-context';
const CACHE = globalThis.__OMNI_CMC_CACHE__ || new Map();
globalThis.__OMNI_CMC_CACHE__ = CACHE;

function apiKey(){ return process.env.CMC_API_KEY || process.env.COINMARKETCAP_API_KEY || ''; }
function now(){ return Date.now(); }
function cacheGet(key, ttlMs){ const x=CACHE.get(key); if(!x) return null; if(now()-x.t>ttlMs) return null; return x.v; }
function cacheSet(key, v){ CACHE.set(key,{t:now(),v}); return v; }
function num(v){ const n=Number(v); return Number.isFinite(n)?n:null; }
function cleanLimit(v, d=100){ const n=Math.max(1,Math.min(1000,Number(v)||d)); return Math.round(n); }
function safeStr(v){ return String(v||'').replace(/[\u0000-\u001f<>]/g,'').trim(); }

async function getJson(path, params = {}, timeout = 8200){
  const key = apiKey();
  if(!key) throw new Error('CMC_API_KEY tanımlı değil. Vercel Environment Variables içine CMC_API_KEY ekleyin.');
  const u = new URL(BASE + path);
  Object.entries(params).forEach(([k,v])=>{ if(v!==undefined && v!==null && v!=='') u.searchParams.set(k,String(v)); });
  const ctl = new AbortController();
  const id = setTimeout(()=>ctl.abort(), timeout);
  try{
    const r = await fetch(u, { signal: ctl.signal, headers: { 'Accept':'application/json', 'X-CMC_PRO_API_KEY': key, 'User-Agent': UA } });
    const text = await r.text();
    let json; try{ json = JSON.parse(text); }catch{ json = { raw: text.slice(0,500) }; }
    if(!r.ok || json?.status?.error_code){
      const msg = json?.status?.error_message || json?.error || text.slice(0,240) || `HTTP ${r.status}`;
      throw new Error(`${path}: ${msg}`);
    }
    return json;
  } finally { clearTimeout(id); }
}

function unwrapQuote(x){ return x?.quote?.USD || x?.quote?.usd || {}; }
function normalizeListing(x){
  const q = unwrapQuote(x);
  const p1h = num(q.percent_change_1h);
  const p24 = num(q.percent_change_24h);
  const p7d = num(q.percent_change_7d);
  return {
    id: x.id,
    cmc_rank: num(x.cmc_rank),
    name: safeStr(x.name),
    symbol: safeStr(x.symbol).toUpperCase(),
    slug: safeStr(x.slug),
    price: num(q.price),
    market_cap: num(q.market_cap),
    volume_24h: num(q.volume_24h),
    percent_change_1h: p1h,
    percent_change_24h: p24,
    percent_change_7d: p7d,
    mover_abs_24h: Math.abs(p24 || 0),
    last_updated: q.last_updated || x.last_updated || null,
    display_only: true,
    decision_binding: 'DISABLED',
    decision_weight: 0
  };
}
function normalizeInfo(data){
  const out = {};
  Object.values(data || {}).forEach(x=>{
    if(!x) return;
    out[String(x.id)] = {
      id: x.id,
      name: safeStr(x.name),
      symbol: safeStr(x.symbol).toUpperCase(),
      slug: safeStr(x.slug),
      logo: x.logo || '',
      category: safeStr(x.category || ''),
      description: safeStr(x.description || '').slice(0, 420),
      date_added: x.date_added || null,
      platform: x.platform ? { id:x.platform.id, name:x.platform.name, symbol:x.platform.symbol, slug:x.platform.slug } : null,
      tags: Array.isArray(x.tags) ? x.tags.slice(0, 8).map(safeStr) : [],
      urls: x.urls || {}
    };
    if(x.symbol) out[String(x.symbol).toUpperCase()] = out[String(x.id)];
  });
  return out;
}
function normalizeGlobal(data){
  const q = data?.quote?.USD || data?.quote?.usd || {};
  return {
    active_cryptocurrencies: num(data?.active_cryptocurrencies),
    active_market_pairs: num(data?.active_market_pairs),
    active_exchanges: num(data?.active_exchanges),
    total_market_cap: num(q.total_market_cap),
    total_volume_24h: num(q.total_volume_24h),
    total_volume_24h_yesterday_percentage_change: num(q.total_volume_24h_yesterday_percentage_change),
    total_market_cap_yesterday_percentage_change: num(q.total_market_cap_yesterday_percentage_change),
    btc_dominance: num(data?.btc_dominance),
    eth_dominance: num(data?.eth_dominance),
    btc_dominance_24h_percentage_change: num(data?.btc_dominance_24h_percentage_change),
    eth_dominance_24h_percentage_change: num(data?.eth_dominance_24h_percentage_change),
    defi_volume_24h: num(data?.defi_volume_24h),
    stablecoin_volume_24h: num(data?.stablecoin_volume_24h),
    derivatives_volume_24h: num(data?.derivatives_volume_24h),
    last_updated: data?.last_updated || null
  };
}
function normalizeIndex(data){
  return {
    value: num(data?.value),
    value_24h_percentage_change: num(data?.value_24h_percentage_change),
    last_update: data?.last_update || data?.update_time || null,
    next_update: data?.next_update || null,
    constituents: Array.isArray(data?.constituents) ? data.constituents.slice(0,20).map(c=>({
      id:c.id, name:safeStr(c.name), symbol:safeStr(c.symbol).toUpperCase(), weight:num(c.weight), priceUsd:num(c.priceUsd), units:num(c.units), url:c.url||''
    })) : []
  };
}

async function safeCall(name, fn){
  try{ return { name, ok:true, data: await fn() }; }
  catch(e){ return { name, ok:false, error: e?.message || String(e) }; }
}

async function getTopMovers(limit=100){
  const cacheKey = `movers:${limit}`;
  const c = cacheGet(cacheKey, 5*60*1000); if(c) return c;
  let json;
  try{
    json = await getJson('/v3/cryptocurrency/listings/latest', { start:1, limit, convert:'USD', sort:'percent_change_24h', sort_dir:'desc', cryptocurrency_type:'all' });
  }catch(e){
    json = await getJson('/v3/cryptocurrency/listings/latest', { start:1, limit, convert:'USD', sort:'market_cap', sort_dir:'desc', cryptocurrency_type:'all' });
  }
  const raw = Array.isArray(json?.data) ? json.data : [];
  const movers = raw.map(normalizeListing).sort((a,b)=> (b.mover_abs_24h||0) - (a.mover_abs_24h||0)).slice(0, limit);
  return cacheSet(cacheKey, { items:movers, count:movers.length, updated_at:new Date().toISOString() });
}

async function getMetadata(ids){
  const clean = [...new Set((ids||[]).map(x=>String(x).replace(/[^0-9]/g,'')).filter(Boolean))].slice(0,100);
  if(!clean.length) return {};
  const cacheKey = `info:${clean.join(',')}`;
  const c = cacheGet(cacheKey, 24*60*60*1000); if(c) return c;
  const json = await getJson('/v2/cryptocurrency/info', { id: clean.join(',') });
  return cacheSet(cacheKey, normalizeInfo(json?.data || {}));
}

async function getContext(limit=100){
  const cacheKey = `context:${limit}`;
  const c = cacheGet(cacheKey, 5*60*1000); if(c) return c;
  const [global, fear, alt, cmc100, cmc20, movers] = await Promise.all([
    safeCall('global_metrics', async()=> normalizeGlobal((await getJson('/v1/global-metrics/quotes/latest', { convert:'USD' })).data)),
    safeCall('fear_and_greed', async()=> (await getJson('/v3/fear-and-greed/latest')).data),
    safeCall('altcoin_season', async()=> (await getJson('/v1/altcoin-season-index/latest')).data),
    safeCall('cmc100', async()=> normalizeIndex((await getJson('/v3/index/cmc100-latest')).data)),
    safeCall('cmc20', async()=> normalizeIndex((await getJson('/v3/index/cmc20-latest')).data)),
    safeCall('top_movers', async()=> getTopMovers(limit))
  ]);
  const ids = movers.ok ? movers.data.items.map(x=>x.id).filter(Boolean).slice(0,100) : [];
  const meta = await safeCall('metadata', async()=> getMetadata(ids));
  const errors = [global,fear,alt,cmc100,cmc20,movers,meta].filter(x=>!x.ok).map(x=>`${x.name}: ${x.error}`);
  const result = {
    ok: errors.length < 6,
    language: 'tr',
    display_only: true,
    decision_binding: 'DISABLED',
    decision_weight: 0,
    provider: 'CoinMarketCap',
    updated_at: new Date().toISOString(),
    note: errors.join(' | '),
    global_metrics: global.ok ? global.data : null,
    fear_and_greed: fear.ok ? fear.data : null,
    altcoin_season: alt.ok ? alt.data : null,
    cmc100: cmc100.ok ? cmc100.data : null,
    cmc20: cmc20.ok ? cmc20.data : null,
    top_movers: movers.ok ? movers.data.items : [],
    metadata: meta.ok ? meta.data : {},
    errors
  };
  return cacheSet(cacheKey, result);
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control','s-maxage=300, stale-while-revalidate=900');
  res.setHeader('Content-Type','application/json; charset=utf-8');
  try{
    const mode = String(req.query?.mode || 'context').toLowerCase();
    const limit = cleanLimit(req.query?.limit, 100);
    if(!apiKey()){
      return res.status(200).json({
        ok:false, language:'tr', provider:'CoinMarketCap', display_only:true, decision_binding:'DISABLED', decision_weight:0,
        error:'CMC_API_KEY tanımlı değil. Vercel > Settings > Environment Variables bölümüne CMC_API_KEY ekleyin.',
        global_metrics:null, fear_and_greed:null, altcoin_season:null, cmc100:null, cmc20:null, top_movers:[], metadata:{}
      });
    }
    if(mode === 'movers'){
      const movers = await getTopMovers(Math.min(limit,100));
      const meta = await getMetadata(movers.items.map(x=>x.id));
      return res.status(200).json({ ok:true, language:'tr', provider:'CoinMarketCap', display_only:true, decision_binding:'DISABLED', decision_weight:0, updated_at:new Date().toISOString(), top_movers:movers.items, metadata:meta });
    }
    const ctx = await getContext(Math.min(limit,100));
    return res.status(200).json(ctx);
  }catch(e){
    return res.status(200).json({ ok:false, language:'tr', provider:'CoinMarketCap', display_only:true, decision_binding:'DISABLED', decision_weight:0, error:e?.message||String(e), global_metrics:null, fear_and_greed:null, altcoin_season:null, cmc100:null, cmc20:null, top_movers:[], metadata:{} });
  }
};
