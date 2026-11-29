'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, MapPin, Clock, Wifi, Coffee } from 'lucide-react';
import { usePublicStoreSettings, formatStoreHours } from '../lib/public-store-settings';
import type { CmsSectionData } from '../lib/public-cms-home';

export default function CungSpaceTeaser({ config }: { config?: CmsSectionData['spaceTeaser'] }) {
  const settings = usePublicStoreSettings();
  const [failedMain, setFailedMain] = useState(false);
  const [failedSub, setFailedSub] = useState(false);

  const tagline = config?.tagline || 'Ghé Thăm Cưng Tea';
  const heading = config?.heading || 'Chốn dừng chân êm đềm giữa lòng thành phố.';
  const description =
    config?.description ||
    'Không chỉ là đồ uống ngon, Trà Sữa Cưng muốn mang lại một không gian thư thái phong cách cafe Hàn Quốc. Dù bạn ghé học tập, làm việc, hẹn hò cùng bạn bè hay mua mang đi, chúng tôi luôn chuẩn bị chu đáo nhất.';
  const primaryImage =
    config?.imageUrl ||
    'https://images.unsplash.com/photo-1554118811-1e0d58224f24?auto=format&fit=crop&w=800&q=80';

  return (
    <section className="py-16 md:py-20 px-4 sm:px-6 lg:px-8 max-w-6xl mx-auto w-full border-t border-[#E8E2D8] dark:border-[rgba(239,233,222,0.08)]">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
        {/* Left Visual Images */}
        <div className="lg:col-span-7 grid grid-cols-2 gap-4">
          <div className="rounded-[16px] overflow-hidden aspect-[3/4] bg-[#262421] border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.08)]">
            {!failedMain ? (
              <img
                src={primaryImage}
                alt="Góc cafe Hàn Quốc Trà Sữa Cưng"
                loading="lazy"
                decoding="async"
                onError={() => setFailedMain(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-[#8A847A]">
                <Coffee className="w-12 h-12 stroke-[1.5]" />
              </div>
            )}
          </div>
          <div className="space-y-4 pt-6">
            <div className="rounded-[16px] overflow-hidden aspect-square bg-[#262421] border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.08)]">
              {!failedSub ? (
                <img
                  src="https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?auto=format&fit=crop&w=600&q=80"
                  alt="Quầy Bar Cưng Tea"
                  loading="lazy"
                  decoding="async"
                  onError={() => setFailedSub(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-[#8A847A]">
                  <Coffee className="w-10 h-10 stroke-[1.5]" />
                </div>
              )}
            </div>
            <div className="p-5 rounded-[16px] bg-white dark:bg-[#1C1A18] border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.08)] space-y-1.5">
              <span className="text-xs text-[#7A7067] dark:text-[#D99B52] font-medium block">
                Không gian quán
              </span>
              <p className="text-xs text-[#2B231D] dark:text-[#EFE9DE] font-normal leading-relaxed">
                Bàn gỗ mộc, điều hòa mát dịu và ánh sáng ấm cho bạn thảnh thơi.
              </p>
            </div>
          </div>
        </div>

        {/* Right Editorial Content */}
        <div className="lg:col-span-5 space-y-5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-[8px] bg-[#F0EBE1] dark:bg-[#262421] border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.08)] text-[#5C534B] dark:text-[#AAA398] text-xs font-normal">
            <span className="w-1.5 h-1.5 rounded-full bg-[#D99B52]" />
            <span>{tagline}</span>
          </div>

          <h2 className="font-brand text-3xl sm:text-4xl font-normal text-[#2B231D] dark:text-[#EFE9DE] tracking-[-0.015em] leading-snug">
            {heading.replace(/\.$/, '')}
          </h2>

          <p className="text-sm text-[#5C534B] dark:text-[#AAA398] font-normal leading-relaxed">
            {description}
          </p>

          <div className="space-y-3 pt-1">
            {settings?.address && (
              <div className="flex items-center gap-3 text-xs text-[#2B231D] dark:text-[#EFE9DE]">
                <div className="w-9 h-9 rounded-[10px] bg-[#F0EBE1] dark:bg-[#262421] border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.08)] flex items-center justify-center shrink-0 text-[#7A7067] dark:text-[#AAA398]">
                  <MapPin className="w-4 h-4 stroke-[1.5]" />
                </div>
                <span><strong className="font-medium">Địa chỉ:</strong> {settings.address}</span>
              </div>
            )}

            {!!settings?.hours.length && (
              <div className="flex items-center gap-3 text-xs text-[#2B231D] dark:text-[#EFE9DE]">
                <div className="w-9 h-9 rounded-[10px] bg-[#F0EBE1] dark:bg-[#262421] border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.08)] flex items-center justify-center shrink-0 text-[#7A7067] dark:text-[#AAA398]">
                  <Clock className="w-4 h-4 stroke-[1.5]" />
                </div>
                <span><strong className="font-medium">Mở cửa:</strong> {formatStoreHours(settings.hours)}</span>
              </div>
            )}

            <div className="flex items-center gap-3 text-xs text-[#2B231D] dark:text-[#EFE9DE]">
              <div className="w-9 h-9 rounded-[10px] bg-[#F0EBE1] dark:bg-[#262421] border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.08)] flex items-center justify-center shrink-0 text-[#7A7067] dark:text-[#AAA398]">
                <Wifi className="w-4 h-4 stroke-[1.5]" />
              </div>
              <span><strong className="font-medium">Tiện ích:</strong> Wifi tốc độ cao, máy lạnh, chỗ để xe máy miễn phí</span>
            </div>
          </div>

          <div className="pt-3">
            <Link
              href="/ve-quan"
              className="inline-flex items-center gap-2 px-5 h-11 rounded-[10px] bg-[#2B231D] dark:bg-[#EFE9DE] hover:bg-[#1A1410] dark:hover:bg-[#F7F3EC] text-[#FAF8F5] dark:text-[#161513] text-sm font-medium transition-colors group"
            >
              <span>Xem thêm về quán &amp; không gian</span>
              <ArrowUpRight className="w-4 h-4 stroke-[1.5] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
