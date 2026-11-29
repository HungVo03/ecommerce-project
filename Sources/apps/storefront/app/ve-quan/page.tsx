'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  MapPin,
  Clock,
  Phone,
  Wifi,
  ArrowUpRight,
  Coffee,
  Leaf,
  Sun,
  PackageSearch,
} from 'lucide-react';
import { usePublicStoreSettings, formatStoreHours } from '../../lib/public-store-settings';

export default function SpaceAndAboutPage() {
  const settings = usePublicStoreSettings();
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const commitments = [
    {
      icon: Leaf,
      title: 'Lá trà mộc Tây Bắc',
      desc: 'Lá trà được tuyển lựa từ Mộc Châu và Tây Côn Lĩnh, sao than củi thủ công giữ trọn vị mộc tự nhiên.',
    },
    {
      icon: Sun,
      title: 'Trái cây tươi trong ngày',
      desc: 'Cam sả, đào giòn, dâu tây Đà Lạt, ổi hồng tươi mới nhập mỗi sớm. Không dùng chất tạo ngọt hóa học.',
    },
    {
      icon: Coffee,
      title: 'Cà phê sạch nguyên chất',
      desc: 'Hạt cà phê Robusta Đắk Lắk và Arabica Cầu Đất rang mộc đậm đà, phối cùng lớp kem muối béo mặn sánh mịn.',
    },
  ];

  const gallery = [
    {
      id: 'g1',
      url: 'https://images.unsplash.com/photo-1554118811-1e0d58224f24?auto=format&fit=crop&w=800&q=80',
      title: 'Bàn gỗ mộc tự nhiên & ánh sáng ấm',
    },
    {
      id: 'g2',
      url: 'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?auto=format&fit=crop&w=800&q=80',
      title: 'Quầy bar pha chế thủ công',
    },
    {
      id: 'g3',
      url: 'https://images.unsplash.com/photo-1442512595331-e89e73853f31?auto=format&fit=crop&w=800&q=80',
      title: 'Góc tĩnh lặng học tập & làm việc',
    },
    {
      id: 'g4',
      url: 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=800&q=80',
      title: 'Từng ly đồ uống được chăm chút tỉ mỉ',
    },
  ];

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-12 space-y-12">
      {/* Header */}
      <div className="space-y-3 max-w-2xl">
        <div className="inline-flex items-center gap-2 text-xs font-medium text-[#7A7067] dark:text-[#D99B52]">
          <span className="w-1.5 h-1.5 rounded-full bg-[#D99B52]" />
          <span>Về chúng tôi · Câu chuyện Cưng Tea</span>
        </div>
        <h1 className="font-brand text-3xl sm:text-5xl font-normal text-[#2B231D] dark:text-[#EFE9DE] tracking-[-0.02em] leading-[1.08]">
          Nơi cưng chiều từng{' '}
          <span className="text-[#8C7A6B] dark:text-[#D99B52]">cảm xúc &amp; vị giác</span>
        </h1>
        <p className="text-sm text-[#5C534B] dark:text-[#AAA398] font-normal leading-relaxed">
          Trà Sữa Cưng ra đời từ mong muốn giản dị: tạo nên một góc nhỏ ấm áp, thơm mùi trà và cà phê, nơi bạn có thể trút bỏ căng thẳng sau những giờ học tập và làm việc.
        </p>
      </div>

      {/* Brand Story & Philosophy Card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center bg-[#231E1A] dark:bg-[#1C1A18] border border-[#382F28] dark:border-[rgba(239,233,222,0.10)] text-[#FAF8F5] dark:text-[#EFE9DE] p-6 sm:p-10 rounded-[16px] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]">
        <div className="lg:col-span-7 space-y-4">
          <div className="inline-flex items-center gap-2 text-xs text-[#C7B9A7] dark:text-[#D99B52] font-medium">
            <span className="w-1.5 h-1.5 rounded-full bg-[#D99B52]" />
            <span>Triết lý của Cưng Tea</span>
          </div>
          <h2 className="font-brand text-2xl sm:text-4xl font-normal text-[#FAF8F5] dark:text-[#EFE9DE] leading-snug">
            &ldquo;Uống một ngụm trà ngon, thấy lòng mình được vỗ về&rdquo;
          </h2>
          <p className="text-xs sm:text-sm text-[#C7B9A7] dark:text-[#AAA398] font-normal leading-relaxed">
            Tại Trà Sữa Cưng, đồ uống ngon phải đến từ nguyên liệu thật. Không dùng hương liệu nhân tạo gắt họng, không trân châu để qua ngày. Trân châu được Barista nấu mới mỗi 4 giờ một lần để giữ độ dẻo dai ấm nóng. Trà hoa quả được ép và lắc cùng trái cây tươi nguyên tép.
          </p>
          <div className="pt-2 flex flex-wrap items-center gap-2 text-xs font-medium text-[#F3D9B1]">
            <span className="px-3 py-1 rounded-[6px] bg-white/10 border border-white/12">100% cốt trà tươi</span>
            <span className="px-3 py-1 rounded-[6px] bg-white/10 border border-white/12">Sữa thanh trùng</span>
            <span className="px-3 py-1 rounded-[6px] bg-white/10 border border-white/12">Trái cây nhập sớm</span>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-[12px] overflow-hidden aspect-[4/3] bg-[#262421]">
          {!failedImages.story ? (
            <img
              src="https://images.unsplash.com/photo-1544787219-7f47ccb76574?auto=format&fit=crop&w=800&q=80"
              alt="Ly trà ấm nóng Trà Sữa Cưng"
              onError={() => setFailedImages(prev => ({ ...prev, story: true }))}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-[#8A847A]">
              <Coffee className="w-12 h-12 stroke-[1.5]" />
            </div>
          )}
        </div>
      </div>

      {/* 3 Cam Kết Vàng (Lucide Icons, uniform boxes) */}
      <section className="space-y-5">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-[#7A7067] dark:text-[#D99B52]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#D99B52]" />
            <span>Tiêu chuẩn nguyên liệu</span>
          </div>
          <h2 className="font-brand text-2xl sm:text-3xl font-normal text-[#2B231D] dark:text-[#EFE9DE]">
            Ba cam kết cho từng ly nước
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {commitments.map(item => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="bg-white dark:bg-[#1C1A18] rounded-[16px] p-6 border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.08)] space-y-3"
              >
                <div className="w-10 h-10 rounded-[10px] bg-[#F0EBE1] dark:bg-[#262421] text-[#5C534B] dark:text-[#AAA398] flex items-center justify-center">
                  <Icon className="w-[18px] h-[18px] stroke-[1.5]" />
                </div>
                <h3 className="text-base font-medium text-[#2B231D] dark:text-[#EFE9DE]">{item.title}</h3>
                <p className="text-xs text-[#5C534B] dark:text-[#AAA398] font-normal leading-relaxed">
                  {item.desc}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Photo Gallery */}
      <section className="space-y-5">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-[#7A7067] dark:text-[#D99B52]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#D99B52]" />
            <span>Góc nhỏ thư thái</span>
          </div>
          <h2 className="font-brand text-2xl sm:text-3xl font-normal text-[#2B231D] dark:text-[#EFE9DE]">
            Không gian cafe phong cách Hàn Quốc
          </h2>
          <p className="text-xs text-[#5C534B] dark:text-[#AAA398]">
            Từng góc ngồi được bài trí tinh tế, ngập tràn ánh sáng ấm và giai điệu lo-fi nhẹ nhàng.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {gallery.map(img => (
            <div
              key={img.id}
              className="group rounded-[16px] overflow-hidden aspect-square bg-[#262421] border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.08)] relative"
            >
              {!failedImages[img.id] ? (
                <img
                  src={img.url}
                  alt={img.title}
                  loading="lazy"
                  decoding="async"
                  onError={() => setFailedImages(prev => ({ ...prev, [img.id]: true }))}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-[#8A847A]">
                  <Coffee className="w-10 h-10 stroke-[1.5]" />
                </div>
              )}
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#12110F]/85 via-[#12110F]/45 to-transparent p-4">
                <span className="text-[#EFE9DE] text-xs font-medium">{img.title}</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Thông Tin Quán & Vị Trí */}
      <section className="bg-white dark:bg-[#1C1A18] rounded-[16px] p-6 sm:p-10 border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.08)] space-y-8">
        <div className="max-w-2xl space-y-1.5">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-[#7A7067] dark:text-[#D99B52]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#D99B52]" />
            <span>Thông tin liên hệ</span>
          </div>
          <h2 className="font-brand text-2xl sm:text-3xl font-normal text-[#2B231D] dark:text-[#EFE9DE]">
            Ghé thăm cửa hàng Trà Sữa Cưng
          </h2>
          <p className="text-xs sm:text-sm text-[#5C534B] dark:text-[#AAA398] font-normal">
            Chúng tôi luôn sẵn sàng đón tiếp bạn ghé thưởng trà, làm việc hoặc đặt giao tận nơi nhanh chóng.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-[#5C534B] dark:text-[#AAA398]">
              <MapPin className="w-4 h-4 stroke-[1.5] shrink-0" />
              <span className="text-xs font-medium text-[#2B231D] dark:text-[#EFE9DE]">Địa chỉ quán</span>
            </div>
            <p className="text-xs text-[#5C534B] dark:text-[#AAA398] leading-relaxed pl-6">
              {settings?.address || 'Chưa có thông tin'}
            </p>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-[#5C534B] dark:text-[#AAA398]">
              <Clock className="w-4 h-4 stroke-[1.5] shrink-0" />
              <span className="text-xs font-medium text-[#2B231D] dark:text-[#EFE9DE]">Giờ phục vụ</span>
            </div>
            <p className="text-xs text-[#5C534B] dark:text-[#AAA398] leading-relaxed pl-6">
              {settings?.hours.length ? formatStoreHours(settings.hours) : 'Chưa có thông tin'}
            </p>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-[#5C534B] dark:text-[#AAA398]">
              <Phone className="w-4 h-4 stroke-[1.5] shrink-0" />
              <span className="text-xs font-medium text-[#2B231D] dark:text-[#EFE9DE]">Hotline đặt hàng</span>
            </div>
            <p className="text-xs text-[#5C534B] dark:text-[#AAA398] leading-relaxed pl-6">
              <strong className="font-medium text-[#2B231D] dark:text-[#EFE9DE] price">
                {settings?.hotline || 'Chưa có thông tin'}
              </strong>{' '}
              (Hỗ trợ đặt đơn &amp; giao tận nơi)
            </p>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-[#5C534B] dark:text-[#AAA398]">
              <Wifi className="w-4 h-4 stroke-[1.5] shrink-0" />
              <span className="text-xs font-medium text-[#2B231D] dark:text-[#EFE9DE]">Tiện ích miễn phí</span>
            </div>
            <p className="text-xs text-[#5C534B] dark:text-[#AAA398] leading-relaxed pl-6">
              Wifi cáp quang, điều hòa, ổ cắm sạc laptop, bãi xe máy có bảo vệ
            </p>
          </div>
        </div>

        <div className="pt-5 border-t border-[#F0EBE1] dark:border-[rgba(239,233,222,0.08)] flex flex-wrap items-center justify-between gap-4">
          <span className="text-xs text-[#5C534B] dark:text-[#AAA398]">
            Muốn thưởng thức ngay tại nhà hoặc kiểm tra đơn đang giao?
          </span>
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/tracking"
              className="inline-flex items-center gap-2 px-4 h-10 rounded-[10px] bg-[#FAF8F5] dark:bg-[#262421] hover:bg-[#F0EBE1] dark:hover:bg-[#2E2B27] text-[#2B231D] dark:text-[#EFE9DE] border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.12)] text-xs font-medium transition-colors"
            >
              <PackageSearch className="w-4 h-4 stroke-[1.5]" />
              <span>Tra cứu đơn hàng</span>
            </Link>
            <Link
              href="/menu"
              className="inline-flex items-center gap-2 px-5 h-10 rounded-[10px] bg-[#2B231D] dark:bg-[#EFE9DE] hover:bg-[#1A1410] dark:hover:bg-[#F7F3EC] text-[#FAF8F5] dark:text-[#161513] text-xs font-medium transition-colors active:scale-[0.98]"
            >
              <span>Khám phá thực đơn</span>
              <ArrowUpRight className="w-4 h-4 stroke-[1.5]" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
