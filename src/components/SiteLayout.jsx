import React from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { ArrowUpRight, Menu, X } from "lucide-react";

import { useAnchorConfig } from "../hooks/useMarket.js";
import ThemeToggle from "./ThemeToggle.jsx";

const links = [
  { label: "Markets", path: "/markets" },
  { label: "How it works", path: "/how-it-works" },
  { label: "Features", path: "/features" },
  { label: "Architecture", path: "/architecture" },
  { label: "Docs", path: "/docs" },
  { label: "FAQ", path: "/faq" },
];

export function Wordmark({ light = false }) {
  return (
    <Link className="wordmark" to="/" aria-label="StockSentry home">
      <span className="brand-mark"><span /></span>
      <span>Stock<span className={light ? "" : "accent"}>Sentry</span></span>
    </Link>
  );
}

export function BasePill() {
  return (
    <span className="base-pill">
      <i aria-hidden="true" /> Built on Base
    </span>
  );
}

export default function SiteLayout({ children }) {
  const [menuOpen, setMenuOpen] = React.useState(false);
  const { pathname } = useLocation();
  const { data: config } = useAnchorConfig();

  React.useEffect(() => {
    setMenuOpen(false);
    window.scrollTo({ top: 0 });
  }, [pathname]);

  return (
    <div className="site">
      <header className="site-header">
        <div className="site-wrap site-header-inner">
          <Wordmark />

          <nav className="site-nav" aria-label="Main">
            {links.map((l) => (
              <NavLink key={l.path} to={l.path} className={({ isActive }) => (isActive ? "active" : "")}>
                {l.label}
              </NavLink>
            ))}
          </nav>

          <div className="site-header-actions">
            <BasePill />
            <ThemeToggle />
            <Link className="btn" to="/app">
              Launch app <ArrowUpRight size={15} />
            </Link>
            <button
              className="menu-toggle"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="Toggle navigation"
              aria-expanded={menuOpen}
            >
              {menuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>

        {menuOpen && (
          <nav className="site-mobile-nav" aria-label="Mobile">
            {links.map((l) => (
              <Link key={l.path} to={l.path}>{l.label}</Link>
            ))}
          </nav>
        )}
      </header>

      <main className="site-main">{children}</main>

      <footer className="site-footer">
        <div className="site-wrap">
          <div className="site-footer-inner">
            <div>
              <Wordmark light />
              <p>Research, risk checks and onchain proof for tokenized stocks on Base.</p>
            </div>

            <div>
              <h4>Product</h4>
              <nav aria-label="Product">
                <Link to="/markets">Markets</Link>
                <Link to="/how-it-works">How it works</Link>
                <Link to="/features">Features</Link>
                <Link to="/app">Launch app</Link>
              </nav>
            </div>

            <div>
              <h4>Resources</h4>
              <nav aria-label="Resources">
                <Link to="/architecture">Architecture</Link>
                <Link to="/docs">Documentation</Link>
                <Link to="/faq">FAQ</Link>
                {config?.enabled && (
                  <a href={`${config.explorerBase}/address/${config.registryAddress}`} target="_blank" rel="noopener noreferrer">
                    Registry contract on {config.chainName}
                  </a>
                )}
              </nav>
            </div>
          </div>

          <div className="site-footer-bottom">
            <span>© {new Date().getFullYear()} StockSentry</span>
            <span>
              Analysis only. Not financial advice. Nothing here places a trade.
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
