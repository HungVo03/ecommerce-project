'use client';

import React, { useState, useEffect } from 'react';
import {
  RefreshCw,
  Sparkles,
  Check,
  AlertTriangle,
  RotateCcw,
} from 'lucide-react';
import { apiRequest } from '../../../lib/api';
import { LucianSlidingTabs } from './lucian/LucianSlidingTabs';
import { LucianStretchySwitch } from './lucian/LucianStretchySwitch';

interface SettingsStudioProps {
  csrfToken?: string;
}

type SettingsGroupId =
  | 'store'
  | 'fulfillment'
  | 'branding'
  | 'ai'
  | 'seo'
  | 'payments';

const SETTINGS_TABS: ReadonlyArray<{ id: SettingsGroupId; label: string }> = [
  { id: 'store', label: 'Cửa hàng & Giờ' },
  { id: 'fulfillment', label: 'Giao hàng' },
  { id: 'branding', label: 'Nhận diện' },
  { id: 'ai', label: 'Gemini AI' },
  { id: 'seo', label: 'SEO & MXH' },
  { id: 'payments', label: 'Thanh toán' },
];

export default function SettingsStudio({ csrfToken }: SettingsStudioProps) {
  const [settingsActiveGroup, setSettingsActiveGroup] =
    useState<SettingsGroupId>('store');
  const [aiDraftPrompt, setAiDraftPrompt] = useState('');
  const [isAiGeneratingDraft, setIsAiGeneratingDraft] = useState(false);
  const [aiDraftToast, setAiDraftToast] = useState<string | null>(null);

  const [storeSettings, setStoreSettings] = useState({
    // Nhóm 1: Cửa hàng & Thời gian hoạt động
    displayName: 'VÉRITÉ Haute Théologie · Pasteur Flagship',
    timeZone: 'Asia/Ho_Chi_Minh',
    hotline: '1900 8888',
    supportEmail: 'contact@verite-tea.ch',
    address: '128 Pasteur, Phường Bến Nghé, Quận 1, TP. Hồ Chí Minh',
    openTime: '08:00',
    closeTime: '21:30',
    overloadOrderLimit: 30,
    hoursByDay: [
      { dayOfWeek: 1, name: 'Thứ Hai', open: true, opensAt: '08:00', closesAt: '21:30' },
      { dayOfWeek: 2, name: 'Thứ Ba', open: true, opensAt: '08:00', closesAt: '21:30' },
      { dayOfWeek: 3, name: 'Thứ Tư', open: true, opensAt: '08:00', closesAt: '21:30' },
      { dayOfWeek: 4, name: 'Thứ Năm', open: true, opensAt: '08:00', closesAt: '21:30' },
      { dayOfWeek: 5, name: 'Thứ Sáu', open: true, opensAt: '08:00', closesAt: '22:00' },
      { dayOfWeek: 6, name: 'Thứ Bảy', open: true, opensAt: '08:00', closesAt: '22:00' },
      { dayOfWeek: 0, name: 'Chủ Nhật', open: true, opensAt: '08:00', closesAt: '21:30' },
    ],

    // Nhóm 2: Giao hàng & Fulfillment
    pickupEnabled: true,
    deliveryEnabled: true,
    deliveryFee: 15000,
    freeDeliveryThreshold: 150000,
    deliveryRadiusKm: 5.0,
    estimatedPrepMinutes: 15,
    estimatedDeliveryMinutes: 30,

    // Nhóm 3: Nhận diện & Giao diện (Branding)
    tagline: 'Đỉnh cao nghệ thuật trà mộc · Swiss Modern Luxury',
    bannerEnabled: true,
    bannerText:
      'Thưởng thức bộ sưu tập Bạch Trà Shan Tuyết Tây Côn Lĩnh 2026 · Miễn phí giao hàng đơn từ 150.000 ₫',
    bannerLink: '/#menu',
    accentColor: '#1B3B2B',
    logoUrl: '/brand/logo.svg',
    faviconUrl: '/favicon.ico',

    // Nhóm 4: Cấu hình Trợ lý Gemini AI
    aiModel: 'gemini-3.8-flash',
    enableAiSommelier: true,
    enableAiCareAssist: true,
    aiTemperature: 0.7,
    aiTone: 'Swiss Luxury & Tinh tế',
    aiSystemPromptSnippet:
      'Tư vấn trà dựa trên thổ nhưỡng (terroir) và nốt vị tự nhiên, ngôn từ lịch thiệp và tôn trọng khẩu vị khách hàng.',

    // Nhóm 5: SEO & Mạng xã hội
    seoMetaTitle: 'VÉRITÉ Haute Théologie · Trà Thủ Công Cao Cấp',
    seoMetaDescription:
      'Thương hiệu trà thủ công thượng hạng kết hợp chuẩn mực ẩm thực đương đại Swiss Modern Luxury.',
    seoKeywords:
      'trà cao cấp, bạch trà shan tuyết, ô long sen vàng, vérité, trà đạo sài gòn',
    ogImageUrl: '/images/og-verite-share.jpg',
    facebookUrl: 'https://facebook.com/verite.tea',
    instagramUrl: 'https://instagram.com/verite.tea',
    tiktokUrl: 'https://tiktok.com/@verite.tea',

    // Nhóm 6: Thanh toán & Chính sách
    enableCod: true,
    enableBankQr: true,
    bankName: 'Vietcombank',
    bankAccountNumber: '1029384756',
    bankAccountHolder: 'CONG TY VERITE VIET NAM',
    policyReturnSummary:
      'Cam kết 100% lá trà hữu cơ nguyên bản. Hỗ trợ đổi ly mới trong vòng 30 phút nếu hương vị không đạt chuẩn cam kết.',
    slaResponseMinutes: 15,

    version: 3,
  });

  const [isSettingsSaved, setIsSettingsSaved] = useState(false);
  const [settingsDirty, setSettingsDirty] = useState(false);
  const [settingsLoading, setSettingsLoading] = useState(false);
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [settingsError, setSettingsError] = useState<string | null>(null);

  const updateSettings = <K extends keyof typeof storeSettings>(
    key: K,
    value: (typeof storeSettings)[K]
  ) => {
    setStoreSettings((prev) => ({ ...prev, [key]: value }));
    setSettingsDirty(true);
    setIsSettingsSaved(false);
  };

  const refreshSettings = async () => {
    setSettingsLoading(true);
    setSettingsError(null);
    try {
      const res = await apiRequest<any>('/api/v1/settings/store');
      if (res.ok && res.data) {
        const c = res.data.customConfig || {};
        const apiHours = Array.isArray(res.data.hours)
          ? (res.data.hours as Array<{
              dayOfWeek: number;
              opensAt: string;
              closesAt: string;
            }>)
          : null;
        setStoreSettings((prev) => {
          const baseHours =
            Array.isArray(c.hoursByDay) && c.hoursByDay.length > 0
              ? c.hoursByDay
              : prev.hoursByDay;
          const syncedHours = apiHours
            ? baseHours.map(
                (d: {
                  dayOfWeek: number;
                  name: string;
                  open: boolean;
                  opensAt: string;
                  closesAt: string;
                }) => {
                  const match = apiHours.find((h) => h.dayOfWeek === d.dayOfWeek);
                  return match
                    ? { ...d, open: true, opensAt: match.opensAt, closesAt: match.closesAt }
                    : { ...d, open: false };
                }
              )
            : baseHours;

          return {
            ...prev,
            displayName: res.data.displayName || prev.displayName,
            timeZone: res.data.timeZone || prev.timeZone,
            hotline: res.data.hotline || prev.hotline,
            pickupEnabled: res.data.pickupEnabled ?? prev.pickupEnabled,
            deliveryEnabled: res.data.deliveryEnabled ?? prev.deliveryEnabled,
            deliveryFee: res.data.deliveryFeeVnd ?? prev.deliveryFee,
            deliveryRadiusKm: res.data.deliveryRadiusKm ?? prev.deliveryRadiusKm,
            overloadOrderLimit: res.data.overloadOrderLimit ?? prev.overloadOrderLimit,
            version: res.data.version || prev.version,

            supportEmail: c.supportEmail ?? prev.supportEmail,
            address: c.address ?? prev.address,
            hoursByDay: syncedHours,
            freeDeliveryThreshold: c.freeDeliveryThreshold ?? prev.freeDeliveryThreshold,
            estimatedPrepMinutes: c.estimatedPrepMinutes ?? prev.estimatedPrepMinutes,
            estimatedDeliveryMinutes:
              c.estimatedDeliveryMinutes ?? prev.estimatedDeliveryMinutes,
            tagline: c.tagline ?? prev.tagline,
            bannerEnabled: c.bannerEnabled ?? prev.bannerEnabled,
            bannerText: c.bannerText ?? prev.bannerText,
            bannerLink: c.bannerLink ?? prev.bannerLink,
            accentColor: c.accentColor ?? prev.accentColor,
            logoUrl: c.logoUrl ?? prev.logoUrl,
            faviconUrl: c.faviconUrl ?? prev.faviconUrl,
            aiModel: c.aiModel ?? prev.aiModel,
            enableAiSommelier: c.enableAiSommelier ?? prev.enableAiSommelier,
            enableAiCareAssist: c.enableAiCareAssist ?? prev.enableAiCareAssist,
            aiTemperature: c.aiTemperature ?? prev.aiTemperature,
            aiTone: c.aiTone ?? prev.aiTone,
            aiSystemPromptSnippet: c.aiSystemPromptSnippet ?? prev.aiSystemPromptSnippet,
            seoMetaTitle: c.seoMetaTitle ?? prev.seoMetaTitle,
            seoMetaDescription: c.seoMetaDescription ?? prev.seoMetaDescription,
            seoKeywords: c.seoKeywords ?? prev.seoKeywords,
            ogImageUrl: c.ogImageUrl ?? prev.ogImageUrl,
            facebookUrl: c.facebookUrl ?? prev.facebookUrl,
            instagramUrl: c.instagramUrl ?? prev.instagramUrl,
            tiktokUrl: c.tiktokUrl ?? prev.tiktokUrl,
            enableCod: c.enableCod ?? prev.enableCod,
            enableBankQr: c.enableBankQr ?? prev.enableBankQr,
            bankName: c.bankName ?? prev.bankName,
            bankAccountNumber: c.bankAccountNumber ?? prev.bankAccountNumber,
            bankAccountHolder: c.bankAccountHolder ?? prev.bankAccountHolder,
            policyReturnSummary: c.policyReturnSummary ?? prev.policyReturnSummary,
            slaResponseMinutes: c.slaResponseMinutes ?? prev.slaResponseMinutes,
          };
        });
        setSettingsDirty(false);
      }
    } catch {
      setSettingsError('Không thể tải cài đặt.');
    } finally {
      setSettingsLoading(false);
    }
  };

  useEffect(() => {
    void refreshSettings();
  }, []);

  const handleSaveSettings = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const invalidDay = storeSettings.hoursByDay.find(
      (h) => h.open && h.opensAt >= h.closesAt
    );
    if (invalidDay) {
      setSettingsError(`Giờ đóng cửa của ${invalidDay.name} phải sau giờ mở cửa.`);
      return;
    }
    setSettingsSaving(true);
    setSettingsError(null);

    const payload = {
      expectedVersion: storeSettings.version,
      displayName: storeSettings.displayName,
      timeZone: storeSettings.timeZone,
      pickupEnabled: storeSettings.pickupEnabled,
      deliveryEnabled: storeSettings.deliveryEnabled,
      hotline: storeSettings.hotline,
      deliveryFeeVnd: storeSettings.deliveryFee,
      deliveryRadiusKm: storeSettings.deliveryRadiusKm,
      overloadOrderLimit: storeSettings.overloadOrderLimit,
      hours: storeSettings.hoursByDay
        .filter((h) => h.open)
        .map((h) => ({
          dayOfWeek: h.dayOfWeek,
          opensAt: h.opensAt,
          closesAt: h.closesAt,
        })),
      customConfig: {
        supportEmail: storeSettings.supportEmail,
        address: storeSettings.address,
        hoursByDay: storeSettings.hoursByDay,
        freeDeliveryThreshold: storeSettings.freeDeliveryThreshold,
        estimatedPrepMinutes: storeSettings.estimatedPrepMinutes,
        estimatedDeliveryMinutes: storeSettings.estimatedDeliveryMinutes,
        tagline: storeSettings.tagline,
        bannerEnabled: storeSettings.bannerEnabled,
        bannerText: storeSettings.bannerText,
        bannerLink: storeSettings.bannerLink,
        accentColor: storeSettings.accentColor,
        logoUrl: storeSettings.logoUrl,
        faviconUrl: storeSettings.faviconUrl,
        aiModel: storeSettings.aiModel,
        enableAiSommelier: storeSettings.enableAiSommelier,
        enableAiCareAssist: storeSettings.enableAiCareAssist,
        aiTemperature: storeSettings.aiTemperature,
        aiTone: storeSettings.aiTone,
        aiSystemPromptSnippet: storeSettings.aiSystemPromptSnippet,
        seoMetaTitle: storeSettings.seoMetaTitle,
        seoMetaDescription: storeSettings.seoMetaDescription,
        seoKeywords: storeSettings.seoKeywords,
        ogImageUrl: storeSettings.ogImageUrl,
        facebookUrl: storeSettings.facebookUrl,
        instagramUrl: storeSettings.instagramUrl,
        tiktokUrl: storeSettings.tiktokUrl,
        enableCod: storeSettings.enableCod,
        enableBankQr: storeSettings.enableBankQr,
        bankName: storeSettings.bankName,
        bankAccountNumber: storeSettings.bankAccountNumber,
        bankAccountHolder: storeSettings.bankAccountHolder,
        policyReturnSummary: storeSettings.policyReturnSummary,
        slaResponseMinutes: storeSettings.slaResponseMinutes,
      },
    };

    try {
      const res = await apiRequest<any>('/api/v1/settings/store', {
        method: 'PUT',
        csrfToken,
        body: payload,
      });

      if (res.ok && res.data) {
        setStoreSettings((prev) => ({ ...prev, version: res.data.version }));
        setIsSettingsSaved(true);
        setSettingsDirty(false);
        setTimeout(() => setIsSettingsSaved(false), 3000);
      } else {
        setSettingsError(res.error?.message || 'Không thể lưu cài đặt.');
      }
    } catch (err: any) {
      setSettingsError(err?.message || 'Lỗi kết nối khi lưu cài đặt.');
    } finally {
      setSettingsSaving(false);
    }
  };

  const handleAiDraft = async () => {
    if (!aiDraftPrompt.trim() || isAiGeneratingDraft) return;
    setIsAiGeneratingDraft(true);
    try {
      const res = await apiRequest<any>('/api/v1/ai/generate-settings-draft', {
        method: 'POST',
        body: { prompt: aiDraftPrompt.trim() },
      });
      if (res.ok && res.data) {
        const d = res.data;
        setStoreSettings((prev) => ({
          ...prev,
          displayName: d.displayName || prev.displayName,
          tagline: d.tagline || prev.tagline,
          bannerEnabled: d.announcementBanner?.enabled ?? prev.bannerEnabled,
          bannerText: d.announcementBanner?.text || prev.bannerText,
          bannerLink: d.announcementBanner?.linkUrl || prev.bannerLink,
          accentColor: d.accentColor || prev.accentColor,
          seoMetaTitle: d.seo?.metaTitle || prev.seoMetaTitle,
          seoMetaDescription: d.seo?.metaDescription || prev.seoMetaDescription,
          seoKeywords: d.seo?.keywords?.join(', ') || prev.seoKeywords,
          deliveryFee: d.delivery?.deliveryFeeVnd ?? prev.deliveryFee,
          freeDeliveryThreshold:
            d.delivery?.freeDeliveryThresholdVnd ?? prev.freeDeliveryThreshold,
          deliveryRadiusKm: d.delivery?.deliveryRadiusKm ?? prev.deliveryRadiusKm,
          estimatedPrepMinutes:
            d.delivery?.estimatedPrepMinutes ?? prev.estimatedPrepMinutes,
          aiModel: d.aiConfig?.model || prev.aiModel,
          aiTone: d.aiConfig?.tone || prev.aiTone,
          aiSystemPromptSnippet:
            d.aiConfig?.systemInstructionSnippet || prev.aiSystemPromptSnippet,
          policyReturnSummary: d.policySnippet || prev.policyReturnSummary,
        }));
        setSettingsDirty(true);
        setAiDraftToast(
          'Gemini AI đã tạo đề xuất cấu hình. Vui lòng kiểm tra lại các mục và bấm Lưu cấu hình.'
        );
        setTimeout(() => setAiDraftToast(null), 5000);
      }
    } catch {
      // Fallback
    } finally {
      setIsAiGeneratingDraft(false);
    }
  };

  const inputClass =
    'w-full px-3.5 py-2.5 bg-swiss-canvas rounded-xl border border-swiss-border text-xs text-swiss-dark focus:outline-none focus:border-swiss-dark transition-colors duration-150';

  return (
    <div className="settings-page space-y-6 max-w-6xl pb-24">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-swiss-border gap-4">
        <div className="space-y-1">
          <span className="text-xs font-medium text-swiss-secondary">
            Cấu hình vận hành &amp; nhận diện (A05 / A09)
          </span>
          <h1 className="font-brand text-2xl sm:text-[28px] leading-tight text-swiss-dark font-normal">
            Cài đặt cửa hàng
          </h1>
          <p className="text-xs text-swiss-secondary">
            Chọn phân mục để xem và điều chỉnh thông số cửa hàng.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span
            className={`text-xs font-medium px-2.5 py-1 rounded-full border ${
              settingsDirty
                ? 'bg-amber-50 border-amber-200 text-amber-800'
                : 'bg-swiss-surface border-swiss-border text-swiss-secondary'
            }`}
            role="status"
          >
            {settingsDirty ? 'Có thay đổi chưa lưu' : 'Đã đồng bộ'}
          </span>

          <button
            type="button"
            onClick={() => {
              if (
                !settingsDirty ||
                window.confirm('Tải lại sẽ bỏ các thay đổi chưa lưu. Tiếp tục?')
              ) {
                void refreshSettings();
              }
            }}
            disabled={settingsLoading || settingsSaving}
            className="px-3.5 py-2 rounded-xl border border-swiss-border text-xs font-medium flex items-center gap-1.5 text-swiss-secondary hover:text-swiss-dark bg-swiss-surface hover:bg-swiss-sand transition-colors duration-150 disabled:opacity-50"
          >
            <RefreshCw
              className={`w-4 h-4 ${settingsLoading ? 'animate-spin' : ''}`}
              strokeWidth={1.5}
            />
            <span>Tải lại</span>
          </button>

          <button
            type="button"
            onClick={() => void handleSaveSettings()}
            disabled={settingsSaving || !settingsDirty}
            className="px-4 py-2 rounded-xl bg-swiss-dark hover:bg-swiss-pine text-white text-xs font-medium transition-colors duration-150 disabled:opacity-40 flex items-center gap-1.5"
          >
            <Check className="w-4 h-4" strokeWidth={1.5} />
            <span>{settingsSaving ? 'Đang lưu...' : 'Lưu cấu hình'}</span>
          </button>
        </div>
      </div>

      {/* AI Assistant Draft Bar */}
      <details className="bg-swiss-surface border border-swiss-border rounded-2xl">
        <summary className="cursor-pointer px-5 py-4 text-xs font-semibold text-swiss-dark flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-swiss-pine" strokeWidth={1.5} />
            <span>Soạn gợi ý cấu hình bằng Gemini AI</span>
            <span className="font-normal text-swiss-secondary">· Không bắt buộc</span>
          </span>
          <span className="text-xs font-mono text-swiss-secondary">{storeSettings.aiModel}</span>
        </summary>
        <fieldset
          disabled={settingsLoading || settingsSaving || !!settingsError}
          className="px-5 pb-5 pt-2 border-t border-swiss-border space-y-3"
        >
          <p className="text-xs text-swiss-secondary">
            Nhập mô tả định vị chi nhánh, Gemini AI sẽ điền trước đề xuất cho thông điệp, SEO và giao hàng.
          </p>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              placeholder="Ví dụ: Chi nhánh Thảo Điền, phong cách trà mộc yên tĩnh, miễn phí giao đơn từ 150.000đ"
              value={aiDraftPrompt}
              onChange={(e) => setAiDraftPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleAiDraft();
                }
              }}
              className="flex-1 px-4 py-2 bg-swiss-canvas rounded-xl border border-swiss-border text-xs text-swiss-dark focus:outline-none focus:border-swiss-dark"
            />
            <button
              type="button"
              disabled={isAiGeneratingDraft || !aiDraftPrompt.trim()}
              onClick={() => void handleAiDraft()}
              className="px-4 py-2 bg-swiss-dark hover:bg-swiss-pine text-white font-medium text-xs rounded-xl transition-colors duration-150 flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4" strokeWidth={1.5} />
              <span>{isAiGeneratingDraft ? 'Đang soạn...' : 'Soạn gợi ý'}</span>
            </button>
          </div>
        </fieldset>
      </details>

      {aiDraftToast && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-amber-700 flex-shrink-0" strokeWidth={1.5} />
          <span>{aiDraftToast}</span>
        </div>
      )}

      {settingsError && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 flex-shrink-0" strokeWidth={1.5} />
          <span>{settingsError}</span>
        </div>
      )}

      {/* Navigation Tabs (Lucian Sliding Tabs #039) */}
      <LucianSlidingTabs
        ariaLabel="Nhóm cài đặt cửa hàng"
        value={settingsActiveGroup}
        onChange={setSettingsActiveGroup}
        tabs={SETTINGS_TABS}
      />

      {/* Group Form Content */}
      <form
        id="settings-studio-form"
        onSubmit={handleSaveSettings}
        className="space-y-6 bg-swiss-surface p-5 sm:p-6 rounded-2xl border border-swiss-border"
      >
        {settingsActiveGroup === 'store' && (
          <div className="space-y-5">
            <h3 className="font-brand text-lg text-swiss-dark font-normal">
              Thông tin cửa hàng
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                  Tên hiển thị
                </label>
                <input
                  type="text"
                  value={storeSettings.displayName}
                  onChange={(e) => updateSettings('displayName', e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                  Hotline liên hệ
                </label>
                <input
                  type="text"
                  value={storeSettings.hotline}
                  onChange={(e) => updateSettings('hotline', e.target.value)}
                  className={`${inputClass} tabular-nums`}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                  Email hỗ trợ
                </label>
                <input
                  type="email"
                  value={storeSettings.supportEmail}
                  onChange={(e) => updateSettings('supportEmail', e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                  Giới hạn đơn quá tải (đơn/giờ)
                </label>
                <input
                  type="number"
                  min={1}
                  value={storeSettings.overloadOrderLimit}
                  onChange={(e) =>
                    updateSettings('overloadOrderLimit', Number(e.target.value) || 0)
                  }
                  className={`${inputClass} tabular-nums`}
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                  Địa chỉ chi nhánh
                </label>
                <input
                  type="text"
                  value={storeSettings.address}
                  onChange={(e) => updateSettings('address', e.target.value)}
                  className={inputClass}
                />
              </div>
            </div>

            {/* Giờ mở cửa & nhận đơn */}
            <div className="pt-4 border-t border-swiss-border space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="font-brand text-base text-swiss-dark font-normal">
                    Giờ mở cửa &amp; nhận đơn
                  </h4>
                  <p className="text-xs text-swiss-secondary">
                    Múi giờ <span className="font-mono">{storeSettings.timeZone}</span> · Hệ thống POS và Website chỉ nhận đơn trong khung giờ mở cửa.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setStoreSettings((prev) => ({
                        ...prev,
                        hoursByDay: prev.hoursByDay.map((d) => ({
                          ...d,
                          open: true,
                          opensAt: '08:00',
                          closesAt: '22:00',
                        })),
                      }));
                      setSettingsDirty(true);
                    }}
                    className="px-3 py-1.5 rounded-lg border border-swiss-border bg-swiss-canvas hover:bg-swiss-sand text-xs font-medium text-swiss-dark transition-colors duration-150 tabular-nums"
                  >
                    08:00 – 22:00 cả tuần
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStoreSettings((prev) => ({
                        ...prev,
                        hoursByDay: prev.hoursByDay.map((d) => ({
                          ...d,
                          open: true,
                          opensAt: '00:00',
                          closesAt: '23:59',
                        })),
                      }));
                      setSettingsDirty(true);
                    }}
                    className="px-3 py-1.5 rounded-lg border border-swiss-border bg-swiss-canvas hover:bg-swiss-sand text-xs font-medium text-swiss-pine transition-colors duration-150 tabular-nums"
                  >
                    Mở 24/7
                  </button>
                </div>
              </div>

              <div className="divide-y divide-swiss-border rounded-xl border border-swiss-border bg-swiss-canvas overflow-hidden">
                {storeSettings.hoursByDay.map((day, idx) => {
                  const isInvalid = day.open && day.opensAt >= day.closesAt;
                  return (
                    <div
                      key={day.dayOfWeek}
                      className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs bg-swiss-surface"
                    >
                      <div className="min-w-[160px]">
                        <LucianStretchySwitch
                          size="sm"
                          checked={day.open}
                          onChange={(checked) => {
                            setStoreSettings((prev) => ({
                              ...prev,
                              hoursByDay: prev.hoursByDay.map((d, i) =>
                                i === idx ? { ...d, open: checked } : d
                              ),
                            }));
                            setSettingsDirty(true);
                          }}
                          label={day.name}
                          ariaLabel={`Mở bán vào ${day.name}`}
                        />
                      </div>

                      {day.open ? (
                        <div className="flex items-center gap-2 flex-wrap tabular-nums">
                          <input
                            type="time"
                            value={day.opensAt}
                            onChange={(e) => {
                              const val = e.target.value;
                              setStoreSettings((prev) => ({
                                ...prev,
                                hoursByDay: prev.hoursByDay.map((d, i) =>
                                  i === idx ? { ...d, opensAt: val } : d
                                ),
                              }));
                              setSettingsDirty(true);
                            }}
                            className={`px-2.5 py-1.5 rounded-lg border text-xs font-mono bg-swiss-canvas focus:outline-none ${
                              isInvalid
                                ? 'border-rose-400 text-rose-700'
                                : 'border-swiss-border text-swiss-dark focus:border-swiss-dark'
                            }`}
                          />
                          <span className="text-swiss-secondary">–</span>
                          <input
                            type="time"
                            value={day.closesAt}
                            onChange={(e) => {
                              const val = e.target.value;
                              setStoreSettings((prev) => ({
                                ...prev,
                                hoursByDay: prev.hoursByDay.map((d, i) =>
                                  i === idx ? { ...d, closesAt: val } : d
                                ),
                              }));
                              setSettingsDirty(true);
                            }}
                            className={`px-2.5 py-1.5 rounded-lg border text-xs font-mono bg-swiss-canvas focus:outline-none ${
                              isInvalid
                                ? 'border-rose-400 text-rose-700'
                                : 'border-swiss-border text-swiss-dark focus:border-swiss-dark'
                            }`}
                          />
                          {isInvalid && (
                            <span className="text-xs text-rose-700 font-medium">
                              Giờ đóng phải sau giờ mở
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-xs text-swiss-secondary">Nghỉ bán ngày này</span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {settingsActiveGroup === 'fulfillment' && (
          <div className="space-y-5">
            <h3 className="font-brand text-lg text-swiss-dark font-normal">
              Chính sách giao vận &amp; bán hàng
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-4 rounded-xl border border-swiss-border bg-swiss-canvas flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-swiss-dark">Nhận tại quầy (Pickup)</p>
                  <p className="text-xs text-swiss-secondary mt-0.5">
                    Cho phép khách đặt trước và đến lấy trực tiếp tại quán
                  </p>
                </div>
                <LucianStretchySwitch
                  size="md"
                  checked={storeSettings.pickupEnabled}
                  onChange={(val) => updateSettings('pickupEnabled', val)}
                  ariaLabel="Bật nhận tại quầy"
                />
              </div>

              <div className="p-4 rounded-xl border border-swiss-border bg-swiss-canvas flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-swiss-dark">Giao hàng tận nơi (Delivery)</p>
                  <p className="text-xs text-swiss-secondary mt-0.5">
                    Mở kênh đặt giao hàng trong bán kính phục vụ
                  </p>
                </div>
                <LucianStretchySwitch
                  size="md"
                  checked={storeSettings.deliveryEnabled}
                  onChange={(val) => updateSettings('deliveryEnabled', val)}
                  ariaLabel="Bật giao hàng tận nơi"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                  Phí giao hàng chuẩn (VND)
                </label>
                <input
                  type="number"
                  value={storeSettings.deliveryFee}
                  onChange={(e) =>
                    updateSettings('deliveryFee', Number(e.target.value) || 0)
                  }
                  className={`${inputClass} tabular-nums`}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                  Ngưỡng miễn phí giao (VND)
                </label>
                <input
                  type="number"
                  value={storeSettings.freeDeliveryThreshold}
                  onChange={(e) =>
                    updateSettings('freeDeliveryThreshold', Number(e.target.value) || 0)
                  }
                  className={`${inputClass} tabular-nums`}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                  Bán kính giao hàng tối đa (km)
                </label>
                <input
                  type="number"
                  step="0.5"
                  value={storeSettings.deliveryRadiusKm}
                  onChange={(e) =>
                    updateSettings('deliveryRadiusKm', Number(e.target.value) || 0)
                  }
                  className={`${inputClass} tabular-nums`}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                  Thời gian pha chế dự kiến (phút)
                </label>
                <input
                  type="number"
                  value={storeSettings.estimatedPrepMinutes}
                  onChange={(e) =>
                    updateSettings('estimatedPrepMinutes', Number(e.target.value) || 0)
                  }
                  className={`${inputClass} tabular-nums`}
                />
              </div>
            </div>
          </div>
        )}

        {settingsActiveGroup === 'branding' && (
          <div className="space-y-5">
            <h3 className="font-brand text-lg text-swiss-dark font-normal">
              Nhận diện &amp; thông báo banner
            </h3>

            <div className="p-4 rounded-xl border border-swiss-border bg-swiss-canvas flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-swiss-dark">
                  Hiển thị thanh thông báo đầu trang
                </p>
                <p className="text-xs text-swiss-secondary mt-0.5">
                  Hiển thị thông điệp ưu đãi hoặc bộ sưu tập mới trên website khách hàng
                </p>
              </div>
              <LucianStretchySwitch
                size="md"
                checked={storeSettings.bannerEnabled}
                onChange={(val) => updateSettings('bannerEnabled', val)}
                ariaLabel="Bật banner thông báo đầu trang"
              />
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                  Khẩu hiệu (Tagline)
                </label>
                <input
                  type="text"
                  value={storeSettings.tagline}
                  onChange={(e) => updateSettings('tagline', e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                  Nội dung banner thông báo
                </label>
                <input
                  type="text"
                  value={storeSettings.bannerText}
                  onChange={(e) => updateSettings('bannerText', e.target.value)}
                  className={inputClass}
                />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                    Liên kết khi bấm banner
                  </label>
                  <input
                    type="text"
                    value={storeSettings.bannerLink}
                    onChange={(e) => updateSettings('bannerLink', e.target.value)}
                    className={`${inputClass} font-mono`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                    Màu nhấn thương hiệu
                  </label>
                  <input
                    type="text"
                    value={storeSettings.accentColor}
                    onChange={(e) => updateSettings('accentColor', e.target.value)}
                    className={`${inputClass} font-mono`}
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {settingsActiveGroup === 'ai' && (
          <div className="space-y-5">
            <h3 className="font-brand text-lg text-swiss-dark font-normal">
              Cấu hình trợ lý Gemini AI
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-4 rounded-xl border border-swiss-border bg-swiss-canvas flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-swiss-dark">Trợ lý Sommelier gợi ý trà</p>
                  <p className="text-xs text-swiss-secondary mt-0.5">
                    Tư vấn đồ uống theo khẩu vị trên Storefront
                  </p>
                </div>
                <LucianStretchySwitch
                  size="md"
                  checked={storeSettings.enableAiSommelier}
                  onChange={(val) => updateSettings('enableAiSommelier', val)}
                  ariaLabel="Bật trợ lý Sommelier AI"
                />
              </div>

              <div className="p-4 rounded-xl border border-swiss-border bg-swiss-canvas flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-swiss-dark">Trợ lý phân tích CSKH</p>
                  <p className="text-xs text-swiss-secondary mt-0.5">
                    Phân tích cảm xúc phản hồi và gợi ý thư xin lỗi
                  </p>
                </div>
                <LucianStretchySwitch
                  size="md"
                  checked={storeSettings.enableAiCareAssist}
                  onChange={(val) => updateSettings('enableAiCareAssist', val)}
                  ariaLabel="Bật trợ lý CSKH AI"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                  Model chỉ định
                </label>
                <input
                  type="text"
                  value={storeSettings.aiModel}
                  disabled
                  className="w-full px-3.5 py-2.5 bg-swiss-sand rounded-xl border border-swiss-border text-xs font-mono text-swiss-secondary"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                  Tông giọng giao tiếp
                </label>
                <input
                  type="text"
                  value={storeSettings.aiTone}
                  onChange={(e) => updateSettings('aiTone', e.target.value)}
                  className={inputClass}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                Chỉ dẫn hệ thống (System prompt snippet)
              </label>
              <textarea
                rows={3}
                value={storeSettings.aiSystemPromptSnippet}
                onChange={(e) =>
                  updateSettings('aiSystemPromptSnippet', e.target.value)
                }
                className={inputClass}
              />
            </div>
          </div>
        )}

        {settingsActiveGroup === 'seo' && (
          <div className="space-y-4">
            <h3 className="font-brand text-lg text-swiss-dark font-normal">
              SEO &amp; Mạng xã hội
            </h3>
            <div>
              <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                Meta Title
              </label>
              <input
                type="text"
                value={storeSettings.seoMetaTitle}
                onChange={(e) => updateSettings('seoMetaTitle', e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                Meta Description
              </label>
              <textarea
                value={storeSettings.seoMetaDescription}
                onChange={(e) =>
                  updateSettings('seoMetaDescription', e.target.value)
                }
                rows={3}
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                Từ khóa tìm kiếm (Keywords)
              </label>
              <input
                type="text"
                value={storeSettings.seoKeywords}
                onChange={(e) => updateSettings('seoKeywords', e.target.value)}
                className={inputClass}
              />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                  Facebook URL
                </label>
                <input
                  type="url"
                  value={storeSettings.facebookUrl}
                  onChange={(e) => updateSettings('facebookUrl', e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                  Instagram URL
                </label>
                <input
                  type="url"
                  value={storeSettings.instagramUrl}
                  onChange={(e) => updateSettings('instagramUrl', e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                  TikTok URL
                </label>
                <input
                  type="url"
                  value={storeSettings.tiktokUrl}
                  onChange={(e) => updateSettings('tiktokUrl', e.target.value)}
                  className={inputClass}
                />
              </div>
            </div>
          </div>
        )}

        {settingsActiveGroup === 'payments' && (
          <div className="space-y-5">
            <h3 className="font-brand text-lg text-swiss-dark font-normal">
              Thanh toán &amp; chính sách đổi trả
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-4 rounded-xl border border-swiss-border bg-swiss-canvas flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-swiss-dark">
                    Thanh toán tiền mặt (COD)
                  </p>
                  <p className="text-xs text-swiss-secondary mt-0.5">
                    Chấp nhận thu tiền mặt khi nhận hàng hoặc tại quầy
                  </p>
                </div>
                <LucianStretchySwitch
                  size="md"
                  checked={storeSettings.enableCod}
                  onChange={(val) => updateSettings('enableCod', val)}
                  ariaLabel="Bật thanh toán tiền mặt COD"
                />
              </div>

              <div className="p-4 rounded-xl border border-swiss-border bg-swiss-canvas flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-swiss-dark">
                    Chuyển khoản VietQR
                  </p>
                  <p className="text-xs text-swiss-secondary mt-0.5">
                    Tạo mã QR thanh toán tự động cho đơn hàng trực tuyến
                  </p>
                </div>
                <LucianStretchySwitch
                  size="md"
                  checked={storeSettings.enableBankQr}
                  onChange={(val) => updateSettings('enableBankQr', val)}
                  ariaLabel="Bật thanh toán chuyển khoản VietQR"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                  Tên ngân hàng QR
                </label>
                <input
                  type="text"
                  value={storeSettings.bankName}
                  onChange={(e) => updateSettings('bankName', e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                  Số tài khoản
                </label>
                <input
                  type="text"
                  value={storeSettings.bankAccountNumber}
                  onChange={(e) => updateSettings('bankAccountNumber', e.target.value)}
                  className={`${inputClass} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                  Chủ tài khoản
                </label>
                <input
                  type="text"
                  value={storeSettings.bankAccountHolder}
                  onChange={(e) => updateSettings('bankAccountHolder', e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                  Thời gian phản hồi SLA (phút)
                </label>
                <input
                  type="number"
                  value={storeSettings.slaResponseMinutes}
                  onChange={(e) =>
                    updateSettings('slaResponseMinutes', Number(e.target.value) || 0)
                  }
                  className={`${inputClass} tabular-nums`}
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                  Tóm tắt chính sách đổi trả
                </label>
                <textarea
                  rows={2}
                  value={storeSettings.policyReturnSummary}
                  onChange={(e) =>
                    updateSettings('policyReturnSummary', e.target.value)
                  }
                  className={inputClass}
                />
              </div>
            </div>
          </div>
        )}

        <div className="pt-4 border-t border-swiss-border flex items-center justify-end gap-3">
          {isSettingsSaved && (
            <span className="text-emerald-700 text-xs font-medium flex items-center gap-1.5">
              <Check className="w-4 h-4" strokeWidth={1.5} />
              <span>Đã lưu thành công</span>
            </span>
          )}
          <button
            type="submit"
            disabled={settingsSaving || !settingsDirty}
            className="px-5 py-2.5 rounded-xl bg-swiss-dark text-white text-xs font-medium hover:bg-swiss-pine transition-colors duration-150 disabled:opacity-40"
          >
            {settingsSaving ? 'Đang lưu...' : 'Lưu cấu hình'}
          </button>
        </div>
      </form>

      {/* ─── FLOATING BOTTOM SAVE BAR WHEN DIRTY ─── */}
      {(settingsDirty || isSettingsSaved) && (
        <div
          role="region"
          aria-label="Thanh lưu thay đổi cài đặt"
          className="sticky bottom-4 z-30 mx-auto max-w-2xl rounded-2xl border border-swiss-border bg-swiss-surface/95 backdrop-blur-md px-4 py-3 shadow-lg flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2 text-xs">
            <span
              className={`w-2 h-2 rounded-full flex-shrink-0 ${
                isSettingsSaved && !settingsDirty ? 'bg-emerald-600' : 'bg-amber-600'
              }`}
            />
            <span className="font-medium text-swiss-dark">
              {isSettingsSaved && !settingsDirty
                ? 'Đã lưu cấu hình cửa hàng'
                : 'Bạn có thay đổi cài đặt chưa lưu'}
            </span>
          </div>

          {settingsDirty && (
            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                disabled={settingsSaving || settingsLoading}
                onClick={() => void refreshSettings()}
                className="px-3 py-1.5 rounded-xl border border-swiss-border bg-swiss-canvas hover:bg-swiss-sand text-xs font-medium text-swiss-secondary hover:text-swiss-dark transition-colors duration-150 flex items-center gap-1.5"
              >
                <RotateCcw className="w-4 h-4" strokeWidth={1.5} />
                <span>Hoàn tác</span>
              </button>
              <button
                type="button"
                disabled={settingsSaving}
                onClick={() => void handleSaveSettings()}
                className="px-4 py-1.5 rounded-xl bg-swiss-dark hover:bg-swiss-pine text-white text-xs font-medium transition-colors duration-150 disabled:opacity-50 flex items-center gap-1.5"
              >
                <Check className="w-4 h-4" strokeWidth={1.5} />
                <span>{settingsSaving ? 'Đang lưu...' : 'Lưu ngay'}</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
