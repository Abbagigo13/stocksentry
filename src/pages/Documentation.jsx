import React from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";

import SiteLayout from "../components/SiteLayout.jsx";

const DOCS = [
  { title: "How it works", text: "The six steps from picking a token to anchoring a decision.", to: "/how-it-works" },
  { title: "Architecture", text: "Which parts use a model and which parts are deterministic code.", to: "/architecture" },
  { title: "Features", text: "What is live today and what is not built yet.", to: "/features" },
  { title: "Markets", text: "The tokenized stocks StockSentry can research, with live NAV prices.", to: "/markets" },
  { title: "FAQ", text: "Trading, data, models, anchoring and what StockSentry does not do.", to: "/faq" },
  { title: "API reference and source", text: "Endpoints, authentication, limits and setup live in the repository.", href: "https://github.com/Abbagigo13/stocksentry" },
];

export default function Documentation() {
  return (
    <SiteLayout>
      <section className="page-hero">
        <div className="site-wrap">
          <span className="section-kicker">Documentation</span>
          <h1>Read how it works before you trust it.</h1>
          <p className="page-lead">Everything about the product, its limits and its API.</p>
        </div>
      </section>

      <section className="page-body">
        <div className="site-wrap">
          <div className="doc-links">
            {DOCS.map((d) =>
              d.to ? (
                <Link className="doc-link" to={d.to} key={d.title}>
                  <h3>{d.title}</h3>
                  <p>{d.text}</p>
                  <span className="go">Open <ArrowUpRight size={14} /></span>
                </Link>
              ) : (
                <a className="doc-link" href={d.href} target="_blank" rel="noopener noreferrer" key={d.title}>
                  <h3>{d.title}</h3>
                  <p>{d.text}</p>
                  <span className="go">Open on GitHub <ArrowUpRight size={14} /></span>
                </a>
              )
            )}
          </div>
        </div>
      </section>
    </SiteLayout>
  );
}
