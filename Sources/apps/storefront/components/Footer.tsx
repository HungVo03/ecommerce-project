'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { MapPin, Phone, Clock } from 'lucide-react';
import { usePublicStoreSettings, formatStoreHours } from '../lib/public-store-settings';

export default function Footer() {
  const pathname = usePathname();
  const settings = usePublicStoreSettings();

  if (pathname?.startsWith('/backoffice') || pathname?.startsWith('/login')) {
    return null;
  }

  return (
    <footer className="border-t border-[#E8E2D8] dark:border-[rgba(239,233,222,0.08)] pt-14 pb-20 px-4 sm:px-6 lg:px-8 bg-[#FAF8F5] dark:bg-[#12110F] text-xs text-[#5C534B] dark:text-[#AAA398] mt-12">
      <div className="max-w-6xl mx-auto space-y-10">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10">
          {/* Brand info */}
          <div className="md:col-span-6 space-y-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-[10px] bg-[#2B231D] dark:bg-[#EFE9DE] text-[#FAF8F5] dark:text-[#161513] flex items-center justify-center font-brand font-medium text-base">
                C
              </div>
              <span className="text-base font-semibold text-[#2B231D] dark:text-[#EFE9DE] tracking-tight">
                Trà Sữa Cưng
              </span>
              <span className="text-[11px] bg-[#F0EBE1] dark:bg-[#1C1A18] text-[#5C534B] dark:text-[#AAA398] px-2.5 py-0.5 rounded-[6px] font-normal border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.08)]">
                Tea Atelier
              </span>
            </div>
            <p className="font-normal text-xs max-w-sm leading-relaxed text-[#5C534B] dark:text-[#AAA398]">
              Cưng chiều vị giác của bạn mỗi ngày với ba dòng thức uống thủ công: Trà sữa mộc đậm đà, Trà trái cây nhiệt đới tươi mát và Cà phê béo ngậy.
            </p>
            <div className="pt-2 text-xs text-[#7A7067] dark:text-[#8A847A] space-y-1.5 font-normal">
              {settings?.address && (
                <p className="flex items-center gap-2">
                  <MapPin className="w-3.5 h-3.5 stroke-[1.5] shrink-0" />
                  <span>Địa chỉ quán: {settings.address}</span>
                </p>
              )}
              {settings?.hotline && (
                <p className="flex items-center gap-2">
                  <Phone className="w-3.5 h-3.5 stroke-[1.5] shrink-0" />
                  <span className="price">Hotline đặt món: {settings.hotline}</span>
                </p>
              )}
              {!!settings?.hours.length && (
                <p className="flex items-center gap-2">
                  <Clock className="w-3.5 h-3.5 stroke-[1.5] shrink-0" />
                  <span>Giờ mở cửa: {formatStoreHours(settings.hours)}</span>
                </p>
              )}
            </div>
          </div>

          {/* Links */}
          <div className="md:col-span-3 space-y-3">
            <h4 className="text-xs font-medium text-[#2B231D] dark:text-[#EFE9DE]">
              Khám phá
            </h4>
            <ul className="space-y-2 text-xs font-normal">
              <li><Link href="/" className="hover:text-[#2B231D] dark:hover:text-[#EFE9DE] transition-colors">Trang chủ</Link></li>
              <li><Link href="/menu" className="hover:text-[#2B231D] dark:hover:text-[#EFE9DE] transition-colors">Thực đơn đầy đủ</Link></li>
              <li><Link href="/uu-dai" className="hover:text-[#2B231D] dark:hover:text-[#EFE9DE] transition-colors">Ưu đãi &amp; Combo</Link></li>
              <li><Link href="/ve-quan" className="hover:text-[#2B231D] dark:hover:text-[#EFE9DE] transition-colors">Về quán &amp; Không gian</Link></li>
            </ul>
          </div>

          <div className="md:col-span-3 space-y-3">
            <h4 className="text-xs font-medium text-[#2B231D] dark:text-[#EFE9DE]">
              Khách hàng
            </h4>
            <ul className="space-y-2 text-xs font-normal">
              <li><Link href="/hoi-vien" className="hover:text-[#2B231D] dark:hover:text-[#EFE9DE] transition-colors">Member Lounge · Hội viên</Link></li>
              <li><Link href="/tracking" className="hover:text-[#2B231D] dark:hover:text-[#EFE9DE] transition-colors">Tra cứu đơn hàng</Link></li>
              <li><Link href="/privacy" className="hover:text-[#2B231D] dark:hover:text-[#EFE9DE] transition-colors">Chính sách bảo mật</Link></li>
              <li><Link href="/terms" className="hover:text-[#2B231D] dark:hover:text-[#EFE9DE] transition-colors">Điều khoản phục vụ</Link></li>
            </ul>
          </div>
        </div>

        {/* Bottom bar */}
        <div className="border-t border-[#E8E2D8] dark:border-[rgba(239,233,222,0.08)] pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 font-normal text-xs text-[#7A7067] dark:text-[#8A847A]">
          <div className="flex flex-wrap gap-5 font-mono text-[11px]">
            <span>Tiếng Việt · vi-VN</span>
            <span>VND (₫)</span>
            <span>Trà Sữa Cưng · Tea Atelier</span>
          </div>
          <div>
            © 2026 Trà Sữa Cưng (Cưng Tea)
          </div>
        </div>
      </div>
    </footer>
  );
}
