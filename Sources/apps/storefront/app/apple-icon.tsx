import { ImageResponse } from 'next/og';

export const size = {
  width: 180,
  height: 180,
};

export const contentType = 'image/png';

export default function AppleIcon() {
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
          position: 'relative',
        }}
      >
        <div
          style={{
            fontSize: 96,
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
            marginTop: '6px',
            fontSize: 13,
            letterSpacing: '0.22em',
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
