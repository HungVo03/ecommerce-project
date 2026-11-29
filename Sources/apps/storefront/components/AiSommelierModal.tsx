'use client';

import React, { useState } from 'react';
import { Sparkles, X, Send, Bot, Coffee, ArrowRight, Loader2 } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useCart } from '../context/CartContext';
import { MENU_ITEMS } from '../data/menu';
import ModalPortal from './ModalPortal';

export default function AiSommelierModal() {
  const { openCustomizer } = useCart();
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [conversation, setConversation] = useState<Array<{ sender: 'user' | 'ai'; text: string; items?: any[] }>>([
    {
      sender: 'ai',
      text: 'Kính chào Quý khách đến với Cưng Tea. Tôi là Trợ Lý Trà Đạo AI (Tea Sommelier). Hãy chia sẻ nốt vị bạn yêu thích hoặc tâm trạng hôm nay, tôi sẽ tư vấn tách trà hoàn hảo nhất dành cho bạn.'
    }
  ]);

  const quickPrompts = [
    'Trà thanh mát giúp tập trung làm việc',
    'Trà sữa béo ngậy vị khói ấm áp',
    'Dòng trà ít caffeine dễ ngủ buổi tối',
    'Món trà signature đặc sắc nhất quán'
  ];

  const handleSend = async (textToSend?: string) => {
    const text = (textToSend || query).trim();
    if (!text || loading) return;

    setConversation(prev => [...prev, { sender: 'user', text }]);
    setQuery('');
    setLoading(true);

    try {
      const res = await apiRequest<any>('/api/v1/ai/sommelier', {
        method: 'POST',
        body: { prompt: text }
      });

      if (res.ok && res.data) {
        setConversation(prev => [
          ...prev,
          {
            sender: 'ai',
            text: res.data.recommendation,
            items: res.data.recommendedItems
          }
        ]);
        setLoading(false);
        return;
      }
    } catch (e) {
      console.warn('AI sommelier call failed, using local advice:', e);
    }

    // Contextual smart fallback
    const lower = text.toLowerCase();
    let adviceText = '';
    let advisedItems: any[] = [];

    if (lower.includes('sữa') || lower.includes('béo') || lower.includes('ngọt')) {
      adviceText = 'Cưng Tea gợi ý bạn thử "Trà Sữa Nướng Cưng" — nốt hương caramel nướng ấm áp hòa cùng sữa tươi béo ngậy thanh tao.';
      advisedItems = [{ id: 'prd_tra_sua_nuong', name: 'Trà Sữa Nướng Cưng' }];
    } else if (lower.includes('lạnh') || lower.includes('mát') || lower.includes('tập trung') || lower.includes('làm việc') || lower.includes('ngủ')) {
      adviceText = 'Tách "Trà Đào Cam Sả Mát Lạnh" sẽ phù hợp nhất cho bạn lúc này — vị trà đen thanh mát quyện hương sả cam sảng khoái.';
      advisedItems = [{ id: 'prd_tra_dao_cam_sa', name: 'Trà Đào Cam Sả Mát Lạnh' }];
    } else if (lower.includes('hoa') || lower.includes('nhài') || lower.includes('ấm') || lower.includes('mưa')) {
      adviceText = 'Cưng Tea trân trọng giới thiệu "Trà Sữa Lài Mộc Hoa Nhài" — hương hoa nhài thơm thanh dịu dàng kết hợp sữa tươi ấm áp.';
      advisedItems = [{ id: 'prd_tra_sua_lai_moc', name: 'Trà Sữa Lài Mộc Hoa Nhài' }];
    } else {
      adviceText = 'Cưng Tea trân trọng gợi ý "Trà Sữa Ô Long Kem Cheese" — tuyệt phẩm signature kết hợp cốt trà ô long đậm đà và lớp kem cheese béo mặn sánh mịn.';
      advisedItems = [{ id: 'prd_tra_sua_olong_cheese', name: 'Trà Sữa Ô Long Kem Cheese' }];
    }

    setConversation(prev => [
      ...prev,
      {
        sender: 'ai',
        text: adviceText,
        items: advisedItems
      }
    ]);
    setLoading(false);
  };

  const handleSelectTea = (teaName: string, teaId?: string) => {
    const found = (teaId ? MENU_ITEMS.find(m => m.id === teaId) : null) ||
      MENU_ITEMS.find(m => m.name.toLowerCase().includes(teaName.toLowerCase()) || teaName.toLowerCase().includes(m.name.toLowerCase())) ||
      MENU_ITEMS[0];
    openCustomizer(found);
    setIsOpen(false);
  };

  return (
    <>
      {/* Floating Trigger Button */}
      <div className="fixed bottom-[76px] right-3 sm:bottom-6 sm:right-6 z-40 pb-[env(safe-area-inset-bottom)] sm:pb-0">
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="group flex items-center gap-2 sm:gap-2.5 px-3.5 py-2.5 sm:px-5 sm:py-3.5 bg-swiss-dark text-white rounded-full shadow-2xl hover:bg-swiss-pine transition-all duration-300 hover:scale-105 active:scale-95 border border-white/20"
          aria-label="Hỏi Chuyên Gia Trà Đạo AI"
        >
          <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-swiss-amber/20 flex items-center justify-center text-swiss-amber group-hover:rotate-12 transition-transform">
            <Sparkles className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
          </div>
          <span className="text-[11px] sm:text-xs font-semibold uppercase tracking-wider">
            <span className="sm:hidden">Trà Đạo AI</span>
            <span className="hidden sm:inline">Trợ Lý Trà Đạo AI</span>
          </span>
        </button>
      </div>

      {/* Sommelier Modal */}
      {isOpen && (
        <ModalPortal onClose={() => setIsOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="sommelier-modal-title"
            className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-swiss-dark/40 backdrop-blur-sm animate-fade-in"
            onClick={(e) => { if (e.target === e.currentTarget) setIsOpen(false); }}
          >
          <div className="bg-white w-full max-w-lg rounded-3xl border border-swiss-border shadow-2xl overflow-hidden flex flex-col max-h-[85vh] animate-scale-up">
            {/* Header */}
            <div className="p-5 sm:p-6 bg-swiss-canvas border-b border-swiss-border flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-2xl bg-swiss-pine text-white flex items-center justify-center shadow-sm">
                  <Bot className="w-5 h-5 text-swiss-amber" />
                </div>
                <div>
                  <h3 id="sommelier-modal-title" className="font-brand text-lg text-swiss-dark">Cưng Tea Sommelier</h3>
                  <p className="text-[10px] uppercase tracking-wider text-swiss-secondary font-medium">
                    Trí Tuệ Nhân Tạo Tư Vấn Khẩu Vị · Gemini 3.8
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Đóng trợ lý trà đạo AI"
                className="w-8 h-8 rounded-full border border-swiss-border flex items-center justify-center hover:bg-white text-swiss-secondary hover:text-swiss-dark transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Message Area */}
            <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4 text-xs">
              {conversation.map((msg, idx) => (
                <div
                  key={idx}
                  className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl p-4 leading-relaxed ${
                      msg.sender === 'user'
                        ? 'bg-swiss-pine text-white rounded-br-none'
                        : 'bg-swiss-surface border border-swiss-border text-swiss-dark rounded-bl-none'
                    }`}
                  >
                    <p className="whitespace-pre-line">{msg.text}</p>

                    {/* Interactive Item Badges */}
                    {msg.items && msg.items.length > 0 && (
                      <div className="mt-3 pt-3 border-t border-swiss-border/60 space-y-2">
                        <span className="text-[10px] uppercase tracking-wider text-swiss-secondary font-semibold block">
                          Món Khuyên Dùng:
                        </span>
                        {msg.items.map((it, itemIdx) => (
                          <div
                            key={itemIdx}
                            className="bg-white p-2.5 rounded-xl border border-swiss-border flex items-center justify-between gap-2"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <Coffee className="w-3.5 h-3.5 text-swiss-amber flex-shrink-0" />
                              <span className="font-medium text-swiss-dark truncate">{it.name}</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleSelectTea(it.name, it.id)}
                              className="px-3 py-1 bg-swiss-dark text-white rounded-lg text-[10px] font-semibold uppercase hover:bg-swiss-pine flex items-center gap-1 flex-shrink-0 transition-colors"
                            >
                              <span>Đặt Ly</span>
                              <ArrowRight className="w-2.5 h-2.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}

              {loading && (
                <div className="flex items-center gap-2 text-swiss-secondary text-xs italic p-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-swiss-pine" />
                  <span>Chuyên gia đang lựa chọn hương vị phù hợp...</span>
                </div>
              )}
            </div>

            {/* Quick Prompts */}
            <div className="px-5 py-2.5 bg-swiss-canvas/70 border-t border-swiss-border/60 flex items-center gap-1.5 overflow-x-auto">
              {quickPrompts.map((p, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleSend(p)}
                  className="px-3 py-1 bg-white rounded-full border border-swiss-border text-[11px] text-swiss-secondary hover:text-swiss-dark hover:border-swiss-dark whitespace-nowrap transition-all"
                >
                  {p}
                </button>
              ))}
            </div>

            {/* Input Form */}
            <form
              onSubmit={e => {
                e.preventDefault();
                handleSend();
              }}
              className="p-4 sm:p-5 bg-white border-t border-swiss-border flex items-center gap-2"
            >
              <input
                type="text"
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder="Ví dụ: Tôi muốn ly trà ít ngọt, có nốt hương hoa, uống chiều..."
                className="flex-1 px-4 py-2.5 bg-swiss-canvas rounded-full border border-swiss-border text-xs text-swiss-dark focus:outline-none focus:border-swiss-pine"
              />
              <button
                type="submit"
                disabled={!query.trim() || loading}
                aria-label="Gửi câu hỏi tới trợ lý AI"
                className="w-10 h-10 rounded-full bg-swiss-dark text-white flex items-center justify-center hover:bg-swiss-pine disabled:opacity-40 transition-colors"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      </ModalPortal>
      )}
    </>
  );
}
