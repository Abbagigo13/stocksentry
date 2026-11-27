import React from "react";

import SiteLayout from "../components/SiteLayout.jsx";

const QUESTIONS = [
  ["Does StockSentry trade for me?", "No. It never places an order, connects to a broker or holds funds. Approving a rebalance proposal only updates the holdings you track inside the app."],
  ["Where does the price data come from?", "From Coinbase's public Tokenized Stocks API: the token list, supply, multipliers and Chainlink NAV reference prices. A NAV is a reference value, not a live bid or ask, and it holds its last value when markets are closed."],
  ["Why do only some tokens show a price?", "Only a small number of tokens currently publish a NAV. For the rest, StockSentry shows \"No NAV\" and tracks positions at your cost basis. The Portfolio Agent only trades tokens with a fresh NAV."],
  ["Which AI model is used?", "Meta Muse Spark writes research reports and picks which candidates to consider for a rebalance. It never sets a number: valuation, risk scores and trade sizes come from tested code."],
  ["What does anchoring on Base do?", "It publishes a hash of a decision record to a public contract, with your wallet address and a timestamp. Anyone can then check that the record existed at that time and was not changed. It does not prove the analysis was correct."],
  ["Who can see my portfolios and records?", "Only the wallet that created them. You sign in with a wallet signature, and the server scopes every request to that address."],
  ["Is this financial advice?", "No. StockSentry is a research and risk tool. Model output can be wrong, so check the data gaps and cautions in each report."],
  ["Who can use tokenized stocks?", "Coinbase's tokenized stocks are available only to people in eligible jurisdictions outside the United States, and you are responsible for following the rules that apply to you."],
];

export default function FAQ() {
  return (
    <SiteLayout>
      <section className="page-hero">
        <div className="site-wrap">
          <span className="section-kicker">FAQ</span>
          <h1>Straight answers.</h1>
          <p className="page-lead">What StockSentry does, and what it deliberately does not.</p>
        </div>
      </section>

      <section className="page-body">
        <div className="site-wrap">
          <div className="faq-list">
            {QUESTIONS.map(([q, a]) => (
              <details key={q}>
                <summary>{q}</summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
    </SiteLayout>
  );
}
