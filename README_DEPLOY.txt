OMNINOMICS v5.1.9 — CLEAN VERCEL DEPLOY PACKAGE

Bu paket temiz deploy içindir. Eski patch, check, debug, yedek dosya yoktur.

İçerik:
- index.html
- public/index.html
- api/market.js
- api/liquidity.js
- api/attention.js
- api/intel.js
- api/news.js
- package.json
- vercel.json

Vercel için öneri:
1) Eski projeye bu ZIP'i sürükle-bırak ile değil, mümkünse yeni project olarak import et.
2) Framework: Other
3) Build Command: echo Static deployment - public output ready
4) Output Directory: public
5) Install Command: echo No install required
6) Deploy sonrası Ctrl+F5 ile hard refresh yap.

Not: /api/news rewrite bu pakette eklidir.


--- CoinMarketCap v5.2.0 ---
Bu sürümde CMC verileri karar motoruna bağlanmaz; yalnızca Türkçe ekranda piyasa istihbaratı olarak gösterilir.
Vercel Environment Variables içine ekleyin:

CMC_API_KEY=senin_coinmarketcap_api_keyin

Eklenen sekmeler:
- CMC Piyasa Bağlamı: Global market cap, hacim, BTC/ETH dominance, Fear & Greed, Altcoin Season, CMC100/CMC20, metadata.
- Top 100 Movers: CoinMarketCap verisine göre 24s hareket tablosu. Karar etkisi 0%.
