'use client';

import dynamic from 'next/dynamic';
import CungHero from '../components/CungHero';
import CungSignatureTrios from '../components/CungSignatureTrios';
import CungSpaceTeaser from '../components/CungSpaceTeaser';
import { usePublicCmsHome } from '../lib/public-cms-home';

const AiSommelierModal = dynamic(() => import('../components/AiSommelierModal'));

export default function HomePage() {
  const cms = usePublicCmsHome();

  return (
    <>
      {/* 1. Hero Showcase with Korean Aesthetic Style B (Dynamic CMS or fallback) */}
      <CungHero config={cms?.hero} />

      {/* 2. Signature Trios: Trà Sữa Mộc, Trà Trái Cây, Cà Phê */}
      <CungSignatureTrios config={cms?.featuredTrios} />

      {/* 3. Space & Atelier Teaser */}
      <CungSpaceTeaser config={cms?.spaceTeaser} />

      {/* 4. AI Sommelier Assistant (Code Split) */}
      <AiSommelierModal />
    </>
  );
}
