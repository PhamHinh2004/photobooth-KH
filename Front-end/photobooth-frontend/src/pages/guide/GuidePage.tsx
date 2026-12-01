import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import PublicLayout from '@/components/layouts/PublicLayout';
import {
  Camera,
  Users,
  User,
  Sparkles,
  Download,
  Share2,
  QrCode,
  Lightbulb,
  Radio,
  Bot,
  CheckCircle2,
  Wifi,
  Palette,
  Split,
  Crown,
} from 'lucide-react';

export default function GuidePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<'solo' | 'group'>('solo');

  return (
    <PublicLayout>
      <div className="min-h-screen bg-[#f8fafc] text-slate-800 pt-28 pb-24 font-sans selection:bg-pink-100 selection:text-pink-600">
        <div className="max-w-[1140px] mx-auto px-4 sm:px-6">

          {/* HEADER / HERO SECTION */}
          <header className="text-center max-w-3xl mx-auto mb-10">
            <h1 className="text-3xl sm:text-5xl font-extrabold text-slate-900 tracking-tight leading-tight">
              {t('guide.heroPrefix')}{' '}
              <span className="bg-gradient-to-r from-pink-600 via-purple-600 to-sky-600 bg-clip-text text-transparent">
                KH BOOTH
              </span>
            </h1>

            <p className="mt-4 text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl mx-auto">
              {t('guide.heroDesc')}
            </p>

            {/* TAB SELECTOR: CHỤP ĐƠN vs CHỤP NHÓM TỪ XA */}
            <div className="mt-8 inline-flex items-center p-1.5 rounded-2xl bg-slate-200/70 border border-slate-300/60 shadow-inner">
              <button
                onClick={() => setActiveTab('solo')}
                className={`flex items-center gap-2.5 px-6 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all duration-200 ${activeTab === 'solo'
                    ? 'bg-gradient-to-r from-pink-500 to-purple-600 text-white shadow-md shadow-pink-500/20 scale-[1.02]'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/40'
                  }`}
              >
                <User size={16} />
                <span>{t('guide.tabSolo')}</span>
              </button>

              <button
                onClick={() => setActiveTab('group')}
                className={`flex items-center gap-2.5 px-6 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all duration-200 ${activeTab === 'group'
                    ? 'bg-gradient-to-r from-purple-600 to-sky-600 text-white shadow-md shadow-purple-500/20 scale-[1.02]'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/40'
                  }`}
              >
                <Users size={16} />
                <span>{t('guide.tabGroup')}</span>
              </button>
            </div>

            <div className="mt-3 text-[11px] font-medium text-slate-400 flex items-center justify-center gap-1.5">
              <Sparkles size={13} className="text-pink-500" />
              <span>{t('guide.readyBadge')}</span>
            </div>
          </header>

          {/* TAB CONTENT 1: CHỤP ĐƠN (SOLO MODE) */}
          {activeTab === 'solo' && (
            <div className="space-y-8 animate-fadeIn">
              <div className="flex items-center justify-between border-b border-slate-200/80 pb-3">
                <div className="flex items-center gap-2">
                  <div className="w-2.5 h-2.5 rounded-full bg-pink-500" />
                  <span className="text-xs font-bold uppercase tracking-wider text-pink-600">{t('guideFull.solo.headerLabel')}</span>
                </div>
                <span className="text-[11px] font-semibold text-slate-400 bg-slate-100 px-3 py-1 rounded-full">
                  {t('guideFull.solo.estTime')}
                </span>
              </div>

              {/* BƯỚC 01: CHỌN GÓI & KHUNG */}
              <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-sm transition hover:shadow-md">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                  <div className="lg:col-span-5 space-y-4">
                    <div className="inline-flex items-center gap-2">
                      <span className="text-3xl font-black text-pink-600 font-mono tracking-tight">01</span>
                      <span className="text-[10px] uppercase font-bold tracking-widest text-slate-400 bg-slate-100 px-2 py-0.5 rounded">
                        {t('guideFull.solo.step1.tag')}
                      </span>
                    </div>
                    <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                      {t('guideFull.solo.step1.title')}
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                      {t('guideFull.solo.step1.desc')}
                    </p>
                    <div className="flex flex-wrap gap-2 pt-2">
                      <span className="px-3 py-1 rounded-lg bg-pink-50 text-pink-700 text-[11px] font-semibold border border-pink-100">
                        {t('guideFull.solo.step1.pill1')}
                      </span>
                      <span className="px-3 py-1 rounded-lg bg-purple-50 text-purple-700 text-[11px] font-semibold border border-purple-100">
                        {t('guideFull.solo.step1.pill2')}
                      </span>
                      <span className="px-3 py-1 rounded-lg bg-sky-50 text-sky-700 text-[11px] font-semibold border border-sky-100">
                        {t('guideFull.solo.step1.pill3')}
                      </span>
                    </div>
                  </div>

                  {/* MINH HỌA GIAO DIỆN BƯỚC 1 */}
                  <div className="lg:col-span-7 bg-slate-50/80 rounded-2xl p-5 border border-slate-200/70">
                    <div className="flex items-center justify-between text-xs text-slate-400 font-medium mb-3">
                      <span>{t('guideFull.solo.step1.mockHeaderLeft')}</span>
                      <span>{t('guideFull.solo.step1.mockHeaderRight')}</span>
                    </div>
                    <div className="grid grid-cols-3 gap-3">
                      <div className="bg-white p-3 rounded-xl border-2 border-pink-500 shadow-sm flex flex-col items-center text-center">
                        <div className="w-full h-24 bg-pink-50 rounded-lg border border-pink-200 flex flex-col justify-around p-1.5 mb-2">
                          <div className="w-full h-3.5 bg-pink-200 rounded-sm" />
                          <div className="w-full h-3.5 bg-pink-200 rounded-sm" />
                          <div className="w-full h-3.5 bg-pink-200 rounded-sm" />
                          <div className="w-full h-3.5 bg-pink-200 rounded-sm" />
                        </div>
                        <div className="text-xs font-bold text-slate-800">{t('guideFull.solo.step1.card1Title')}</div>
                        <div className="text-[10px] text-pink-500 font-semibold mt-0.5">{t('guideFull.solo.step1.card1Sub')}</div>
                      </div>

                      <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs flex flex-col items-center text-center">
                        <div className="w-full h-24 bg-purple-50 rounded-lg border border-purple-200 grid grid-cols-2 gap-1 p-1.5 mb-2">
                          <div className="w-full h-full bg-purple-200 rounded-sm" />
                          <div className="w-full h-full bg-purple-200 rounded-sm" />
                          <div className="w-full h-full bg-purple-200 rounded-sm" />
                          <div className="w-full h-full bg-purple-200 rounded-sm" />
                        </div>
                        <div className="text-xs font-bold text-slate-800">{t('guideFull.solo.step1.card2Title')}</div>
                        <div className="text-[10px] text-purple-600 font-semibold mt-0.5">{t('guideFull.solo.step1.card2Sub')}</div>
                      </div>

                      <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs flex flex-col items-center text-center">
                        <div className="w-full h-24 bg-slate-100 rounded-lg border border-slate-200 grid grid-cols-3 gap-1 p-1.5 mb-2">
                          <div className="w-full h-full bg-slate-300 rounded-sm" />
                          <div className="w-full h-full bg-slate-300 rounded-sm" />
                          <div className="w-full h-full bg-slate-300 rounded-sm" />
                          <div className="w-full h-full bg-slate-300 rounded-sm" />
                          <div className="w-full h-full bg-slate-300 rounded-sm" />
                          <div className="w-full h-full bg-slate-300 rounded-sm" />
                        </div>
                        <div className="text-xs font-bold text-slate-800">{t('guideFull.solo.step1.card3Title')}</div>
                        <div className="text-[10px] text-slate-400 font-semibold mt-0.5">{t('guideFull.solo.step1.card3Sub')}</div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* BƯỚC 02: THIẾT LẬP CAMERA & BỘ LỌC AI */}
              <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-sm transition hover:shadow-md">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                  {/* MINH HỌA WEBCAM VIEW */}
                  <div className="lg:col-span-7 order-2 lg:order-1 bg-slate-900 rounded-2xl p-4 sm:p-5 text-white relative overflow-hidden shadow-lg shadow-slate-900/10">
                    <div className="flex items-center justify-between text-xs text-slate-400 mb-3 border-b border-slate-800 pb-2">
                      <div className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
                        <span className="font-mono text-red-400 font-bold">REC 60FPS</span>
                      </div>
                      <span className="font-mono text-[11px] text-slate-400">1920x1080 • FHD</span>
                    </div>

                    <div className="h-44 sm:h-52 bg-slate-800/80 rounded-xl flex flex-col items-center justify-center border border-slate-700/60 relative overflow-hidden">
                      <div className="absolute inset-4 border border-dashed border-white/20 rounded-lg pointer-events-none" />
                      <div className="w-16 h-16 rounded-full bg-gradient-to-tr from-pink-500/20 to-purple-500/20 flex items-center justify-center border border-white/20 mb-2">
                        <Camera size={28} className="text-pink-400" />
                      </div>
                      <span className="text-xs font-semibold text-slate-300">{t('guideFull.solo.step2.mockAlignTitle')}</span>
                      <span className="text-[10px] text-slate-500 mt-0.5">{t('guideFull.solo.step2.mockAlignSub')}</span>

                      {/* Bộ nút filter chọn nhanh */}
                      <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between">
                        <span className="px-2.5 py-1 bg-pink-600/90 text-[10px] font-bold rounded-md">{t('guideFull.solo.step2.mockFilterBadge')}</span>
                        <span className="px-2.5 py-1 bg-slate-700/90 text-[10px] font-semibold rounded-md text-slate-300">{t('guideFull.solo.step2.mockTimerBadge')}</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-4 gap-2 mt-3 text-center text-[10px] font-semibold">
                      <div className="bg-slate-800 py-1.5 rounded-lg border border-pink-500 text-pink-400">#1 Y2K Glow</div>
                      <div className="bg-slate-800 py-1.5 rounded-lg text-slate-300">#2 90s Film</div>
                      <div className="bg-slate-800 py-1.5 rounded-lg text-slate-300">#3 K-Pastel</div>
                      <div className="bg-slate-800 py-1.5 rounded-lg text-slate-300">#4 Mono Cyber</div>
                    </div>
                  </div>

                  <div className="lg:col-span-5 order-1 lg:order-2 space-y-4">
                    <div className="inline-flex items-center gap-2">
                      <span className="text-3xl font-black text-sky-600 font-mono tracking-tight">02</span>
                      <span className="text-[10px] uppercase font-bold tracking-widest text-slate-400 bg-slate-100 px-2 py-0.5 rounded">
                        {t('guideFull.solo.step2.tag')}
                      </span>
                    </div>
                    <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                      {t('guideFull.solo.step2.title')}
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                      {t('guideFull.solo.step2.desc')}
                    </p>
                    <div className="flex flex-wrap gap-2 pt-2">
                      <span className="px-3 py-1 rounded-lg bg-sky-50 text-sky-700 text-[11px] font-semibold border border-sky-100">
                        {t('guideFull.solo.step2.pill1')}
                      </span>
                      <span className="px-3 py-1 rounded-lg bg-purple-50 text-purple-700 text-[11px] font-semibold border border-purple-100">
                        {t('guideFull.solo.step2.pill2')}
                      </span>
                      <span className="px-3 py-1 rounded-lg bg-pink-50 text-pink-700 text-[11px] font-semibold border border-pink-100">
                        {t('guideFull.solo.step2.pill3')}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* BƯỚC 03: TẠO DÁNG & BẤM MÁY TỪNG Ô */}
              <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-sm transition hover:shadow-md">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                  <div className="lg:col-span-5 space-y-4">
                    <div className="inline-flex items-center gap-2">
                      <span className="text-3xl font-black text-purple-600 font-mono tracking-tight">03</span>
                      <span className="text-[10px] uppercase font-bold tracking-widest text-slate-400 bg-slate-100 px-2 py-0.5 rounded">
                        {t('guideFull.solo.step3.tag')}
                      </span>
                    </div>
                    <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                      {t('guideFull.solo.step3.title')}
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                      {t('guideFull.solo.step3.desc')}
                    </p>
                    <div className="flex flex-wrap gap-2 pt-2">
                      <span className="px-3 py-1 rounded-lg bg-purple-50 text-purple-700 text-[11px] font-semibold border border-purple-100">
                        {t('guideFull.solo.step3.pill1')}
                      </span>
                      <span className="px-3 py-1 rounded-lg bg-pink-50 text-pink-700 text-[11px] font-semibold border border-pink-100">
                        {t('guideFull.solo.step3.pill2')}
                      </span>
                      <span className="px-3 py-1 rounded-lg bg-sky-50 text-sky-700 text-[11px] font-semibold border border-sky-100">
                        {t('guideFull.solo.step3.pill3')}
                      </span>
                    </div>
                  </div>

                  {/* MINH HỌA TIẾN TRÌNH CHỤP 4 Ô */}
                  <div className="lg:col-span-7 bg-slate-50/80 rounded-2xl p-5 border border-slate-200/70">
                    <div className="flex items-center justify-between mb-3 text-xs">
                      <span className="font-bold text-slate-800">{t('guideFull.solo.step3.mockProgress')}</span>
                      <span className="text-pink-600 font-bold bg-pink-50 px-2.5 py-0.5 rounded-full border border-pink-100">
                        {t('guideFull.solo.step3.mockSlotActive')}
                      </span>
                    </div>

                    <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs mb-4 flex items-center gap-3">
                      <Bot size={22} className="text-purple-600 shrink-0" />
                      <div className="text-xs">
                        <span className="font-bold text-slate-800">{t('guideFull.solo.step3.mockAiLabel')}</span>
                        <p className="text-slate-500 mt-0.5">{t('guideFull.solo.step3.mockAiTip')}</p>
                      </div>
                    </div>

                    <div className="grid grid-cols-4 gap-2.5">
                      <div className="bg-emerald-50 rounded-xl p-2 border-2 border-emerald-400 text-center">
                        <div className="text-[10px] font-bold text-emerald-700">{t('guideFull.solo.step3.mockSlot1')}</div>
                        <div className="text-[10px] text-emerald-600 mt-1">{t('guideFull.solo.step3.mockCaptured')}</div>
                      </div>
                      <div className="bg-emerald-50 rounded-xl p-2 border-2 border-emerald-400 text-center">
                        <div className="text-[10px] font-bold text-emerald-700">{t('guideFull.solo.step3.mockSlot2')}</div>
                        <div className="text-[10px] text-emerald-600 mt-1">{t('guideFull.solo.step3.mockCaptured')}</div>
                      </div>
                      <div className="bg-pink-500 text-white rounded-xl p-2 border-2 border-pink-600 text-center shadow-sm">
                        <div className="text-[10px] font-bold">{t('guideFull.solo.step3.mockSlot3')}</div>
                        <div className="text-[10px] font-semibold mt-1 animate-pulse">00:03s...</div>
                      </div>
                      <div className="bg-slate-100 rounded-xl p-2 border border-dashed border-slate-300 text-center text-slate-400">
                        <div className="text-[10px] font-bold">{t('guideFull.solo.step3.mockSlot4')}</div>
                        <div className="text-[10px] mt-1">{t('guideFull.solo.step3.mockWaiting')}</div>
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2 mt-4 pt-3 border-t border-slate-200 text-xs">
                      <button className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-600 font-semibold hover:bg-slate-100">
                        {t('guideFull.solo.step3.mockRetake')}
                      </button>
                      <button className="px-3 py-1.5 rounded-lg bg-pink-600 text-white font-bold hover:bg-pink-700 shadow-2xs">
                        {t('guideFull.solo.step3.mockKeep')}
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* BƯỚC 04: TRANG TRÍ STICKER & HẬU KỲ Y2K */}
              <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-sm transition hover:shadow-md">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                  {/* CANVAS TRANG TRÍ STICKER */}
                  <div className="lg:col-span-7 order-2 lg:order-1 bg-gradient-to-tr from-pink-50/50 via-purple-50/40 to-sky-50/50 rounded-2xl p-5 border border-purple-100">
                    <div className="flex items-center justify-between text-xs text-slate-500 mb-3">
                      <span className="font-bold text-purple-700">{t('guideFull.solo.step4.mockHeaderLeft')}</span>
                      <span className="text-[11px] bg-white px-2 py-0.5 rounded border border-purple-200 text-purple-600 font-semibold">
                        {t('guideFull.solo.step4.mockHeaderRight')}
                      </span>
                    </div>

                    <div className="h-40 bg-white/90 rounded-xl border border-purple-200 shadow-inner flex items-center justify-center relative p-4 overflow-hidden">
                      <span className="absolute top-3 left-4 text-xl">💖</span>
                      <span className="absolute bottom-3 right-6 text-xl">👾</span>
                      <span className="absolute top-4 right-10 text-xl">🕶️</span>
                      <div className="text-center">
                        <div className="px-4 py-1.5 rounded-full bg-slate-900 text-white font-mono text-xs font-bold shadow-md">
                          {t('guideFull.solo.step4.mockCanvasTitle')}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-2 font-medium">
                          {t('guideFull.solo.step4.mockCanvasSub')}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-around mt-3 bg-white p-2.5 rounded-xl border border-slate-200 text-xl">
                      <span className="hover:scale-125 transition-transform cursor-pointer">💖</span>
                      <span className="hover:scale-125 transition-transform cursor-pointer">🕶️</span>
                      <span className="hover:scale-125 transition-transform cursor-pointer">👑</span>
                      <span className="hover:scale-125 transition-transform cursor-pointer">✨</span>
                      <span className="hover:scale-125 transition-transform cursor-pointer">🦋</span>
                      <span className="hover:scale-125 transition-transform cursor-pointer">🎀</span>
                    </div>
                  </div>

                  <div className="lg:col-span-5 order-1 lg:order-2 space-y-4">
                    <div className="inline-flex items-center gap-2">
                      <span className="text-3xl font-black text-rose-500 font-mono tracking-tight">04</span>
                      <span className="text-[10px] uppercase font-bold tracking-widest text-slate-400 bg-slate-100 px-2 py-0.5 rounded">
                        {t('guideFull.solo.step4.tag')}
                      </span>
                    </div>
                    <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                      {t('guideFull.solo.step4.title')}
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                      {t('guideFull.solo.step4.desc')}
                    </p>
                    <div className="flex flex-wrap gap-2 pt-2">
                      <span className="px-3 py-1 rounded-lg bg-rose-50 text-rose-700 text-[11px] font-semibold border border-rose-100">
                        {t('guideFull.solo.step4.pill1')}
                      </span>
                      <span className="px-3 py-1 rounded-lg bg-purple-50 text-purple-700 text-[11px] font-semibold border border-purple-100">
                        {t('guideFull.solo.step4.pill2')}
                      </span>
                      <span className="px-3 py-1 rounded-lg bg-pink-50 text-pink-700 text-[11px] font-semibold border border-pink-100">
                        {t('guideFull.solo.step4.pill3')}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* BƯỚC 05: TẢI VỀ & CHIA SẺ CỘNG ĐỒNG */}
              <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-sm transition hover:shadow-md">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                  <div className="lg:col-span-5 space-y-4">
                    <div className="inline-flex items-center gap-2">
                      <span className="text-3xl font-black text-emerald-600 font-mono tracking-tight">05</span>
                      <span className="text-[10px] uppercase font-bold tracking-widest text-slate-400 bg-slate-100 px-2 py-0.5 rounded">
                        {t('guideFull.solo.step5.tag')}
                      </span>
                    </div>
                    <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                      {t('guideFull.solo.step5.title')}
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                      {t('guideFull.solo.step5.desc')}
                    </p>
                    <div className="flex flex-wrap gap-2 pt-2">
                      <span className="px-3 py-1 rounded-lg bg-emerald-50 text-emerald-700 text-[11px] font-semibold border border-emerald-100">
                        {t('guideFull.solo.step5.pill1')}
                      </span>
                      <span className="px-3 py-1 rounded-lg bg-sky-50 text-sky-700 text-[11px] font-semibold border border-sky-100">
                        {t('guideFull.solo.step5.pill2')}
                      </span>
                      <span className="px-3 py-1 rounded-lg bg-purple-50 text-purple-700 text-[11px] font-semibold border border-purple-100">
                        {t('guideFull.solo.step5.pill3')}
                      </span>
                    </div>
                  </div>

                  {/* MINH HỌA QR & NÚT DOWNLOAD */}
                  <div className="lg:col-span-7 bg-slate-50/80 rounded-2xl p-6 border border-slate-200/70 text-center">
                    <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm inline-block max-w-sm w-full mx-auto">
                      <div className="flex items-center justify-center gap-4 mb-4">
                        <div className="w-16 h-16 rounded-xl bg-slate-900 text-white flex items-center justify-center font-mono text-2xl font-bold">
                          <QrCode size={36} />
                        </div>
                        <div className="text-left">
                          <div className="text-xs font-bold text-slate-900">{t('guideFull.solo.step5.mockQrTitle')}</div>
                          <div className="text-[11px] text-slate-400 mt-0.5">{t('guideFull.solo.step5.mockQrSub')}</div>
                          <div className="text-[10px] text-purple-600 font-bold mt-1">{t('guideFull.solo.step5.mockQrCode')}</div>
                        </div>
                      </div>

                      <div className="flex gap-2">
                        <button className="flex-1 py-2.5 px-3 bg-slate-900 text-white text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 shadow-sm hover:bg-slate-800">
                          <Download size={14} /> {t('guideFull.solo.step5.mockDownloadZip')}
                        </button>
                        <button className="py-2.5 px-4 bg-slate-100 text-slate-700 text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 hover:bg-slate-200">
                          <Share2 size={14} /> {t('guideFull.solo.step5.mockShare')}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB CONTENT 2: CHỤP NHÓM TỪ XA (GROUP MODE) */}
          {activeTab === 'group' && (
            <div className="space-y-8 animate-fadeIn">
              <div className="flex items-center justify-between border-b border-slate-200/80 pb-3">
                <div className="flex items-center gap-2">
                  <div className="w-2.5 h-2.5 rounded-full bg-purple-500" />
                  <span className="text-xs font-bold uppercase tracking-wider text-purple-600">{t('guideFull.group.headerLabel')}</span>
                </div>
                <span className="text-[11px] font-semibold text-slate-400 bg-slate-100 px-3 py-1 rounded-full">
                  {t('guideFull.group.estTime')}
                </span>
              </div>

              {/* BƯỚC G1: TẠO PHÒNG & CHỌN QUY MÔ */}
              <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-sm transition hover:shadow-md">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                  <div className="lg:col-span-5 space-y-4">
                    <div className="inline-flex items-center gap-2">
                      <span className="text-3xl font-black text-purple-600 font-mono tracking-tight">01</span>
                      <span className="text-[10px] uppercase font-bold tracking-widest text-slate-400 bg-slate-100 px-2 py-0.5 rounded">
                        {t('guideFull.group.step1.tag')}
                      </span>
                    </div>
                    <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                      {t('guideFull.group.step1.title')}
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                      {t('guideFull.group.step1.desc')}
                    </p>
                    <div className="flex flex-wrap gap-2 pt-2">
                      <span className="px-3 py-1 rounded-lg bg-purple-50 text-purple-700 text-[11px] font-semibold border border-purple-100">
                        {t('guideFull.group.step1.pill1')}
                      </span>
                      <span className="px-3 py-1 rounded-lg bg-sky-50 text-sky-700 text-[11px] font-semibold border border-sky-100">
                        {t('guideFull.group.step1.pill2')}
                      </span>
                      <span className="px-3 py-1 rounded-lg bg-pink-50 text-pink-700 text-[11px] font-semibold border border-pink-100">
                        {t('guideFull.group.step1.pill3')}
                      </span>
                    </div>
                  </div>

                  {/* MINH HỌA GIAO DIỆN TẠO PHÒNG */}
                  <div className="lg:col-span-7 bg-slate-50/80 rounded-2xl p-5 border border-slate-200/70">
                    <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm space-y-3">
                      <div className="flex items-center justify-between text-xs pb-2 border-b border-slate-100">
                        <span className="font-bold text-slate-800">{t('guideFull.group.step1.mockTitle')}</span>
                        <span className="font-mono bg-purple-50 text-purple-700 px-2 py-0.5 rounded font-bold">{t('guideFull.group.step1.mockCode')}</span>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-500 mb-1">{t('guideFull.group.step1.mockRoomNameLabel')}</div>
                        <div className="text-xs font-semibold bg-slate-50 p-2 rounded-lg border border-slate-200">
                          {t('guideFull.group.step1.mockRoomNameVal')}
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <div className="text-[11px] text-slate-500 mb-1">{t('guideFull.group.step1.mockMembersLabel')}</div>
                          <div className="text-xs font-semibold bg-purple-50 p-2 rounded-lg border border-purple-200 text-purple-700 font-bold">
                            {t('guideFull.group.step1.mockMembersVal')}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] text-slate-500 mb-1">{t('guideFull.group.step1.mockLobbyTimeLabel')}</div>
                          <div className="text-xs font-semibold bg-slate-50 p-2 rounded-lg border border-slate-200">
                            {t('guideFull.group.step1.mockLobbyTimeVal')}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* BƯỚC G2: CHỌN KÍCH THƯỚC & THEME KHUNG HÌNH NHÓM */}
              <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-sm transition hover:shadow-md">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                  <div className="lg:col-span-7 order-2 lg:order-1 bg-slate-50/80 rounded-2xl p-5 border border-slate-200/70">
                    <div className="flex items-center justify-between text-xs mb-3 text-slate-500">
                      <span className="font-bold text-slate-800">{t('guideFull.group.step2.mockTitle')}</span>
                      <span className="text-[11px] text-purple-600 font-semibold bg-purple-50 px-2 py-0.5 rounded">
                        {t('guideFull.group.step2.mockBadge')}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-3">
                      <div className="bg-white p-3 rounded-xl border-2 border-purple-500 shadow-sm text-center">
                        <div className="h-20 bg-purple-50 rounded-lg border border-purple-200 grid grid-cols-2 gap-1 p-1 mb-2">
                          <div className="bg-purple-200 rounded-xs" />
                          <div className="bg-purple-200 rounded-xs" />
                          <div className="bg-purple-200 rounded-xs" />
                          <div className="bg-purple-200 rounded-xs" />
                        </div>
                        <div className="text-xs font-bold text-slate-800">{t('guideFull.group.step2.card1Title')}</div>
                        <div className="text-[10px] text-purple-600 font-bold">{t('guideFull.group.step2.card1Sub')}</div>
                      </div>
                      <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs text-center opacity-80">
                        <div className="h-20 bg-pink-50 rounded-lg border border-pink-200 flex flex-col justify-between p-1 mb-2">
                          <div className="h-3 bg-pink-200 rounded-xs" />
                          <div className="h-3 bg-pink-200 rounded-xs" />
                          <div className="h-3 bg-pink-200 rounded-xs" />
                          <div className="h-3 bg-pink-200 rounded-xs" />
                        </div>
                        <div className="text-xs font-bold text-slate-800">{t('guideFull.group.step2.card2Title')}</div>
                        <div className="text-[10px] text-slate-500">{t('guideFull.group.step2.card2Sub')}</div>
                      </div>
                      <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs text-center opacity-80">
                        <div className="h-20 bg-sky-50 rounded-lg border border-sky-200 grid grid-cols-2 gap-1 p-1 mb-2">
                          <div className="col-span-2 h-8 bg-sky-200 rounded-xs" />
                          <div className="h-8 bg-sky-200 rounded-xs" />
                          <div className="h-8 bg-sky-200 rounded-xs" />
                        </div>
                        <div className="text-xs font-bold text-slate-800">{t('guideFull.group.step2.card3Title')}</div>
                        <div className="text-[10px] text-slate-500">{t('guideFull.group.step2.card3Sub')}</div>
                      </div>
                    </div>
                  </div>

                  <div className="lg:col-span-5 order-1 lg:order-2 space-y-4">
                    <div className="inline-flex items-center gap-2">
                      <span className="text-3xl font-black text-sky-600 font-mono tracking-tight">02</span>
                      <span className="text-[10px] uppercase font-bold tracking-widest text-slate-400 bg-slate-100 px-2 py-0.5 rounded">
                        {t('guideFull.group.step2.tag')}
                      </span>
                    </div>
                    <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                      {t('guideFull.group.step2.title')}
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                      {t('guideFull.group.step2.desc')}
                    </p>
                    <div className="flex flex-wrap gap-2 pt-2">
                      <span className="px-3 py-1 rounded-lg bg-sky-50 text-sky-700 text-[11px] font-semibold border border-sky-100">
                        {t('guideFull.group.step2.pill1')}
                      </span>
                      <span className="px-3 py-1 rounded-lg bg-purple-50 text-purple-700 text-[11px] font-semibold border border-purple-100">
                        {t('guideFull.group.step2.pill2')}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* BƯỚC G3: MỜI BẠN BÈ VÀO SẢNH CHỜ (LOBBY) */}
              <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-sm transition hover:shadow-md">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                  <div className="lg:col-span-5 space-y-4">
                    <div className="inline-flex items-center gap-2">
                      <span className="text-3xl font-black text-pink-600 font-mono tracking-tight">03</span>
                      <span className="text-[10px] uppercase font-bold tracking-widest text-slate-400 bg-slate-100 px-2 py-0.5 rounded">
                        {t('guideFull.group.step3.tag')}
                      </span>
                    </div>
                    <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                      {t('guideFull.group.step3.title')}
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                      {t('guideFull.group.step3.desc')}
                    </p>
                    <div className="flex flex-wrap gap-2 pt-2">
                      <span className="px-3 py-1 rounded-lg bg-pink-50 text-pink-700 text-[11px] font-semibold border border-pink-100">
                        {t('guideFull.group.step3.pill1')}
                      </span>
                      <span className="px-3 py-1 rounded-lg bg-purple-50 text-purple-700 text-[11px] font-semibold border border-purple-100">
                        {t('guideFull.group.step3.pill2')}
                      </span>
                      <span className="px-3 py-1 rounded-lg bg-emerald-50 text-emerald-700 text-[11px] font-semibold border border-emerald-100">
                        {t('guideFull.group.step3.pill3')}
                      </span>
                    </div>
                  </div>

                  {/* MINH HỌA SẢNH CHỜ LOBBY */}
                  <div className="lg:col-span-7 bg-slate-900 rounded-2xl p-5 text-white">
                    <div className="flex items-center justify-between text-xs pb-3 border-b border-slate-800">
                      <div className="flex items-center gap-2">
                        <Radio size={14} className="text-emerald-400 animate-pulse" />
                        <span className="text-emerald-400 font-bold">{t('guideFull.group.step3.mockLobbyLive')}</span>
                      </div>
                      <span className="text-slate-400">{t('guideFull.group.step3.mockJoined')}</span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 my-4">
                      <div className="bg-slate-800 p-2.5 rounded-xl border border-emerald-500/60 text-center">
                        <div className="w-10 h-10 rounded-full bg-pink-500/20 text-pink-400 mx-auto flex items-center justify-center font-bold text-xs mb-1 border border-pink-500/40">
                          Lan
                        </div>
                        <div className="text-[11px] font-bold">Lan (Host)</div>
                        <div className="text-[9px] text-emerald-400">{t('guideFull.group.step3.mockReady')}</div>
                      </div>

                      <div className="bg-slate-800 p-2.5 rounded-xl border border-emerald-500/60 text-center">
                        <div className="w-10 h-10 rounded-full bg-purple-500/20 text-purple-400 mx-auto flex items-center justify-center font-bold text-xs mb-1 border border-purple-500/40">
                          Minh
                        </div>
                        <div className="text-[11px] font-bold">Minh</div>
                        <div className="text-[9px] text-emerald-400">{t('guideFull.group.step3.mockReady')}</div>
                      </div>

                      <div className="bg-slate-800 p-2.5 rounded-xl border border-emerald-500/60 text-center">
                        <div className="w-10 h-10 rounded-full bg-sky-500/20 text-sky-400 mx-auto flex items-center justify-center font-bold text-xs mb-1 border border-sky-500/40">
                          Trang
                        </div>
                        <div className="text-[11px] font-bold">Trang</div>
                        <div className="text-[9px] text-emerald-400">{t('guideFull.group.step3.mockReady')}</div>
                      </div>

                      <div className="bg-slate-800 p-2.5 rounded-xl border border-emerald-500/60 text-center">
                        <div className="w-10 h-10 rounded-full bg-amber-500/20 text-amber-400 mx-auto flex items-center justify-center font-bold text-xs mb-1 border border-amber-500/40">
                          Huy
                        </div>
                        <div className="text-[11px] font-bold">Huy</div>
                        <div className="text-[9px] text-emerald-400">{t('guideFull.group.step3.mockReady')}</div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-slate-800 text-[11px]">
                      <span className="text-slate-400">{t('guideFull.group.step3.mockDevicesOk')}</span>
                      <span className="text-pink-400 font-bold">{t('guideFull.group.step3.mockEnterStudio')}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* BƯỚC G4: ĐỒNG BỘ CHỤP TRONG STUDIO TỪ XA */}
              <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-sm transition hover:shadow-md">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                  {/* MINH HỌA STUDIO GHÉP 4 Ô */}
                  <div className="lg:col-span-7 order-2 lg:order-1 bg-slate-50/80 rounded-2xl p-5 border border-slate-200/70">
                    <div className="text-xs text-slate-500 font-medium mb-3 flex items-center justify-between">
                      <span className="font-bold text-slate-800">{t('guideFull.group.step4.mockStudioTitle')}</span>
                      <span className="text-red-500 font-bold animate-pulse">{t('guideFull.group.step4.mockCountdown')}</span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 bg-slate-900 p-3 rounded-xl">
                      <div className="aspect-video bg-slate-800 rounded-lg flex items-center justify-center border border-slate-700 relative">
                        <span className="text-xs text-slate-300 font-semibold">Lan (Cam 1)</span>
                        <span className="absolute bottom-1 right-2 text-[10px] text-emerald-400">LIVE</span>
                      </div>
                      <div className="aspect-video bg-slate-800 rounded-lg flex items-center justify-center border border-slate-700 relative">
                        <span className="text-xs text-slate-300 font-semibold">Minh (Cam 2)</span>
                        <span className="absolute bottom-1 right-2 text-[10px] text-emerald-400">LIVE</span>
                      </div>
                      <div className="aspect-video bg-slate-800 rounded-lg flex items-center justify-center border border-slate-700 relative">
                        <span className="text-xs text-slate-300 font-semibold">Trang (Cam 3)</span>
                        <span className="absolute bottom-1 right-2 text-[10px] text-emerald-400">LIVE</span>
                      </div>
                      <div className="aspect-video bg-slate-800 rounded-lg flex items-center justify-center border border-slate-700 relative">
                        <span className="text-xs text-slate-300 font-semibold">Huy (Cam 4)</span>
                        <span className="absolute bottom-1 right-2 text-[10px] text-emerald-400">LIVE</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-xs text-slate-500 mt-3 pt-2 border-t border-slate-200">
                      <span>{t('guideFull.group.step4.mockProgress')}</span>
                      <span className="text-purple-600 font-bold">{t('guideFull.group.step4.mockWebrtc')}</span>
                    </div>
                  </div>

                  <div className="lg:col-span-5 order-1 lg:order-2 space-y-4">
                    <div className="inline-flex items-center gap-2">
                      <span className="text-3xl font-black text-rose-500 font-mono tracking-tight">04</span>
                      <span className="text-[10px] uppercase font-bold tracking-widest text-slate-400 bg-slate-100 px-2 py-0.5 rounded">
                        {t('guideFull.group.step4.tag')}
                      </span>
                    </div>
                    <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                      {t('guideFull.group.step4.title')}
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                      {t('guideFull.group.step4.desc')}
                    </p>
                    <div className="flex flex-wrap gap-2 pt-2">
                      <span className="px-3 py-1 rounded-lg bg-rose-50 text-rose-700 text-[11px] font-semibold border border-rose-100">
                        {t('guideFull.group.step4.pill1')}
                      </span>
                      <span className="px-3 py-1 rounded-lg bg-purple-50 text-purple-700 text-[11px] font-semibold border border-purple-100">
                        {t('guideFull.group.step4.pill2')}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* BƯỚC G5 & G6 ĐẶC BIỆT: PHÂN NHÁNH 2 OUTPUT HẬU KỲ & KẾT QUẢ */}
              <div className="bg-gradient-to-b from-purple-50/70 via-white to-pink-50/50 rounded-3xl p-6 sm:p-8 border-2 border-purple-200 shadow-sm">
                <div className="text-center max-w-2xl mx-auto mb-8">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-purple-100 text-purple-800 text-xs font-bold mb-2">
                    <Split size={14} />
                    <span>{t('guideFull.group.outputs.badge')}</span>
                  </div>
                  <h3 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
                    {t('guideFull.group.outputs.title')}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 mt-2">
                    {t('guideFull.group.outputs.desc')}
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">

                  {/* OUTPUT 1: CHỈ TRƯỞNG PHÒNG (HOST) EDIT */}
                  <div className="bg-white rounded-2xl p-6 border-2 border-purple-300 shadow-sm flex flex-col justify-between relative overflow-hidden">
                    <div className="absolute top-0 right-0 bg-gradient-to-l from-purple-600 to-indigo-600 text-white text-[10px] font-bold px-3 py-1 rounded-bl-xl">
                      OUTPUT 1
                    </div>
                    <div>
                      <div className="w-12 h-12 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center mb-4">
                        <Crown size={26} />
                      </div>
                      <h4 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                        <span>{t('guideFull.group.outputs.mode1.title')}</span>
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-purple-100 text-purple-700 font-semibold">
                          {t('guideFull.group.outputs.mode1.badge')}
                        </span>
                      </h4>
                      <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                        {t('guideFull.group.outputs.mode1.desc')}
                      </p>

                      <div className="my-5 p-4 bg-purple-50/60 rounded-xl border border-purple-100 space-y-2 text-xs">
                        <div className="font-bold text-purple-900 flex items-center gap-1.5">
                          <CheckCircle2 size={14} className="text-purple-600" />
                          <span>{t('guideFull.group.outputs.mode1.listTitle')}</span>
                        </div>
                        <ul className="list-disc list-inside text-slate-600 space-y-1 text-[11px]">
                          <li>{t('guideFull.group.outputs.mode1.item1Prefix')}<strong>{t('guideFull.group.outputs.mode1.item1Bold')}</strong>{t('guideFull.group.outputs.mode1.item1Suffix')}</li>
                          <li>{t('guideFull.group.outputs.mode1.item2')}</li>
                          <li>{t('guideFull.group.outputs.mode1.item3')}</li>
                        </ul>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-100 text-[11px] text-purple-700 font-semibold flex items-center justify-between">
                      <span>{t('guideFull.group.outputs.mode1.footerLeft')}</span>
                      <span className="px-2 py-0.5 bg-purple-100 rounded">{t('guideFull.group.outputs.mode1.footerRight')}</span>
                    </div>
                  </div>

                  {/* OUTPUT 2: TẤT CẢ THÀNH VIÊN ĐỀU ĐƯỢC EDIT */}
                  <div className="bg-white rounded-2xl p-6 border-2 border-pink-300 shadow-sm flex flex-col justify-between relative overflow-hidden">
                    <div className="absolute top-0 right-0 bg-gradient-to-l from-pink-600 to-rose-600 text-white text-[10px] font-bold px-3 py-1 rounded-bl-xl">
                      OUTPUT 2
                    </div>
                    <div>
                      <div className="w-12 h-12 rounded-xl bg-pink-100 text-pink-700 flex items-center justify-center mb-4">
                        <Palette size={26} />
                      </div>
                      <h4 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                        <span>{t('guideFull.group.outputs.mode2.title')}</span>
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-pink-100 text-pink-700 font-semibold">
                          {t('guideFull.group.outputs.mode2.badge')}
                        </span>
                      </h4>
                      <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                        {t('guideFull.group.outputs.mode2.desc')}
                      </p>

                      <div className="my-5 p-4 bg-pink-50/60 rounded-xl border border-pink-100 space-y-2 text-xs">
                        <div className="font-bold text-pink-900 flex items-center gap-1.5">
                          <CheckCircle2 size={14} className="text-pink-600" />
                          <span>{t('guideFull.group.outputs.mode2.listTitle')}</span>
                        </div>
                        <ul className="list-disc list-inside text-slate-600 space-y-1 text-[11px]">
                          <li>{t('guideFull.group.outputs.mode2.item1Prefix')}<strong>{t('guideFull.group.outputs.mode2.item1Bold')}</strong>{t('guideFull.group.outputs.mode2.item1Suffix')}</li>
                          <li>{t('guideFull.group.outputs.mode2.item2')}</li>
                          <li>{t('guideFull.group.outputs.mode2.item3')}</li>
                        </ul>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-100 text-[11px] text-pink-700 font-semibold flex items-center justify-between">
                      <span>{t('guideFull.group.outputs.mode2.footerLeft')}</span>
                      <span className="px-2 py-0.5 bg-pink-100 rounded">{t('guideFull.group.outputs.mode2.footerRight')}</span>
                    </div>
                  </div>

                </div>
              </div>
            </div>
          )}

          {/* MẸO CHUYÊN NGHIỆP & KHẮC PHỤC LỖI */}
          <div className="mt-16">
            <div className="text-center mb-8">
              <span className="text-[11px] font-bold uppercase tracking-widest text-sky-600 bg-sky-50 border border-sky-200 px-3 py-1 rounded-full inline-flex items-center gap-1.5">
                <Lightbulb size={13} />
                {t('guideFull.tips.badge')}
              </span>
              <h3 className="text-2xl sm:text-3xl font-bold text-slate-900 mt-2">
                {t('guideFull.tips.title')}
              </h3>
              <p className="text-xs sm:text-sm text-slate-500 mt-1">
                {t('guideFull.tips.desc')}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-2xs hover:shadow-md transition">
                <div className="w-12 h-12 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center mb-4 border border-sky-100">
                  <Lightbulb size={24} />
                </div>
                <h4 className="text-base font-bold text-slate-900 mb-2">{t('guideFull.tips.tip1Title')}</h4>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {t('guideFull.tips.tip1Desc')}
                </p>
                <div className="mt-4 text-[11px] font-semibold text-sky-600 flex items-center gap-1">
                  {t('guideFull.tips.tip1Footer')}
                </div>
              </div>

              <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-2xs hover:shadow-md transition">
                <div className="w-12 h-12 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center mb-4 border border-purple-100">
                  <Wifi size={24} />
                </div>
                <h4 className="text-base font-bold text-slate-900 mb-2">{t('guideFull.tips.tip2Title')}</h4>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {t('guideFull.tips.tip2Desc')}
                </p>
                <div className="mt-4 text-[11px] font-semibold text-purple-600 flex items-center gap-1">
                  {t('guideFull.tips.tip2Footer')}
                </div>
              </div>

              <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-2xs hover:shadow-md transition">
                <div className="w-12 h-12 rounded-xl bg-pink-50 text-pink-600 flex items-center justify-center mb-4 border border-pink-100">
                  <Bot size={24} />
                </div>
                <h4 className="text-base font-bold text-slate-900 mb-2">{t('guideFull.tips.tip3Title')}</h4>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {t('guideFull.tips.tip3Desc')}
                </p>
                <div className="mt-4 text-[11px] font-semibold text-pink-600 flex items-center gap-1">
                  {t('guideFull.tips.tip3Footer')}
                </div>
              </div>
            </div>
          </div>

          {/* CALL TO ACTION BOTTOM BANNER */}
          <div className="mt-16 rounded-3xl bg-gradient-to-r from-pink-500 via-purple-600 to-sky-500 p-8 sm:p-12 text-center text-white relative overflow-hidden shadow-xl shadow-purple-500/20">
            <div className="relative z-10 max-w-2xl mx-auto space-y-4">
              <span className="px-3.5 py-1 rounded-full bg-white/20 text-[11px] font-bold tracking-widest uppercase backdrop-blur-md">
                {t('guideFull.cta.badge')}
              </span>
              <h2 className="text-2xl sm:text-4xl font-extrabold tracking-tight">
                {t('guideFull.cta.title')}
              </h2>
              <p className="text-xs sm:text-sm text-purple-100 leading-relaxed">
                {t('guideFull.cta.desc')}
              </p>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-4">
                <button
                  onClick={() => navigate('/capture')}
                  className="w-full sm:w-auto px-6 py-3 rounded-2xl bg-white text-pink-600 font-bold text-xs sm:text-sm hover:bg-slate-100 transition shadow-lg flex items-center justify-center gap-2"
                >
                  <Camera size={16} />
                  <span>{t('guideFull.cta.soloBtn')}</span>
                </button>
                <button
                  onClick={() => navigate('/group/new')}
                  className="w-full sm:w-auto px-6 py-3 rounded-2xl bg-white/20 hover:bg-white/30 text-white font-bold text-xs sm:text-sm border border-white/40 transition backdrop-blur-md flex items-center justify-center gap-2"
                >
                  <Users size={16} />
                  <span>{t('guideFull.cta.groupBtn')}</span>
                </button>
              </div>
            </div>
          </div>

        </div>
      </div>
    </PublicLayout>
  );
}
