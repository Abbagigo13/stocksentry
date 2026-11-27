import React from "react";
import {
  BrainCircuit,
  Database,
  FileSearch,
  LayoutDashboard,
  LineChart,
  LogOut,
  ShieldCheck,
  Wallet,
  X,
} from "lucide-react";
import { Link, NavLink } from "react-router-dom";

import { useAuth } from "../../hooks/Auth.jsx";
import { HEALTH_LABEL, useHealth } from "../../hooks/useHealth.js";
import { useWorkspace } from "../../hooks/Workspace.jsx";

export const navigation = [
  { label: "Overview", icon: LayoutDashboard, path: "/app" },
  { label: "Markets", icon: LineChart, path: "/app/markets" },
  { label: "Research", icon: FileSearch, path: "/app/research" },
  { label: "Portfolio", icon: Wallet, path: "/app/portfolio" },
  { label: "Agents", icon: BrainCircuit, path: "/app/agents" },
  { label: "Risk Center", icon: ShieldCheck, path: "/app/risk" },
  { label: "Decision Ledger", icon: Database, path: "/app/ledger" },
];

export default function Sidebar({ mobileOpen, closeMobile }) {
  const { address, signOut } = useAuth();
  const { portfolio } = useWorkspace();
  const health = useHealth();

  return (
    <>
      {mobileOpen && (
        <button className="ss-mobile-backdrop" onClick={closeMobile} aria-label="Close navigation" />
      )}

      <aside className={`ss-sidebar ${mobileOpen ? "ss-sidebar-open" : ""}`}>
        <div className="ss-brand">
          <Link to="/" aria-label="StockSentry website">
            <span className="ss-brand-icon"><span /></span>
            <span>Stock<span>Sentry</span></span>
          </Link>
          <button className="ss-mobile-close" onClick={closeMobile} aria-label="Close menu">
            <X size={18} />
          </button>
        </div>

        <div className="ss-workspace">
          <div className="ss-workspace-icon">{(portfolio?.name ?? "P").slice(0, 1).toUpperCase()}</div>
          <div>
            <strong>{portfolio?.name ?? "No portfolio yet"}</strong>
            <span>{portfolio ? "Active portfolio" : "Create one to begin"}</span>
          </div>
        </div>

        <div className="ss-nav-label">WORKSPACE</div>

        <nav className="ss-navigation" aria-label="Workspace">
          {navigation.map(({ label, icon: Icon, path }) => (
            <NavLink
              key={label}
              to={path}
              end={path === "/app"}
              onClick={closeMobile}
              className={({ isActive }) => (isActive ? "ss-nav-link active" : "ss-nav-link")}
            >
              <Icon size={18} strokeWidth={1.8} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="ss-sidebar-bottom">
          <div className="ss-system-status" title={health.message ?? ""}>
            <span className={`ss-status-dot ${health.state === "ok" ? "ok" : health.state === "down" ? "bad" : ""}`} />
            <div>
              <strong>API {HEALTH_LABEL[health.state]}</strong>
              <span>{health.environment ? `${health.environment}, database ${health.database}` : "Checking status"}</span>
            </div>
          </div>

          <div className="ss-user">
            <div className="ss-avatar" aria-hidden="true">{address ? address.slice(2, 4).toUpperCase() : "--"}</div>
            <div>
              <strong className="ss-mono" title={address ?? ""} style={{ fontSize: 12 }}>
                {address ? `${address.slice(0, 6)}…${address.slice(-4)}` : "Not signed in"}
              </strong>
              <span>Signed in with wallet</span>
            </div>
            <button className="ss-icon-button" onClick={signOut} aria-label="Sign out">
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
