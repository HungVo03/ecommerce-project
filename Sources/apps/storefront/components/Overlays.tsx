'use client';

import dynamic from 'next/dynamic';

const CustomizerModal = dynamic(() => import('./CustomizerModal'), { ssr: false });
const CartDrawer = dynamic(() => import('./CartDrawer'), { ssr: false });
const Toast = dynamic(() => import('./Toast'), { ssr: false });
const MobileBottomNav = dynamic(() => import('./MobileBottomNav'), { ssr: false });
const InstallPromptBanner = dynamic(() => import('./InstallPromptBanner'), { ssr: false });

export default function Overlays() {
  return (
    <>
      <MobileBottomNav />
      <InstallPromptBanner />
      <CustomizerModal />
      <CartDrawer />
      <Toast />
    </>
  );
}
