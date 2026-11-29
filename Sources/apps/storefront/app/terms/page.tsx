import React from 'react';
import Link from 'next/link';
import { ArrowLeft, FileText } from 'lucide-react';

export default function TermsPage() {
  return (
    <div className="max-w-4xl mx-auto px-6 py-20 space-y-8">
      <Link href="/" className="inline-flex items-center gap-2 text-xs uppercase tracking-wider text-swiss-secondary hover:text-swiss-dark transition-colors">
        <ArrowLeft className="w-4 h-4" />
        <span>Về Trang Chủ</span>
      </Link>
      <div className="space-y-3">
        <div className="flex items-center gap-2 text-swiss-pine">
          <FileText className="w-5 h-5" />
          <span className="text-xs uppercase tracking-widest font-semibold">Điều Khoản Dịch Vụ</span>
        </div>
        <h1 className="font-brand text-4xl text-swiss-dark">Điều Khoản Phục Vụ & Giao Dịch</h1>
        <p className="text-xs text-swiss-secondary">Phiên bản 1.0 · Cửa hàng Trà Sữa Cưng (Cưng Tea)</p>
      </div>

      <div className="prose prose-sm text-swiss-secondary space-y-4 text-xs leading-relaxed">
        <h3 className="font-brand text-base text-swiss-dark">1. Tiêu chuẩn chất lượng</h3>
        <p>Mỗi ly trà được pha chế thủ công theo đúng định mức công thức BOM. Đồ uống pha xong được bảo quản ở nhiệt độ tối ưu.</p>
        <h3 className="font-brand text-base text-swiss-dark">2. Đổi trả và hoàn tiền</h3>
        <p>Nếu sản phẩm không đúng tùy biến đã chọn (độ ngọt, đá, topping), Quý khách được pha lại ly mới miễn phí 100%.</p>
      </div>
    </div>
  );
}
