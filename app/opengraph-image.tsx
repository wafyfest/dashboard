import { ImageResponse } from 'next/og';

export const alt = '14th Wafy State Arts Fest | WSF Cultural Conclave';
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = 'image/png';

export default async function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          background: 'linear-gradient(145deg, #2D1B06 0%, #4A2C0A 52%, #1E1103 100%)',
          padding: '56px 70px',
          fontFamily: 'sans-serif',
          color: '#FFFDF5',
          position: 'relative',
        }}
      >
        {/* Warm sunlit ambient glow */}
        <div
          style={{
            position: 'absolute',
            top: '-120px',
            right: '-80px',
            width: '480px',
            height: '480px',
            borderRadius: '50%',
            background: 'radial-gradient(circle, rgba(255, 184, 0, 0.28) 0%, transparent 70%)',
          }}
        />
        <div
          style={{
            position: 'absolute',
            bottom: '-140px',
            left: '-100px',
            width: '420px',
            height: '420px',
            borderRadius: '50%',
            background: 'radial-gradient(circle, rgba(255, 210, 63, 0.14) 0%, transparent 70%)',
          }}
        />

        {/* Top Bar: Brand & Live Badge */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <div
              style={{
                width: '50px',
                height: '50px',
                borderRadius: '14px',
                background: 'linear-gradient(135deg, #FFD23F 0%, #FFB800 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '22px',
                fontWeight: 900,
                color: '#2D1B06',
                boxShadow: '0 8px 24px rgba(255, 184, 0, 0.35)',
              }}
            >
              14
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
              <span style={{ fontSize: '20px', fontWeight: 800, letterSpacing: '1px', color: '#FFFDF5' }}>
                WAFY ARTS FEST
              </span>
              <span style={{ fontSize: '13px', color: '#FDE68A', fontWeight: 500 }}>
                Coordination of Islamic Colleges (CIC)
              </span>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '8px 18px',
              borderRadius: '999px',
              background: 'rgba(255, 184, 0, 0.16)',
              border: '1.5px solid rgba(255, 210, 63, 0.45)',
              color: '#FFD23F',
              fontSize: '14px',
              fontWeight: 700,
            }}
          >
            <span style={{ color: '#E62E2D', fontSize: '14px' }}>●</span>
            <span>LIVE FEST PORTAL</span>
          </div>
        </div>

        {/* Center: Main Headline */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', maxWidth: '940px' }}>
          <div
            style={{
              fontSize: '15px',
              fontWeight: 800,
              letterSpacing: '3px',
              textTransform: 'uppercase',
              color: '#FFD23F',
            }}
          >
            14TH EDITION • WSF STATE ARTS FEST
          </div>
          <div
            style={{
              fontSize: '62px',
              fontWeight: 900,
              letterSpacing: '-1.5px',
              lineHeight: 1.08,
              color: '#FFFDF5',
            }}
          >
            14th Wafy State Arts Fest
          </div>
          <div
            style={{
              fontSize: '22px',
              lineHeight: 1.4,
              color: '#FAF0E6',
              fontWeight: 500,
            }}
          >
            Live Scoreboard • Stage Schedules • Results &amp; Student Portal
          </div>
        </div>

        {/* Bottom Bar: Key Fest Metrics */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '24px',
            borderTop: '1px solid rgba(255, 210, 63, 0.22)',
            paddingTop: '24px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '22px', fontWeight: 900, color: '#FFD23F' }}>25+</span>
            <span style={{ fontSize: '15px', color: '#FAF0E6' }}>Colleges</span>
          </div>
          <span style={{ color: 'rgba(255, 210, 63, 0.4)' }}>•</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '22px', fontWeight: 900, color: '#FFD23F' }}>1,700+</span>
            <span style={{ fontSize: '15px', color: '#FAF0E6' }}>Participants</span>
          </div>
          <span style={{ color: 'rgba(255, 210, 63, 0.4)' }}>•</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '22px', fontWeight: 900, color: '#FFD23F' }}>84+</span>
            <span style={{ fontSize: '15px', color: '#FAF0E6' }}>Events</span>
          </div>
          <span style={{ color: 'rgba(255, 210, 63, 0.4)' }}>•</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '15px', color: '#FDE68A', fontWeight: 700 }}>
              fest.wafycic.com
            </span>
          </div>
        </div>
      </div>
    ),
    {
      ...size,
    }
  );
}
