'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, Coffee, Gift, PackageSearch, ShoppingBag } from 'lucide-react';
import { useCart } from '../context/CartContext';

export default function MobileBottomNav() {
  const pathname = usePathname();
  const { cartCount, toggleCart } = useCart();

  if (pathname?.startsWith('/backoffice') || pathname?.startsWith('/login')) {
    return null;
  }

  const navItems = [
    { href: '/', label: 'Trang chủ', icon: Home, matchExact: true },
    { href: '/menu', label: 'Thực đơn', icon: Coffee, matchExact: false },
    { href: '/uu-dai', label: 'Ưu đãi', icon: Gift, matchExact: false },
    { href: '/tracking', label: 'Đơn hàng', icon: PackageSearch, matchExact: false },
  ];

  return (
    <nav
      aria-label="Thanh điều hướng ứng dụng"
      className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[#FAF8F5]/95 dark:bg-[#161513]/95 backdrop-blur-lg border-t border-[#E8E2D8] dark:border-[rgba(239,233,222,0.10)] pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_rgba(18,17,15,0.08)]"
    >
      <div className="grid grid-cols-5 items-center h-16 px-1.5 max-w-lg mx-auto">
        {navItems.map((item) => {
          const isActive = item.matchExact
            ? pathname === '/'
            : pathname === item.href || Boolean(pathname?.startsWith(`${item.href}/`));
          const Icon = item.icon;

          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center gap-1 h-12 rounded-2xl transition-colors ${
                isActive
                  ? 'text-[#2B231D] dark:text-[#EFE9DE]'
                  : 'text-[#7A7067] dark:text-[#8A847A] hover:text-[#2B231D] dark:hover:text-[#EFE9DE]'
              }`}
            >
              {isActive && (
                <span className="absolute top-1 w-5 h-0.5 rounded-full bg-[#D99B52]" />
              )}
              <Icon
                className={`w-[19px] h-[19px] transition-transform ${
                  isActive ? 'stroke-[2] text-[#D99B52] scale-105' : 'stroke-[1.6]'
                }`}
              />
              <span className={`text-[10px] leading-none ${isActive ? 'font-semibold' : 'font-medium'}`}>
                {item.label}
              </span>
            </Link>
          );
        })}

        <button
          type="button"
          onClick={toggleCart}
          aria-label={`Mở giỏ hàng (${cartCount} món)`}
          className="relative flex flex-col items-center justify-center gap-1 h-12 rounded-2xl text-[#2B231D] dark:text-[#EFE9DE] hover:bg-[#F0EBE1]/60 dark:hover:bg-[#262421]/60 transition-colors cursor-pointer"
        >
          <div className="relative">
            <ShoppingBag className="w-[19px] h-[19px] stroke-[1.8] text-[#D99B52]" />
            {cartCount > 0 && (
              <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#2B231D] dark:bg-[#D99B52] text-[#FAF8F5] dark:text-[#161513] text-[9px] font-bold font-mono flex items-center justify-center shadow-xs">
                {cartCount > 99 ? '99+' : cartCount}
              </span>
            )}
          </div>
          <span className="text-[10px] leading-none font-semibold">Giỏ hàng</span>
        </button>
      </div>
    </nav>
  );
}
