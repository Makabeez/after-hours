# After Hours

**Stocks close at 4pm. Their tokens on Base don't.**

**Live:** https://after-hours-public.vercel.app · first attributed swap: [5 USDC → NVDAc](https://basescan.org/tx/0x6020cbbf8fb2e26d98b971c2b4524e45cdda1f2cc2495d40b9cf2e5149a8b221) (builder-code test by the author, not user traction)

After Hours shows where each Coinbase tokenized stock is trading on Base right now, compared with the Chainlink price that froze when the US market shut, and lets non-US holders act on that gap with one swap.

Built for Base **Stocks Maxxing** (Programmable Stock Markets track).

## What you see

For each stock, one row:

- **Frozen price (ice tick):** the last Chainlink update before the market shut. These feeds stop moving outside market hours and during corporate actions.
- **Live Base price (amber dot):** the deepest Aerodrome pool, via DexScreener.
- **Hyperliquid perp (ring):** the move of the 24/7 `xyz:` stock perp since the same moment. When Base and Hyperliquid agree, the overnight move is probably real.

The headline is the widest gap right now, written as a sentence.

## Does the weekend price mean anything?

Yes, mostly. Over 12 weekends since launch, the weekend move on Hyperliquid predicted the move to one hour after Monday's open with a correlation of 0.87, cutting the error by 47% compared with assuming no change, and got the direction right 46 times out of 54. Full method and limits: [`research/`](research/).

![Weekend move vs Monday move](research/weekend-gap-study.png)

## Live track record

Every trading day the board is saved twice by `scripts/scorecard-daemon.mjs`, which runs under PM2 on an always-on machine, and both snapshots are scored one hour after the open against the Base price:

- **Overnight board, 3:45am New York time.** Chainlink's stock feeds also update in pre-market (from 4am), so this is the last moment the reference price is still the previous evening's. This snapshot measures the gap the board is built for.
- **Pre-open board, 9:15am.** Kept from the first week. By then pre-market has usually moved Chainlink as well, so the remaining gap is small and the score sits close to "assume nothing moved". Lesson learned from the first live week: the blind window is the night and the weekend, not the last minutes before the bell.

Results are committed to [`public/data/`](public/data/) as they happen and shown on the site, so the record can't be edited after the fact without leaving a commit. (GitHub's scheduler was tried first and started jobs 9-11 hours late; it is now a manual fallback only.)

## Share a gap

Every row has a share button. Each stock has its own link, such as [`/s/NVDA`](https://after-hours-public.vercel.app/s/NVDA). On X, Telegram and Discord the link previews as a card rendered from live prices (`api/card.js`, refreshed every few minutes). On Farcaster and in the Base App it becomes a mini app embed: the button opens the board inside the feed and swaps use the host wallet.

## Usage, counted onchain

`npm run traction` scans Base for every KyberSwap swap of the 10 stocks whose calldata ends with the builder-code suffix, and writes [`public/data/traction.json`](public/data/traction.json). The author's own wallets are listed in the script and counted separately as tests, never as users. The daemon reruns it hourly and commits only when a new swap appears. Anyone can rerun it with no keys and get the same list.

## Try it in one command (no wallet, no keys)

```bash
git clone https://github.com/Makabeez/after-hours && cd after-hours
npm run judge      # prints the live gap board in your terminal, Node 18+
npm run dev        # local site on http://localhost:3000 (run npm install first for the share cards)
npm run traction   # every swap made through the board, read from Base
```

## How trading works

1. Quote from the KyberSwap aggregator (keyless, browser-side).
2. Approve the **exact** input amount, never unlimited.
3. Swap. Every transaction carries the ERC-8021 builder-code suffix `bc_il5mvrgl`, so onchain activity is attributable to this app.

Trading is turned off for visitors in the United States (Vercel geo header), and every trader must confirm they are not a US person. Coinbase tokenized stocks are only available in eligible jurisdictions outside the US. The board itself is readable by anyone.

## Real vs simulated

| Part | Status |
|---|---|
| Frozen prices | Real: Chainlink feeds on Base mainnet, read live |
| Base prices | Real: Aerodrome pools via DexScreener |
| Hyperliquid move | Real: `xyz:` perp marks and 5-minute candles |
| Swaps | Real: KyberSwap routes on Base mainnet, signed by the user's own wallet |
| Builder-code attribution | Real: ERC-8021 suffix appended to calldata |
| Usage count | Real: read from Base by `npm run traction`; author tests labelled and excluded |
| Share cards | Real: rendered from the live board |
| Weekend-gap study | Real historical data (12 weekends). Results, method and limits in [`research/`](research/) |

## Stack

Static page (`public/`) plus four Vercel functions: `api/board.js` (prices), `api/geo.js` (US check), `api/card.js` (share image, `@vercel/og`) and `api/share.js` (link previews and the Farcaster embed). No framework, no database, no API keys. Card fonts are Bricolage Grotesque and IBM Plex Sans, both under the SIL Open Font License (`api/_fonts/`). `api/_lib.js` holds every data source and the NYSE calendar.

## Not investment advice

This is a hackathon prototype. Prices can be stale, routes can fail, and a gap is not a guarantee of where a stock will open.
