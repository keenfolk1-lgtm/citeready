/**
 * Shared HTML shell, design tokens, CSS, navigation, and footer for CiteReady.
 * Design system: Obsidian-navy hero (#0B1020) transitioning into slate-white workspace (#F8FAFC / #FFFFFF),
 * emerald (#059669) and indigo (#4F46E5) accents, Plus Jakarta Sans / Inter with tabular-nums.
 * Zero monospace fonts used for metrics, scores, prices, badges, or UI labels.
 */

import { escAttr, escHtml, safeBaseUrl, safeJsonForScript } from './escape.mjs';

export function crLogoSvg(size = 26) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 32 32" fill="none" aria-hidden="true">
  <rect width="32" height="32" rx="9" fill="url(#crGrad)"/>
  <path d="M9.5 16.4L13.8 20.6L22.5 11.4" stroke="#FFFFFF" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="23.5" cy="9.5" r="2.2" fill="#34D399"/>
  <defs>
    <linearGradient id="crGrad" x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
      <stop stop-color="#4F46E5"/>
      <stop offset="1" stop-color="#059669"/>
    </linearGradient>
  </defs>
</svg>`;
}

export function crBaseStyles() {
  return `
:root {
  --cr-navy: #0B1020;
  --cr-navy-2: #111830;
  --cr-navy-line: rgba(255, 255, 255, 0.10);
  --cr-bg: #F8FAFC;
  --cr-surface: #FFFFFF;
  --cr-surface-2: #F1F5F9;
  --cr-ink: #0F172A;
  --cr-ink-2: #334155;
  --cr-muted: #64748B;
  --cr-line: rgba(15, 23, 42, 0.08);
  --cr-line-strong: rgba(15, 23, 42, 0.14);
  --cr-emerald: #059669;
  --cr-emerald-soft: #ECFDF5;
  --cr-emerald-ink: #047857;
  --cr-indigo: #4F46E5;
  --cr-indigo-soft: #EEF2FF;
  --cr-indigo-ink: #4338CA;
  --cr-amber: #D97706;
  --cr-amber-soft: #FFFBEB;
  --cr-amber-ink: #B45309;
  --cr-rose: #DC2626;
  --cr-rose-soft: #FEF2F2;
  --cr-rose-ink: #B91C1C;
  --cr-radius-sm: 10px;
  --cr-radius: 14px;
  --cr-radius-lg: 16px;
  --cr-shadow-sm: 0 1px 2px rgba(15, 23, 42, 0.05);
  --cr-shadow: 0 12px 32px rgba(15, 23, 42, 0.07), 0 1px 3px rgba(15, 23, 42, 0.04);
  --cr-font: "Plus Jakarta Sans", "Inter", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  --cr-code: ui-monospace, Consolas, Menlo, monospace;
}

*, *::before, *::after { box-sizing: border-box; }
html { scroll-behavior: smooth; }
body {
  margin: 0;
  font-family: var(--cr-font);
  font-size: 15px;
  line-height: 1.6;
  color: var(--cr-ink);
  background: var(--cr-bg);
  -webkit-font-smoothing: antialiased;
  text-rendering: optimizeLegibility;
}

.cr-num, .cr-score-val, .cr-price, .cr-kpi-val, .cr-pill, .cr-metric, table td {
  font-variant-numeric: tabular-nums;
}

a { color: var(--cr-indigo); text-decoration: none; }
a:hover { text-decoration: underline; }
img { max-width: 100%; height: auto; }

.cr-container {
  width: 100%;
  max-width: 1120px;
  margin: 0 auto;
  padding: 0 24px;
}

/* Header & Nav */
.cr-header {
  position: sticky;
  top: 0;
  z-index: 40;
  background: rgba(11, 16, 32, 0.88);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  border-bottom: 1px solid var(--cr-navy-line);
}
.cr-header-inner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  height: 64px;
}
.cr-brand {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  font-weight: 800;
  font-size: 17px;
  letter-spacing: -0.02em;
  color: #FFFFFF;
}
.cr-brand:hover { text-decoration: none; opacity: 0.94; }
.cr-brand-tag {
  font-size: 11px;
  font-weight: 600;
  color: #A7F3D0;
  background: rgba(16, 185, 129, 0.14);
  border: 1px solid rgba(52, 211, 153, 0.25);
  border-radius: 999px;
  padding: 2px 8px;
}
.cr-nav {
  display: flex;
  align-items: center;
  gap: 6px;
}
.cr-nav a {
  color: #CBD5E1;
  font-size: 14px;
  font-weight: 500;
  padding: 7px 12px;
  border-radius: 999px;
  transition: background 0.15s ease, color 0.15s ease;
}
.cr-nav a:hover {
  color: #FFFFFF;
  background: rgba(255, 255, 255, 0.08);
  text-decoration: none;
}
.cr-nav a.is-active {
  color: #FFFFFF;
  background: rgba(255, 255, 255, 0.12);
}
.cr-nav-cta {
  background: linear-gradient(135deg, #4F46E5, #059669) !important;
  color: #FFFFFF !important;
  font-weight: 600 !important;
  padding: 7px 14px !important;
  margin-left: 4px;
}
.cr-nav-cta:hover { opacity: 0.92; }

/* Hero */
.cr-hero {
  position: relative;
  overflow: hidden;
  background:
    radial-gradient(900px 420px at 15% -10%, rgba(79, 70, 229, 0.34), transparent 62%),
    radial-gradient(760px 380px at 88% 12%, rgba(5, 150, 105, 0.26), transparent 60%),
    linear-gradient(180deg, #0B1020 0%, #0F172A 100%);
  color: #FFFFFF;
  padding: 58px 0 64px;
  border-bottom: 1px solid var(--cr-navy-line);
}
.cr-hero-compact {
  padding: 40px 0 42px;
}
.cr-eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  font-weight: 600;
  color: #C7D2FE;
  background: rgba(79, 70, 229, 0.18);
  border: 1px solid rgba(165, 180, 252, 0.28);
  padding: 5px 12px;
  border-radius: 999px;
  margin-bottom: 18px;
}
.cr-eyebrow-dot {
  width: 7px;
  height: 7px;
  border-radius: 999px;
  background: #34D399;
  box-shadow: 0 0 0 4px rgba(52, 211, 153, 0.18);
}
.cr-hero h1 {
  margin: 0 0 16px;
  font-size: clamp(32px, 4.6vw, 52px);
  line-height: 1.08;
  font-weight: 800;
  letter-spacing: -0.032em;
  max-width: 820px;
}
.cr-hero-sub {
  margin: 0 0 28px;
  font-size: clamp(15.5px, 1.8vw, 18px);
  line-height: 1.6;
  color: #CBD5E1;
  max-width: 680px;
}
.cr-hero-compact h1 {
  font-size: clamp(28px, 3.6vw, 40px);
}

/* Scanner bar */
.cr-scan-box {
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: var(--cr-radius-lg);
  padding: 10px;
  max-width: 700px;
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.32);
}
.cr-scan-form {
  display: flex;
  gap: 10px;
  align-items: center;
}
.cr-scan-input {
  flex: 1;
  min-width: 0;
  height: 48px;
  border: 0;
  border-radius: 11px;
  padding: 0 16px;
  font-family: var(--cr-font);
  font-size: 15px;
  font-weight: 500;
  color: #0F172A;
  background: #FFFFFF;
  outline: none;
}
.cr-scan-input:focus {
  box-shadow: 0 0 0 3px rgba(79, 70, 229, 0.35);
}
.cr-scan-examples {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 14px;
  font-size: 12.5px;
  color: #94A3B8;
}
.cr-chip-btn {
  appearance: none;
  border: 1px solid rgba(255, 255, 255, 0.16);
  background: rgba(255, 255, 255, 0.06);
  color: #E2E8F0;
  font-family: var(--cr-font);
  font-size: 12.5px;
  font-weight: 500;
  padding: 4px 10px;
  border-radius: 999px;
  cursor: pointer;
  transition: background 0.15s ease, border-color 0.15s ease;
}
.cr-chip-btn:hover {
  background: rgba(255, 255, 255, 0.14);
  border-color: rgba(255, 255, 255, 0.28);
}
.cr-trust-row {
  display: flex;
  flex-wrap: wrap;
  gap: 18px;
  margin-top: 22px;
  font-size: 13px;
  color: #CBD5E1;
}
.cr-trust-item {
  display: inline-flex;
  align-items: center;
  gap: 7px;
}
.cr-trust-check { color: #34D399; font-weight: 700; }

/* Buttons */
.cr-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  border: 1px solid transparent;
  border-radius: 11px;
  padding: 10px 18px;
  font-family: var(--cr-font);
  font-size: 14px;
  font-weight: 600;
  line-height: 1.2;
  cursor: pointer;
  transition: transform 0.12s ease, opacity 0.15s ease, background 0.15s ease, box-shadow 0.15s ease;
  text-decoration: none;
  white-space: nowrap;
}
.cr-btn:hover { text-decoration: none; transform: translateY(-1px); }
.cr-btn:active { transform: translateY(0); }
.cr-btn:disabled { opacity: 0.6; cursor: not-allowed; transform: none; }
.cr-btn-lg { height: 48px; padding: 0 22px; font-size: 15px; }
.cr-btn-sm { padding: 7px 12px; font-size: 12.5px; border-radius: 9px; }
.cr-btn-primary {
  background: linear-gradient(135deg, #4F46E5, #4338CA);
  color: #FFFFFF;
  box-shadow: 0 8px 20px rgba(79, 70, 229, 0.28);
}
.cr-btn-primary:hover { opacity: 0.94; color: #FFFFFF; }
.cr-btn-emerald {
  background: linear-gradient(135deg, #059669, #047857);
  color: #FFFFFF;
  box-shadow: 0 8px 20px rgba(5, 150, 105, 0.24);
}
.cr-btn-emerald:hover { opacity: 0.94; color: #FFFFFF; }
.cr-btn-secondary {
  background: var(--cr-surface);
  color: var(--cr-ink);
  border-color: var(--cr-line-strong);
  box-shadow: var(--cr-shadow-sm);
}
.cr-btn-secondary:hover { background: var(--cr-surface-2); color: var(--cr-ink); }
.cr-btn-ghost-light {
  background: rgba(255, 255, 255, 0.10);
  color: #FFFFFF;
  border-color: rgba(255, 255, 255, 0.18);
}
.cr-btn-ghost-light:hover { background: rgba(255, 255, 255, 0.16); color: #FFFFFF; }
.cr-btn-danger {
  background: var(--cr-rose-soft);
  color: var(--cr-rose-ink);
  border-color: rgba(220, 38, 38, 0.20);
}
.cr-btn-danger:hover { background: #FEE2E2; }

/* Sections & Cards */
.cr-section { padding: 48px 0; }
.cr-section-tight { padding: 28px 0; }
.cr-section-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 24px;
  flex-wrap: wrap;
}
.cr-section-head h2, .cr-h2 {
  margin: 0 0 6px;
  font-size: clamp(22px, 2.6vw, 30px);
  font-weight: 800;
  letter-spacing: -0.025em;
  color: var(--cr-ink);
}
.cr-section-lead {
  margin: 0;
  color: var(--cr-muted);
  font-size: 15px;
  max-width: 680px;
}
.cr-card {
  background: var(--cr-surface);
  border: 1px solid var(--cr-line);
  border-radius: var(--cr-radius-lg);
  padding: 24px;
  box-shadow: var(--cr-shadow-sm);
}
.cr-card-elevated {
  box-shadow: var(--cr-shadow);
}
.cr-card h3 {
  margin: 0 0 8px;
  font-size: 17px;
  font-weight: 700;
  letter-spacing: -0.015em;
}

/* Grids */
.cr-grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px; }
.cr-grid-3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 20px; }
.cr-grid-4 { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; }
.cr-grid-5 { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 14px; }

/* Stats Strip */
.cr-stats-strip {
  margin-top: -28px;
  position: relative;
  z-index: 5;
}
.cr-stat-card {
  background: var(--cr-surface);
  border: 1px solid var(--cr-line);
  border-radius: var(--cr-radius);
  padding: 18px 20px;
  box-shadow: var(--cr-shadow);
}
.cr-stat-label {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--cr-muted);
  margin-bottom: 4px;
}
.cr-stat-value {
  font-size: 28px;
  font-weight: 800;
  letter-spacing: -0.03em;
  color: var(--cr-ink);
  font-variant-numeric: tabular-nums;
}

/* Pills */
.cr-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  font-weight: 600;
  padding: 3px 10px;
  border-radius: 999px;
  white-space: nowrap;
}
.cr-pill-emerald { background: var(--cr-emerald-soft); color: var(--cr-emerald-ink); border: 1px solid rgba(5, 150, 105, 0.18); }
.cr-pill-indigo { background: var(--cr-indigo-soft); color: var(--cr-indigo-ink); border: 1px solid rgba(79, 70, 229, 0.18); }
.cr-pill-amber { background: var(--cr-amber-soft); color: var(--cr-amber-ink); border: 1px solid rgba(217, 119, 6, 0.22); }
.cr-pill-rose { background: var(--cr-rose-soft); color: var(--cr-rose-ink); border: 1px solid rgba(220, 38, 38, 0.20); }
.cr-pill-slate { background: var(--cr-surface-2); color: var(--cr-ink-2); border: 1px solid var(--cr-line); }

/* Pillars & Bars */
.cr-pillar-row { margin-bottom: 16px; }
.cr-pillar-row:last-child { margin-bottom: 0; }
.cr-pillar-top {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  margin-bottom: 6px;
  font-size: 14px;
}
.cr-pillar-name { font-weight: 600; color: var(--cr-ink); }
.cr-pillar-desc { font-size: 12.5px; color: var(--cr-muted); margin-top: 4px; }
.cr-pillar-score { font-weight: 700; color: var(--cr-ink); font-variant-numeric: tabular-nums; }
.cr-bar-track {
  width: 100%;
  height: 9px;
  border-radius: 999px;
  background: var(--cr-surface-2);
  overflow: hidden;
}
.cr-bar-fill {
  height: 100%;
  border-radius: 999px;
  transition: width 0.5s ease;
}

/* Gauge */
.cr-gauge-wrap {
  display: flex;
  align-items: center;
  gap: 24px;
  flex-wrap: wrap;
}
.cr-gauge {
  position: relative;
  width: 144px;
  height: 144px;
  flex-shrink: 0;
}
.cr-gauge svg { width: 144px; height: 144px; transform: rotate(-90deg); }
.cr-gauge-center {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
}
.cr-gauge-num {
  font-size: 38px;
  font-weight: 800;
  line-height: 1;
  letter-spacing: -0.04em;
  font-variant-numeric: tabular-nums;
}
.cr-gauge-sub {
  font-size: 12px;
  font-weight: 600;
  color: var(--cr-muted);
  margin-top: 4px;
}

/* Bot Grid */
.cr-bot-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(175px, 1fr));
  gap: 10px;
}
.cr-bot-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 11px 13px;
  border: 1px solid var(--cr-line);
  border-radius: 12px;
  background: #FFFFFF;
}
.cr-bot-name {
  font-size: 13px;
  font-weight: 600;
  color: var(--cr-ink);
}

/* Tabs & Code blocks */
.cr-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 12px;
}
.cr-tab-btn {
  appearance: none;
  border: 1px solid var(--cr-line);
  background: var(--cr-surface-2);
  color: var(--cr-ink-2);
  font-family: var(--cr-font);
  font-size: 13px;
  font-weight: 600;
  padding: 7px 14px;
  border-radius: 999px;
  cursor: pointer;
}
.cr-tab-btn.is-active {
  background: var(--cr-navy);
  color: #FFFFFF;
  border-color: var(--cr-navy);
}
.cr-code-wrap {
  position: relative;
  border-radius: 12px;
  overflow: hidden;
  border: 1px solid rgba(15, 23, 42, 0.14);
  background: #0F172A;
}
.cr-code-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 14px;
  background: #172036;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  color: #CBD5E1;
  font-size: 12.5px;
  font-weight: 600;
}
.cr-code-actions { display: flex; gap: 8px; }
pre.cr-pre {
  margin: 0;
  padding: 16px;
  overflow-x: auto;
  max-height: 400px;
  color: #E2E8F0;
  font-family: var(--cr-code);
  font-size: 12.5px;
  line-height: 1.55;
  white-space: pre;
}
pre.cr-pre code { font-family: inherit; }

/* Tables */
.cr-table-wrap {
  overflow-x: auto;
  border: 1px solid var(--cr-line);
  border-radius: var(--cr-radius-lg);
  background: var(--cr-surface);
  box-shadow: var(--cr-shadow-sm);
}
table.cr-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 14px;
}
.cr-table th {
  text-align: left;
  font-size: 12px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--cr-muted);
  padding: 13px 16px;
  background: #F8FAFC;
  border-bottom: 1px solid var(--cr-line);
  white-space: nowrap;
}
.cr-table td {
  padding: 14px 16px;
  border-bottom: 1px solid var(--cr-line);
  vertical-align: middle;
}
.cr-table tr:last-child td { border-bottom: 0; }
.cr-table tbody tr:hover { background: #F8FAFC; }

/* Forms & Inputs */
.cr-field { margin-bottom: 14px; }
.cr-label {
  display: block;
  font-size: 13px;
  font-weight: 600;
  color: var(--cr-ink-2);
  margin-bottom: 5px;
}
.cr-input, .cr-select, .cr-textarea {
  width: 100%;
  border: 1px solid var(--cr-line-strong);
  border-radius: 10px;
  padding: 9px 12px;
  font-family: var(--cr-font);
  font-size: 14px;
  color: var(--cr-ink);
  background: #FFFFFF;
  outline: none;
}
.cr-input:focus, .cr-select:focus, .cr-textarea:focus {
  border-color: var(--cr-indigo);
  box-shadow: 0 0 0 3px rgba(79, 70, 229, 0.14);
}
.cr-textarea { min-height: 82px; resize: vertical; }

/* Alerts & Spinner */
.cr-alert {
  padding: 12px 16px;
  border-radius: 12px;
  font-size: 14px;
  font-weight: 500;
  margin-top: 14px;
}
.cr-alert-err { background: var(--cr-rose-soft); color: var(--cr-rose-ink); border: 1px solid rgba(220, 38, 38, 0.22); }
.cr-alert-ok { background: var(--cr-emerald-soft); color: var(--cr-emerald-ink); border: 1px solid rgba(5, 150, 105, 0.22); }
.cr-alert-info { background: var(--cr-indigo-soft); color: var(--cr-indigo-ink); border: 1px solid rgba(79, 70, 229, 0.20); }
.cr-spinner {
  width: 16px;
  height: 16px;
  border: 2px solid rgba(255, 255, 255, 0.35);
  border-top-color: #FFFFFF;
  border-radius: 999px;
  animation: crSpin 0.7s linear infinite;
  display: inline-block;
}
@keyframes crSpin { to { transform: rotate(360deg); } }

/* Issues list */
.cr-issue-item {
  border: 1px solid var(--cr-line);
  border-radius: 12px;
  padding: 16px 18px;
  background: #FFFFFF;
  margin-bottom: 12px;
}
.cr-issue-item:last-child { margin-bottom: 0; }
.cr-issue-head {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 6px;
}
.cr-issue-title { font-weight: 700; font-size: 15px; color: var(--cr-ink); }
.cr-issue-meta { font-size: 13.5px; color: var(--cr-ink-2); margin: 4px 0 0; }

/* Prose (Guides & Legal) */
.cr-prose {
  max-width: 780px;
  color: var(--cr-ink-2);
  font-size: 15.5px;
  line-height: 1.72;
}
.cr-prose h2 {
  margin: 30px 0 10px;
  font-size: 22px;
  font-weight: 800;
  color: var(--cr-ink);
  letter-spacing: -0.02em;
}
.cr-prose h3 {
  margin: 22px 0 8px;
  font-size: 17px;
  font-weight: 700;
  color: var(--cr-ink);
}
.cr-prose p { margin: 0 0 14px; }
.cr-prose ul, .cr-prose ol { margin: 0 0 16px; padding-left: 22px; }
.cr-prose li { margin-bottom: 7px; }
.cr-prose code {
  font-family: var(--cr-code);
  font-size: 13px;
  background: var(--cr-surface-2);
  color: var(--cr-ink);
  padding: 2px 6px;
  border-radius: 6px;
}
.cr-prose pre code { background: transparent; color: #E2E8F0; padding: 0; }

/* Footer */
.cr-footer {
  margin-top: 64px;
  background: var(--cr-navy);
  color: #CBD5E1;
  padding: 48px 0 32px;
  border-top: 1px solid var(--cr-navy-line);
}
.cr-footer-grid {
  display: grid;
  grid-template-columns: 1.6fr 1fr 1fr 1fr;
  gap: 32px;
  margin-bottom: 36px;
}
.cr-footer h4 {
  margin: 0 0 12px;
  font-size: 13px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: #FFFFFF;
}
.cr-footer ul { list-style: none; padding: 0; margin: 0; }
.cr-footer li { margin-bottom: 8px; }
.cr-footer a { color: #94A3B8; font-size: 14px; }
.cr-footer a:hover { color: #FFFFFF; text-decoration: none; }
.cr-footer-bottom {
  padding-top: 20px;
  border-top: 1px solid var(--cr-navy-line);
  display: flex;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  font-size: 13px;
  color: #94A3B8;
}

.cr-cta-band {
  background: linear-gradient(135deg, #0B1020 0%, #1E1B4B 55%, #064E3B 100%);
  color: #FFFFFF;
  border-radius: var(--cr-radius-lg);
  padding: 32px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  flex-wrap: wrap;
}
.cr-cta-band h3 { margin: 0 0 6px; font-size: 22px; font-weight: 800; color: #FFFFFF; }
.cr-cta-band p { margin: 0; color: #CBD5E1; font-size: 15px; max-width: 580px; }

.cr-hidden { display: none !important; }
.cr-muted { color: var(--cr-muted); }
.cr-mt-2 { margin-top: 8px; }
.cr-mt-3 { margin-top: 14px; }
.cr-mt-4 { margin-top: 22px; }
.cr-flex-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }

/* Responsive */
@media (max-width: 900px) {
  .cr-grid-3, .cr-grid-4, .cr-grid-5 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .cr-footer-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 640px) {
  .cr-container { padding: 0 16px; }
  .cr-header-inner { height: auto; padding: 12px 0; flex-wrap: wrap; }
  .cr-nav { flex-wrap: wrap; gap: 4px; }
  .cr-nav a { font-size: 13px; padding: 6px 9px; }
  .cr-scan-form { flex-direction: column; align-items: stretch; }
  .cr-grid-2, .cr-grid-3, .cr-grid-4, .cr-grid-5 { grid-template-columns: 1fr; }
  .cr-footer-grid { grid-template-columns: 1fr; }
  .cr-hero { padding: 38px 0 46px; }
  .cr-stats-strip { margin-top: -18px; }
  .cr-cta-band { padding: 24px; }
}

/* Print-to-PDF Agency view */
@media print {
  body { background: #FFFFFF !important; color: #0F172A !important; font-size: 12.5px; }
  .cr-header, .cr-footer, .cr-no-print, .cr-tabs, .cr-code-actions { display: none !important; }
  .cr-hero {
    background: #FFFFFF !important;
    color: #0F172A !important;
    border-bottom: 2px solid #0F172A !important;
    padding: 16px 0 !important;
  }
  .cr-hero h1, .cr-hero p, .cr-hero a { color: #0F172A !important; }
  .cr-card, .cr-table-wrap, .cr-issue-item { box-shadow: none !important; border: 1px solid #CBD5E1 !important; break-inside: avoid; }
  pre.cr-pre { max-height: none !important; white-space: pre-wrap !important; word-break: break-word !important; background: #F8FAFC !important; color: #0F172A !important; }
  .cr-code-wrap { background: #F8FAFC !important; border: 1px solid #CBD5E1 !important; break-inside: avoid; }
  .cr-code-toolbar { background: #E2E8F0 !important; color: #0F172A !important; }
  .cr-print-panel { display: block !important; margin-bottom: 14px; }
}
body.is-print .cr-header,
body.is-print .cr-footer,
body.is-print .cr-no-print { display: none; }
body.is-print .cr-hero {
  background: #FFFFFF;
  color: #0F172A;
  border-bottom: 2px solid #0F172A;
  padding: 24px 0;
}
body.is-print .cr-hero-sub, body.is-print .cr-eyebrow { color: #334155; background: #F1F5F9; border-color: #CBD5E1; }
body.is-print .cr-print-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 24px;
  background: #EEF2FF;
  border-bottom: 1px solid #C7D2FE;
  font-size: 13.5px;
}
`;
}

export function crRenderHeader(baseUrl, activeNav = '') {
  const nav = [
    { href: '/', label: 'Scanner', id: 'home' },
    { href: '/directory', label: 'Directory', id: 'directory' },
    { href: '/guides/llms-txt', label: 'Guides', id: 'guides' },
    { href: '/pricing', label: 'Pricing', id: 'pricing' },
  ];
  const linksHtml = nav.map((item) => {
    const cls = activeNav === item.id ? 'is-active' : '';
    return `<a href="${escAttr(item.href)}" class="${cls}">${escHtml(item.label)}</a>`;
  }).join('');

  return `<header class="cr-header">
  <div class="cr-container cr-header-inner">
    <a href="/" class="cr-brand" aria-label="CiteReady home">
      ${crLogoSvg(28)}
      <span>CiteReady</span>
      <span class="cr-brand-tag">GEO</span>
    </a>
    <nav class="cr-nav" aria-label="Primary navigation">
      ${linksHtml}
      <a href="/#scanner" class="cr-nav-cta">Scan Site</a>
    </nav>
  </div>
</header>`;
}

export function crRenderFooter(baseUrl) {
  const safeBase = safeBaseUrl(baseUrl);
  return `<footer class="cr-footer">
  <div class="cr-container">
    <div class="cr-footer-grid">
      <div>
        <div class="cr-brand" style="margin-bottom:12px">
          ${crLogoSvg(26)}
          <span>CiteReady</span>
        </div>
        <p style="margin:0;max-width:300px;font-size:14px;color:#94A3B8;line-height:1.6">
          AI Search (GEO) &amp; <span style="color:#E2E8F0">llms.txt</span> readiness scanner, one-click manifest generator, hosted auto-sync CDN, and daily drift monitoring.
        </p>
      </div>
      <div>
        <h4>Product</h4>
        <ul>
          <li><a href="/">Live AI Scanner</a></li>
          <li><a href="/directory">Public Directory</a></li>
          <li><a href="/pricing">Pricing &amp; API Keys</a></li>
          <li><a href="/llms.txt">Our llms.txt</a></li>
          <li><a href="/robots.txt">Our robots.txt</a></li>
        </ul>
      </div>
      <div>
        <h4>Guides</h4>
        <ul>
          <li><a href="/guides/llms-txt">llms.txt Specification</a></li>
          <li><a href="/guides/ai-crawlers">AI Crawlers Guide</a></li>
          <li><a href="/guides/geo-checklist">GEO Launch Checklist</a></li>
          <li><a href="/sitemap.xml">XML Sitemap</a></li>
        </ul>
      </div>
      <div>
        <h4>Trust &amp; Legal</h4>
        <ul>
          <li><a href="/terms">Terms of Service</a></li>
          <li><a href="/privacy">Privacy Policy</a></li>
          <li><a href="/refund">Refund Policy</a></li>
          <li><a href="/compliance">Bot Compliance</a></li>
        </ul>
      </div>
    </div>
    <div class="cr-footer-bottom">
      <span>© ${new Date().getUTCFullYear()} CiteReady. Built on public-web standards and robots.txt compliance.</span>
      <span>${escHtml(safeBase.replace(/^https?:\/\//, ''))}</span>
    </div>
  </div>
</footer>`;
}

export function crRenderLayout({
  baseUrl,
  title,
  description,
  canonicalPath = '/',
  ogType = 'website',
  jsonLd = null,
  activeNav = '',
  isPrint = false,
  noIndex = false,
  extraHeadHtml = '',
  bodyHtml = '',
  scriptJs = '',
}) {
  const safeBase = safeBaseUrl(baseUrl);
  const pathPart = canonicalPath.startsWith('/') ? canonicalPath : `/${canonicalPath}`;
  const canonicalUrl = `${safeBase}${pathPart}`;
  const jsonLdTag = jsonLd
    ? `<script type="application/ld+json">${safeJsonForScript(jsonLd)}</script>`
    : '';
  const robotsMeta = noIndex
    ? '<meta name="robots" content="noindex, nofollow">'
    : '<meta name="robots" content="index, follow">';
  const printBar = isPrint
    ? `<div class="cr-print-bar cr-no-print">
        <span><strong>Print / PDF Report View</strong> — Ready for A4 or US Letter export.</span>
        <div class="cr-flex-row">
          <button type="button" class="cr-btn cr-btn-primary cr-btn-sm" onclick="window.print()">Print / Save PDF</button>
          <a href="${escAttr(pathPart)}" class="cr-btn cr-btn-secondary cr-btn-sm">Exit Print View</a>
        </div>
      </div>`
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escHtml(title)}</title>
  <meta name="description" content="${escAttr(description)}">
  <link rel="canonical" href="${escAttr(canonicalUrl)}">
  ${robotsMeta}
  <meta property="og:title" content="${escAttr(title)}">
  <meta property="og:description" content="${escAttr(description)}">
  <meta property="og:url" content="${escAttr(canonicalUrl)}">
  <meta property="og:type" content="${escAttr(ogType)}">
  <meta property="og:site_name" content="CiteReady">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escAttr(title)}">
  <meta name="twitter:description" content="${escAttr(description)}">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap" rel="stylesheet">
  <style>${crBaseStyles()}</style>
  ${jsonLdTag}
  ${extraHeadHtml}
</head>
<body class="${isPrint ? 'is-print' : ''}">
  ${printBar}
  ${crRenderHeader(safeBase, activeNav)}
  <main>${bodyHtml}</main>
  ${crRenderFooter(safeBase)}
  ${scriptJs ? `<script>${scriptJs}</script>` : ''}
</body>
</html>`;
}
