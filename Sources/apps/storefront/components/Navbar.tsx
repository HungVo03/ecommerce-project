'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useCart } from '../context/CartContext';
import { useStaffAuth, isCustomerActor } from '../context/StaffAuthContext';
import { ShoppingBag, ExternalLink, LogOut, Menu, X, Crown } from 'lucide-react';
import ThemeToggle from './ThemeToggle';
import { SlidingNavLinks, type NavTabItem } from './SlidingNavLinks';

export default function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { cartCount, toggleCart } = useCart();
  const { actor, isAuthenticated, getPrimaryRoleName, getAllowedTabs, logout } = useStaffAuth();
  const canOpenBackoffice = !!actor && !isCustomerActor(actor) && getAllowedTabs().length > 0;
  const isMember = Boolean(isAuthenticated && actor && isCustomerActor(actor));

  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 16);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  if (pathname?.startsWith('/backoffice') || pathname?.startsWith('/login')) {
    return null;
  }

  const navLinks: NavTabItem[] = [
    { href: '/', label: 'Trang Chủ' },
    { href: '/menu', label: 'Thực Đơn' },
    { href: '/uu-dai', label: 'Ưu Đãi & Combo' },
    { href: '/ve-quan', label: 'Về Quán' },
    { href: '/tracking', label: 'Tra Cứu Đơn' },
    { href: '/hoi-vien', label: 'Hội Viên', showMemberDot: isMember },
  ];

  const handleLogout = async () => {
    setLoggingOut(true);
    await logout();
    setLoggingOut(false);
    setMobileMenuOpen(false);
    if (pathname?.startsWith('/hoi-vien')) {
      router.replace('/');
    }
  };

  return (
    <header
      className={`sticky top-0 z-40 transition-colors duration-200 border-b ${
        scrolled
          ? 'bg-[#FAF8F5]/95 dark:bg-[#12110F]/95 backdrop-blur-md border-[#E8E2D8] dark:border-[rgba(239,233,222,0.08)]'
          : 'bg-[#FAF8F5]/90 dark:bg-[#12110F]/90 backdrop-blur-md border-[#E8E2D8]/80 dark:border-[rgba(239,233,222,0.08)]'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 xl:px-8 h-16 flex items-center justify-between gap-2 xl:gap-4 min-w-0">
        {/* Brand Logo — flat geometric mark */}
        <Link href="/" className="group flex items-center gap-2 xl:gap-2.5 outline-none min-w-0 sm:shrink-0">
          <div className="w-8 h-8 rounded-[10px] bg-[#2B231D] dark:bg-[#EFE9DE] text-[#FAF8F5] dark:text-[#161513] flex items-center justify-center font-brand font-medium text-base shrink-0">
            C
          </div>
          <div className="flex flex-col leading-none min-w-0">
            <span className="text-sm xl:text-base tracking-tight text-[#2B231D] dark:text-[#EFE9DE] font-semibold transition-colors group-hover:text-[#6E5E50] dark:group-hover:text-[#D99B52] whitespace-nowrap max-sm:truncate">
              Trà Sữa Cưng
            </span>
            <span className="hidden min-[380px]:block lg:hidden xl:block text-[11px] text-[#7A7067] dark:text-[#8A847A] font-normal mt-0.5 whitespace-nowrap">
              {pathname?.startsWith('/hoi-vien') ? 'Member Lounge' : 'Cưng Tea · Tea Atelier'}
            </span>
          </div>
        </Link>

        {/* Unified Center Sliding Navigation (#039) */}
        <SlidingNavLinks items={navLinks} pathname={pathname} ariaLabel="Điều hướng chính" />

        {/* Right Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <ThemeToggle variant="icon" />

          {/* Cart Button */}
          <button
            type="button"
            onClick={toggleCart}
            aria-label={`Mở giỏ đồ uống. Hiện có ${cartCount} ly.`}
            className="inline-flex items-center gap-1.5 sm:gap-2 rounded-[10px] bg-white dark:bg-[#262421] border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.12)] hover:border-[#2B231D] dark:hover:border-[rgba(239,233,222,0.24)] px-2.5 sm:px-3 h-9 text-xs font-medium text-[#2B231D] dark:text-[#EFE9DE] whitespace-nowrap transition-colors cursor-pointer"
          >
            <ShoppingBag className="w-4 h-4 stroke-[1.5] text-[#D99B52] shrink-0" />
            <span className="hidden sm:inline lg:hidden xl:inline">Giỏ hàng</span>
            <span className="min-w-5 h-5 px-1.5 rounded-[6px] bg-[#2B231D] dark:bg-[#D99B52] text-[#FAF8F5] dark:text-[#161513] text-[11px] font-medium font-mono inline-flex items-center justify-center price">
              {cartCount}
            </span>
          </button>

          {/* Member / Staff / Login */}
          {isAuthenticated && actor ? (
            isCustomerActor(actor) ? (
              <div className="hidden sm:inline-flex items-center gap-1.5">
                {!pathname?.startsWith('/hoi-vien') && (
                  <Link
                    href="/hoi-vien"
                    className="hidden xl:inline-flex items-center gap-1.5 text-xs font-medium text-[#2B231D] dark:text-[#EFE9DE] bg-[#F0EBE1] dark:bg-[#262421] hover:bg-[#E8E2D8] dark:hover:bg-[#2E2B27] px-2.5 h-9 rounded-[10px] border border-[#E8E2D8] dark:border-[rgba(217,155,82,0.24)] whitespace-nowrap transition-colors"
                    title={`Member Lounge: ${actor.displayName}`}
                  >
                    <Crown className="w-3.5 h-3.5 stroke-[1.5] text-[#D99B52] shrink-0" />
                    <span className="truncate max-w-[100px]">{actor.displayName}</span>
                  </Link>
                )}
                <button
                  type="button"
                  onClick={handleLogout}
                  disabled={loggingOut}
                  aria-label="Đăng xuất tài khoản hội viên"
                  title={`Đăng xuất (${actor.displayName})`}
                  className="inline-flex items-center justify-center w-9 h-9 rounded-[10px] text-[#5C534B] dark:text-[#AAA398] hover:text-[#DC2626] dark:hover:text-[#E5484D] hover:bg-[#F0EBE1] dark:hover:bg-[#262421] border border-transparent hover:border-[#E8E2D8] dark:hover:border-[rgba(239,233,222,0.10)] disabled:opacity-50 shrink-0 transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4 stroke-[1.5] shrink-0" />
                </button>
              </div>
            ) : canOpenBackoffice ? (
              <Link
                href="/backoffice"
                className="hidden sm:inline-flex items-center gap-2 text-xs font-medium text-[#2B231D] dark:text-[#EFE9DE] bg-white dark:bg-[#1C1A18] hover:bg-[#F0EBE1] dark:hover:bg-[#262421] px-3 h-9 rounded-[10px] border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.10)] whitespace-nowrap transition-colors"
                title={`Đã xác thực: ${actor.displayName} (${getPrimaryRoleName()})`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-[#4CC38A]" />
                <span className="truncate max-w-[110px] xl:max-w-[140px]">Vận hành</span>
                <ExternalLink className="w-3.5 h-3.5 stroke-[1.5] text-[#8A847A] shrink-0" />
              </Link>
            ) : (
              <span
                className="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium text-[#5C534B] dark:text-[#AAA398] bg-white dark:bg-[#1C1A18] px-3 h-9 rounded-[10px] border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.08)] whitespace-nowrap"
                title={`Đã đăng nhập: ${actor.displayName}`}
              >
                <span className="truncate max-w-[120px]">{actor.displayName}</span>
              </span>
            )
          ) : (
            <Link
              href="/login"
              className="hidden sm:inline-flex items-center text-xs font-medium text-[#5C534B] dark:text-[#AAA398] hover:text-[#2B231D] dark:hover:text-[#EFE9DE] px-3 h-9 rounded-[10px] hover:bg-[#F0EBE1] dark:hover:bg-[#262421] whitespace-nowrap transition-colors"
              title="Đăng nhập tài khoản nhân viên hoặc khách hàng hội viên"
            >
              Đăng nhập
            </Link>
          )}

          {/* Mobile Hamburger Menu Button */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(prev => !prev)}
            aria-label={mobileMenuOpen ? 'Đóng menu điều hướng' : 'Mở menu điều hướng'}
            aria-expanded={mobileMenuOpen}
            className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-[10px] border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.12)] bg-white dark:bg-[#262421] text-[#2B231D] dark:text-[#EFE9DE] hover:bg-[#F0EBE1] dark:hover:bg-[#2E2B27] transition-colors cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-4 h-4 stroke-[1.5]" /> : <Menu className="w-4 h-4 stroke-[1.5]" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <nav
          aria-label="Điều hướng di động"
          className="lg:hidden border-t border-[#E8E2D8] dark:border-[rgba(239,233,222,0.08)] bg-[#FAF8F5] dark:bg-[#12110F] px-4 py-4 space-y-1"
        >
          {navLinks.map(link => {
            const isActive =
              link.href === '/'
                ? pathname === '/'
                : pathname === link.href || Boolean(pathname?.startsWith(`${link.href}/`));
            return (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setMobileMenuOpen(false)}
                aria-current={isActive ? 'page' : undefined}
                className={`flex items-center justify-between px-4 py-2.5 rounded-[10px] text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-[#2B231D] dark:bg-[#EFE9DE] text-[#FAF8F5] dark:text-[#161513]'
                    : 'text-[#5C534B] dark:text-[#AAA398] hover:bg-[#F0EBE1] dark:hover:bg-[#1C1A18] hover:text-[#2B231D] dark:hover:text-[#EFE9DE]'
                }`}
              >
                <span>{link.label}</span>
                {link.showMemberDot && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-normal opacity-85">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#4CC38A]" />
                    <span className="truncate max-w-[140px]">{actor?.displayName}</span>
                  </span>
                )}
              </Link>
            );
          })}
          <div className="pt-2 mt-2 border-t border-[#E8E2D8] dark:border-[rgba(239,233,222,0.08)] space-y-1">
            {isAuthenticated && actor ? (
              isCustomerActor(actor) ? (
                <button
                  type="button"
                  onClick={handleLogout}
                  disabled={loggingOut}
                  className="w-full flex items-center justify-between px-4 py-2.5 rounded-[10px] text-sm font-medium text-[#DC2626] dark:text-[#E5484D] hover:bg-[#F0EBE1] dark:hover:bg-[#1C1A18] transition-colors cursor-pointer"
                >
                  <span>{loggingOut ? 'Đang đăng xuất' : `Đăng xuất (${actor.displayName})`}</span>
                  <LogOut className="w-4 h-4 stroke-[1.5]" />
                </button>
              ) : canOpenBackoffice ? (
                <Link
                  href="/backoffice"
                  onClick={() => setMobileMenuOpen(false)}
                  className="block px-4 py-2.5 rounded-[10px] text-sm font-medium bg-[#F0EBE1] dark:bg-[#262421] text-[#2B231D] dark:text-[#EFE9DE] border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.10)]"
                >
                  Vận hành ({getPrimaryRoleName()})
                </Link>
              ) : (
                <div className="px-4 py-2.5 rounded-[10px] text-sm font-medium bg-[#F0EBE1] dark:bg-[#1C1A18] text-[#2B231D] dark:text-[#EFE9DE]">
                  {actor.displayName}
                </div>
              )
            ) : (
              <Link
                href="/login"
                onClick={() => setMobileMenuOpen(false)}
                className="block px-4 py-2.5 rounded-[10px] text-sm font-medium bg-[#F0EBE1] dark:bg-[#1C1A18] text-[#2B231D] dark:text-[#EFE9DE]"
              >
                Đăng nhập / Đăng ký hội viên
              </Link>
            )}
          </div>
        </nav>
      )}
    </header>
  );
}
