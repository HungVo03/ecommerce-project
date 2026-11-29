'use client';

import dynamic from 'next/dynamic';

const CustomizerModal = dynamic(() => import('./CustomizerModal'), { ssr: false });
const CartDrawer = dynamic(() => import('./CartDrawer'), { ssr: false });
const Toast = dynamic(() => import('./Toast'), { ssr: false });

export default function Overlays() {
  return (
    <>
      <CustomizerModal />
      <CartDrawer />
      <Toast />
    </>
  );
}
