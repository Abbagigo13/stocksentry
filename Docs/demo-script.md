# StockSentry demo video: script and shot list

Target length: 2:30 (hard limit 3:00). One take, screen plus voice, recorded in Loom.
Deadline for the submission: December 12, 2026, 11:59 PM UTC. Post the Loom on X and tag @buildonbase, then fill in the submission form.

## The story in one line

An AI agent proposes a change to a tokenized stock portfolio, a rules engine checks it, you approve it, and the decision gets a hash that is anchored on Base. Agents that touch money should leave proof.

## Before you hit record (10 minutes)

1. Wake the API. Open https://stocksentry-eu.onrender.com/api/v1/health until it answers (free Render services sleep when idle).
2. Open https://stocksentry-sigma.vercel.app in a clean browser window. Hide bookmarks, set zoom to 110 to 125 percent, use one theme (light is easier to read on video).
3. Wallet: install only the wallet you will use, unlock it, and make sure it holds a little Base Sepolia ETH for gas. If you need some, tell me your address and I can send test ETH.
4. Build the demo portfolio so the problem is obvious. Sign in, create a portfolio, and add a concentrated mix of priced tokens, for example NVDA (a large quantity), plus small AAPL, AMZN and ANT positions. Open Risk Center and run an assessment. Adjust quantities until it shows a high risk score with a failed concentration check. Delete that assessment note if it clutters the screen; the recording will run a fresh one.
5. Pre-run one research report on NVDA (so a finished report exists if the model is slow on the day). You will run another live on camera.
6. Pre-anchor one older ledger record (backup). Leave at least one record un-anchored for the live anchoring.
7. Close chat apps and notifications. Do one full rehearsal with a timer.

## Script with timings

| Time | On screen | What you say |
| --- | --- | --- |
| 0:00 to 0:15 | Landing page hero | "AI agents are starting to manage money, but nobody can prove what they did or why. StockSentry is research, risk and proof for tokenized stocks on Base." |
| 0:15 to 0:35 | Scroll to the live NAV card, then open Markets | "These are real tokenized stocks on Base from Coinbase's Tokenized Stocks API. We track the whole catalog, 478 tokens, with logos and search. Thirteen of them publish a NAV price today, and we show how old each price is, because NAV only updates on deviation or heartbeat." |
| 0:35 to 0:50 | Connect wallet dialog, pick the wallet, sign | "Sign in is a wallet signature. No transaction and no gas. Everything below belongs to this wallet only." |
| 0:50 to 1:15 | Portfolio, then Risk Center, press Run assessment | "Here is a concentrated portfolio, valued at NAV with share multipliers handled. Risk Guardian is not an AI. It is a rule engine. Largest position over 25 percent fails, and the score comes back high." |
| 1:15 to 1:40 | Research page, pick NVDA, press Run research, show the report | "The Research Agent uses Meta's Muse Spark and returns a structured report: thesis, bull and bear case, risks. It also lists data gaps, so it says what it does not know instead of inventing numbers." |
| 1:40 to 2:10 | Portfolio, Suggest rebalance, show trades and risk before and after, press Approve | "The Portfolio Agent proposes a rebalance. The model only picks diversifying tokens. A deterministic engine sizes every trade, and Risk Guardian re-checks the result: score from high to low. Nothing is traded. Approving updates this simulated portfolio, and it is my decision, with a note." |
| 2:10 to 2:40 | Decision Ledger, open the proposal record, press Anchor on Base Sepolia, sign, open the Basescan link, press Re-verify hash | "Every agent output and every human decision is hashed into the ledger. Anchor on Base writes that hash into our EvidenceRegistry contract from my own wallet, with our Builder Code attached. The server re-reads the transaction from the chain before it marks it anchored, and anyone can re-verify the hash." |
| 2:40 to 2:55 | Back to landing page or Agents page | "Agents propose, rules check, humans approve, and Base holds the proof. Next: a quant agent once price history exists, and mainnet after an independent audit. Thanks for watching." |

## Honest limits to say out loud (builds trust with judges)

- It is analysis and simulation only. It never places an order, which also keeps it clear of the rule against enabling trading for US users.
- Anchoring runs on Base Sepolia (testnet). Mainnet needs an independent audit first.
- Only 13 tokens publish a NAV price. The rest are listed and researchable but not valued.
- NAV is a reference value, not a live bid or ask, and it holds its last value outside US market hours.

## Recording tips

- Speak slower than feels natural. Cut anything that is not on the table above.
- If the model is slow, say "this takes about ten seconds" and keep talking, or switch to the pre-run report.
- If the wallet popup hides behind another window, pre-place it. Do a dry run of the anchoring step once.
- End on the Basescan page or the ledger with the "Anchored on Base" badge for the thumbnail.

## Post on X (draft)

> StockSentry: research, risk and proof for tokenized stocks on Base.
>
> AI agents research Coinbase tokenized stocks, a rules engine checks every portfolio change, you approve it, and the decision hash is anchored on Base with our Builder Code.
>
> Demo: [Loom link]
> App: https://stocksentry-sigma.vercel.app
> Code: https://github.com/Abbagigo13/stocksentry
>
> @buildonbase #StocksmaxxingSeason

Check the official Stocksmaxxing page for the exact hashtag, required fields and submission form before you post.
