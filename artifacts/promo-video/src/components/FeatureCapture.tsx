/**
 * Renders a single Scene3 feature frozen at the given index.
 * Used only by the Playwright screenshot script — not shown to users.
 * Access via: /promo-video/?capture=N  (N = 0–5)
 */
import React from 'react';
import {
  LayoutDashboard, BookOpenCheck, Receipt, TestTube, Egg, FileBarChart2,
  Settings, Bird, Wheat, AlertTriangle, TrendingUp, Calendar, CheckCircle2,
  BarChart3
} from 'lucide-react';
import { motion } from 'framer-motion';

const NAV_ITEMS = [
  { href: "/",          label: "Dashboard",      icon: LayoutDashboard },
  { href: "/records",   label: "Daily Records",  icon: BookOpenCheck },
  { href: "/expenses",  label: "Expenses",       icon: Receipt },
  { href: "/feed",      label: "Feed Formula",   icon: TestTube },
  { href: "/production",label: "Egg Production", icon: Egg },
  { href: "/report",    label: "Reports",        icon: FileBarChart2 },
  { href: "/settings",  label: "Flock Settings", icon: Settings },
];

const FEATURES = [
  { label: "Dashboard",       nav: "/" },
  { label: "Daily Records",   nav: "/records" },
  { label: "Feed Formula",    nav: "/feed" },
  { label: "Egg Production",  nav: "/production" },
  { label: "Expenses",        nav: "/expenses" },
  { label: "Reports",         nav: "/report" },
];

export default function FeatureCapture({ featureIndex }: { featureIndex: number }) {
  const idx = Math.max(0, Math.min(featureIndex, FEATURES.length - 1));
  const feature = FEATURES[idx];
  const ActiveIcon = NAV_ITEMS.find(n => n.href === feature.nav)?.icon ?? LayoutDashboard;

  return (
    <div
      id="capture-root"
      style={{ width: 1080, height: 1920, background: '#f0f4f1', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', position: 'relative', overflow: 'hidden' }}
    >
      {/* Background blobs */}
      <div style={{ position: 'absolute', top: -200, right: -200, width: 700, height: 700, background: '#52b788', borderRadius: '50%', opacity: 0.1, filter: 'blur(80px)' }} />
      <div style={{ position: 'absolute', bottom: -200, left: -200, width: 600, height: 600, background: '#2d6a4f', borderRadius: '50%', opacity: 0.1, filter: 'blur(80px)' }} />

      {/* Feature label pill */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, background: 'white', borderRadius: 999, padding: '14px 32px', boxShadow: '0 2px 16px rgba(0,0,0,0.1)', border: '1px solid rgba(82,183,136,0.2)', marginBottom: 40, zIndex: 10 }}>
        <ActiveIcon style={{ color: '#2d6a4f', width: 32, height: 32 }} />
        <span style={{ fontSize: 28, fontWeight: 800, color: '#1a1a1a', fontFamily: 'system-ui,sans-serif' }}>{feature.label}</span>
      </div>

      {/* Browser Mockup */}
      <div id="browser-mockup" style={{ width: 780, background: 'white', borderRadius: 24, boxShadow: '0 24px 80px rgba(0,0,0,0.25)', border: '1px solid #e5e7eb', overflow: 'hidden', zIndex: 10 }}>
        {/* Browser chrome */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '14px 16px', background: '#f4f4f5', borderBottom: '1px solid #e5e7eb' }}>
          <div style={{ display: 'flex', gap: 6 }}>
            <div style={{ width: 12, height: 12, borderRadius: '50%', background: '#f87171' }} />
            <div style={{ width: 12, height: 12, borderRadius: '50%', background: '#fbbf24' }} />
            <div style={{ width: 12, height: 12, borderRadius: '50%', background: '#4ade80' }} />
          </div>
          <div style={{ flex: 1, background: 'white', borderRadius: 999, padding: '6px 16px', fontSize: 13, color: '#9ca3af', fontFamily: 'monospace', border: '1px solid #e5e7eb', display: 'flex', alignItems: 'center', gap: 8, filter: 'blur(4px)' }}>
            <span style={{ color: '#2d6a4f' }}>🔒</span>
            <span>spf.replit.app{feature.nav === '/' ? '' : feature.nav}</span>
          </div>
        </div>

        {/* App layout */}
        <div style={{ display: 'flex', height: 900 }}>
          {/* Sidebar */}
          <div style={{ width: 72, background: '#1a3d2b', display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '16px 0', gap: 6, flexShrink: 0 }}>
            <div style={{ width: 44, height: 44, background: '#52b788', borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 20 }}>
              <Bird style={{ width: 22, height: 22, color: 'white' }} />
            </div>
            {NAV_ITEMS.map(item => {
              const isActive = item.href === feature.nav;
              return (
                <div key={item.href} style={{ width: 48, height: 48, borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', background: isActive ? '#52b788' : 'transparent' }}>
                  <item.icon style={{ width: 22, height: 22, color: isActive ? 'white' : 'rgba(255,255,255,0.3)' }} />
                </div>
              );
            })}
          </div>

          {/* Page content */}
          <div style={{ flex: 1, background: '#f7faf8', overflow: 'hidden', padding: 24 }}>
            <FeatureContent nav={feature.nav} />
          </div>
        </div>
      </div>

      {/* Progress dots */}
      <div style={{ display: 'flex', gap: 10, marginTop: 40, zIndex: 10 }}>
        {FEATURES.map((_, i) => (
          <div key={i} style={{ height: 10, borderRadius: 5, background: i === idx ? '#2d6a4f' : '#b7dbc9', width: i === idx ? 32 : 10 }} />
        ))}
      </div>
    </div>
  );
}

function FeatureContent({ nav }: { nav: string }) {
  switch (nav) {
    case '/':         return <DashboardContent />;
    case '/records':  return <DailyRecordsContent />;
    case '/feed':     return <FeedFormulaContent />;
    case '/production': return <EggProductionContent />;
    case '/expenses': return <ExpensesContent />;
    case '/report':   return <ReportsContent />;
    default:          return null;
  }
}

const card = { background: 'white', borderRadius: 16, padding: 20, boxShadow: '0 1px 4px rgba(0,0,0,0.07)', border: '1px solid #f0f0f0' };
const label = { fontSize: 13, color: '#9ca3af', marginBottom: 4, fontFamily: 'system-ui,sans-serif' };
const big = (color = '#1a1a1a') => ({ fontSize: 34, fontWeight: 900, color, fontFamily: 'system-ui,sans-serif', lineHeight: 1.1 });
const title = { fontSize: 14, fontWeight: 700, color: '#6b7280', textTransform: 'uppercase' as const, letterSpacing: 2, marginBottom: 20, fontFamily: 'system-ui,sans-serif' };

function DashboardContent() {
  return (
    <div>
      <p style={title}>Farm Overview</p>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 20 }}>
        {[
          { label: 'Live Birds', value: '203', color: '#2d6a4f' },
          { label: 'Mortality', value: '0.5%', color: '#ef4444' },
          { label: 'Eggs Today', value: '186', color: '#52b788' },
          { label: 'Week', value: 'Wk 7', color: '#374151' },
        ].map((s, i) => (
          <div key={i} style={card}>
            <p style={label}>{s.label}</p>
            <p style={big(s.color)}>{s.value}</p>
          </div>
        ))}
      </div>
      <div style={{ ...card, marginBottom: 20 }}>
        <p style={label}>Eggs — Last 7 Days</p>
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 6, height: 80, marginTop: 12 }}>
          {[70, 85, 88, 92, 91, 89, 186].map((h, i) => (
            <div key={i} style={{ flex: 1, background: '#52b788', borderRadius: '4px 4px 0 0', height: `${h}%` }} />
          ))}
        </div>
      </div>
      <div style={{ ...card, background: '#2d6a4f' }}>
        <p style={{ ...label, color: '#52b788' }}>Net Profit (Cycle)</p>
        <p style={big('white')}>UGX 845,000</p>
      </div>
    </div>
  );
}

function DailyRecordsContent() {
  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
        <p style={{ ...title, marginBottom: 0 }}>Daily Record</p>
        <span style={{ fontSize: 13, background: '#e9f5ef', color: '#2d6a4f', padding: '4px 14px', borderRadius: 999, fontWeight: 700, fontFamily: 'system-ui,sans-serif' }}>Auto-save ✓</span>
      </div>
      <div style={{ ...card, marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontSize: 16, color: '#9ca3af' }}>◀</span>
        <span style={{ fontSize: 16, fontWeight: 700, color: '#374151', fontFamily: 'system-ui,sans-serif' }}>Mon 30 Mar 2026</span>
        <span style={{ fontSize: 16, color: '#9ca3af' }}>▶</span>
      </div>
      {[
        { label: 'Feed Consumed', value: '25.5 kg', bg: '#fffbeb', color: '#d97706' },
        { label: 'Eggs Collected', value: '186', bg: '#e9f5ef', color: '#2d6a4f' },
        { label: 'Eggs Sold', value: '162', bg: '#eff6ff', color: '#2563eb' },
        { label: 'Dead Birds', value: '0', bg: '#fef2f2', color: '#ef4444' },
      ].map((f, i) => (
        <div key={i} style={{ ...card, display: 'flex', alignItems: 'center', gap: 16, marginBottom: 12 }}>
          <div style={{ width: 36, height: 36, background: f.bg, borderRadius: 10, flexShrink: 0 }} />
          <span style={{ flex: 1, fontSize: 15, color: '#6b7280', fontFamily: 'system-ui,sans-serif' }}>{f.label}</span>
          <span style={{ fontSize: 18, fontWeight: 800, color: '#1a1a1a', fontFamily: 'system-ui,sans-serif' }}>{f.value}</span>
        </div>
      ))}
      <div style={{ ...card, background: '#2d6a4f', textAlign: 'center', marginTop: 8 }}>
        <span style={{ fontSize: 16, fontWeight: 800, color: 'white', fontFamily: 'system-ui,sans-serif' }}>Save Record</span>
      </div>
    </div>
  );
}

function FeedFormulaContent() {
  const phases = [
    { label: 'Pre Starter', weeks: 'Wk 0–1',  feedKg: '1.2',   border: '#facc15', bg: '#fefce8', color: '#a16207' },
    { label: 'Starter',     weeks: 'Wk 2–6',  feedKg: '8.4',   border: '#60a5fa', bg: '#eff6ff', color: '#1d4ed8' },
    { label: 'Grower',      weeks: 'Wk 7–10', feedKg: '14.1',  border: '#a78bfa', bg: '#f5f3ff', color: '#7c3aed' },
    { label: 'Layer 1',     weeks: 'Wk 29–45',feedKg: '87.3',  border: '#52b788', bg: '#e9f5ef', color: '#2d6a4f' },
  ];
  return (
    <div>
      <p style={title}>Feed Formula</p>
      <p style={{ fontSize: 14, color: '#9ca3af', marginBottom: 20, fontFamily: 'system-ui,sans-serif' }}>Optimised per-phase feed plan • 203 birds</p>
      {phases.map((p, i) => (
        <div key={i} style={{ ...card, background: p.bg, borderLeft: `6px solid ${p.border}`, marginBottom: 14, display: 'flex', justifyContent: 'space-between' }}>
          <div>
            <p style={{ fontSize: 16, fontWeight: 800, color: p.color, fontFamily: 'system-ui,sans-serif', margin: 0 }}>{p.label}</p>
            <p style={{ fontSize: 13, color: '#9ca3af', margin: 0, fontFamily: 'system-ui,sans-serif' }}>{p.weeks}</p>
          </div>
          <div style={{ textAlign: 'right' }}>
            <p style={{ fontSize: 12, color: '#9ca3af', margin: 0, fontFamily: 'system-ui,sans-serif' }}>Total feed</p>
            <p style={{ ...big(p.color), fontSize: 26 }}>{p.feedKg} kg</p>
          </div>
        </div>
      ))}
      <div style={{ ...card, display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
        <div>
          <p style={label}>Full Cycle Total</p>
          <p style={big('#2d6a4f')}>2,847 kg</p>
        </div>
        <div style={{ background: '#e9f5ef', padding: '8px 16px', borderRadius: 12 }}>
          <p style={{ fontSize: 14, fontWeight: 700, color: '#2d6a4f', fontFamily: 'system-ui,sans-serif', margin: 0 }}>Ingredients: 5</p>
        </div>
      </div>
    </div>
  );
}

function EggProductionContent() {
  const bars = [55, 72, 85, 91, 93, 92, 90, 88, 89, 91];
  return (
    <div>
      <p style={title}>Egg Production</p>
      <div style={{ ...card, marginBottom: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <p style={label}>Production Rate (Wk 20–29)</p>
          <p style={{ fontSize: 16, fontWeight: 800, color: '#2d6a4f', fontFamily: 'system-ui,sans-serif' }}>91%</p>
        </div>
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 4, height: 100 }}>
          {bars.map((h, i) => (
            <div key={i} style={{ flex: 1, background: h >= 90 ? '#2d6a4f' : '#52b788', borderRadius: '4px 4px 0 0', height: `${h}%` }} />
          ))}
        </div>
      </div>
      {[
        { date: 'Today',     eggs: 186, trays: '6.2', pct: '91.6%' },
        { date: 'Yesterday', eggs: 184, trays: '6.1', pct: '90.6%' },
        { date: 'Sat 28',    eggs: 179, trays: '6.0', pct: '88.2%' },
      ].map((r, i) => (
        <div key={i} style={{ ...card, display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <div>
            <p style={{ fontSize: 16, fontWeight: 700, color: '#374151', margin: 0, fontFamily: 'system-ui,sans-serif' }}>{r.date}</p>
            <p style={{ fontSize: 13, color: '#9ca3af', margin: 0, fontFamily: 'system-ui,sans-serif' }}>{r.trays} trays • {r.pct}</p>
          </div>
          <p style={big('#2d6a4f')}>{r.eggs}</p>
        </div>
      ))}
    </div>
  );
}

function ExpensesContent() {
  const items = [
    { cat: 'Feed',      amt: '1,800,000', pct: 56, color: '#2d6a4f' },
    { cat: 'Medicine',  amt: '320,000',   pct: 14, color: '#52b788' },
    { cat: 'Labour',    amt: '280,000',   pct: 12, color: '#f59e0b' },
    { cat: 'Utilities', amt: '180,000',   pct:  8, color: '#94a3b8' },
  ];
  return (
    <div>
      <p style={title}>Expenses</p>
      <div style={{ ...card, display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <div>
          <p style={label}>Total Expenses</p>
          <p style={big('#ef4444')}>UGX 2,580,000</p>
        </div>
        <div style={{ textAlign: 'right' }}>
          <p style={label}>This Cycle</p>
          <p style={{ fontSize: 16, fontWeight: 600, color: '#374151', fontFamily: 'system-ui,sans-serif' }}>7 wks</p>
        </div>
      </div>
      {items.map((item, i) => (
        <div key={i} style={{ ...card, marginBottom: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ width: 12, height: 12, borderRadius: '50%', background: item.color }} />
              <span style={{ fontSize: 15, fontWeight: 600, color: '#374151', fontFamily: 'system-ui,sans-serif' }}>{item.cat}</span>
            </div>
            <span style={{ fontSize: 15, fontWeight: 800, color: '#1a1a1a', fontFamily: 'system-ui,sans-serif' }}>{item.amt}</span>
          </div>
          <div style={{ background: '#f3f4f6', borderRadius: 4, height: 8 }}>
            <div style={{ background: item.color, borderRadius: 4, height: 8, width: `${item.pct}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}

function ReportsContent() {
  return (
    <div>
      <p style={title}>Financial Report</p>
      <div style={{ ...card, background: '#2d6a4f', marginBottom: 20 }}>
        <p style={{ ...label, color: '#52b788' }}>Pricing Strategy</p>
        {[
          { l: 'Cost / Egg',       v: 'UGX 63',    bold: false },
          { l: 'Break-even / tray',v: 'UGX 1,890', bold: false },
          { l: 'Suggested / tray', v: 'UGX 2,457', bold: true  },
        ].map((r, i) => (
          <div key={i} style={{ display: 'flex', justifyContent: 'space-between', marginTop: 10, borderTop: i === 2 ? '1px solid rgba(82,183,136,0.3)' : 'none', paddingTop: i === 2 ? 10 : 0 }}>
            <span style={{ fontSize: 14, color: i === 2 ? '#52b788' : '#d1d5db', fontFamily: 'system-ui,sans-serif' }}>{r.l}</span>
            <span style={{ fontSize: r.bold ? 28 : 15, fontWeight: r.bold ? 900 : 700, color: 'white', fontFamily: 'system-ui,sans-serif' }}>{r.v}</span>
          </div>
        ))}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 20 }}>
        {[
          { label: 'Proj. Eggs',    val: '11,586',   color: '#374151' },
          { label: 'Profit Margin', val: '30%',      color: '#52b788' },
          { label: 'Revenue',       val: '3.1M UGX', color: '#2563eb' },
          { label: 'Net Profit',    val: '845k UGX', color: '#2d6a4f' },
        ].map((s, i) => (
          <div key={i} style={card}>
            <p style={label}>{s.label}</p>
            <p style={{ ...big(s.color), fontSize: 26 }}>{s.val}</p>
          </div>
        ))}
      </div>
      <div style={{ ...card, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <BarChart3 style={{ width: 22, height: 22, color: '#2d6a4f' }} />
          <span style={{ fontSize: 15, fontWeight: 700, color: '#374151', fontFamily: 'system-ui,sans-serif' }}>Weekly Trend</span>
        </div>
        <span style={{ fontSize: 14, fontWeight: 700, color: '#52b788', fontFamily: 'system-ui,sans-serif' }}>↑ 12% vs last week</span>
      </div>
    </div>
  );
}
