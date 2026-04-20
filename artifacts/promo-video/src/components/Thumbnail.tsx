import { useRef, useState } from 'react';
import html2canvas from 'html2canvas';

const STATS = [
  { icon: '🥚', label: 'Eggs Tracked', value: '1,450 / day' },
  { icon: '💰', label: 'Revenue', value: 'UGX 4.2M / mo' },
  { icon: '🐔', label: 'Birds Managed', value: '2,000+' },
];

const FEATURES = ['📊 Daily Records', '🥚 Egg Sales', '🐓 Bird Sales', '💸 Profit Reports', '📱 Mobile Ready'];

export default function Thumbnail() {
  const base = import.meta.env.BASE_URL;
  const thumbRef = useRef<HTMLDivElement>(null);
  const [downloading, setDownloading] = useState(false);

  async function downloadPNG() {
    if (!thumbRef.current) return;
    setDownloading(true);
    try {
      const canvas = await html2canvas(thumbRef.current, {
        scale: 1,
        useCORS: true,
        allowTaint: true,
        width: 1280,
        height: 720,
        backgroundColor: null,
      });
      const link = document.createElement('a');
      link.download = 'PoultryPro-YouTube-Thumbnail.png';
      link.href = canvas.toDataURL('image/png');
      link.click();
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#060d07] flex flex-col items-center justify-center py-10 gap-6">
      {/* ── Thumbnail canvas ── */}
      <div
        ref={thumbRef}
        style={{
          width: 1280,
          height: 720,
          position: 'relative',
          overflow: 'hidden',
          fontFamily: "'Inter', sans-serif",
          flexShrink: 0,
        }}
      >
        {/* Layer 1: Flock background — full bleed */}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            backgroundImage: `url(${base}images/flock-hero.png)`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
          }}
        />

        {/* Layer 2: Eggs + money composite — right 55%, blended */}
        <div
          style={{
            position: 'absolute',
            right: 0,
            top: 0,
            width: '58%',
            height: '100%',
            backgroundImage: `url(${base}images/eggs-money.png)`,
            backgroundSize: 'cover',
            backgroundPosition: 'center left',
            maskImage: 'linear-gradient(to right, transparent 0%, rgba(0,0,0,0.6) 25%, black 60%)',
            WebkitMaskImage: 'linear-gradient(to right, transparent 0%, rgba(0,0,0,0.6) 25%, black 60%)',
          }}
        />

        {/* Layer 3: Rich dark overlay — stronger on left */}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background:
              'linear-gradient(110deg, rgba(10,22,12,0.92) 0%, rgba(10,22,12,0.82) 38%, rgba(10,22,12,0.55) 62%, rgba(10,22,12,0.30) 100%)',
          }}
        />

        {/* Layer 4: Bottom vignette */}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: 'linear-gradient(to top, rgba(10,22,12,0.95) 0%, transparent 40%)',
          }}
        />

        {/* Layer 5: Golden top light streak */}
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: '30%',
            right: 0,
            height: '3px',
            background: 'linear-gradient(to right, transparent, #d4a017, transparent)',
            opacity: 0.7,
          }}
        />

        {/* ── CONTENT ── */}
        <div style={{ position: 'absolute', inset: 0, zIndex: 10, display: 'flex' }}>

          {/* LEFT: Text block */}
          <div
            style={{
              width: '56%',
              height: '100%',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              paddingLeft: 68,
              paddingRight: 32,
              gap: 0,
            }}
          >
            {/* Brand pill */}
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 9,
                backgroundColor: 'rgba(26,92,56,0.85)',
                border: '1.5px solid #2d9e7a',
                borderRadius: 40,
                padding: '7px 22px',
                marginBottom: 26,
                width: 'fit-content',
              }}
            >
              <span style={{ fontSize: 20 }}>🐔</span>
              <span style={{ color: '#f5f0e8', fontWeight: 800, fontSize: 18, letterSpacing: 0.5 }}>
                PoultryPro
              </span>
            </div>

            {/* Headline */}
            <div
              style={{
                fontFamily: "'Playfair Display', serif",
                fontSize: 80,
                fontWeight: 900,
                lineHeight: 1.0,
                marginBottom: 22,
                textShadow: '0 4px 30px rgba(0,0,0,0.7)',
              }}
            >
              <div style={{ color: '#f5f0e8' }}>Birds. Eggs.</div>
              <div
                style={{
                  color: '#d4a017',
                  WebkitTextStroke: '0px',
                  textShadow: '0 0 60px rgba(212,160,23,0.5), 0 4px 30px rgba(0,0,0,0.7)',
                }}
              >
                Money. Tracked.
              </div>
            </div>

            {/* Sub-headline */}
            <div
              style={{
                fontSize: 24,
                color: 'rgba(245,240,232,0.80)',
                fontWeight: 500,
                lineHeight: 1.5,
                marginBottom: 32,
                maxWidth: 500,
              }}
            >
              The complete poultry farm management app for serious African farmers
            </div>

            {/* Feature pills */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              {FEATURES.map(tag => (
                <div
                  key={tag}
                  style={{
                    backgroundColor: 'rgba(255,255,255,0.09)',
                    border: '1px solid rgba(255,255,255,0.20)',
                    borderRadius: 30,
                    padding: '7px 16px',
                    color: '#f5f0e8',
                    fontSize: 16,
                    fontWeight: 600,
                  }}
                >
                  {tag}
                </div>
              ))}
            </div>
          </div>

          {/* RIGHT: Stat cards */}
          <div
            style={{
              width: '44%',
              height: '100%',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              paddingRight: 60,
              paddingLeft: 20,
              gap: 16,
            }}
          >
            {STATS.map((s, i) => (
              <div
                key={i}
                style={{
                  backgroundColor: 'rgba(10,22,12,0.72)',
                  border: `1.5px solid ${i === 1 ? '#d4a017' : 'rgba(45,158,122,0.5)'}`,
                  borderRadius: 18,
                  padding: '20px 28px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 18,
                  backdropFilter: 'blur(12px)',
                  boxShadow: i === 1 ? '0 0 40px rgba(212,160,23,0.25), 0 4px 20px rgba(0,0,0,0.4)' : '0 4px 20px rgba(0,0,0,0.4)',
                }}
              >
                <span style={{ fontSize: 40, lineHeight: 1 }}>{s.icon}</span>
                <div>
                  <div style={{ color: 'rgba(245,240,232,0.55)', fontSize: 14, fontWeight: 600, marginBottom: 4 }}>
                    {s.label}
                  </div>
                  <div
                    style={{
                      color: i === 1 ? '#d4a017' : '#2d9e7a',
                      fontWeight: 800,
                      fontSize: 26,
                      fontFamily: "'Inter', sans-serif",
                    }}
                  >
                    {s.value}
                  </div>
                </div>
              </div>
            ))}

            {/* Call-to-action badge */}
            <div
              style={{
                backgroundColor: '#d4a017',
                borderRadius: 18,
                padding: '18px 28px',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                boxShadow: '0 8px 40px rgba(212,160,23,0.50)',
                marginTop: 4,
              }}
            >
              <span style={{ color: '#0a160c', fontWeight: 900, fontSize: 32, lineHeight: 1 }}>FREE TUTORIAL</span>
              <span style={{ color: 'rgba(10,22,12,0.7)', fontWeight: 700, fontSize: 15, marginTop: 3 }}>
                Watch the full guide now →
              </span>
            </div>
          </div>
        </div>

        {/* TUTORIAL label top-right */}
        <div
          style={{
            position: 'absolute',
            top: 0,
            right: 0,
            zIndex: 20,
            backgroundColor: '#ef4444',
            color: 'white',
            fontWeight: 800,
            fontSize: 20,
            padding: '10px 28px',
            borderBottomLeftRadius: 16,
            letterSpacing: 2,
            boxShadow: '0 4px 20px rgba(239,68,68,0.5)',
          }}
        >
          TUTORIAL
        </div>
      </div>

      {/* ── Download toolbar (outside the captured area) ── */}
      <div className="flex items-center gap-4">
        <button
          onClick={downloadPNG}
          disabled={downloading}
          className="flex items-center gap-2 bg-[#d4a017] hover:bg-[#e8b520] disabled:opacity-60 text-[#0a160c] font-bold text-lg px-8 py-3.5 rounded-full shadow-xl transition-all hover:scale-105 active:scale-95"
        >
          {downloading ? (
            <><span className="animate-spin">⟳</span> Generating…</>
          ) : (
            <><span>⬇</span> Download PNG (1280×720)</>
          )}
        </button>
        <a
          href={`${base}images/flock-hero.png`}
          download
          className="text-white/40 hover:text-white/70 text-sm transition-colors"
        >
          or right-click the thumbnail above → Save image
        </a>
      </div>
      <p className="text-white/30 text-sm">YouTube recommended size: 1280×720px · Under 2MB · JPG, PNG or GIF</p>
    </div>
  );
}
