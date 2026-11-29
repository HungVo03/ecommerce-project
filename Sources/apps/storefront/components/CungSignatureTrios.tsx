'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Coffee } from 'lucide-react';
import type { CmsSectionData } from '../lib/public-cms-home';

const DEFAULT_TRIOS = [
  {
    id: 'milktea',
    title: 'Trà Sữa Mộc Đậm Vị',
    tag: 'Cốt Trà Chuẩn Vị',
    desc: 'Lá trà xanh, ô long và hồng trà sao thủ công, kết hợp sữa tươi thanh trùng béo mộc và trân châu mật mía dẻo dai.',
    imageUrl: 'https://images.unsplash.com/photo-1572490122747-3968b75cc699?auto=format&fit=crop&w=600&q=80',
    badge: 'Bestseller',
    sampleName: 'Trà Sữa Ô Long Kem Cheese',
    samplePrice: '42.000 ₫',
    href: '/menu?category=milktea',
  },
  {
    id: 'fruittea',
    title: 'Trà Trái Cây Mát Lạnh',
    tag: '100% Quả Tươi Mọng',
    desc: 'Hoa quả nhiệt đới tươi mới trong ngày: đào giòn, dâu tây, ổi hồng và mãng cầu mọng nước giải nhiệt sảng khoái.',
    imageUrl: 'https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?auto=format&fit=crop&w=600&q=80',
    badge: 'Thanh Mát',
    sampleName: 'Trà Đào Cam Sả Tươi',
    samplePrice: '39.000 ₫',
    href: '/menu?category=fruittea',
  },
  {
    id: 'coffee',
    title: 'Cà Phê Muối & Pha Phin',
    tag: 'Hương Vị Sài Gòn',
    desc: 'Hạt cà phê Robusta & Arabica Tây Nguyên nguyên chất, lớp bọt kem muối béo mặn sánh mịn và bạc xỉu 3 tầng bùi thơm.',
    imageUrl: 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?auto=format&fit=crop&w=600&q=80',
    badge: 'Đậm Đà',
    sampleName: 'Cà Phê Muối Béo Cưng',
    samplePrice: '29.000 ₫',
    href: '/menu?category=coffee',
  },
];

export default function CungSignatureTrios({ config }: { config?: CmsSectionData['featuredTrios'] }) {
  const trios = config && config.length > 0 ? config : DEFAULT_TRIOS;
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  return (
    <section className="py-16 md:py-20 px-4 sm:px-6 lg:px-8 max-w-6xl mx-auto w-full border-t border-[#E8E2D8] dark:border-[rgba(239,233,222,0.08)]">
      <div className="flex flex-col md:flex-row md:items-end justify-between mb-10 gap-6">
        <div className="space-y-2 max-w-xl">
          <div className="inline-flex items-center gap-2 text-xs text-[#7A7067] dark:text-[#D99B52] font-medium">
            <span className="w-1.5 h-1.5 rounded-full bg-[#D99B52]" />
            <span>Ba dòng sản phẩm cốt lõi</span>
          </div>
          <h2 className="font-brand text-3xl sm:text-4xl font-normal text-[#2B231D] dark:text-[#EFE9DE] leading-tight tracking-[-0.015em]">
            Bộ sưu tập hương vị <span className="text-[#8C7A6B] dark:text-[#D99B52]">Trà Sữa Cưng</span>
          </h2>
          <p className="text-sm text-[#5C534B] dark:text-[#AAA398] font-normal">
            Dù bạn thèm vị béo ngọt êm dịu, vị chua thanh sảng khoái hay một giọt cà phê đậm vị cho ngày mới, Cưng Tea đều có sẵn ly dành riêng cho bạn.
          </p>
        </div>

        <Link
          href="/menu"
          className="inline-flex items-center gap-1.5 px-4 h-10 rounded-[10px] bg-white dark:bg-[#262421] border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.12)] hover:border-[#2B231D] dark:hover:border-[rgba(239,233,222,0.24)] text-xs font-medium text-[#2B231D] dark:text-[#EFE9DE] transition-colors self-start md:self-end"
        >
          <span>Xem toàn bộ thực đơn</span>
          <ArrowUpRight className="w-4 h-4 stroke-[1.5]" />
        </Link>
      </div>

      {/* 3 Column Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {trios.map(item => (
          <div
            key={item.id}
            className="group bg-white dark:bg-[#1C1A18] rounded-[16px] p-5 border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.08)] hover:border-[#C58F49]/70 dark:hover:border-[rgba(239,233,222,0.18)] transition-colors duration-200 flex flex-col justify-between"
          >
            <div className="space-y-4">
              {/* Image Box (inner radius = 16 - 8 = 8px) */}
              <div className="relative rounded-[10px] overflow-hidden aspect-[4/3] bg-[#262421]">
                {!failedImages[item.id] ? (
                  <img
                    src={item.imageUrl}
                    alt={item.title}
                    loading="lazy"
                    decoding="async"
                    onError={() => setFailedImages(prev => ({ ...prev, [item.id]: true }))}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-[#8A847A]">
                    <Coffee className="w-10 h-10 stroke-[1.5]" />
                  </div>
                )}
                <span className="absolute top-3 left-3 bg-[#12110F]/80 backdrop-blur-sm text-[#EFE9DE] text-xs font-medium px-2.5 py-1 rounded-[6px] border border-[rgba(239,233,222,0.10)]">
                  {item.badge}
                </span>
              </div>

              {/* Text info */}
              <div className="space-y-1.5">
                <span className="text-xs text-[#7A7067] dark:text-[#D99B52] font-medium block">
                  {item.tag}
                </span>
                <h3 className="font-brand text-2xl font-normal text-[#2B231D] dark:text-[#EFE9DE] group-hover:text-[#6E5E50] dark:group-hover:text-[#D99B52] transition-colors">
                  {item.title}
                </h3>
                <p className="text-xs text-[#5C534B] dark:text-[#AAA398] font-normal leading-relaxed">
                  {item.desc}
                </p>
              </div>
            </div>

            {/* Bottom sample action */}
            <div className="pt-4 mt-5 border-t border-[#F0EBE1] dark:border-[rgba(239,233,222,0.08)] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <span className="text-xs text-[#7A7067] dark:text-[#8A847A] block">Gợi ý món</span>
                <span className="text-xs font-medium text-[#2B231D] dark:text-[#EFE9DE] truncate block">{item.sampleName}</span>
              </div>
              <Link
                href={item.href}
                className="shrink-0 px-3.5 h-9 rounded-[8px] bg-[#FAF8F5] dark:bg-[#262421] group-hover:bg-[#2B231D] dark:group-hover:bg-[#EFE9DE] text-[#2B231D] dark:text-[#EFE9DE] group-hover:text-[#FAF8F5] dark:group-hover:text-[#161513] text-xs font-medium transition-colors inline-flex items-center gap-1 border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.12)]"
              >
                <span>Khám phá</span>
                <ArrowUpRight className="w-3.5 h-3.5 stroke-[1.5]" />
              </Link>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
