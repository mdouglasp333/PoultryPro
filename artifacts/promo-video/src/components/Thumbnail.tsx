export default function Thumbnail() {
  const base = import.meta.env.BASE_URL;
  const farmerImg = `${base}images/thumbnail-farmer.png`;

  return (
    <div
      style={{
        width: 1280,
        height: 720,
        position: 'relative',
        overflow: 'hidden',
        fontFamily: "'Inter', sans-serif",
        backgroundColor: '#0d1a10',
        display: 'flex',
      }}
    >
      {/* ── Right: farmer photo ── */}
      <div
        style={{
          position: 'absolute',
          right: 0,
          top: 0,
          width: '58%',
          height: '100%',
          backgroundImage: `url(${farmerImg})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center top',
        }}
      />

      {/* Gradient mask over photo — blends into left */}
      <div
        style={{
          position: 'absolute',
          right: 0,
          top: 0,
          width: '70%',
          height: '100%',
          background: 'linear-gradient(to right, #0d1a10 0%, #0d1a10 28%, rgba(13,26,16,0.7) 55%, transparent 100%)',
        }}
      />

      {/* Bottom vignette */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: 'linear-gradient(to top, rgba(13,26,16,0.9) 0%, transparent 45%)',
        }}
      />

      {/* ── Left: text content ── */}
      <div
        style={{
          position: 'relative',
          zIndex: 10,
          width: '54%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          paddingLeft: 72,
          paddingRight: 40,
          gap: 0,
        }}
      >
        {/* Brand pill */}
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            backgroundColor: '#1a5c38',
            border: '1.5px solid #2d9e7a',
            borderRadius: 40,
            padding: '7px 20px',
            marginBottom: 28,
            width: 'fit-content',
          }}
        >
          <span style={{ fontSize: 18 }}>🐔</span>
          <span style={{ color: '#f5f0e8', fontWeight: 700, fontSize: 17, letterSpacing: 1 }}>
            PoultryPro
          </span>
        </div>

        {/* Main headline */}
        <div
          style={{
            fontFamily: "'Playfair Display', serif",
            fontSize: 76,
            fontWeight: 900,
            lineHeight: 1.05,
            color: '#f5f0e8',
            marginBottom: 20,
            textShadow: '0 4px 24px rgba(0,0,0,0.5)',
          }}
        >
          Run Your{' '}
          <span style={{ color: '#d4a017' }}>Poultry Farm</span>
          {' '}Like a Pro
        </div>

        {/* Sub-headline */}
        <div
          style={{
            fontSize: 26,
            color: 'rgba(245,240,232,0.75)',
            fontWeight: 500,
            lineHeight: 1.4,
            marginBottom: 36,
            maxWidth: 520,
          }}
        >
          Track eggs, sales, feed & profit — all from your phone
        </div>

        {/* Feature pills row */}
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          {['📊 Daily Records', '🥚 Egg Sales', '💰 Profit Reports', '📱 Mobile'].map(tag => (
            <div
              key={tag}
              style={{
                backgroundColor: 'rgba(255,255,255,0.08)',
                border: '1px solid rgba(255,255,255,0.18)',
                borderRadius: 30,
                padding: '8px 18px',
                color: '#f5f0e8',
                fontSize: 17,
                fontWeight: 600,
                backdropFilter: 'blur(4px)',
              }}
            >
              {tag}
            </div>
          ))}
        </div>
      </div>

      {/* ── Bottom-right: stat badge ── */}
      <div
        style={{
          position: 'absolute',
          bottom: 42,
          right: 52,
          zIndex: 20,
          backgroundColor: '#d4a017',
          borderRadius: 16,
          padding: '14px 26px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          boxShadow: '0 8px 32px rgba(212,160,23,0.4)',
        }}
      >
        <span style={{ color: '#0d1a10', fontWeight: 900, fontSize: 32, lineHeight: 1 }}>FREE</span>
        <span style={{ color: '#0d1a10', fontWeight: 600, fontSize: 13, marginTop: 2 }}>Watch Tutorial</span>
      </div>

      {/* ── Top-right: "NEW" label ── */}
      <div
        style={{
          position: 'absolute',
          top: 36,
          right: 48,
          zIndex: 20,
          backgroundColor: '#ef4444',
          color: 'white',
          fontWeight: 800,
          fontSize: 18,
          padding: '6px 20px',
          borderRadius: 8,
          letterSpacing: 2,
          boxShadow: '0 4px 14px rgba(239,68,68,0.5)',
        }}
      >
        TUTORIAL
      </div>
    </div>
  );
}
