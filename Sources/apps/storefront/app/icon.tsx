import { ImageResponse } from 'next/og';

export const size = {
  width: 512,
  height: 512,
};

export const contentType = 'image/png';

export default function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'linear-gradient(145deg, #2B231D 0%, #12110F 100%)',
          borderRadius: '112px',
          position: 'relative',
        }}
      >
        <div
          style={{
            position: 'absolute',
            inset: '24px',
            borderRadius: '88px',
            border: '2px solid rgba(217, 155, 82, 0.35)',
            display: 'flex',
          }}
        />
        <div
          style={{
            fontSize: 250,
            fontWeight: 600,
            color: '#EFE9DE',
            fontFamily: 'Georgia, serif',
            lineHeight: 1,
            display: 'flex',
          }}
        >
          C
        </div>
        <div
          style={{
            marginTop: '12px',
            fontSize: 34,
            letterSpacing: '0.24em',
            textTransform: 'uppercase',
            color: '#D99B52',
            fontFamily: 'sans-serif',
            fontWeight: 700,
            display: 'flex',
          }}
        >
          CƯNG TEA
        </div>
      </div>
    ),
    {
      ...size,
    }
  );
}
