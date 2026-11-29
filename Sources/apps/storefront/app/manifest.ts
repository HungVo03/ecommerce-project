import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Trà Sữa Cưng · Cưng Tea Atelier',
    short_name: 'Cưng Tea',
    description:
      'Đặt trà sữa nướng, trà trái cây tươi và tùy biến ly theo khẩu vị tại Trà Sữa Cưng.',
    start_url: '/?source=pwa',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#12110F',
    theme_color: '#12110F',
    lang: 'vi',
    categories: ['food', 'lifestyle', 'shopping'],
    icons: [
      {
        src: '/icon?size=192',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icon?size=512',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: '/apple-icon',
        sizes: '180x180',
        type: 'image/png',
      },
    ],
    shortcuts: [
      {
        name: 'Thực đơn & Pha chế',
        short_name: 'Thực đơn',
        url: '/menu',
      },
      {
        name: 'Tra cứu đơn hàng',
        short_name: 'Đơn hàng',
        url: '/tracking',
      },
      {
        name: 'Hội viên Cưng Tea',
        short_name: 'Hội viên',
        url: '/hoi-vien',
      },
    ],
  };
}
