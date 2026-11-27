
import React from "react";
import { Routes, Route } from "react-router-dom";

import Home from "./pages/Home.jsx";
import HowItWorks from "./pages/HowItWorks.jsx";
import Features from "./pages/Features.jsx";
import Architecture from "./pages/Architecture.jsx";
import Documentation from "./pages/Documentation.jsx";
import FAQ from "./pages/FAQ.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import Markets from "./pages/Markets.jsx";
import SiteLayout from "./components/SiteLayout.jsx";

function NotFound() {
  return (
    <SiteLayout>
      <section className="page-hero">
        <div className="site-wrap">
          <span className="section-kicker">404</span>
          <h1>This page does not exist.</h1>
          <p className="page-lead">The link may be old or mistyped.</p>
          <div style={{ marginTop: 24 }}>
            <a className="btn" href="/">Back to home</a>
          </div>
        </div>
      </section>
    </SiteLayout>
  );
}

export default function App() {
  return (
    <Routes>
      {/* Public website */}
      <Route path="/" element={<Home />} />
      <Route path="/markets" element={<Markets />} />
      <Route path="/how-it-works" element={<HowItWorks />} />
      <Route path="/features" element={<Features />} />
      <Route path="/architecture" element={<Architecture />} />
      <Route path="/docs" element={<Documentation />} />
      <Route path="/faq" element={<FAQ />} />

      {/* Dashboard and its subroutes */}
      <Route path="/app/*" element={<Dashboard />} />

      {/* Unknown routes */}
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
