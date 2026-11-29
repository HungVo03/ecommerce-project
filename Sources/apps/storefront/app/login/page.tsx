'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useStaffAuth, MfaChallenge, isCustomerActor } from '../../context/StaffAuthContext';
import { apiRequest } from '../../lib/api';
import {
  Shield,
  KeyRound,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  ShoppingBag,
  Sparkles,
  User,
  Lock,
  Phone,
  Eye,
  EyeOff,
  Gift,
  Star,
  Clock
} from 'lucide-react';
import ThemeToggle from '../../components/ThemeToggle';

function StaffLoginForm() {
  const router = useRouter();
  const { login, verifyMfa, actor, isAuthenticated } = useStaffAuth();

  const [registering, setRegistering] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [mfaChallenge, setMfaChallenge] = useState<MfaChallenge | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const getRedirectUrl = (isCustomer?: boolean) => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const redirect = params.get('redirect');
      if (redirect && redirect.startsWith('/')) {
        return redirect;
      }
    }
    return isCustomer ? '/hoi-vien' : '/backoffice';
  };

  // If already authenticated, redirect immediately
  useEffect(() => {
    if (isAuthenticated && actor) {
      router.replace(getRedirectUrl(isCustomerActor(actor)));
    }
  }, [isAuthenticated, actor, router]);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setIsSubmitting(true);

    try {
      if (registering) {
        const registration = await apiRequest('/api/v1/staff/customer-registrations', {
          method: 'POST',
          body: { username, password, displayName, phone }
        });
        if (!registration.ok) throw new Error(registration.error?.message || 'Không thể đăng ký hội viên.');
      }
      const res = await login(username, password);
      if (res.mfaRequired && res.challenge) {
        setMfaChallenge(res.challenge);
        setOtpCode('');
      } else {
        router.replace(getRedirectUrl(isCustomerActor(res.actor)));
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Tài khoản hoặc mật khẩu không chính xác');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleMfaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mfaChallenge) return;
    setErrorMsg(null);
    setIsSubmitting(true);

    try {
      const success = await verifyMfa(mfaChallenge.challengeId, otpCode);
      if (success) {
        router.replace(getRedirectUrl());
      } else {
        setErrorMsg('Mã OTP không hợp lệ hoặc đã hết hạn');
      }
    } catch {
      setErrorMsg('Lỗi xác thực hai yếu tố');
    } finally {
      setIsSubmitting(false);
    }
  };

  const switchMode = (toRegister: boolean) => {
    setRegistering(toRegister);
    setErrorMsg(null);
  };

  return (
    <div className="relative min-h-screen bg-[#FAF8F5] dark:bg-[#161513] text-[#2B231D] dark:text-[#EFE9DE] flex flex-col justify-between p-4 sm:p-8 overflow-hidden">
      {/* Top Navigation Strip */}
      <div className="relative z-10 w-full max-w-5xl mx-auto flex items-center justify-between py-2">
        <Link
          href="/"
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-[10px] bg-white/80 dark:bg-[#1C1A18] hover:bg-white dark:hover:bg-[#262421] border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.10)] text-xs font-medium text-[#5C534B] dark:text-[#AAA398] hover:text-[#2B231D] dark:hover:text-[#EFE9DE] transition-colors"
        >
          <ArrowLeft className="w-4 h-4 stroke-[1.5]" />
          <span>Về cửa hàng</span>
        </Link>

        <ThemeToggle variant="pill" />
      </div>

      {/* Main Split-Screen Editorial Card */}
      <div className="relative z-10 w-full max-w-5xl mx-auto my-auto py-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 bg-white dark:bg-[#1C1A18] rounded-[20px] border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.08)] overflow-hidden">
          {/* Left Visual Showcase */}
          <div className="lg:col-span-5 relative bg-[#12110F] text-[#EFE9DE] p-7 sm:p-9 flex flex-col justify-between min-h-[260px] lg:min-h-[580px] overflow-hidden">
            <img
              src="/tea-placeholder.svg"
              alt="Không gian Trà Sữa Cưng"
              className="absolute inset-0 w-full h-full object-cover opacity-45"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#12110F] via-[#12110F]/70 to-[#12110F]/40" />

            {/* Brand Header */}
            <div className="relative z-10 space-y-3">
              <Link href="/" className="inline-flex items-center gap-2.5 group">
                <div className="w-9 h-9 rounded-[10px] bg-[#EFE9DE] text-[#161513] flex items-center justify-center font-brand font-medium text-lg">
                  C
                </div>
                <div>
                  <span className="text-base font-semibold tracking-tight text-[#EFE9DE] block leading-none">
                    Trà Sữa Cưng
                  </span>
                  <span className="text-xs text-[#D99B52] font-normal mt-1 block">
                    Cưng Tea · Daily Brew &amp; Chill
                  </span>
                </div>
              </Link>
            </div>

            {/* Editorial Copy & Member Perks */}
            <div className="relative z-10 space-y-5 mt-8 lg:mt-0">
              <div className="space-y-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 backdrop-blur-xs border border-white/15 text-[10px] font-semibold text-amber-200 uppercase tracking-wider">
                  <Sparkles className="w-3 h-3" />
                  <span>Cưng Tea Membership</span>
                </span>
                <h2 className="font-brand text-2xl sm:text-3xl font-normal text-white leading-snug">
                  Một chút <span className="italic text-amber-200">ngọt ngào</span> cho ngày thêm dịu êm.
                </h2>
                <p className="text-xs text-neutral-300 font-light leading-relaxed">
                  Đăng nhập hội viên để tích điểm, mở khóa voucher độc quyền hoặc truy cập cổng vận hành nội bộ.
                </p>
              </div>

              <div className="hidden sm:grid grid-cols-1 gap-2.5 pt-1">
                <div className="flex items-center gap-3 p-2.5 rounded-2xl bg-white/10 backdrop-blur-xs border border-white/10 text-xs">
                  <div className="w-7 h-7 rounded-xl bg-amber-400/20 text-amber-300 flex items-center justify-center shrink-0">
                    <Gift className="w-3.5 h-3.5" />
                  </div>
                  <span className="text-neutral-100 font-light">Nhận mã giảm giá <strong className="font-semibold text-white">CUNGTEA10</strong> &amp; quà sinh nhật</span>
                </div>
                <div className="flex items-center gap-3 p-2.5 rounded-2xl bg-white/10 backdrop-blur-xs border border-white/10 text-xs">
                  <div className="w-7 h-7 rounded-xl bg-emerald-400/20 text-emerald-300 flex items-center justify-center shrink-0">
                    <Star className="w-3.5 h-3.5" />
                  </div>
                  <span className="text-neutral-100 font-light">Tích điểm đổi topping &amp; thăng hạng thẻ thành viên</span>
                </div>
                <div className="flex items-center gap-3 p-2.5 rounded-2xl bg-white/10 backdrop-blur-xs border border-white/10 text-xs">
                  <div className="w-7 h-7 rounded-xl bg-sky-400/20 text-sky-300 flex items-center justify-center shrink-0">
                    <Clock className="w-3.5 h-3.5" />
                  </div>
                  <span className="text-neutral-100 font-light">Đặt lại hương vị quen thuộc chỉ trong 1 chạm</span>
                </div>
              </div>

              <div className="pt-2 border-t border-white/15">
                <Link
                  href="/menu"
                  className="inline-flex items-center gap-2 text-xs font-semibold text-amber-200 hover:text-white transition-colors group"
                >
                  <ShoppingBag className="w-3.5 h-3.5" />
                  <span>Đặt món nhanh không cần đăng nhập</span>
                  <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                </Link>
              </div>
            </div>
          </div>

          {/* Right Form Panel */}
          <div className="lg:col-span-7 p-6 sm:p-10 lg:p-12 flex flex-col justify-center space-y-6">
            {!mfaChallenge ? (
              <>
                {/* Heading & Mode Switcher */}
                <div className="space-y-4">
                  <div className="space-y-1">
                    <h1 className="text-2xl sm:text-3xl font-extrabold text-[#2B231D] tracking-tight">
                      {registering ? 'Tạo Tài Khoản Hội Viên' : 'Chào Mừng Trở Lại'}
                    </h1>
                    <p className="text-xs text-[#7A7067] font-light">
                      {registering
                        ? 'Điền thông tin bên dưới để nhận ngay ưu đãi thành viên mới.'
                        : 'Dành cho Khách hàng Hội viên & Nhân viên vận hành Cưng Tea.'}
                    </p>
                  </div>

                  {/* Segmented Tab Switcher */}
                  <div className="grid grid-cols-2 p-1 rounded-2xl bg-[#FAF8F5] border border-[#E8E2D8]">
                    <button
                      type="button"
                      onClick={() => switchMode(false)}
                      className={`py-2.5 rounded-xl text-xs font-bold transition-all ${
                        !registering
                          ? 'bg-[#2B231D] text-[#FAF8F5] shadow-xs'
                          : 'text-[#7A7067] hover:text-[#2B231D]'
                      }`}
                    >
                      Đăng Nhập
                    </button>
                    <button
                      type="button"
                      onClick={() => switchMode(true)}
                      className={`py-2.5 rounded-xl text-xs font-bold transition-all ${
                        registering
                          ? 'bg-[#2B231D] text-[#FAF8F5] shadow-xs'
                          : 'text-[#7A7067] hover:text-[#2B231D]'
                      }`}
                    >
                      Đăng Ký Hội Viên
                    </button>
                  </div>
                </div>

                {errorMsg && (
                  <div className="p-3.5 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-2xl flex items-center gap-2.5 animate-fade-up">
                    <Shield className="w-4 h-4 flex-shrink-0" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                <form onSubmit={handleLoginSubmit} className="space-y-4">
                  {registering && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 animate-fade-up">
                      <div>
                        <label
                          htmlFor="reg-display-name"
                          className="block text-[11px] uppercase tracking-wider font-bold text-[#2B231D] mb-1.5"
                        >
                          Họ và Tên
                        </label>
                        <div className="relative">
                          <Sparkles className="w-4 h-4 text-[#8C7A6B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                          <input
                            id="reg-display-name"
                            type="text"
                            required
                            value={displayName}
                            onChange={e => setDisplayName(e.target.value)}
                            placeholder="Nguyễn Minh Anh"
                            className="w-full pl-10 pr-4 py-2.5 bg-[#FAF8F5] rounded-xl border border-[#E8E2D8] text-xs text-[#2B231D] focus:outline-none focus:border-[#2B231D] transition-all"
                          />
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="reg-phone"
                          className="block text-[11px] uppercase tracking-wider font-bold text-[#2B231D] mb-1.5"
                        >
                          Số Điện Thoại
                        </label>
                        <div className="relative">
                          <Phone className="w-4 h-4 text-[#8C7A6B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                          <input
                            id="reg-phone"
                            type="tel"
                            required
                            inputMode="tel"
                            pattern="0[0-9]{9}"
                            value={phone}
                            onChange={e => setPhone(e.target.value)}
                            placeholder="0901234567"
                            className="w-full pl-10 pr-4 py-2.5 bg-[#FAF8F5] rounded-xl border border-[#E8E2D8] text-xs text-[#2B231D] focus:outline-none focus:border-[#2B231D] transition-all"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="login-username"
                      className="block text-[11px] uppercase tracking-wider font-bold text-[#2B231D] mb-1.5"
                    >
                      Tên Đăng Nhập
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-[#8C7A6B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        id="login-username"
                        type="text"
                        required
                        value={username}
                        onChange={e => setUsername(e.target.value)}
                        placeholder={registering ? 'Chọn tên đăng nhập (viết liền)' : 'Nhập tên đăng nhập của bạn'}
                        className="w-full pl-10 pr-4 py-2.5 bg-[#FAF8F5] rounded-xl border border-[#E8E2D8] text-xs text-[#2B231D] focus:outline-none focus:border-[#2B231D] transition-all"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="login-password"
                      className="block text-[11px] uppercase tracking-wider font-bold text-[#2B231D] mb-1.5"
                    >
                      Mật Khẩu
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-[#8C7A6B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        id="login-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        value={password}
                        onChange={e => setPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full pl-10 pr-10 py-2.5 bg-[#FAF8F5] rounded-xl border border-[#E8E2D8] text-xs text-[#2B231D] focus:outline-none focus:border-[#2B231D] transition-all"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(prev => !prev)}
                        aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[#7A7067] hover:text-[#2B231D] p-1 transition-colors"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full mt-2 py-3.5 bg-[#2B231D] hover:bg-[#8C7A6B] text-[#FAF8F5] rounded-full text-xs font-bold uppercase tracking-widest transition-all shadow-md hover:shadow-lg flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    <span>
                      {isSubmitting
                        ? 'Đang Xử Lý...'
                        : registering
                          ? 'Hoàn Tất Đăng Ký'
                          : 'Đăng Nhập Ngay'}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>

                <div className="pt-3 border-t border-[#F0EBE1] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#7A7067]">
                  <span>Bảo mật xác thực đa vai trò (RBAC)</span>
                  <Link href="/privacy" className="underline hover:text-[#2B231D] transition-colors">
                    Chính sách bảo mật
                  </Link>
                </div>
              </>
            ) : (
              /* Step 2: MFA OTP Challenge */
              <form onSubmit={handleMfaSubmit} className="space-y-5 animate-fade-up py-4">
                <div className="p-5 bg-[#FAF8F5] rounded-2xl border border-[#E8E2D8] text-center space-y-2">
                  <div className="w-12 h-12 rounded-2xl bg-[#2B231D] text-amber-300 flex items-center justify-center mx-auto shadow-sm">
                    <KeyRound className="w-6 h-6" />
                  </div>
                  <h2 className="font-brand text-2xl text-[#2B231D] font-normal">
                    Xác Thực Hai Yếu Tố (MFA)
                  </h2>
                  <p className="text-xs text-[#7A7067] font-light max-w-xs mx-auto">
                    Nhập mã OTP gồm 6 chữ số từ ứng dụng xác thực để hoàn tất phiên đăng nhập.
                  </p>
                </div>

                {errorMsg && (
                  <div className="p-3.5 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-2xl flex items-center gap-2.5">
                    <Shield className="w-4 h-4 flex-shrink-0" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="mfa-otp"
                    className="block text-[11px] uppercase tracking-wider font-bold text-[#2B231D] mb-2 text-center"
                  >
                    Nhập Mã OTP (6 Chữ Số)
                  </label>
                  <input
                    id="mfa-otp"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    autoFocus
                    value={otpCode}
                    onChange={e => setOtpCode(e.target.value.replace(/\D/g, ''))}
                    placeholder="••••••"
                    className="w-full text-center tracking-[0.5em] font-brand text-2xl px-4 py-3.5 bg-[#FAF8F5] rounded-2xl border border-[#E8E2D8] text-[#2B231D] focus:outline-none focus:border-[#2B231D]"
                  />
                </div>

                <div className="space-y-2.5 pt-2">
                  <button
                    type="submit"
                    disabled={isSubmitting || otpCode.length !== 6}
                    className="w-full py-3.5 bg-[#2B231D] hover:bg-[#8C7A6B] text-[#FAF8F5] rounded-full text-xs font-bold uppercase tracking-widest transition-all shadow-md flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{isSubmitting ? 'Đang Cấp Phiên...' : 'Xác Nhận Đăng Nhập'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMfaChallenge(null);
                      setErrorMsg(null);
                    }}
                    className="w-full py-2.5 text-xs font-medium text-[#7A7067] hover:text-[#2B231D] transition-colors"
                  >
                    ← Quay lại đổi tài khoản khác
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Subtle Copyright */}
      <div className="relative z-10 text-center text-[11px] text-[#7A7067] font-light py-2">
        © 2026 Trà Sữa Cưng (Cưng Tea) · Korean Aesthetic Cafe
      </div>
    </div>
  );
}

export default function StaffLoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center p-6 text-[#2B231D]">
          <div className="text-center space-y-3 animate-pulse">
            <div className="w-12 h-12 rounded-2xl bg-[#2B231D] text-white flex items-center justify-center text-xl mx-auto shadow-md">
              🧋
            </div>
            <p className="text-xs uppercase tracking-widest text-[#7A7067] font-semibold">
              Đang tải Trà Sữa Cưng...
            </p>
          </div>
        </div>
      }
    >
      <StaffLoginForm />
    </Suspense>
  );
}
