import React from 'react';
import Link from 'next/link';
import { ArrowLeft, Shield } from 'lucide-react';

export default function PrivacyPage() {
  return (
    <div className="max-w-4xl mx-auto px-6 py-20 space-y-8">
      <Link href="/" className="inline-flex items-center gap-2 text-xs uppercase tracking-wider text-swiss-secondary hover:text-swiss-dark transition-colors">
        <ArrowLeft className="w-4 h-4" />
        <span>Về Trang Chủ</span>
      </Link>
      <div className="space-y-3">
        <div className="flex items-center gap-2 text-swiss-pine">
          <Shield className="w-5 h-5" />
          <span className="text-xs uppercase tracking-widest font-semibold">Chính Sách Bảo Mật</span>
        </div>
        <h1 className="font-brand text-4xl text-swiss-dark">Chính Sách Quyền Riêng Tư & Dữ Liệu Cá Nhân</h1>
        <p className="text-xs text-swiss-secondary">Phiên bản 1.0 · Cập nhật ngày 20/11/2026 tuân thủ Nghị định 13/2023/NĐ-CP</p>
      </div>

      <div className="prose prose-sm text-swiss-secondary space-y-4 text-xs leading-relaxed">
        <p>Trà Sữa Cưng (Cưng Tea) cam kết bảo vệ dữ liệu cá nhân của Quý khách theo chuẩn mực bảo mật cao nhất.</p>
        <h3 className="font-brand text-base text-swiss-dark">1. Dữ liệu thu thập</h3>
        <p>Chúng tôi chỉ thu thập số điện thoại và tên để xử lý đơn hàng và giao nhận đồ uống tại quầy hoặc tận nơi.</p>
        <h3 className="font-brand text-base text-swiss-dark">2. Quyền của chủ thể dữ liệu</h3>
        <p>Quý khách có quyền yêu cầu tra cứu, điều chỉnh hoặc xóa dữ liệu cá nhân bất kỳ lúc nào thông qua bộ phận CSKH.</p>
      </div>
    </div>
  );
}
