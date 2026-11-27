import React from "react";

import SiteLayout from "../components/SiteLayout.jsx";
import MarketsTable from "../components/MarketsTable.jsx";

export default function Markets() {
  return (
    <SiteLayout>
      <section className="page-hero">
        <div className="site-wrap">
          <span className="section-kicker">Markets</span>
          <h1>Tokenized stocks on Base.</h1>
          <p className="page-lead">
            The top 50 Coinbase tokenized stocks by tokens issued, with search across the full catalog.
            Data comes from the public Tokenized Stocks API and refreshes every few minutes.
          </p>
        </div>
      </section>

      <section className="page-body">
        <div className="site-wrap">
          <MarketsTable variant="public" />
        </div>
      </section>
    </SiteLayout>
  );
}
