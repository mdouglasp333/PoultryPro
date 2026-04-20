export default function Banner() {
  const base = import.meta.env.BASE_URL;

  return (
    <div
      style={{
        width: 2560,
        height: 1440,
        position: 'relative',
        overflow: 'hidden',
        fontFamily: "'Inter', sans-serif",
        backgroundColor: '#0a160c',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {/* ── Layer 1: Full-bleed farm panorama ── */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          backgroundImage: `url(${base}images/banner-bg.png)`,
          backgroundSize: 'cover',
          backgroundPosition: 'center 40%',
        }}
      />

      {/* ── Layer 2: Rich dark vignette — stronger on edges ── */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'radial-gradient(ellipse 75% 70% at 50% 50%, rgba(10,22,12,0.25) 0%, rgba(10,22,12,0.70) 60%, rgba(10,22,12,0.95) 100%)',
        }}
      />

      {/* ── Layer 3: Left + right deep fades ── */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'linear-gradient(to right, rgba(10,22,12,0.95) 0%, transparent 22%, transparent 78%, rgba(10,22,12,0.95) 100%)',
        }}
      />

      {/* ── Layer 4: Top + bottom fades ── */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'linear-gradient(to bottom, rgba(10,22,12,0.85) 0%, transparent 25%, transparent 75%, rgba(10,22,12,0.85) 100%)',
        }}
      />

      {/* ── Layer 5: Subtle gold top line ── */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: '15%',
          right: '15%',
          height: 4,
          background: 'linear-gradient(to right, transparent, #d4a017 30%, #d4a017 70%, transparent)',
          opacity: 0.8,
        }}
      />
      <div
        style={{
          position: 'absolute',
          bottom: 0,
          left: '15%',
          right: '15%',
          height: 4,
          background: 'linear-gradient(to right, transparent, #d4a017 30%, #d4a017 70%, transparent)',
          opacity: 0.8,
        }}
      />

      {/* ── SAFE ZONE CONTENT (1546×423, centred) ── */}
      {/* Everything important lives inside the safe zone */}
      <div
        style={{
          position: 'relative',
          zIndex: 10,
          width: 1546,
          height: 423,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 0,
        }}
      >
        {/* LEFT: Brand + tagline */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'flex-start',
            gap: 0,
          }}
        >
          {/* Logo / wordmark */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 18, marginBottom: 20 }}>
            <div
              style={{
                width: 80,
                height: 80,
                borderRadius: 20,
                backgroundColor: '#1a5c38',
                border: '2px solid #2d9e7a',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 42,
              }}
            >
              🐔
            </div>
            <div
              style={{
                fontFamily: "'Playfair Display', serif",
                fontSize: 82,
                fontWeight: 900,
                color: '#f5f0e8',
                lineHeight: 1,
                letterSpacing: -1,
                textShadow: '0 4px 30px rgba(0,0,0,0.6)',
              }}
            >
              PoultryPro
            </div>
          </div>

          {/* Gold divider */}
          <div
            style={{
              width: 260,
              height: 3,
              background: 'linear-gradient(to right, #d4a017, transparent)',
              marginBottom: 20,
              borderRadius: 2,
            }}
          />

          {/* Tagline */}
          <div
            style={{
              fontSize: 32,
              color: 'rgba(245,240,232,0.80)',
              fontWeight: 500,
              lineHeight: 1.4,
              maxWidth: 560,
            }}
          >
            Smart Farm Management — Birds, Eggs & Profits,{' '}
            <span style={{ color: '#d4a017', fontWeight: 700 }}>all in one place.</span>
          </div>
        </div>

        {/* DIVIDER line */}
        <div
          style={{
            width: 2,
            height: 300,
            background: 'linear-gradient(to bottom, transparent, #2d9e7a 30%, #2d9e7a 70%, transparent)',
            flexShrink: 0,
            margin: '0 60px',
          }}
        />

        {/* RIGHT: Stat pills + subscribe CTA */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 18,
            alignItems: 'flex-start',
          }}
        >
          {[
            { icon: '🥚', label: 'Track every egg daily' },
            { icon: '🐔', label: 'Manage your full flock' },
            { icon: '💰', label: 'Know your profit daily' },
            { icon: '📱', label: 'Works on any device' },
          ].map(item => (
            <div
              key={item.label}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 16,
                backgroundColor: 'rgba(26,92,56,0.45)',
                border: '1px solid rgba(45,158,122,0.4)',
                borderRadius: 50,
                padding: '12px 28px',
              }}
            >
              <span style={{ fontSize: 28 }}>{item.icon}</span>
              <span style={{ color: '#f5f0e8', fontWeight: 600, fontSize: 26 }}>{item.label}</span>
            </div>
          ))}
        </div>
      </div>

      {/* ── OUTSIDE SAFE ZONE: decorative left & right panels (TV only) ── */}
      {/* Left decorative */}
      <div
        style={{
          position: 'absolute',
          left: 60,
          top: '50%',
          transform: 'translateY(-50%)',
          zIndex: 8,
          opacity: 0.4,
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
        }}
      >
        {['🐓', '🌾', '🥚'].map((e, i) => (
          <div key={i} style={{ fontSize: 64, opacity: 0.6 - i * 0.1 }}>{e}</div>
        ))}
      </div>
      {/* Right decorative */}
      <div
        style={{
          position: 'absolute',
          right: 60,
          top: '50%',
          transform: 'translateY(-50%)',
          zIndex: 8,
          opacity: 0.4,
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
        }}
      >
        {['💰', '📊', '📱'].map((e, i) => (
          <div key={i} style={{ fontSize: 64, opacity: 0.6 - i * 0.1 }}>{e}</div>
        ))}
      </div>
    </div>
  );
}
