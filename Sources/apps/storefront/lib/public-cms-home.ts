'use client';

import { useEffect, useState } from 'react';

export interface CmsSectionData {
  hero?: {
    badge?: string;
    headline?: string;
    headlineItalic?: string;
    description?: string;
    primaryCtaText?: string;
    primaryCtaLink?: string;
    secondaryCtaText?: string;
    secondaryCtaLink?: string;
    imageUrl?: string;
    drinkTitle?: string;
    drinkSubtitle?: string;
    drinkPrice?: number;
  };
  featuredTrios?: Array<{
    id: string;
    title: string;
    tag: string;
    desc: string;
    imageUrl: string;
    badge: string;
    sampleName: string;
    samplePrice: string;
    href: string;
  }>;
  spaceTeaser?: {
    tagline?: string;
    heading?: string;
    description?: string;
    imageUrl?: string;
    quote?: string;
  };
}

export function usePublicCmsHome(): CmsSectionData | null {
  const [cmsData, setCmsData] = useState<CmsSectionData | null>(null);

  useEffect(() => {
    let active = true;
    const fetchCms = async () => {
      try {
        const response = await fetch('/api/v1/home', { cache: 'no-store' });
        if (!response.ok) return;
        const result = await response.json();
        if (active && result.data?.sections) {
          const sections = result.data.sections as Array<Record<string, any>>;
          const rawHero = sections.find((s) => (s.type === 'HERO' || s.kind === 'HERO') && s.enabled !== false);
          const rawTrios = sections.find((s) => (s.type === 'FEATURED_TRIOS' || s.type === 'PROMO_COLLECTION' || s.kind === 'FEATURED_TRIOS') && s.enabled !== false);
          const rawSpace = sections.find((s) => (s.type === 'SPACE_TEASER' || s.type === 'BRAND_STORY' || s.kind === 'SPACE_TEASER') && s.enabled !== false);

          const heroSrc = rawHero?.content || rawHero;
          const heroData = heroSrc ? {
            badge: heroSrc.badge,
            headline: heroSrc.title || heroSrc.headline,
            headlineItalic: heroSrc.headlineItalic,
            description: heroSrc.subline || heroSrc.description,
            primaryCtaText: heroSrc.cta?.label || heroSrc.primaryCtaText,
            primaryCtaLink: heroSrc.cta?.href || heroSrc.primaryCtaLink,
            secondaryCtaText: heroSrc.secondaryCtaLabel || heroSrc.secondaryCtaText,
            secondaryCtaLink: heroSrc.secondaryCtaLink,
            imageUrl: heroSrc.backgroundUrl || heroSrc.imageUrl,
            drinkTitle: heroSrc.drinkTitle,
            drinkSubtitle: heroSrc.drinkSubtitle,
            drinkPrice: heroSrc.drinkPrice,
          } : undefined;

          const triosSrc = rawTrios?.content || rawTrios;
          const spaceSrc = rawSpace?.content || rawSpace;
          const spaceData = spaceSrc ? {
            tagline: spaceSrc.tag || spaceSrc.tagline,
            heading: spaceSrc.title || spaceSrc.heading,
            description: spaceSrc.body || spaceSrc.description,
            imageUrl: spaceSrc.backgroundImageUrl || spaceSrc.imageUrl,
            quote: spaceSrc.quote,
          } : undefined;

          setCmsData({
            hero: heroData,
            featuredTrios: Array.isArray(triosSrc) ? triosSrc : triosSrc?.items,
            spaceTeaser: spaceData,
          });
        }
      } catch {
        // Fallback silently
      }
    };

    void fetchCms();
    window.addEventListener('focus', fetchCms);
    return () => {
      active = false;
      window.removeEventListener('focus', fetchCms);
    };
  }, []);

  return cmsData;
}
