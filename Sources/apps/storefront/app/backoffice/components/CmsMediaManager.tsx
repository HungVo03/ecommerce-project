'use client';

import React, { useState, useEffect } from 'react';
import {
  Image as ImageIcon,
  Upload,
  Plus,
  Trash2,
  Edit,
  Eye,
  Send,
  RotateCcw,
  Copy,
  Check,
  AlertTriangle,
  ExternalLink,
  X,
  ChevronDown,
  ChevronUp,
  Layers,
  CheckCircle,
  Search,
  FileText,
  Sliders,
} from 'lucide-react';
import { apiRequest } from '../../../lib/api';
import ModalPortal from '@/components/ModalPortal';
import { LucianSlidingTabs } from './lucian/LucianSlidingTabs';

// ==================== TYPE DEFINITIONS ====================

export interface MediaAsset {
  id: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  formattedSize: string;
  alt: string;
  source: string;
  status: 'READY' | 'PENDING_UPLOAD';
  url: string;
  dimensions?: string;
  createdAt: string;
}

export interface FeaturedTeaItem {
  id: string;
  name: string;
  subtitle: string;
  tag: string;
  price: string;
  imageUrl: string;
  link: string;
}

export interface HomepageDraft {
  draftId: string;
  draftVersion: number;
  publishedVersion: number;
  updatedAt: string;
  heroBanner: {
    badge: string;
    headline: string;
    subline: string;
    primaryCtaLabel: string;
    primaryCtaLink: string;
    secondaryCtaLabel: string;
    secondaryCtaLink: string;
    backgroundImageUrl: string;
  };
  promoCollection: {
    tag: string;
    title: string;
    description: string;
    ctaText: string;
    ctaLink: string;
    items: FeaturedTeaItem[];
  };
  brandStory: {
    tag: string;
    title: string;
    quote: string;
    body: string;
    backgroundImageUrl: string;
  };
}

export interface HomeRevision {
  revisionId: string;
  publicationId: string;
  version: number;
  status: 'PUBLISHED' | 'SCHEDULED' | 'ARCHIVED';
  publishedAt: string;
  publishedBy: string;
  changeSummary: string;
  sectionsSnapshot?: any;
}

export interface CmsMediaManagerProps {
  csrfToken?: string;
  onNotification?: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

// ==================== INITIAL MOCK DATA (OFFLINE FALLBACK) ====================

const INITIAL_MEDIA_ASSETS: MediaAsset[] = [
  {
    id: 'med_oolong_hero',
    fileName: 'oolong_tuyet_son_hero.webp',
    contentType: 'image/webp',
    sizeBytes: 493568,
    formattedSize: '482 KB',
    alt: 'Trà Ô Long Tuyết Sơn hái thủ công buổi sớm',
    source: 'Hero Banner',
    status: 'READY',
    url: 'https://images.unsplash.com/photo-1576092768241-dec231879fc3?auto=format&fit=crop&w=1600&q=80',
    dimensions: '1920 × 1080',
    createdAt: '2026-11-20 09:30',
  },
  {
    id: 'med_bach_tra_collection',
    fileName: 'bach_tra_mong_rong_collection.webp',
    contentType: 'image/webp',
    sizeBytes: 319488,
    formattedSize: '312 KB',
    alt: 'Búp Bạch Trà Móng Rồng cổ thụ Tây Côn Lĩnh',
    source: 'Promotional Collection',
    status: 'READY',
    url: 'https://images.unsplash.com/photo-1597481499750-3e6b22637e12?auto=format&fit=crop&w=1200&q=80',
    dimensions: '1200 × 800',
    createdAt: '2026-11-19 14:15',
  },
  {
    id: 'med_storefront_flagship',
    fileName: 'verite_flagship_store_interior.webp',
    contentType: 'image/webp',
    sizeBytes: 803840,
    formattedSize: '785 KB',
    alt: 'Không gian thưởng trà chuẩn phong cách Swiss Modern Luxury',
    source: 'Brand Story',
    status: 'READY',
    url: 'https://images.unsplash.com/photo-1554118811-1e0d58224f24?auto=format&fit=crop&w=1600&q=80',
    dimensions: '2400 × 1600',
    createdAt: '2026-11-18 11:00',
  },
  {
    id: 'med_thiet_quan_am_glass',
    fileName: 'thiet_quan_am_nuong_khoi.webp',
    contentType: 'image/webp',
    sizeBytes: 202752,
    formattedSize: '198 KB',
    alt: 'Ly Trà Sữa Thiết Quan Âm Nướng Khói với lớp foam béo ngậy',
    source: 'Product Highlight',
    status: 'READY',
    url: 'https://images.unsplash.com/photo-1558160074-4d7d8bdf4256?auto=format&fit=crop&w=800&q=80',
    dimensions: '800 × 1000',
    createdAt: '2026-11-17 16:45',
  },
  {
    id: 'med_autumn_gift_box',
    fileName: 'hop_qua_tra_mua_thu_2026.webp',
    contentType: 'image/webp',
    sizeBytes: 404480,
    formattedSize: '395 KB',
    alt: 'Hộp quà trà thủ công phủ lụa cao cấp',
    source: 'Promotional Collection',
    status: 'READY',
    url: 'https://images.unsplash.com/photo-1544787219-7f47ccb76574?auto=format&fit=crop&w=1200&q=80',
    dimensions: '1400 × 900',
    createdAt: '2026-11-16 10:20',
  },
  {
    id: 'med_tea_harvest_mountain',
    fileName: 'hai_tra_tay_con_linh_suong_som.webp',
    contentType: 'image/webp',
    sizeBytes: 253952,
    formattedSize: '248 KB',
    alt: 'Nghệ nhân trà sao búp trên chảo gang truyền thống',
    source: 'Brand Story',
    status: 'READY',
    url: 'https://images.unsplash.com/photo-1563911302283-d2bc129e7570?auto=format&fit=crop&w=1000&q=80',
    dimensions: '1080 × 1080',
    createdAt: '2026-11-15 08:30',
  },
];

const INITIAL_DRAFT: HomepageDraft = {
  draftId: 'draft_home_v6',
  draftVersion: 6,
  publishedVersion: 5,
  updatedAt: '2026-11-21 11:15',
  heroBanner: {
    badge: 'VÉRITÉ Tea · Bộ sưu tập trà cổ thụ Mùa Thu 2026',
    headline: 'Sự chuẩn mực tối giản trong nghệ thuật thưởng trà.',
    subline:
      'Không hương liệu tổng hợp. Không chi tiết thừa. Từng búp trà shan tuyết cổ thụ Tây Côn Lĩnh được hái lúc sương sớm và sao thủ công trên chảo gang.',
    primaryCtaLabel: 'Khám phá thực đơn',
    primaryCtaLink: '/menu',
    secondaryCtaLabel: 'Câu chuyện nguồn gốc',
    secondaryCtaLink: '/about',
    backgroundImageUrl:
      'https://images.unsplash.com/photo-1576092768241-dec231879fc3?auto=format&fit=crop&w=1600&q=80',
  },
  promoCollection: {
    tag: 'Bộ sưu tập đặc biệt',
    title: 'Tuyển tập trà cổ thụ & Ô Long cao cấp mùa thu',
    description:
      'Mỗi năm chỉ thu hoạch một vụ duy nhất vào tiết sương thu, giữ trọn vẹn hương mật hoa và hậu vị ngọt sâu êm dịu.',
    ctaText: 'Xem tất cả trà đặc sản',
    ctaLink: '/collections/autumn-harvest',
    items: [
      {
        id: 'feat_1',
        name: 'Trà Ô Long Sen Vàng Tuyết Sơn',
        subtitle: 'Hạt sen Huế ninh nhừ & kem màng sữa béo thanh',
        tag: 'Signature',
        price: '63.000\u00A0₫',
        imageUrl:
          'https://images.unsplash.com/photo-1544787219-7f47ccb76574?auto=format&fit=crop&w=600&q=80',
        link: '/product/oolong-sen-vang',
      },
      {
        id: 'feat_2',
        name: 'Trà Sữa Thiết Quan Âm Nướng Khói',
        subtitle: 'Ủ than củi 24h quyện sữa tươi thanh trùng nguyên kem',
        tag: 'Bán chạy',
        price: '58.000\u00A0₫',
        imageUrl:
          'https://images.unsplash.com/photo-1558160074-4d7d8bdf4256?auto=format&fit=crop&w=600&q=80',
        link: '/product/thiet-quan-am-nuong',
      },
      {
        id: 'feat_3',
        name: 'Bạch Trà Móng Rồng Cổ Thụ',
        subtitle: 'Búp trà rừng mọc tự nhiên trên độ cao 2.200m Hà Giang',
        tag: 'Giới hạn',
        price: '75.000\u00A0₫',
        imageUrl:
          'https://images.unsplash.com/photo-1597481499750-3e6b22637e12?auto=format&fit=crop&w=600&q=80',
        link: '/product/bach-tra-mong-rong',
      },
    ],
  },
  brandStory: {
    tag: 'Triết lý thương hiệu',
    title: 'Swiss Modern Luxury — Tối giản mà chuẩn xác',
    quote:
      '"Hương vị nguyên bản không cần sự tô vẽ. Khi lược bỏ tất cả những điều thừa thãi, vẻ đẹp thực sự của tách trà mới hiển hiện."',
    body: 'VÉRITÉ kế thừa tính chuẩn mực, chính xác và tinh tế kết hợp cùng nguyên liệu trà quý thuần Việt. Từng góc không gian và từng giọt trà được tạo tác chỉn chu.',
    backgroundImageUrl:
      'https://images.unsplash.com/photo-1554118811-1e0d58224f24?auto=format&fit=crop&w=1600&q=80',
  },
};

const INITIAL_REVISIONS: HomeRevision[] = [
  {
    revisionId: 'rev_9a8c1f0',
    publicationId: 'pub_v5_live',
    version: 5,
    status: 'PUBLISHED',
    publishedAt: '2026-11-20 14:30',
    publishedBy: 'Lê Hoàng Yến (Quản lý Nội dung)',
    changeSummary: 'Cập nhật Hero Headline BST Mùa Thu & Signature Sen Vàng',
  },
  {
    revisionId: 'rev_8e7b2d1',
    publicationId: 'pub_v4_archive',
    version: 4,
    status: 'ARCHIVED',
    publishedAt: '2026-11-15 10:15',
    publishedBy: 'Nguyễn Minh Quân (Giám đốc Thương hiệu)',
    changeSummary: 'Thêm Banner Trà Thiết Quan Âm Nướng Khói & CTKM Tặng Bình Giữ Nhiệt',
  },
  {
    revisionId: 'rev_7d6a3c2',
    publicationId: 'pub_v3_archive',
    version: 3,
    status: 'ARCHIVED',
    publishedAt: '2026-11-08 09:00',
    publishedBy: 'Lê Hoàng Yến (Quản lý Nội dung)',
    changeSummary: 'Tối ưu CTA khám phá menu và bổ sung Bạch Trà Móng Rồng',
  },
  {
    revisionId: 'rev_6c5f4b3',
    publicationId: 'pub_v2_archive',
    version: 2,
    status: 'ARCHIVED',
    publishedAt: '2026-11-01 08:00',
    publishedBy: 'Trần Anh Tuấn (Kỹ thuật Hệ thống)',
    changeSummary: 'Khởi tạo giao diện trang chủ chuẩn phong cách Swiss Modern Luxury',
  },
];

// ==================== MAIN COMPONENT ====================

export default function CmsMediaManager({
  csrfToken,
  onNotification,
}: CmsMediaManagerProps) {
  // Navigation tabs
  const [activeTab, setActiveTab] = useState<'draft' | 'media' | 'revisions'>('draft');

  // ---------- TAB 1: MEDIA ASSETS STATE ----------
  const [mediaList, setMediaList] = useState<MediaAsset[]>(INITIAL_MEDIA_ASSETS);
  const [searchMedia, setSearchMedia] = useState('');
  const [mediaFilterStatus, setMediaFilterStatus] = useState<
    'ALL' | 'READY' | 'PENDING_UPLOAD'
  >('ALL');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [copiedMediaId, setCopiedMediaId] = useState<string | null>(null);
  const [previewMediaModal, setPreviewMediaModal] = useState<MediaAsset | null>(null);
  const [deleteMediaModal, setDeleteMediaModal] = useState<MediaAsset | null>(null);

  // Upload modal state (M01 / M02)
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadPreviewUrl, setUploadPreviewUrl] = useState<string>('');
  const [uploadFileName, setUploadFileName] = useState('');
  const [uploadAltText, setUploadAltText] = useState('');
  const [uploadSource, setUploadSource] = useState('Hero Banner');
  const [uploadSizeBytes, setUploadSizeBytes] = useState<number>(0);
  const [isUploading, setIsUploading] = useState(false);

  // ---------- TAB 2: HOMEPAGE DRAFT EDITOR STATE ----------
  const [draft, setDraft] = useState<HomepageDraft>(INITIAL_DRAFT);
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [publishSuccessBanner, setPublishSuccessBanner] = useState<string | null>(null);
  const [previewModalOpen, setPreviewModalOpen] = useState(false);
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [editItemModal, setEditItemModal] = useState<{
    item: FeaturedTeaItem;
    isNew: boolean;
  } | null>(null);

  // Split visual builder states
  const [activeSection, setActiveSection] = useState<
    'hero' | 'collection' | 'story' | null
  >('hero');
  const [mediaPickerTarget, setMediaPickerTarget] = useState<
    'hero' | 'story' | 'item' | null
  >(null);
  const [canvasDevice, setCanvasDevice] = useState<'desktop' | 'mobile'>('desktop');

  // ---------- TAB 3: REVISIONS & ROLLBACK STATE ----------
  const [revisions, setRevisions] = useState<HomeRevision[]>(INITIAL_REVISIONS);
  const [rollbackModal, setRollbackModal] = useState<HomeRevision | null>(null);
  const [rollbackReason, setRollbackReason] = useState(
    'Phục hồi nội dung chiến dịch mùa thu trước đó'
  );
  const [isRollingBack, setIsRollingBack] = useState(false);

  const notify = (msg: string, type: 'success' | 'error' | 'info' = 'success') => {
    if (onNotification) {
      onNotification(msg, type);
    }
  };

  // ----------------------------------------------------
  // Fetch initial data from Backend if available (with fallback)
  // ----------------------------------------------------
  useEffect(() => {
    async function loadData() {
      // 1. Load Media Assets (M03)
      try {
        const res = await apiRequest<{ items: any[] }>('/api/v1/cms/media', {
          headers: csrfToken ? { 'X-CSRF-Token': csrfToken } : undefined,
        });
        if (res.ok && res.data?.items && res.data.items.length > 0) {
          const mapped: MediaAsset[] = res.data.items.map((m: any, idx: number) => ({
            id: m.mediaId || m.id || `med_${idx}`,
            fileName: m.fileName || m.file_name || `asset_${idx}.webp`,
            contentType: m.contentType || 'image/webp',
            sizeBytes: m.sizeBytes || 350000,
            formattedSize:
              m.formattedSize || `${Math.round((m.sizeBytes || 350000) / 1024)} KB`,
            alt: m.alt || 'Hình ảnh tư liệu VÉRITÉ',
            source: m.source || 'Thư viện',
            status: m.status || 'READY',
            url:
              m.url ||
              'https://images.unsplash.com/photo-1576092768241-dec231879fc3?auto=format&fit=crop&w=1200&q=80',
            dimensions: m.dimensions || '1600 × 1000',
            createdAt: m.createdAt || '2026-11-20',
          }));
          setMediaList(mapped);
        }
      } catch (err) {
        console.debug('CMS media api fallback to local mock', err);
      }

      // 2. Load Draft (M04)
      try {
        const draftRes = await apiRequest<any>('/api/v1/cms/home/draft', {
          headers: csrfToken ? { 'X-CSRF-Token': csrfToken } : undefined,
        });
        if (draftRes.ok && draftRes.data) {
          const secs: any[] = Array.isArray(draftRes.data.sections)
            ? draftRes.data.sections
            : [];
          const heroSec = secs.find((s) => s.type === 'HERO' || s.id === 'sec_hero');
          const promoSec = secs.find(
            (s) => s.type === 'PROMO_COLLECTION' || s.id === 'sec_promo'
          );
          const storySec = secs.find(
            (s) => s.type === 'BRAND_STORY' || s.id === 'sec_story'
          );
          setDraft((prev) => ({
            ...prev,
            draftId: draftRes.data.draftId || prev.draftId,
            draftVersion: draftRes.data.version ?? prev.draftVersion,
            heroBanner: heroSec
              ? {
                  ...prev.heroBanner,
                  badge: heroSec.badge ?? prev.heroBanner.badge,
                  headline:
                    heroSec.headline ?? heroSec.title ?? prev.heroBanner.headline,
                  subline:
                    heroSec.subline ?? heroSec.description ?? prev.heroBanner.subline,
                  primaryCtaLabel:
                    heroSec.cta?.label ?? prev.heroBanner.primaryCtaLabel,
                  primaryCtaLink: heroSec.cta?.href ?? prev.heroBanner.primaryCtaLink,
                  secondaryCtaLabel:
                    heroSec.secondaryCtaLabel ?? prev.heroBanner.secondaryCtaLabel,
                  secondaryCtaLink:
                    heroSec.secondaryCtaLink ?? prev.heroBanner.secondaryCtaLink,
                  backgroundImageUrl:
                    heroSec.backgroundUrl ??
                    heroSec.imageUrl ??
                    prev.heroBanner.backgroundImageUrl,
                }
              : prev.heroBanner,
            promoCollection: promoSec
              ? {
                  ...prev.promoCollection,
                  tag: promoSec.tag ?? prev.promoCollection.tag,
                  title: promoSec.title ?? prev.promoCollection.title,
                  description: promoSec.description ?? prev.promoCollection.description,
                  ctaText: promoSec.ctaText ?? prev.promoCollection.ctaText,
                  ctaLink: promoSec.ctaLink ?? prev.promoCollection.ctaLink,
                  items: Array.isArray(promoSec.items)
                    ? promoSec.items
                    : prev.promoCollection.items,
                }
              : prev.promoCollection,
            brandStory: storySec
              ? {
                  ...prev.brandStory,
                  tag: storySec.tag ?? prev.brandStory.tag,
                  title: storySec.title ?? prev.brandStory.title,
                  quote: storySec.quote ?? prev.brandStory.quote,
                  body: storySec.body ?? prev.brandStory.body,
                  backgroundImageUrl:
                    storySec.backgroundImageUrl ?? prev.brandStory.backgroundImageUrl,
                }
              : prev.brandStory,
          }));
        }
      } catch (err) {
        console.debug('CMS draft api fallback to local mock', err);
      }

      // 3. Load Revisions (M09)
      try {
        const revRes = await apiRequest<{ items: any[]; publicationVersion?: number }>(
          '/api/v1/cms/home/revisions',
          {
            headers: csrfToken ? { 'X-CSRF-Token': csrfToken } : undefined,
          }
        );
        if (revRes.ok && revRes.data) {
          if (typeof revRes.data.publicationVersion === 'number') {
            setDraft((prev) => ({
              ...prev,
              publishedVersion: revRes.data!.publicationVersion!,
            }));
          }
          if (revRes.data.items && revRes.data.items.length > 0) {
            const mappedRevs: HomeRevision[] = revRes.data.items.map(
              (r: any, idx: number) => ({
                revisionId: r.revisionId || `rev_${idx}`,
                publicationId: r.publicationId || `pub_${idx}`,
                version:
                  r.version ||
                  (revRes.data?.publicationVersion
                    ? revRes.data.publicationVersion - idx
                    : 1),
                status: idx === 0 ? 'PUBLISHED' : 'ARCHIVED',
                publishedAt: r.createdAt || r.published_at || '2026-11-20',
                publishedBy: r.publishedBy || 'Quản lý hệ thống',
                changeSummary:
                  r.changeSummary ||
                  `Phiên bản xuất bản thứ ${revRes.data?.publicationVersion || 1}`,
              })
            );
            setRevisions(mappedRevs);
          }
        }
      } catch (err) {
        console.debug('CMS revisions api fallback to local mock', err);
      }
    }

    loadData();
  }, [csrfToken]);

  // ==================== TAB 1: MEDIA ACTIONS ====================

  const handleCopyUrl = (item: MediaAsset) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(item.url);
    }
    setCopiedMediaId(item.id);
    notify(`Đã sao chép liên kết ảnh: ${item.fileName}`);
    setTimeout(() => {
      setCopiedMediaId(null);
    }, 2200);
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setUploadFile(file);
      setUploadFileName(file.name);
      setUploadSizeBytes(file.size);
      if (!uploadAltText) {
        setUploadAltText(file.name.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' '));
      }
      const reader = new FileReader();
      reader.onload = (ev) => {
        setUploadPreviewUrl(ev.target?.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadFileName.trim()) {
      notify('Vui lòng nhập tên tệp đa phương tiện.', 'error');
      return;
    }

    setIsUploading(true);
    const contentType = uploadFile?.type || 'image/webp';
    const size = uploadSizeBytes || 350000;
    const formattedSize = `${Math.round(size / 1024)} KB`;

    try {
      let finalPublicUrl = uploadPreviewUrl;
      let mediaId = `med_${Date.now()}`;
      let driveFileId = '';

      const driveRes = await apiRequest<{
        mediaId: string;
        driveFileId: string;
        publicUrl: string;
        status: string;
      }>('/api/v1/cms/media/upload-drive', {
        method: 'POST',
        csrfToken,
        body: {
          fileName: uploadFileName,
          contentType,
          base64Data: uploadPreviewUrl,
          alt: uploadAltText || uploadFileName,
          source: uploadSource || 'Google Drive Upload',
        },
      });

      if (driveRes.ok && driveRes.data?.publicUrl) {
        mediaId = driveRes.data.mediaId;
        finalPublicUrl = driveRes.data.publicUrl;
        driveFileId = driveRes.data.driveFileId;
      } else {
        const initRes = await apiRequest<{ mediaId: string; uploadUrl?: string }>(
          '/api/v1/cms/media/uploads',
          {
            method: 'POST',
            csrfToken,
            body: {
              fileName: uploadFileName,
              contentType,
              sizeBytes: size,
              alt: uploadAltText || uploadFileName,
              source: uploadSource,
            },
          }
        );

        if (initRes.ok && initRes.data?.mediaId) {
          mediaId = initRes.data.mediaId;
          await apiRequest(`/api/v1/cms/media/${mediaId}/complete`, {
            method: 'POST',
            csrfToken,
          });
        }
      }

      const newAsset: MediaAsset = {
        id: mediaId,
        fileName: uploadFileName,
        contentType,
        sizeBytes: size,
        formattedSize,
        alt: uploadAltText || uploadFileName,
        source: driveFileId ? 'Google Drive' : uploadSource,
        status: 'READY',
        url:
          finalPublicUrl ||
          'https://images.unsplash.com/photo-1576092768241-dec231879fc3?auto=format&fit=crop&w=1200&q=80',
        dimensions: '1920 × 1080',
        createdAt: new Date().toISOString().replace('T', ' ').substring(0, 16),
      };

      setMediaList((prev) => [newAsset, ...prev]);
      notify(`Đã lưu trữ hình ảnh ${uploadFileName} lên Google Drive`);
      setUploadModalOpen(false);
      setUploadFile(null);
      setUploadPreviewUrl('');
      setUploadFileName('');
      setUploadAltText('');
      setUploadSizeBytes(0);
    } catch {
      notify('Lỗi khi tải tệp lên máy chủ. Đã lưu bộ nhớ tạm cục bộ.', 'info');
      const fallbackAsset: MediaAsset = {
        id: `med_${Date.now()}`,
        fileName: uploadFileName,
        contentType,
        sizeBytes: size,
        formattedSize,
        alt: uploadAltText || uploadFileName,
        source: uploadSource,
        status: 'READY',
        url:
          uploadPreviewUrl ||
          'https://images.unsplash.com/photo-1576092768241-dec231879fc3?auto=format&fit=crop&w=1200&q=80',
        dimensions: '1920 × 1080',
        createdAt: new Date().toISOString().replace('T', ' ').substring(0, 16),
      };
      setMediaList((prev) => [fallbackAsset, ...prev]);
      setUploadModalOpen(false);
    } finally {
      setIsUploading(false);
    }
  };

  const handleDeleteMedia = (id: string) => {
    setMediaList((prev) => prev.filter((m) => m.id !== id));
    notify('Đã xóa tài nguyên hình ảnh.', 'info');
    setDeleteMediaModal(null);
  };

  const filteredMedia = mediaList.filter((m) => {
    const matchesSearch =
      m.fileName.toLowerCase().includes(searchMedia.toLowerCase()) ||
      m.alt.toLowerCase().includes(searchMedia.toLowerCase()) ||
      m.source.toLowerCase().includes(searchMedia.toLowerCase());
    const matchesStatus =
      mediaFilterStatus === 'ALL' || m.status === mediaFilterStatus;
    return matchesSearch && matchesStatus;
  });

  // ==================== TAB 2: DRAFT ACTIONS ====================

  // M05: Save Draft
  const handleSaveDraft = async () => {
    setIsSavingDraft(true);
    const nextVer = draft.draftVersion + 1;
    try {
      const sections = [
        {
          id: 'sec_hero',
          type: 'HERO',
          badge: draft.heroBanner.badge,
          headline: draft.heroBanner.headline,
          subline: draft.heroBanner.subline,
          cta: {
            label: draft.heroBanner.primaryCtaLabel,
            href: draft.heroBanner.primaryCtaLink,
          },
          secondaryCtaLabel: draft.heroBanner.secondaryCtaLabel,
          secondaryCtaLink: draft.heroBanner.secondaryCtaLink,
          backgroundUrl: draft.heroBanner.backgroundImageUrl,
        },
        {
          id: 'sec_promo',
          type: 'PROMO_COLLECTION',
          tag: draft.promoCollection.tag,
          title: draft.promoCollection.title,
          description: draft.promoCollection.description,
          ctaText: draft.promoCollection.ctaText,
          ctaLink: draft.promoCollection.ctaLink,
          items: draft.promoCollection.items,
        },
        {
          id: 'sec_story',
          type: 'BRAND_STORY',
          tag: draft.brandStory.tag,
          title: draft.brandStory.title,
          quote: draft.brandStory.quote,
          body: draft.brandStory.body,
          backgroundImageUrl: draft.brandStory.backgroundImageUrl,
        },
      ];

      const res = await apiRequest('/api/v1/cms/home/draft', {
        method: 'PUT',
        csrfToken,
        body: {
          expectedVersion: draft.draftVersion,
          sections,
        },
      });

      if (!res.ok) {
        notify(res.error?.message || 'Không thể lưu bản nháp CMS.', 'error');
        return;
      }

      const updatedVersion = res.data?.version || nextVer;
      setDraft((prev) => ({
        ...prev,
        draftVersion: updatedVersion,
        updatedAt: new Date().toISOString().replace('T', ' ').substring(0, 16),
      }));
      notify(`Đã lưu bản nháp v${updatedVersion}`);
    } catch {
      notify('Lỗi kết nối khi lưu bản nháp CMS.', 'error');
    } finally {
      setIsSavingDraft(false);
    }
  };

  // M06: Create Preview Session
  const handleOpenPreview = async () => {
    try {
      await apiRequest('/api/v1/cms/home/preview-sessions', {
        method: 'POST',
        csrfToken,
        body: {
          draftVersion: draft.draftVersion,
        },
      });
    } catch (err) {
      console.debug('Preview session call fallback', err);
    }
    setPreviewModalOpen(true);
  };

  // M07 / M08: Publish Live
  const handlePublishLive = async () => {
    setIsPublishing(true);
    setPublishSuccessBanner(null);
    const nextPubVer = draft.publishedVersion + 1;

    try {
      const res = await apiRequest('/api/v1/cms/home/publications', {
        method: 'POST',
        csrfToken,
        body: {
          draftVersion: draft.draftVersion,
          publishAt: null,
        },
      });

      if (!res.ok) {
        notify(res.error?.message || 'Không thể xuất bản bản nháp lên trang chủ.', 'error');
        return;
      }

      const newRevId =
        res.data?.revisionId || `rev_${Math.random().toString(36).substring(2, 9)}`;

      setDraft((prev) => ({
        ...prev,
        publishedVersion: nextPubVer,
      }));

      const newRevisionRecord: HomeRevision = {
        revisionId: newRevId,
        publicationId: res.data?.publicationId || `pub_v${nextPubVer}`,
        version: nextPubVer,
        status: 'PUBLISHED',
        publishedAt: new Date().toISOString().replace('T', ' ').substring(0, 16),
        publishedBy: 'Quản trị viên (Hiện tại)',
        changeSummary: `Xuất bản Hero: "${draft.heroBanner.headline.substring(0, 40)}..."`,
        sectionsSnapshot: { ...draft },
      };

      setRevisions((prev) => [
        newRevisionRecord,
        ...prev.map((r) =>
          r.status === 'PUBLISHED' ? { ...r, status: 'ARCHIVED' as const } : r
        ),
      ]);

      const successMsg = `Phiên bản v${nextPubVer} đã được xuất bản lên trang chủ.`;
      setPublishSuccessBanner(successMsg);
      notify(successMsg, 'success');
    } catch {
      notify('Lỗi kết nối khi xuất bản trang chủ.', 'error');
    } finally {
      setIsPublishing(false);
    }
  };

  // Add / Edit Featured Tea Item in Promo Collection
  const handleSaveFeaturedItem = (item: FeaturedTeaItem, isNew: boolean) => {
    if (isNew) {
      setDraft((prev) => ({
        ...prev,
        promoCollection: {
          ...prev.promoCollection,
          items: [...prev.promoCollection.items, item],
        },
      }));
      notify(`Đã thêm món trà "${item.name}" vào bộ sưu tập trang chủ.`);
    } else {
      setDraft((prev) => ({
        ...prev,
        promoCollection: {
          ...prev.promoCollection,
          items: prev.promoCollection.items.map((i) => (i.id === item.id ? item : i)),
        },
      }));
      notify(`Đã cập nhật thông tin món trà "${item.name}".`);
    }
    setEditItemModal(null);
  };

  const handleDeleteFeaturedItem = (itemId: string) => {
    setDraft((prev) => ({
      ...prev,
      promoCollection: {
        ...prev.promoCollection,
        items: prev.promoCollection.items.filter((i) => i.id !== itemId),
      },
    }));
    notify('Đã gỡ món trà khỏi danh mục nổi bật.');
  };

  // ==================== TAB 3: ROLLBACK ACTIONS (M10) ====================

  const handleExecuteRollback = async () => {
    if (!rollbackModal) return;
    setIsRollingBack(true);

    try {
      const res = await apiRequest<{ publicationVersion?: number }>(
        '/api/v1/cms/home/rollbacks',
        {
          method: 'POST',
          csrfToken,
          body: {
            revisionId: rollbackModal.revisionId,
            expectedPublicationVersion: draft.publishedVersion,
            reason: rollbackReason,
          },
        }
      );

      if (!res.ok) {
        notify(res.error?.message || 'Không thể khôi phục phiên bản trang chủ.', 'error');
        return;
      }

      const nextPubVer = res.data?.publicationVersion ?? draft.publishedVersion + 1;
      setDraft((prev) => ({
        ...prev,
        publishedVersion: nextPubVer,
      }));

      const rollbackRecord: HomeRevision = {
        revisionId: rollbackModal.revisionId,
        publicationId: `pub_v${nextPubVer}_rollback`,
        version: nextPubVer,
        status: 'PUBLISHED',
        publishedAt: new Date().toISOString().replace('T', ' ').substring(0, 16),
        publishedBy: 'Quản trị viên (Rollback)',
        changeSummary: `Phục hồi về Revision v${rollbackModal.version} (${rollbackModal.revisionId}): ${rollbackReason}`,
      };

      setRevisions((prev) => [
        rollbackRecord,
        ...prev.map((r) =>
          r.status === 'PUBLISHED' ? { ...r, status: 'ARCHIVED' as const } : r
        ),
      ]);

      notify(`Đã khôi phục trang chủ về phiên bản v${rollbackModal.version}`);
      setRollbackModal(null);
    } catch {
      notify('Lỗi kết nối khi khôi phục phiên bản.', 'error');
    } finally {
      setIsRollingBack(false);
    }
  };

  const inputClass =
    'w-full px-3.5 py-2.5 bg-swiss-surface rounded-xl border border-swiss-border text-xs text-swiss-dark focus:outline-none focus:border-swiss-dark transition-colors duration-150';

  // ==================== RENDER UI ====================

  return (
    <div className="space-y-6">
      {/* HEADER SECTION */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-swiss-border pb-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-swiss-secondary">
            <span className="px-2.5 py-0.5 rounded-full bg-swiss-sand text-swiss-dark font-medium">
              Content Studio
            </span>
            <span>·</span>
            <span>Trang chủ &amp; đa phương tiện</span>
          </div>
          <h1 className="font-brand text-2xl sm:text-[28px] leading-tight text-swiss-dark font-normal">
            Quản trị CMS &amp; Giao diện trang chủ
          </h1>
          <p className="text-xs text-swiss-secondary">
            Biên tập nội dung trang chủ, quản lý thư viện ảnh Google Drive và lịch sử xuất bản.
          </p>
        </div>

        {/* Global Action / Status Pill */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-swiss-surface border border-swiss-border text-xs tabular-nums">
            <span className="flex items-center gap-1.5 font-medium text-emerald-700">
              <span className="w-2 h-2 rounded-full bg-emerald-600" />
              <span>Live v{draft.publishedVersion}</span>
            </span>
            <span className="text-swiss-border">|</span>
            <span className="font-medium text-amber-800">Nháp v{draft.draftVersion}</span>
          </div>

          {activeTab === 'media' && (
            <button
              type="button"
              onClick={() => setUploadModalOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 bg-swiss-dark hover:bg-swiss-pine text-white rounded-xl text-xs font-medium transition-colors duration-150"
            >
              <Upload className="w-4 h-4" strokeWidth={1.5} />
              <span>Tải ảnh mới</span>
            </button>
          )}

          {activeTab === 'draft' && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleOpenPreview}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-swiss-surface hover:bg-swiss-sand border border-swiss-border rounded-xl text-xs font-medium text-swiss-dark transition-colors duration-150"
                title="Xem trước toàn cảnh trên cửa sổ riêng"
              >
                <Eye className="w-4 h-4 text-swiss-pine" strokeWidth={1.5} />
                <span>Xem toàn cảnh</span>
              </button>
              <button
                type="button"
                onClick={handleSaveDraft}
                disabled={isSavingDraft}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-swiss-surface hover:bg-swiss-sand border border-swiss-border rounded-xl text-xs font-medium text-swiss-dark transition-colors duration-150 disabled:opacity-50"
              >
                <FileText className="w-4 h-4 text-swiss-secondary" strokeWidth={1.5} />
                <span>{isSavingDraft ? 'Đang lưu...' : 'Lưu bản nháp'}</span>
              </button>
              <button
                type="button"
                onClick={handlePublishLive}
                disabled={isPublishing}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-swiss-dark hover:bg-swiss-pine text-white rounded-xl text-xs font-medium transition-colors duration-150 disabled:opacity-50"
              >
                <Send className="w-4 h-4" strokeWidth={1.5} />
                <span>{isPublishing ? 'Đang xuất bản...' : 'Xuất bản trực tiếp'}</span>
              </button>
            </div>
          )}

          {activeTab === 'revisions' && (
            <span className="text-xs text-swiss-secondary font-medium px-3 py-1.5 bg-swiss-surface rounded-xl border border-swiss-border tabular-nums">
              {revisions.length} phiên bản đã lưu
            </span>
          )}
        </div>
      </div>

      {/* PUBLISH SUCCESS BANNER */}
      {publishSuccessBanner && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <CheckCircle className="w-4 h-4 text-emerald-700 flex-shrink-0" strokeWidth={1.5} />
            <span className="text-xs font-medium">{publishSuccessBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setPublishSuccessBanner(null)}
            className="p-1 rounded-lg hover:bg-emerald-100 text-emerald-700 transition-colors duration-150"
            aria-label="Đóng thông báo"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>
      )}

      {/* TOP NAVIGATION TABS (LUCIAN SLIDING TABS #039) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <LucianSlidingTabs
          ariaLabel="Phân hệ quản trị CMS"
          value={activeTab}
          onChange={setActiveTab}
          tabs={[
            { id: 'draft', label: 'Biên tập giao diện' },
            { id: 'media', label: 'Kho đa phương tiện' },
            { id: 'revisions', label: 'Lịch sử & Phục hồi' },
          ]}
        />
        <span className="text-xs text-swiss-secondary tabular-nums">
          {activeTab === 'draft'
            ? `Bản nháp v${draft.draftVersion} · Cập nhật ${draft.updatedAt}`
            : activeTab === 'media'
            ? `${mediaList.length} tài nguyên ảnh`
            : `${revisions.length} bản xuất bản`}
        </span>
      </div>

      {/* ========================================================= */}
      {/* TAB 1: MEDIA ASSETS LIBRARY (M01, M02, M03)               */}
      {/* ========================================================= */}
      {activeTab === 'media' && (
        <div className="space-y-5">
          {/* Controls Bar: Search, Status Filter, View Toggle */}
          <div className="bg-swiss-surface p-4 rounded-2xl border border-swiss-border flex flex-col md:flex-row items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 w-full md:w-auto flex-1">
              {/* Search box */}
              <div className="relative flex-1 min-w-[220px] max-w-md">
                <Search
                  className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-swiss-secondary"
                  strokeWidth={1.5}
                />
                <input
                  type="text"
                  placeholder="Tìm theo tên tệp, alt text, vị trí"
                  value={searchMedia}
                  onChange={(e) => setSearchMedia(e.target.value)}
                  className="w-full pl-9 pr-8 py-2 bg-swiss-canvas rounded-xl border border-swiss-border text-xs text-swiss-dark focus:outline-none focus:border-swiss-dark transition-colors duration-150"
                />
                {searchMedia && (
                  <button
                    type="button"
                    onClick={() => setSearchMedia('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-swiss-secondary hover:text-swiss-dark"
                    aria-label="Xóa tìm kiếm"
                  >
                    <X className="w-4 h-4" strokeWidth={1.5} />
                  </button>
                )}
              </div>

              {/* Status Filter */}
              <div className="flex items-center gap-1 bg-swiss-canvas p-1 rounded-xl border border-swiss-border">
                <button
                  type="button"
                  onClick={() => setMediaFilterStatus('ALL')}
                  className={`px-3 py-1 text-xs rounded-lg transition-colors duration-150 tabular-nums ${
                    mediaFilterStatus === 'ALL'
                      ? 'bg-swiss-surface text-swiss-dark font-medium'
                      : 'text-swiss-secondary hover:text-swiss-dark'
                  }`}
                >
                  Tất cả ({mediaList.length})
                </button>
                <button
                  type="button"
                  onClick={() => setMediaFilterStatus('READY')}
                  className={`px-3 py-1 text-xs rounded-lg transition-colors duration-150 ${
                    mediaFilterStatus === 'READY'
                      ? 'bg-swiss-surface text-emerald-700 font-medium'
                      : 'text-swiss-secondary hover:text-swiss-dark'
                  }`}
                >
                  Sẵn sàng
                </button>
                <button
                  type="button"
                  onClick={() => setMediaFilterStatus('PENDING_UPLOAD')}
                  className={`px-3 py-1 text-xs rounded-lg transition-colors duration-150 ${
                    mediaFilterStatus === 'PENDING_UPLOAD'
                      ? 'bg-swiss-surface text-amber-800 font-medium'
                      : 'text-swiss-secondary hover:text-swiss-dark'
                  }`}
                >
                  Chờ xác thực
                </button>
              </div>
            </div>

            {/* View Mode Toggle */}
            <div className="flex items-center gap-1 self-end md:self-auto bg-swiss-canvas p-1 rounded-xl border border-swiss-border">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`p-1.5 rounded-lg text-xs transition-colors duration-150 ${
                  viewMode === 'grid'
                    ? 'bg-swiss-surface text-swiss-dark'
                    : 'text-swiss-secondary hover:text-swiss-dark'
                }`}
                title="Dạng lưới"
                aria-label="Hiển thị dạng lưới"
              >
                <Layers className="w-4 h-4" strokeWidth={1.5} />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`p-1.5 rounded-lg text-xs transition-colors duration-150 ${
                  viewMode === 'list'
                    ? 'bg-swiss-surface text-swiss-dark'
                    : 'text-swiss-secondary hover:text-swiss-dark'
                }`}
                title="Dạng danh sách"
                aria-label="Hiển thị dạng danh sách"
              >
                <FileText className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>
          </div>

          {/* GRID VIEW */}
          {viewMode === 'grid' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {filteredMedia.map((item) => (
                <div
                  key={item.id}
                  className="group bg-swiss-surface rounded-2xl border border-swiss-border overflow-hidden hover:border-swiss-dark/30 transition-colors duration-150 flex flex-col justify-between"
                >
                  {/* Thumbnail Container */}
                  <div className="relative aspect-[16/10] bg-swiss-sand overflow-hidden">
                    <img
                      src={item.url}
                      alt={item.alt}
                      className="w-full h-full object-cover"
                      loading="lazy"
                    />
                    <div className="absolute top-2 left-2">
                      <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-black/65 text-white">
                        {item.source}
                      </span>
                    </div>
                    <div className="absolute top-2 right-2">
                      <span
                        className={`text-xs font-medium px-2 py-0.5 rounded-full ${
                          item.status === 'READY'
                            ? 'bg-emerald-700/90 text-white'
                            : 'bg-amber-700/90 text-white'
                        }`}
                      >
                        {item.status === 'READY' ? 'Sẵn sàng' : 'Chờ xử lý'}
                      </span>
                    </div>

                    {/* Quick Hover Overlay */}
                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity duration-150 flex items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => setPreviewMediaModal(item)}
                        className="p-2 bg-swiss-surface rounded-full text-swiss-dark hover:bg-swiss-sand transition-colors duration-150"
                        title="Xem ảnh gốc"
                        aria-label={`Xem ${item.fileName}`}
                      >
                        <Eye className="w-4 h-4" strokeWidth={1.5} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCopyUrl(item)}
                        className="p-2 bg-swiss-surface rounded-full text-swiss-dark hover:bg-swiss-sand transition-colors duration-150"
                        title="Sao chép URL"
                        aria-label={`Sao chép URL ${item.fileName}`}
                      >
                        {copiedMediaId === item.id ? (
                          <Check className="w-4 h-4 text-emerald-700" strokeWidth={1.5} />
                        ) : (
                          <Copy className="w-4 h-4" strokeWidth={1.5} />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Card Info */}
                  <div className="p-4 space-y-2 flex-1 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between text-xs text-swiss-secondary mb-1 tabular-nums">
                        <span>{item.dimensions || 'Ảnh chuẩn'}</span>
                        <span>{item.formattedSize}</span>
                      </div>
                      <h3
                        className="text-xs font-semibold text-swiss-dark truncate"
                        title={item.fileName}
                      >
                        {item.fileName}
                      </h3>
                      <p
                        className="text-xs text-swiss-secondary line-clamp-1 mt-0.5"
                        title={item.alt}
                      >
                        {item.alt}
                      </p>
                    </div>

                    {/* Footer Actions */}
                    <div className="pt-2 border-t border-swiss-border flex items-center justify-between text-xs">
                      <button
                        type="button"
                        onClick={() => handleCopyUrl(item)}
                        className="inline-flex items-center gap-1.5 text-xs text-swiss-secondary hover:text-swiss-dark transition-colors duration-150 font-medium"
                      >
                        {copiedMediaId === item.id ? (
                          <>
                            <Check className="w-4 h-4 text-emerald-700" strokeWidth={1.5} />
                            <span className="text-emerald-700">Đã sao chép</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-4 h-4" strokeWidth={1.5} />
                            <span>Sao chép URL</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => setDeleteMediaModal(item)}
                        className="p-1.5 rounded-lg text-swiss-secondary hover:text-rose-700 hover:bg-rose-50 transition-colors duration-150"
                        title="Xóa tài nguyên"
                        aria-label={`Xóa ${item.fileName}`}
                      >
                        <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* LIST VIEW */}
          {viewMode === 'list' && (
            <div className="bg-swiss-surface rounded-2xl border border-swiss-border overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-swiss-canvas text-swiss-secondary text-xs border-b border-swiss-border">
                    <tr>
                      <th className="py-3 px-4 font-medium">Tệp &amp; Xem trước</th>
                      <th className="py-3 px-4 font-medium">Mô tả / Alt Text</th>
                      <th className="py-3 px-4 font-medium">Vị trí phân bổ</th>
                      <th className="py-3 px-4 font-medium">Kích thước</th>
                      <th className="py-3 px-4 font-medium">Trạng thái</th>
                      <th className="py-3 px-4 font-medium text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-swiss-border">
                    {filteredMedia.map((item) => (
                      <tr
                        key={item.id}
                        className="hover:bg-swiss-canvas/50 transition-colors duration-150"
                      >
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            <img
                              src={item.url}
                              alt={item.alt}
                              className="w-12 h-10 object-cover rounded-lg border border-swiss-border bg-swiss-sand flex-shrink-0 cursor-pointer"
                              onClick={() => setPreviewMediaModal(item)}
                            />
                            <div className="truncate max-w-[200px]">
                              <p className="font-semibold text-swiss-dark truncate">
                                {item.fileName}
                              </p>
                              <span className="text-xs text-swiss-secondary font-mono tabular-nums">
                                {item.dimensions}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-swiss-dark text-xs max-w-xs truncate">
                          {item.alt}
                        </td>
                        <td className="py-3 px-4">
                          <span className="text-xs font-medium px-2.5 py-0.5 rounded-full bg-swiss-sand text-swiss-dark">
                            {item.source}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-swiss-secondary text-xs tabular-nums">
                          {item.formattedSize}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`text-xs font-medium px-2.5 py-0.5 rounded-full border ${
                              item.status === 'READY'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-amber-50 text-amber-800 border-amber-200'
                            }`}
                          >
                            {item.status === 'READY' ? 'Sẵn sàng' : 'Chờ xử lý'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => handleCopyUrl(item)}
                              className="px-3 py-1.5 rounded-lg border border-swiss-border bg-swiss-canvas hover:bg-swiss-sand text-swiss-dark text-xs font-medium transition-colors duration-150"
                            >
                              {copiedMediaId === item.id ? 'Đã sao chép' : 'Sao chép URL'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteMediaModal(item)}
                              className="p-1.5 rounded-lg text-swiss-secondary hover:text-rose-700 hover:bg-rose-50 transition-colors duration-150"
                              aria-label={`Xóa ${item.fileName}`}
                            >
                              <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {filteredMedia.length === 0 && (
            <div className="bg-swiss-surface p-12 text-center rounded-2xl border border-dashed border-swiss-border text-swiss-secondary space-y-3">
              <ImageIcon className="w-8 h-8 mx-auto text-swiss-secondary/60" strokeWidth={1.5} />
              <p className="text-sm font-medium">
                Không tìm thấy tài nguyên đa phương tiện phù hợp
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchMedia('');
                  setMediaFilterStatus('ALL');
                }}
                className="text-xs text-swiss-dark underline"
              >
                Đặt lại bộ lọc tìm kiếm
              </button>
            </div>
          )}
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 2: HOMEPAGE SPLIT VISUAL BUILDER                      */}
      {/* ========================================================= */}
      {activeTab === 'draft' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* LEFT COLUMN: ACCORDION INSPECTOR */}
          <div className="xl:col-span-5 space-y-4">
            {/* Quick Helper Banner */}
            <div className="bg-swiss-surface border border-swiss-border rounded-2xl p-4 flex items-center justify-between text-xs text-swiss-secondary">
              <span className="flex items-center gap-2 text-swiss-dark font-medium">
                <Sliders className="w-4 h-4 text-swiss-pine" strokeWidth={1.5} />
                <span>Trình biên tập 3 khối giao diện</span>
              </span>
              <span className="text-xs text-swiss-secondary tabular-nums">
                Cập nhật: {draft.updatedAt}
              </span>
            </div>

            {/* ACCORDION 1: HERO BANNER */}
            <div
              className={`bg-swiss-surface rounded-2xl border overflow-hidden transition-colors duration-150 ${
                activeSection === 'hero'
                  ? 'border-swiss-dark'
                  : 'border-swiss-border hover:border-swiss-dark/40'
              }`}
            >
              <button
                type="button"
                onClick={() =>
                  setActiveSection(activeSection === 'hero' ? null : 'hero')
                }
                className="w-full p-4 flex items-center justify-between text-left hover:bg-swiss-canvas/60 transition-colors duration-150"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-medium tabular-nums flex-shrink-0 ${
                      activeSection === 'hero'
                        ? 'bg-swiss-dark text-white'
                        : 'bg-swiss-sand text-swiss-dark'
                    }`}
                  >
                    1
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-swiss-dark">
                      Banner chính đầu trang
                    </h3>
                    <p className="text-xs text-swiss-secondary line-clamp-1">
                      {draft.heroBanner.headline || 'Tiêu đề lớn mở đầu trang chủ'}
                    </p>
                  </div>
                </div>
                {activeSection === 'hero' ? (
                  <ChevronUp className="w-4 h-4 text-swiss-dark flex-shrink-0" strokeWidth={1.5} />
                ) : (
                  <ChevronDown className="w-4 h-4 text-swiss-secondary flex-shrink-0" strokeWidth={1.5} />
                )}
              </button>

              {activeSection === 'hero' && (
                <div className="p-4 sm:p-5 border-t border-swiss-border bg-swiss-canvas/40 space-y-4 text-xs">
                  <div>
                    <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                      Nhãn mở đầu (Eyebrow tag)
                    </label>
                    <input
                      type="text"
                      value={draft.heroBanner.badge}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          heroBanner: { ...draft.heroBanner, badge: e.target.value },
                        })
                      }
                      className={inputClass}
                      placeholder="VÉRITÉ Tea · Bộ sưu tập mùa thu"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                      Tiêu đề lớn nổi bật *
                    </label>
                    <input
                      type="text"
                      value={draft.heroBanner.headline}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          heroBanner: { ...draft.heroBanner, headline: e.target.value },
                        })
                      }
                      className={`${inputClass} font-medium`}
                      placeholder="Sự chuẩn mực tối giản trong nghệ thuật thưởng trà."
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                      Đoạn giới thiệu ngắn *
                    </label>
                    <textarea
                      rows={2}
                      value={draft.heroBanner.subline}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          heroBanner: { ...draft.heroBanner, subline: e.target.value },
                        })
                      }
                      className={`${inputClass} leading-relaxed`}
                      placeholder="Không hương liệu. Không chi tiết thừa..."
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                        Tên nút CTA
                      </label>
                      <input
                        type="text"
                        value={draft.heroBanner.primaryCtaLabel}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            heroBanner: {
                              ...draft.heroBanner,
                              primaryCtaLabel: e.target.value,
                            },
                          })
                        }
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                        Đường dẫn đích
                      </label>
                      <input
                        type="text"
                        value={draft.heroBanner.primaryCtaLink}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            heroBanner: {
                              ...draft.heroBanner,
                              primaryCtaLink: e.target.value,
                            },
                          })
                        }
                        className={`${inputClass} font-mono`}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                      Hình ảnh nền Banner
                    </label>
                    <div className="flex gap-2 items-center">
                      <div className="w-12 h-10 rounded-lg overflow-hidden bg-swiss-sand flex-shrink-0 border border-swiss-border">
                        <img
                          src={draft.heroBanner.backgroundImageUrl}
                          alt="Hero thumbnail"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <input
                        type="text"
                        value={draft.heroBanner.backgroundImageUrl}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            heroBanner: {
                              ...draft.heroBanner,
                              backgroundImageUrl: e.target.value,
                            },
                          })
                        }
                        className={`${inputClass} flex-1 font-mono`}
                        placeholder="https://..."
                      />
                      <button
                        type="button"
                        onClick={() => setMediaPickerTarget('hero')}
                        className="px-3 py-2.5 bg-swiss-sand hover:bg-swiss-border rounded-xl text-xs font-medium text-swiss-dark flex items-center gap-1.5 transition-colors duration-150 whitespace-nowrap"
                        title="Chọn ảnh từ Thư viện Media"
                      >
                        <ImageIcon className="w-4 h-4 text-swiss-pine" strokeWidth={1.5} />
                        <span>Thư viện</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* ACCORDION 2: FEATURED TEAS & PROMOTIONS */}
            <div
              className={`bg-swiss-surface rounded-2xl border overflow-hidden transition-colors duration-150 ${
                activeSection === 'collection'
                  ? 'border-swiss-dark'
                  : 'border-swiss-border hover:border-swiss-dark/40'
              }`}
            >
              <button
                type="button"
                onClick={() =>
                  setActiveSection(activeSection === 'collection' ? null : 'collection')
                }
                className="w-full p-4 flex items-center justify-between text-left hover:bg-swiss-canvas/60 transition-colors duration-150"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-medium tabular-nums flex-shrink-0 ${
                      activeSection === 'collection'
                        ? 'bg-swiss-dark text-white'
                        : 'bg-swiss-sand text-swiss-dark'
                    }`}
                  >
                    2
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-swiss-dark">
                      Bộ sưu tập món trà Signature
                    </h3>
                    <p className="text-xs text-swiss-secondary line-clamp-1 tabular-nums">
                      {draft.promoCollection.title} ({draft.promoCollection.items.length} món)
                    </p>
                  </div>
                </div>
                {activeSection === 'collection' ? (
                  <ChevronUp className="w-4 h-4 text-swiss-dark flex-shrink-0" strokeWidth={1.5} />
                ) : (
                  <ChevronDown className="w-4 h-4 text-swiss-secondary flex-shrink-0" strokeWidth={1.5} />
                )}
              </button>

              {activeSection === 'collection' && (
                <div className="p-4 sm:p-5 border-t border-swiss-border bg-swiss-canvas/40 space-y-4 text-xs">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                        Nhãn bộ sưu tập
                      </label>
                      <input
                        type="text"
                        value={draft.promoCollection.tag}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            promoCollection: {
                              ...draft.promoCollection,
                              tag: e.target.value,
                            },
                          })
                        }
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                        Tiêu đề khối món
                      </label>
                      <input
                        type="text"
                        value={draft.promoCollection.title}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            promoCollection: {
                              ...draft.promoCollection,
                              title: e.target.value,
                            },
                          })
                        }
                        className={`${inputClass} font-medium`}
                      />
                    </div>
                  </div>

                  {/* List of items */}
                  <div className="space-y-2 pt-1">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-swiss-dark tabular-nums">
                        Danh sách món ghim ({draft.promoCollection.items.length})
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setEditItemModal({
                            item: {
                              id: `feat_${Date.now()}`,
                              name: '',
                              subtitle: '',
                              tag: 'Đặc sản mới',
                              price: '65.000\u00A0₫',
                              imageUrl:
                                'https://images.unsplash.com/photo-1544787219-7f47ccb76574?auto=format&fit=crop&w=600&q=80',
                              link: '/menu',
                            },
                            isNew: true,
                          })
                        }
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-swiss-dark hover:bg-swiss-pine text-white text-xs font-medium transition-colors duration-150"
                      >
                        <Plus className="w-4 h-4" strokeWidth={1.5} />
                        <span>Thêm món</span>
                      </button>
                    </div>

                    <div className="space-y-2">
                      {draft.promoCollection.items.map((item) => (
                        <div
                          key={item.id}
                          className="p-2.5 bg-swiss-surface rounded-xl border border-swiss-border flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <img
                              src={item.imageUrl}
                              alt={item.name}
                              className="w-10 h-10 rounded-lg object-cover bg-swiss-sand flex-shrink-0 border border-swiss-border"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <h4 className="text-xs font-semibold text-swiss-dark truncate">
                                  {item.name}
                                </h4>
                                <span className="text-xs px-2 py-0.5 rounded-full bg-swiss-sand text-swiss-dark font-medium whitespace-nowrap">
                                  {item.tag}
                                </span>
                              </div>
                              <p className="text-xs text-swiss-pine font-medium font-mono tabular-nums">
                                {item.price}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1 flex-shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                setEditItemModal({ item: { ...item }, isNew: false })
                              }
                              className="p-1.5 rounded-lg hover:bg-swiss-sand text-swiss-secondary hover:text-swiss-dark transition-colors duration-150"
                              title="Chỉnh sửa món"
                              aria-label={`Chỉnh sửa ${item.name}`}
                            >
                              <Edit className="w-4 h-4" strokeWidth={1.5} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteFeaturedItem(item.id)}
                              className="p-1.5 rounded-lg hover:bg-rose-50 text-swiss-secondary hover:text-rose-700 transition-colors duration-150"
                              title="Xóa khỏi trang chủ"
                              aria-label={`Xóa ${item.name}`}
                            >
                              <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* ACCORDION 3: BRAND STORY & HERITAGE */}
            <div
              className={`bg-swiss-surface rounded-2xl border overflow-hidden transition-colors duration-150 ${
                activeSection === 'story'
                  ? 'border-swiss-dark'
                  : 'border-swiss-border hover:border-swiss-dark/40'
              }`}
            >
              <button
                type="button"
                onClick={() =>
                  setActiveSection(activeSection === 'story' ? null : 'story')
                }
                className="w-full p-4 flex items-center justify-between text-left hover:bg-swiss-canvas/60 transition-colors duration-150"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-medium tabular-nums flex-shrink-0 ${
                      activeSection === 'story'
                        ? 'bg-swiss-dark text-white'
                        : 'bg-swiss-sand text-swiss-dark'
                    }`}
                  >
                    3
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-swiss-dark">
                      Câu chuyện di sản &amp; triết lý
                    </h3>
                    <p className="text-xs text-swiss-secondary line-clamp-1">
                      {draft.brandStory.title || 'Triết lý và văn hóa thưởng trà mộc'}
                    </p>
                  </div>
                </div>
                {activeSection === 'story' ? (
                  <ChevronUp className="w-4 h-4 text-swiss-dark flex-shrink-0" strokeWidth={1.5} />
                ) : (
                  <ChevronDown className="w-4 h-4 text-swiss-secondary flex-shrink-0" strokeWidth={1.5} />
                )}
              </button>

              {activeSection === 'story' && (
                <div className="p-4 sm:p-5 border-t border-swiss-border bg-swiss-canvas/40 space-y-4 text-xs">
                  <div>
                    <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                      Tiêu đề khối di sản
                    </label>
                    <input
                      type="text"
                      value={draft.brandStory.title}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          brandStory: { ...draft.brandStory, title: e.target.value },
                        })
                      }
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                      Châm ngôn triết lý
                    </label>
                    <textarea
                      rows={2}
                      value={draft.brandStory.quote}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          brandStory: { ...draft.brandStory, quote: e.target.value },
                        })
                      }
                      className={`${inputClass} font-serif leading-relaxed`}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                      Nội dung thuyết minh
                    </label>
                    <textarea
                      rows={3}
                      value={draft.brandStory.body}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          brandStory: { ...draft.brandStory, body: e.target.value },
                        })
                      }
                      className={`${inputClass} leading-relaxed`}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                      Ảnh nền khối di sản
                    </label>
                    <div className="flex gap-2 items-center">
                      <div className="w-12 h-10 rounded-lg overflow-hidden bg-swiss-sand flex-shrink-0 border border-swiss-border">
                        <img
                          src={draft.brandStory.backgroundImageUrl}
                          alt="Story thumbnail"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <input
                        type="text"
                        value={draft.brandStory.backgroundImageUrl}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            brandStory: {
                              ...draft.brandStory,
                              backgroundImageUrl: e.target.value,
                            },
                          })
                        }
                        className={`${inputClass} flex-1 font-mono`}
                        placeholder="https://..."
                      />
                      <button
                        type="button"
                        onClick={() => setMediaPickerTarget('story')}
                        className="px-3 py-2.5 bg-swiss-sand hover:bg-swiss-border rounded-xl text-xs font-medium text-swiss-dark flex items-center gap-1.5 transition-colors duration-150 whitespace-nowrap"
                        title="Chọn ảnh từ Thư viện Media"
                      >
                        <ImageIcon className="w-4 h-4 text-swiss-pine" strokeWidth={1.5} />
                        <span>Thư viện</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* RIGHT COLUMN: LIVE CANVAS PREVIEW */}
          <div className="xl:col-span-7 xl:sticky xl:top-6 space-y-3">
            {/* Canvas Header / Controls */}
            <div className="bg-swiss-surface p-3 rounded-2xl border border-swiss-border flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-600" />
                <span className="text-xs font-semibold text-swiss-dark">
                  Canvas xem trước tức thì
                </span>
              </div>

              <div className="flex items-center gap-2">
                <div className="min-w-0">
                  <LucianSlidingTabs
                    ariaLabel="Khung xem trước Desktop hoặc Mobile"
                    value={canvasDevice}
                    onChange={setCanvasDevice}
                    tabs={[
                      { id: 'desktop', label: 'Máy tính' },
                      { id: 'mobile', label: 'Điện thoại' },
                    ]}
                  />
                </div>

                <button
                  type="button"
                  onClick={handleOpenPreview}
                  className="h-10 w-10 grid place-items-center bg-swiss-canvas hover:bg-swiss-sand border border-swiss-border rounded-xl text-swiss-secondary hover:text-swiss-dark transition-colors duration-150"
                  title="Phóng to xem toàn màn hình"
                  aria-label="Phóng to xem toàn màn hình"
                >
                  <ExternalLink className="w-4 h-4" strokeWidth={1.5} />
                </button>
              </div>
            </div>

            {/* Canvas Viewport Frame */}
            <div className="bg-[#161513] rounded-2xl p-3 sm:p-5 border border-swiss-border overflow-hidden">
              <div className="flex items-center justify-between pb-3 border-b border-white/10 mb-3 text-stone-400 text-xs">
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-500/80 inline-block" />
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500/80 inline-block" />
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500/80 inline-block" />
                  <span className="ml-2 font-mono text-xs text-stone-400">verite.com.vn</span>
                </div>
                <span className="text-xs text-stone-400 font-mono tabular-nums">
                  {canvasDevice === 'desktop' ? 'Desktop · 1440px' : 'Mobile · 390px'}
                </span>
              </div>

              {/* Viewport Box */}
              <div
                className={`mx-auto transition-[max-width] duration-300 ${
                  canvasDevice === 'desktop' ? 'w-full' : 'max-w-[390px]'
                }`}
              >
                <div className="bg-[#FAF8F5] text-[#2B231D] rounded-xl overflow-hidden border border-white/15 max-h-[620px] overflow-y-auto">
                  {/* Mock Navbar */}
                  <div className="bg-white/95 px-4 py-3 border-b border-[#E8E2D8] flex items-center justify-between text-xs sticky top-0 z-10">
                    <span className="font-serif font-semibold text-[#2B231D]">VÉRITÉ</span>
                    <div className="hidden sm:flex items-center gap-4 text-xs text-[#5C534B]">
                      <span className="text-[#2B231D] font-medium">Thực đơn</span>
                      <span>Ưu đãi</span>
                      <span>Về quán</span>
                    </div>
                    <span className="text-xs font-medium px-2.5 py-0.5 rounded-full bg-[#F0EBE1] text-[#2B231D] tabular-nums">
                      Giỏ trà (0)
                    </span>
                  </div>

                  {/* 1. Hero Preview Section */}
                  <div className="relative aspect-[16/9] min-h-[220px] bg-[#1A1410] flex items-end p-5 text-white overflow-hidden">
                    <img
                      src={draft.heroBanner.backgroundImageUrl}
                      alt="Hero background"
                      className="absolute inset-0 w-full h-full object-cover opacity-60"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
                    <div className="relative z-10 space-y-2 max-w-lg">
                      <span className="text-xs font-medium px-2.5 py-0.5 rounded-full bg-white/20 text-white inline-block">
                        {draft.heroBanner.badge || 'VÉRITÉ Tea'}
                      </span>
                      <h2 className="text-base sm:text-xl font-serif font-medium leading-tight">
                        {draft.heroBanner.headline || 'Tiêu đề trang chủ'}
                      </h2>
                      <p className="text-xs text-white/85 line-clamp-2 leading-relaxed">
                        {draft.heroBanner.subline}
                      </p>
                      <div className="pt-1">
                        <span className="inline-block px-3.5 py-1.5 rounded-full bg-white text-[#2B231D] text-xs font-medium">
                          {draft.heroBanner.primaryCtaLabel || 'Khám phá menu'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* 2. Featured Teas Collection Section */}
                  <div className="p-4 sm:p-5 bg-white space-y-3 border-b border-[#E8E2D8]">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="text-xs font-medium text-[#1E3F32] block">
                          {draft.promoCollection.tag}
                        </span>
                        <h3 className="text-sm font-serif font-semibold text-[#2B231D]">
                          {draft.promoCollection.title}
                        </h3>
                      </div>
                      <span className="text-xs text-[#5C534B] underline">Xem tất cả</span>
                    </div>

                    <div
                      className={`grid gap-2.5 ${
                        canvasDevice === 'desktop' ? 'grid-cols-3' : 'grid-cols-2'
                      }`}
                    >
                      {draft.promoCollection.items
                        .slice(0, canvasDevice === 'desktop' ? 3 : 2)
                        .map((item) => (
                          <div
                            key={item.id}
                            className="bg-[#FAF8F5] rounded-xl p-2 border border-[#E8E2D8] space-y-1.5 flex flex-col justify-between"
                          >
                            <div className="aspect-square rounded-lg overflow-hidden bg-[#F0EBE1] relative">
                              <img
                                src={item.imageUrl}
                                alt={item.name}
                                className="w-full h-full object-cover"
                              />
                              <span className="absolute top-1.5 left-1.5 text-xs px-2 py-0.5 rounded-full bg-black/65 text-white font-medium">
                                {item.tag}
                              </span>
                            </div>
                            <div>
                              <h4 className="text-xs font-medium text-[#2B231D] truncate">
                                {item.name}
                              </h4>
                              <p className="text-xs text-[#1E3F32] font-mono font-medium tabular-nums">
                                {item.price}
                              </p>
                            </div>
                          </div>
                        ))}
                    </div>
                  </div>

                  {/* 3. Brand Story Preview Section */}
                  <div className="p-4 sm:p-5 bg-[#1E3F32] text-white space-y-2">
                    <span className="text-xs font-medium text-emerald-200">
                      {draft.brandStory.tag}
                    </span>
                    <h3 className="text-sm font-serif">{draft.brandStory.title}</h3>
                    <p className="font-serif text-xs text-emerald-100 border-l-2 border-emerald-400 pl-2.5">
                      {draft.brandStory.quote}
                    </p>
                    <p className="text-xs text-emerald-100/85 line-clamp-3 leading-relaxed">
                      {draft.brandStory.body}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 3: REVISIONS HISTORY & ROLLBACK                       */}
      {/* ========================================================= */}
      {activeTab === 'revisions' && (
        <div className="space-y-5">
          <div className="bg-swiss-surface p-4 rounded-2xl border border-swiss-border flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-swiss-dark">
                Lịch sử các phiên bản xuất bản
              </h2>
              <p className="text-xs text-swiss-secondary mt-0.5">
                Toàn bộ các lần xuất bản trang chủ được lưu trữ bất biến và có thể phục hồi nhanh về bất kỳ mốc nào.
              </p>
            </div>
            <span className="text-xs font-mono font-medium text-swiss-pine px-3 py-1 bg-swiss-canvas border border-swiss-border rounded-full tabular-nums">
              {revisions.length} phiên bản
            </span>
          </div>

          <div className="bg-swiss-surface rounded-2xl border border-swiss-border overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-swiss-canvas text-swiss-secondary text-xs border-b border-swiss-border">
                  <tr>
                    <th className="py-3.5 px-4 font-medium">Phiên bản &amp; Revision</th>
                    <th className="py-3.5 px-4 font-medium">Tóm tắt thay đổi</th>
                    <th className="py-3.5 px-4 font-medium">Thời điểm</th>
                    <th className="py-3.5 px-4 font-medium">Người thực hiện</th>
                    <th className="py-3.5 px-4 font-medium">Trạng thái</th>
                    <th className="py-3.5 px-4 font-medium text-right">Phục hồi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-swiss-border">
                  {revisions.map((rev) => {
                    const isCurrentLive =
                      rev.version === draft.publishedVersion && rev.status === 'PUBLISHED';
                    return (
                      <tr
                        key={rev.revisionId}
                        className={`hover:bg-swiss-canvas/50 transition-colors duration-150 ${
                          isCurrentLive ? 'bg-emerald-50/40' : ''
                        }`}
                      >
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2.5 tabular-nums">
                            <span
                              className={`w-7 h-7 rounded-full flex items-center justify-center font-medium text-xs ${
                                isCurrentLive
                                  ? 'bg-emerald-700 text-white'
                                  : 'bg-swiss-sand text-swiss-dark'
                              }`}
                            >
                              v{rev.version}
                            </span>
                            <div>
                              <span className="font-mono text-xs font-medium text-swiss-dark">
                                {rev.revisionId}
                              </span>
                              <span className="block text-xs text-swiss-secondary font-mono">
                                {rev.publicationId}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-swiss-dark font-medium max-w-xs">
                          {rev.changeSummary}
                        </td>
                        <td className="py-3.5 px-4 text-swiss-secondary font-mono text-xs tabular-nums">
                          {rev.publishedAt}
                        </td>
                        <td className="py-3.5 px-4 text-swiss-dark text-xs">
                          {rev.publishedBy}
                        </td>
                        <td className="py-3.5 px-4">
                          {isCurrentLive ? (
                            <span className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                              <span>Đang chạy Live</span>
                            </span>
                          ) : (
                            <span className="text-xs font-medium px-2.5 py-0.5 rounded-full bg-swiss-sand text-swiss-secondary">
                              Lưu trữ
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          {isCurrentLive ? (
                            <span className="text-xs text-swiss-secondary">Phiên bản hiện tại</span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setRollbackModal(rev);
                                setRollbackReason(`Khôi phục về phiên bản v${rev.version}`);
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-swiss-border bg-swiss-surface hover:bg-swiss-sand text-xs font-medium text-swiss-dark transition-colors duration-150"
                            >
                              <RotateCcw className="w-4 h-4 text-swiss-pine" strokeWidth={1.5} />
                              <span>Phục hồi bản này</span>
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 1: UPLOAD NEW MEDIA ASSET                           */}
      {/* ========================================================= */}
      {uploadModalOpen && (
        <ModalPortal onClose={() => setUploadModalOpen(false)}>
          <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
            <div className="bg-swiss-surface rounded-2xl border border-swiss-border max-w-lg w-full p-6 space-y-5 shadow-xl">
              <div className="flex items-center justify-between border-b border-swiss-border pb-4">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-xl bg-swiss-sand text-swiss-dark">
                    <Upload className="w-4 h-4" strokeWidth={1.5} />
                  </div>
                  <div>
                    <h3 className="text-base font-brand font-normal text-swiss-dark">
                      Tải lên tài nguyên đa phương tiện
                    </h3>
                    <p className="text-xs text-swiss-secondary">
                      Hỗ trợ WEBP, PNG, JPG tối đa 15MB
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setUploadModalOpen(false)}
                  className="p-2 rounded-lg text-swiss-secondary hover:text-swiss-dark hover:bg-swiss-sand transition-colors duration-150"
                  aria-label="Đóng cửa sổ"
                >
                  <X className="w-4 h-4" strokeWidth={1.5} />
                </button>
              </div>

              <form onSubmit={handleUploadSubmit} className="space-y-4">
                <div className="border border-dashed border-swiss-border rounded-xl p-4 text-center hover:border-swiss-dark transition-colors duration-150 bg-swiss-canvas">
                  {uploadPreviewUrl ? (
                    <div className="space-y-2">
                      <img
                        src={uploadPreviewUrl}
                        alt="Upload preview"
                        className="max-h-40 mx-auto rounded-lg object-contain"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setUploadFile(null);
                          setUploadPreviewUrl('');
                        }}
                        className="text-xs text-rose-700 hover:underline"
                      >
                        Chọn tệp khác
                      </button>
                    </div>
                  ) : (
                    <label className="cursor-pointer block space-y-2 py-4">
                      <Upload
                        className="w-6 h-6 mx-auto text-swiss-secondary"
                        strokeWidth={1.5}
                      />
                      <span className="block text-xs font-medium text-swiss-dark">
                        Kéo thả hoặc nhấp để tải ảnh từ máy tính
                      </span>
                      <span className="block text-xs text-swiss-secondary">
                        Tối đa 15MB · Lưu trữ đồng bộ Google Drive
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleFileSelect}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                    Tên tệp đa phương tiện *
                  </label>
                  <input
                    type="text"
                    required
                    value={uploadFileName}
                    onChange={(e) => setUploadFileName(e.target.value)}
                    placeholder="oolong_tuyet_son_banner.webp"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                    Mô tả trợ năng (Alt Text) *
                  </label>
                  <input
                    type="text"
                    required
                    value={uploadAltText}
                    onChange={(e) => setUploadAltText(e.target.value)}
                    placeholder="Búp trà shan tuyết Tây Côn Lĩnh hái sáng sớm"
                    className={inputClass}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                      Vị trí phân bổ
                    </label>
                    <select
                      value={uploadSource}
                      onChange={(e) => setUploadSource(e.target.value)}
                      className={inputClass}
                    >
                      <option value="Hero Banner">Hero Banner</option>
                      <option value="Promotional Collection">Promotional Collection</option>
                      <option value="Product Highlight">Product Highlight</option>
                      <option value="Brand Story">Brand Story</option>
                      <option value="Packaging & Gift">Packaging &amp; Gift</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                      Dung lượng ước tính
                    </label>
                    <input
                      type="text"
                      disabled
                      value={
                        uploadSizeBytes
                          ? `${Math.round(uploadSizeBytes / 1024)} KB`
                          : 'Tự động tính'
                      }
                      className="w-full px-3 py-2.5 bg-swiss-sand rounded-xl border border-swiss-border text-xs text-swiss-secondary tabular-nums"
                    />
                  </div>
                </div>

                <div className="pt-3 border-t border-swiss-border flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setUploadModalOpen(false)}
                    className="px-4 py-2 rounded-xl border border-swiss-border hover:bg-swiss-sand text-xs font-medium text-swiss-dark transition-colors duration-150"
                  >
                    Hủy bỏ
                  </button>
                  <button
                    type="submit"
                    disabled={isUploading}
                    className="px-5 py-2 rounded-xl bg-swiss-dark hover:bg-swiss-pine text-white text-xs font-medium transition-colors duration-150 disabled:opacity-50"
                  >
                    {isUploading ? 'Đang tải lên...' : 'Tải lên & Xác thực'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ========================================================= */}
      {/* MODAL 2: FULL PREVIEW MEDIA IMAGE                         */}
      {/* ========================================================= */}
      {previewMediaModal && (
        <ModalPortal onClose={() => setPreviewMediaModal(null)}>
          <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
            <div className="bg-swiss-surface rounded-2xl border border-swiss-border max-w-3xl w-full p-6 space-y-4 shadow-xl">
              <div className="flex items-center justify-between border-b border-swiss-border pb-3">
                <div>
                  <h3 className="text-sm font-semibold text-swiss-dark">
                    {previewMediaModal.fileName}
                  </h3>
                  <p className="text-xs text-swiss-secondary tabular-nums">
                    {previewMediaModal.dimensions} · {previewMediaModal.formattedSize} ·{' '}
                    {previewMediaModal.source}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewMediaModal(null)}
                  className="p-2 rounded-lg text-swiss-secondary hover:text-swiss-dark hover:bg-swiss-sand transition-colors duration-150"
                  aria-label="Đóng xem trước"
                >
                  <X className="w-4 h-4" strokeWidth={1.5} />
                </button>
              </div>

              <div className="relative rounded-xl overflow-hidden bg-swiss-canvas border border-swiss-border aspect-[16/10] flex items-center justify-center">
                <img
                  src={previewMediaModal.url}
                  alt={previewMediaModal.alt}
                  className="max-h-[500px] w-full object-contain"
                />
              </div>

              <div className="p-3 bg-swiss-canvas rounded-xl border border-swiss-border flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className="text-xs font-medium text-swiss-secondary block">
                    Đường dẫn CDN
                  </span>
                  <span className="text-xs font-mono text-swiss-dark truncate block">
                    {previewMediaModal.url}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopyUrl(previewMediaModal)}
                  className="px-4 py-2 bg-swiss-dark hover:bg-swiss-pine text-white rounded-xl text-xs font-medium flex-shrink-0 transition-colors duration-150"
                >
                  {copiedMediaId === previewMediaModal.id ? 'Đã sao chép' : 'Sao chép URL'}
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ========================================================= */}
      {/* MODAL 3: DELETE MEDIA CONFIRMATION                        */}
      {/* ========================================================= */}
      {deleteMediaModal && (
        <ModalPortal onClose={() => setDeleteMediaModal(null)}>
          <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
            <div className="bg-swiss-surface rounded-2xl border border-swiss-border max-w-md w-full p-6 space-y-4 shadow-xl">
              <div className="flex items-center gap-3 text-rose-700">
                <div className="p-2 rounded-xl bg-rose-50 border border-rose-200">
                  <AlertTriangle className="w-4 h-4" strokeWidth={1.5} />
                </div>
                <h3 className="text-base font-brand font-normal text-swiss-dark">
                  Xác nhận xóa tài nguyên
                </h3>
              </div>
              <p className="text-xs text-swiss-secondary leading-relaxed">
                Bạn có chắc chắn muốn xóa tệp{' '}
                <span className="font-semibold text-swiss-dark">
                  {deleteMediaModal.fileName}
                </span>{' '}
                khỏi thư viện đa phương tiện? Thao tác này không thể hoàn tác.
              </p>
              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDeleteMediaModal(null)}
                  className="px-4 py-2 rounded-xl border border-swiss-border text-xs font-medium text-swiss-dark hover:bg-swiss-sand transition-colors duration-150"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteMedia(deleteMediaModal.id)}
                  className="px-4 py-2 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-medium transition-colors duration-150"
                >
                  Xác nhận xóa
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ========================================================= */}
      {/* MODAL 4: LIVE PREVIEW DRAFT SESSION (M06)                 */}
      {/* ========================================================= */}
      {previewModalOpen && (
        <ModalPortal onClose={() => setPreviewModalOpen(false)}>
          <div className="fixed inset-0 z-50 bg-black/80 flex flex-col p-4 sm:p-6 overflow-hidden">
            {/* Top Bar with Lucian Device Switcher */}
            <div className="flex flex-wrap items-center justify-between gap-3 text-white pb-4 max-w-6xl w-full mx-auto">
              <div className="flex items-center gap-2">
                <Eye className="w-4 h-4 text-emerald-400" strokeWidth={1.5} />
                <span className="font-serif text-sm tabular-nums">
                  Xem trước toàn cảnh bản nháp v{draft.draftVersion}
                </span>
              </div>

              <div className="min-w-0">
                <LucianSlidingTabs
                  ariaLabel="Thiết bị xem toàn cảnh"
                  value={previewDevice}
                  onChange={setPreviewDevice}
                  tabs={[
                    { id: 'desktop', label: 'Máy tính' },
                    { id: 'tablet', label: 'Máy tính bảng' },
                    { id: 'mobile', label: 'Điện thoại' },
                  ]}
                />
              </div>

              <button
                type="button"
                onClick={() => setPreviewModalOpen(false)}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors duration-150"
                aria-label="Đóng xem trước"
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>

            {/* Device Mock Container */}
            <div className="flex-1 overflow-auto flex items-center justify-center p-2">
              <div
                className={`bg-white text-[#2B231D] rounded-2xl shadow-2xl transition-[max-width,width] duration-300 overflow-y-auto max-h-[85vh] border border-white/15 ${
                  previewDevice === 'desktop'
                    ? 'w-full max-w-5xl'
                    : previewDevice === 'tablet'
                    ? 'w-[768px]'
                    : 'w-[375px]'
                }`}
              >
                {/* Fake Storefront Navigation */}
                <div className="p-4 border-b border-[#E8E2D8] flex items-center justify-between bg-[#FAF8F5]/95 sticky top-0 z-20">
                  <span className="font-serif font-semibold text-sm text-[#2B231D]">
                    VÉRITÉ
                  </span>
                  <div className="flex items-center gap-4 text-xs text-[#5C534B] font-medium">
                    <span>Trang chủ</span>
                    <span>Thực đơn</span>
                    <span>Câu chuyện</span>
                  </div>
                </div>

                {/* Live Rendered Hero */}
                <div className="relative min-h-[360px] sm:min-h-[440px] bg-[#1A1410] text-white flex items-center p-8 sm:p-14 overflow-hidden">
                  <img
                    src={draft.heroBanner.backgroundImageUrl}
                    alt="Hero"
                    className="absolute inset-0 w-full h-full object-cover opacity-50"
                  />
                  <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/40 to-transparent" />
                  <div className="relative z-10 max-w-xl space-y-4">
                    <span className="text-xs font-medium px-2.5 py-0.5 rounded-full bg-white/20 text-white inline-block">
                      {draft.heroBanner.badge}
                    </span>
                    <h1 className="text-2xl sm:text-4xl font-serif font-normal leading-tight">
                      {draft.heroBanner.headline}
                    </h1>
                    <p className="text-xs sm:text-sm text-white/85 leading-relaxed">
                      {draft.heroBanner.subline}
                    </p>
                    <div className="pt-2 flex flex-wrap items-center gap-3">
                      <span className="px-5 py-2.5 rounded-full bg-white text-[#2B231D] text-xs font-medium">
                        {draft.heroBanner.primaryCtaLabel}
                      </span>
                      <span className="px-5 py-2.5 rounded-full bg-white/15 text-white text-xs font-medium">
                        {draft.heroBanner.secondaryCtaLabel}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Live Rendered Highlights */}
                <div className="p-8 sm:p-14 space-y-8 bg-[#FAF8F5]">
                  <div className="text-center max-w-lg mx-auto space-y-2">
                    <span className="text-xs font-semibold text-[#1E3F32]">
                      {draft.promoCollection.tag}
                    </span>
                    <h2 className="text-xl sm:text-2xl font-serif text-[#2B231D]">
                      {draft.promoCollection.title}
                    </h2>
                    <p className="text-xs text-[#5C534B]">
                      {draft.promoCollection.description}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                    {draft.promoCollection.items.map((item) => (
                      <div
                        key={item.id}
                        className="bg-white rounded-2xl overflow-hidden border border-[#E8E2D8]"
                      >
                        <img
                          src={item.imageUrl}
                          alt={item.name}
                          className="w-full aspect-square object-cover bg-[#F0EBE1]"
                        />
                        <div className="p-4 space-y-2">
                          <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-[#F0EBE1] text-[#2B231D]">
                            {item.tag}
                          </span>
                          <h4 className="text-xs font-semibold text-[#2B231D]">
                            {item.name}
                          </h4>
                          <p className="text-xs text-[#5C534B] line-clamp-2">
                            {item.subtitle}
                          </p>
                          <div className="pt-2 flex items-center justify-between border-t border-[#E8E2D8]">
                            <span className="text-xs font-mono font-medium text-[#1E3F32] tabular-nums">
                              {item.price}
                            </span>
                            <span className="text-xs text-[#2B231D] font-medium">
                              Chi tiết →
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Live Rendered Brand Story */}
                <div className="p-8 sm:p-14 bg-white border-t border-[#E8E2D8]">
                  <div className="max-w-2xl mx-auto text-center space-y-4">
                    <span className="text-xs font-medium text-[#5C534B]">
                      {draft.brandStory.tag}
                    </span>
                    <h3 className="text-xl font-serif text-[#2B231D]">
                      {draft.brandStory.title}
                    </h3>
                    <p className="text-base font-serif text-[#2B231D]">
                      {draft.brandStory.quote}
                    </p>
                    <p className="text-xs text-[#5C534B] leading-relaxed">
                      {draft.brandStory.body}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ========================================================= */}
      {/* MODAL 5: EDIT FEATURED ITEM                               */}
      {/* ========================================================= */}
      {editItemModal && (
        <ModalPortal onClose={() => setEditItemModal(null)}>
          <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
            <div className="bg-swiss-surface rounded-2xl border border-swiss-border max-w-md w-full p-6 space-y-4 shadow-xl">
              <div className="flex items-center justify-between border-b border-swiss-border pb-3">
                <h3 className="text-base font-brand font-normal text-swiss-dark">
                  {editItemModal.isNew ? 'Thêm món trà nổi bật' : 'Chỉnh sửa món trà'}
                </h3>
                <button
                  type="button"
                  onClick={() => setEditItemModal(null)}
                  className="p-2 rounded-lg text-swiss-secondary hover:text-swiss-dark hover:bg-swiss-sand transition-colors duration-150"
                  aria-label="Đóng cửa sổ"
                >
                  <X className="w-4 h-4" strokeWidth={1.5} />
                </button>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                    Tên món trà *
                  </label>
                  <input
                    type="text"
                    value={editItemModal.item.name}
                    onChange={(e) =>
                      setEditItemModal({
                        ...editItemModal,
                        item: { ...editItemModal.item, name: e.target.value },
                      })
                    }
                    className={inputClass}
                    placeholder="Trà Ô Long Sen Vàng Tuyết Sơn"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                    Mô tả hương vị
                  </label>
                  <input
                    type="text"
                    value={editItemModal.item.subtitle}
                    onChange={(e) =>
                      setEditItemModal({
                        ...editItemModal,
                        item: { ...editItemModal.item, subtitle: e.target.value },
                      })
                    }
                    className={inputClass}
                    placeholder="Hạt sen Huế ninh nhừ & kem màng sữa"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                      Nhãn nổi bật
                    </label>
                    <input
                      type="text"
                      value={editItemModal.item.tag}
                      onChange={(e) =>
                        setEditItemModal({
                          ...editItemModal,
                          item: { ...editItemModal.item, tag: e.target.value },
                        })
                      }
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                      Giá bán hiển thị
                    </label>
                    <input
                      type="text"
                      value={editItemModal.item.price}
                      onChange={(e) =>
                        setEditItemModal({
                          ...editItemModal,
                          item: { ...editItemModal.item, price: e.target.value },
                        })
                      }
                      className={`${inputClass} font-mono tabular-nums`}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                    Đường dẫn chi tiết
                  </label>
                  <input
                    type="text"
                    value={editItemModal.item.link}
                    onChange={(e) =>
                      setEditItemModal({
                        ...editItemModal,
                        item: { ...editItemModal.item, link: e.target.value },
                      })
                    }
                    className={`${inputClass} font-mono`}
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                    Ảnh minh họa sản phẩm
                  </label>
                  <div className="flex gap-2 items-center">
                    <div className="w-10 h-10 rounded-lg overflow-hidden bg-swiss-sand flex-shrink-0 border border-swiss-border">
                      <img
                        src={editItemModal.item.imageUrl}
                        alt="Thumbnail"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <input
                      type="text"
                      value={editItemModal.item.imageUrl}
                      onChange={(e) =>
                        setEditItemModal({
                          ...editItemModal,
                          item: { ...editItemModal.item, imageUrl: e.target.value },
                        })
                      }
                      className={`${inputClass} flex-1 font-mono`}
                      placeholder="https://..."
                    />
                    <button
                      type="button"
                      onClick={() => setMediaPickerTarget('item')}
                      className="px-3 py-2.5 bg-swiss-sand hover:bg-swiss-border rounded-xl text-xs font-medium text-swiss-dark flex items-center gap-1.5 transition-colors duration-150 whitespace-nowrap"
                      title="Chọn từ Thư viện Media"
                    >
                      <ImageIcon className="w-4 h-4 text-swiss-pine" strokeWidth={1.5} />
                      <span>Thư viện</span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-swiss-border flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditItemModal(null)}
                  className="px-4 py-2 rounded-xl border border-swiss-border text-xs font-medium text-swiss-dark hover:bg-swiss-sand transition-colors duration-150"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleSaveFeaturedItem(editItemModal.item, editItemModal.isNew)
                  }
                  className="px-5 py-2 rounded-xl bg-swiss-dark hover:bg-swiss-pine text-white text-xs font-medium transition-colors duration-150"
                >
                  Lưu thay đổi
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ========================================================= */}
      {/* MODAL 6: ROLLBACK CONFIRMATION                            */}
      {/* ========================================================= */}
      {rollbackModal && (
        <ModalPortal onClose={() => setRollbackModal(null)}>
          <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
            <div className="bg-swiss-surface rounded-2xl border border-swiss-border max-w-md w-full p-6 space-y-4 shadow-xl">
              <div className="flex items-center gap-3 text-swiss-dark">
                <div className="p-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-800">
                  <RotateCcw className="w-4 h-4" strokeWidth={1.5} />
                </div>
                <div>
                  <h3 className="text-base font-brand font-normal">
                    Xác nhận phục hồi phiên bản
                  </h3>
                  <span className="text-xs text-swiss-secondary font-mono tabular-nums">
                    Revision v{rollbackModal.version} ({rollbackModal.revisionId})
                  </span>
                </div>
              </div>

              <p className="text-xs text-swiss-secondary leading-relaxed">
                Bạn sắp hoàn tác giao diện trang chủ đang chạy trực tiếp và quay về cấu hình của bản{' '}
                <span className="font-semibold text-swiss-dark">v{rollbackModal.version}</span>{' '}
                ngày {rollbackModal.publishedAt}.
              </p>

              <div>
                <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                  Lý do phục hồi (ghi sổ kiểm toán) *
                </label>
                <input
                  type="text"
                  required
                  value={rollbackReason}
                  onChange={(e) => setRollbackReason(e.target.value)}
                  placeholder="Lý do phục hồi"
                  className={inputClass}
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRollbackModal(null)}
                  className="px-4 py-2 rounded-xl border border-swiss-border text-xs font-medium text-swiss-dark hover:bg-swiss-sand transition-colors duration-150"
                >
                  Hủy bỏ
                </button>
                <button
                  type="button"
                  disabled={isRollingBack}
                  onClick={handleExecuteRollback}
                  className="px-5 py-2 rounded-xl bg-swiss-dark hover:bg-swiss-pine text-white text-xs font-medium transition-colors duration-150 disabled:opacity-50"
                >
                  {isRollingBack ? 'Đang xử lý...' : 'Xác nhận phục hồi'}
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ========================================================= */}
      {/* MODAL 7: QUICK MEDIA PICKER (1-TOUCH IMAGE SELECTION)     */}
      {/* ========================================================= */}
      {mediaPickerTarget && (
        <ModalPortal onClose={() => setMediaPickerTarget(null)}>
          <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
            <div className="bg-swiss-surface rounded-2xl border border-swiss-border max-w-2xl w-full p-6 space-y-4 shadow-xl max-h-[85vh] flex flex-col">
              <div className="flex items-center justify-between border-b border-swiss-border pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-swiss-sand text-swiss-dark">
                    <ImageIcon className="w-4 h-4 text-swiss-pine" strokeWidth={1.5} />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-swiss-dark">
                      Chọn ảnh từ thư viện Media
                    </h3>
                    <p className="text-xs text-swiss-secondary">
                      Nhấp vào bất kỳ ảnh nào để áp dụng ngay vào trường đang chỉnh sửa
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMediaPickerTarget(null)}
                  className="p-2 rounded-lg hover:bg-swiss-sand text-swiss-secondary hover:text-swiss-dark transition-colors duration-150"
                  aria-label="Đóng thư viện ảnh"
                >
                  <X className="w-4 h-4" strokeWidth={1.5} />
                </button>
              </div>

              {/* Grid of media */}
              <div className="flex-1 overflow-y-auto pr-1">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {mediaList.map((item) => (
                    <button
                      type="button"
                      key={item.id}
                      onClick={() => {
                        if (mediaPickerTarget === 'hero') {
                          setDraft((prev) => ({
                            ...prev,
                            heroBanner: {
                              ...prev.heroBanner,
                              backgroundImageUrl: item.url,
                            },
                          }));
                        } else if (mediaPickerTarget === 'story') {
                          setDraft((prev) => ({
                            ...prev,
                            brandStory: {
                              ...prev.brandStory,
                              backgroundImageUrl: item.url,
                            },
                          }));
                        } else if (mediaPickerTarget === 'item') {
                          setEditItemModal((prev) =>
                            prev ? { ...prev, item: { ...prev.item, imageUrl: item.url } } : null
                          );
                        }
                        notify(`Đã chọn ảnh: ${item.fileName}`);
                        setMediaPickerTarget(null);
                      }}
                      className="text-left group cursor-pointer rounded-xl border border-swiss-border hover:border-swiss-dark p-2 bg-swiss-canvas hover:bg-swiss-surface transition-colors duration-150 flex flex-col justify-between"
                    >
                      <div className="aspect-[16/10] rounded-lg overflow-hidden bg-swiss-sand relative mb-1.5 w-full">
                        <img
                          src={item.url}
                          alt={item.alt}
                          className="w-full h-full object-cover"
                        />
                        <span className="absolute bottom-1 right-1 text-xs px-2 py-0.5 rounded-full bg-black/65 text-white font-mono tabular-nums">
                          {item.formattedSize}
                        </span>
                      </div>
                      <div className="min-w-0 w-full">
                        <p className="text-xs font-semibold text-swiss-dark truncate">
                          {item.fileName}
                        </p>
                        <p className="text-xs text-swiss-secondary truncate">{item.source}</p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-swiss-border flex items-center justify-between text-xs">
                <span className="text-xs text-swiss-secondary tabular-nums">
                  Tổng cộng: {mediaList.length} ảnh trong thư viện
                </span>
                <button
                  type="button"
                  onClick={() => setMediaPickerTarget(null)}
                  className="px-4 py-1.5 rounded-xl border border-swiss-border hover:bg-swiss-sand text-xs font-medium text-swiss-dark transition-colors duration-150"
                >
                  Đóng
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
}
