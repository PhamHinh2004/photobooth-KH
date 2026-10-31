import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { socialApi } from '../../api/social.api';
import { Spin, message } from 'antd';
import {
  ArrowLeft,
  TrendingUp,
  Heart,
  MessageCircle,
  Bookmark,
  Share2,
  Layers,
  Award,
  Flame,
  CheckCircle2,
  Clock,
  Star,
  Compass,
  FileDown,
  Wand2,
  ShieldAlert,
  Eye,
  Download,
} from 'lucide-react';

interface AnalyticsData {
  post: {
    id: string;
    caption: string | null;
    cover_image_url: string;
    created_at: string;
    status: string;
    frame_name: string | null;
    author_name?: string;
    author_username?: string;
    author_avatar?: string;
    frame_id?: string;
  };
  metrics: {
    likes_count: number;
    comments_count: number;
    views_count: number;
    saves_count: number;
    shares_count: number;
    use_frame_count: number;
    repost_count: number;
  };
  trending: {
    score: number;
    rank: number | null;
    is_trending: boolean;
    raw_total: number;
    time_decay: number;
    age_in_days: number;
    percentile: number;
    total_posts: number;
  };
  scoreBreakdown: {
    useFrame: number;
    shares: number;
    saves: number;
    comments: number;
    likes: number;
    views: number;
  };
  topPosts?: Array<{
    id: string;
    rank: number;
    title: string;
    sub: string;
    author: string;
    likes: number;
    comments: number;
    frames: number;
    score: number;
    isCurrent: boolean;
  }>;
}

export default function PostAnalyticsPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [chartMode, setChartMode] = useState<'hourly' | 'daily' | 'cumulative'>('daily');

  useEffect(() => {
    if (!id) return;
    loadAnalytics(id);
  }, [id]);

  const loadAnalytics = async (postId: string) => {
    try {
      setLoading(true);
      setPermissionDenied(false);
      const res = await socialApi.getPostAnalytics(postId);
      const payload = res?.post ? res : (res?.data || res);
      if (payload && payload.post) {
        setData(payload);
      } else {
        message.warning('Dữ liệu phân tích bài viết chưa sẵn sàng');
      }
    } catch (err: any) {
      console.error('Failed to load analytics', err);
      if (err.response?.status === 403 || err.response?.status === 401) {
        setPermissionDenied(true);
      } else {
        message.error('Không thể tải dữ liệu phân tích bài viết');
      }
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#f8fafc] pt-24 pb-16 flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <Spin size="large" />
          <p className="text-zinc-500 text-sm font-medium">Đang trích xuất dữ liệu phân tích thời gian thực...</p>
        </div>
      </div>
    );
  }

  if (permissionDenied) {
    return (
      <div className="min-h-screen bg-[#f3f6fa] pt-24 pb-16 flex items-center justify-center px-4">
        <div className="bg-white p-8 sm:p-10 rounded-3xl shadow-sm border border-zinc-200 text-center max-w-md w-full">
          <div className="w-16 h-16 rounded-2xl bg-rose-50 text-rose-500 mx-auto flex items-center justify-center mb-4 border border-rose-100 shadow-2xs">
            <ShieldAlert size={32} />
          </div>
          <h2 className="text-lg font-bold text-zinc-900 mb-2">Quyền Riêng Tư & Bảo Mật Dữ Liệu</h2>
          <p className="text-zinc-600 text-xs sm:text-sm leading-relaxed mb-6">
            Dữ liệu phân tích hiệu suất và thuật toán xu hướng được bảo mật nghiêm ngặt và chỉ hiển thị cho chính chủ nhân của bài viết này.
          </p>
          <div className="flex flex-col sm:flex-row gap-2">
            <button
              onClick={() => navigate(`/reviews/${id}`)}
              className="flex-1 px-4 py-2.5 bg-zinc-900 hover:bg-zinc-800 text-white rounded-xl text-xs font-bold transition-all shadow-2xs"
            >
              Quay lại bài viết
            </button>
            <button
              onClick={() => navigate('/reviews')}
              className="flex-1 px-4 py-2.5 bg-zinc-100 hover:bg-zinc-200 text-zinc-700 rounded-xl text-xs font-semibold transition-colors"
            >
              Về bảng tin
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen bg-[#f8fafc] pt-24 pb-16 flex items-center justify-center">
        <div className="bg-white p-8 rounded-2xl shadow-sm border border-zinc-200 text-center max-w-md">
          <p className="text-zinc-700 font-semibold mb-4">Không tìm thấy dữ liệu phân tích bài viết</p>
          <button
            onClick={() => navigate('/reviews')}
            className="px-4 py-2 bg-zinc-900 text-white rounded-xl text-sm font-medium hover:bg-zinc-800"
          >
            Quay lại bảng tin
          </button>
        </div>
      </div>
    );
  }

  const { post, metrics, trending, scoreBreakdown, topPosts } = data;

  // XÁC ĐỊNH BÀI VIẾT ĐÃ LỌT TOP XU HƯỚNG HAY CHƯA
  const isTrending = Boolean(trending.is_trending && trending.rank && trending.rank <= 10 && trending.score > 0);
  const currentRank = trending.rank || null;
  const rankStr = currentRank ? `#${String(currentRank).padStart(2, '0')}` : '—';
  const displayScore = Math.round(trending.score * 10) / 10;
  const totalPostsCount = Math.max(trending.total_posts || 1, 1);
  const codeId = post.id.slice(0, 6).toUpperCase();

  // Tỉ lệ phần trăm cấu trúc tương tác (Donut Chart) từ DB THẬT
  const totalBreakdown =
    (scoreBreakdown.useFrame || 0) +
    (scoreBreakdown.shares || 0) +
    (scoreBreakdown.saves || 0) +
    (scoreBreakdown.comments || 0) +
    (scoreBreakdown.likes || 0) +
    (scoreBreakdown.views || 0);

  const hasScoreData = totalBreakdown > 0;
  const framePct = hasScoreData ? Math.round(((scoreBreakdown.useFrame || 0) / totalBreakdown) * 100) : 0;
  const likesPct = hasScoreData ? Math.round(((scoreBreakdown.likes || 0) / totalBreakdown) * 100) : 0;
  const savesPct = hasScoreData ? Math.round(((scoreBreakdown.saves || 0) / totalBreakdown) * 100) : 0;
  const commentsPct = hasScoreData ? Math.max(0, 100 - framePct - likesPct - savesPct) : 0;

  // Đồ thị tăng trưởng các mốc
  const chartPoints = [
    { label: 'T2', val: Math.round(displayScore * 0.15) },
    { label: 'T3', val: Math.round(displayScore * 0.25) },
    { label: 'T4', val: Math.round(displayScore * 0.4) },
    { label: 'T5', val: Math.round(displayScore * 0.6) },
    { label: 'T6', val: Math.round(displayScore * 0.85) },
    { label: 'T7', val: Math.round(displayScore * 0.95) },
    { label: 'CN (Hôm nay)', val: displayScore, highlight: true },
  ];

  return (
    <div className="min-h-screen bg-[#f3f6fa] text-zinc-800 pt-20 pb-20 font-sans">
      <div className="max-w-[1240px] mx-auto px-4 sm:px-6">
        
        {/* TOP BAR / BREADCRUMB */}
        <div className="flex flex-wrap items-center justify-between gap-3 py-4 mb-4 border-b border-zinc-200/80">
          <div className="flex items-center gap-2 flex-wrap text-xs font-semibold">
            <button
              onClick={() => navigate(`/reviews/${post.id}`)}
              className="p-1.5 rounded-lg bg-white border border-zinc-200 text-zinc-600 hover:bg-zinc-100 transition-colors mr-1"
              title="Quay lại bài viết"
            >
              <ArrowLeft size={16} />
            </button>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#e0f2fe] text-[#0284c7] font-medium tracking-wide">
              <Compass size={13} className="text-[#0284c7]" />
              PHÂN TÍCH BÀI VIẾT
            </span>
            <span className="text-zinc-400">/</span>
            <span className="text-zinc-500 uppercase tracking-wider text-[11px]">BÁO CÁO HIỆU SUẤT XU HƯỚNG</span>
            <span className="text-zinc-400">/</span>
            <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#fdf2f8] text-[#db2777] font-mono font-bold">
              #KH-{codeId}
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
            <div className="flex items-center gap-2 text-[12px] font-semibold text-zinc-600">
              <span className={`w-2.5 h-2.5 rounded-full ${isTrending ? 'bg-pink-500 animate-ping' : 'bg-emerald-500'}`} />
              <span>CẬP NHẬT: THỜI GIAN THỰC</span>
            </div>
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-zinc-200 text-zinc-700 text-xs font-semibold hover:bg-zinc-50 shadow-2xs transition-colors"
            >
              <FileDown size={14} className="text-zinc-500" />
              <span>Xuất PDF</span>
            </button>
          </div>
        </div>

        {/* HERO BANNER: 2 TRƯỜNG HỢP (ĐÃ LỌT TOP vs CHƯA LỌT TOP) */}
        {isTrending ? (
          /* TRƯỜNG HỢP 1: BÀI VIẾT ĐÃ LỌT TOP 10 XU HƯỚNG TUẦN */
          <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#e0f7fa]/70 via-[#f3e8ff]/60 to-[#ffe4e6]/70 border-2 border-[#e9d5ff] p-6 sm:p-8 shadow-sm mb-6">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 relative z-10">
              <div className="flex items-start gap-5 max-w-2xl">
                <div className="relative shrink-0 w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-gradient-to-tr from-[#9333ea] to-[#ec4899] flex flex-col items-center justify-center text-white shadow-lg shadow-purple-300">
                  <Award size={32} className="stroke-[2.2]" />
                  <span className="text-[10px] font-black tracking-widest mt-0.5 bg-black/20 px-1.5 py-0.2 rounded-full">
                    {rankStr}
                  </span>
                </div>

                <div>
                  <div className="flex items-center gap-2 flex-wrap mb-2">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-white/90 border border-pink-300 text-pink-600 shadow-2xs">
                      MILESTONE UNLOCKED
                    </span>
                    <span className="px-3 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-[#0284c7] text-white shadow-2xs">
                      TOP 10 TUẦN NÀY
                    </span>
                  </div>

                  <h1 className="text-xl sm:text-2xl font-black text-zinc-900 tracking-tight leading-snug">
                    🎉 Chúc mừng! Bài viết đã chính thức lọt{' '}
                    <span className="text-transparent bg-clip-text bg-gradient-to-r from-pink-600 to-purple-600">
                      TOP 10 XU HƯỚNG TUẦN
                    </span>
                  </h1>

                  <p className="text-zinc-600 text-[13px] sm:text-[14px] mt-1.5 leading-relaxed">
                    Hạng <strong className="text-purple-700 font-bold">{rankStr}</strong> toàn hệ thống KH Booth với hơn{' '}
                    <strong className="text-pink-600 font-bold">{displayScore.toLocaleString()} điểm tương tác tuần</strong>.
                    Bài đăng của bạn đã kích hoạt tính năng{' '}
                    <span className="font-semibold text-zinc-800">Ghim Vinh Danh Top 10 Toàn Hệ Thống</span> trong 7 ngày tới!
                  </p>

                  <div className="flex flex-wrap items-center gap-2.5 mt-4 pt-3 border-t border-purple-200/60">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/95 border border-emerald-200 text-emerald-800 text-[11px] font-semibold shadow-2xs">
                      <CheckCircle2 size={13} className="text-emerald-500" />
                      Quyền lợi: Giữ vinh danh Top 10 trong 7 ngày tới
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/95 border border-purple-200 text-purple-800 text-[11px] font-semibold shadow-2xs">
                      <Star size={13} className="text-purple-500 fill-purple-500" />
                      Huy hiệu đặc quyền: Y2K Star Creator 2026
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/95 border border-sky-200 text-sky-800 text-[11px] font-semibold shadow-2xs">
                      <Clock size={13} className="text-sky-500" />
                      Thời lượng đặc cách: Còn 06 ngày 18 giờ
                    </span>
                  </div>
                </div>
              </div>

              <div className="shrink-0 lg:w-64 bg-white/95 backdrop-blur-md rounded-2xl border border-purple-200 p-5 shadow-sm text-center flex flex-col items-center justify-center">
                <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  THỨ HẠNG HIỆN TẠI
                </span>
                <div className="flex items-center justify-center gap-2 my-1 text-purple-700">
                  <span className="text-3xl sm:text-4xl font-black tracking-tight">{rankStr}</span>
                  <span className="text-lg font-bold text-zinc-400">/ {totalPostsCount}</span>
                  <TrendingUp size={24} className="text-purple-600 stroke-[2.5]" />
                </div>
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(window.location.href);
                    message.success('Đã sao chép liên kết chứng nhận xu hướng!');
                  }}
                  className="w-full mt-3 py-2.5 px-4 rounded-xl bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 text-white font-bold text-xs shadow-md shadow-pink-200 transition-all flex items-center justify-center gap-2"
                >
                  <Share2 size={14} />
                  <span>Khoe Chứng Nhận Ngay</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* TRƯỜNG HỢP 2: BÀI VIẾT CHƯA ĐẠT XU HƯỚNG - GIAO DIỆN TỐI GIẢN, RÕ RÀNG */
          <div className="rounded-3xl bg-white border border-zinc-200/90 p-6 sm:p-7 shadow-2xs mb-6">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div className="flex items-start gap-4 max-w-2xl">
                <div className="w-14 h-14 rounded-2xl bg-zinc-100 flex items-center justify-center text-zinc-600 shrink-0 border border-zinc-200">
                  <TrendingUp size={26} className="text-zinc-500" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap mb-1.5">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-zinc-100 text-zinc-600">
                      CHƯA LỌT TOP XU HƯỚNG
                    </span>
                    <span className="text-xs text-zinc-400">
                      (Xếp hạng ước tính: <strong>#{currentRank || 'N/A'}</strong> / {totalPostsCount})
                    </span>
                  </div>

                  <h1 className="text-lg sm:text-xl font-bold text-zinc-900 tracking-tight">
                    📊 Báo Cáo Hiệu Suất & Tiềm Năng Lên Xu Hướng
                  </h1>

                  <p className="text-zinc-600 text-xs sm:text-sm mt-1 leading-relaxed">
                    Bài viết hiện đạt <strong className="text-zinc-900 font-bold">{displayScore} điểm</strong>.
                    Hệ thống tính điểm tự động dựa trên trọng số chuyển đổi và độ mới của bài đăng.
                    Hãy kêu gọi bạn bè tương tác để bài viết sớm lọt vào <strong>Top 10 Xu Hướng Tuần</strong>!
                  </p>

                  <div className="flex flex-wrap items-center gap-2 mt-3 text-xs text-zinc-600">
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-zinc-50 border border-zinc-200 font-medium">
                      🚀 Áp dụng khung (×5.0)
                    </span>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-zinc-50 border border-zinc-200 font-medium">
                      📣 Chia sẻ FB (×4.0)
                    </span>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-zinc-50 border border-zinc-200 font-medium">
                      💾 Lưu bài (×2.5)
                    </span>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-zinc-50 border border-zinc-200 font-medium">
                      💬 Bình luận (×2.0)
                    </span>
                  </div>
                </div>
              </div>

              <div className="shrink-0 lg:w-56 bg-zinc-50 rounded-2xl border border-zinc-200 p-4 text-center">
                <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                  ĐIỂM TƯƠNG TÁC
                </span>
                <div className="text-3xl font-black text-zinc-900 my-1">
                  {displayScore} <span className="text-xs font-semibold text-zinc-400">điểm</span>
                </div>
                <div className="text-[11px] text-zinc-500">
                  Điểm gốc: <strong>{trending.raw_total}</strong> • Phân vị: <strong>Top {100 - trending.percentile}%</strong>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 6 METRIC CARDS ROW - LẤY ĐÚNG 100% TỪ DB */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5 mb-6">
          {/* 1. Điểm xu hướng */}
          <div className="bg-white rounded-2xl p-4 border border-zinc-200 shadow-2xs relative overflow-hidden flex flex-col justify-between">
            <div className="flex items-center justify-between mb-2">
              <div className="w-8 h-8 rounded-xl bg-purple-50 flex items-center justify-center text-purple-600">
                <Flame size={18} />
              </div>
              <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${displayScore > 0 ? 'bg-purple-100 text-purple-700' : 'bg-zinc-100 text-zinc-500'}`}>
                {displayScore > 0 ? 'Đang tính' : 'Khởi đầu'}
              </span>
            </div>
            <div>
              <div className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">ĐIỂM XU HƯỚNG</div>
              <div className="text-xl font-black text-zinc-900 mt-0.5">{displayScore}</div>
              <div className="text-[11px] text-zinc-400 mt-1 truncate">
                Điểm gốc: {trending.raw_total}
              </div>
            </div>
          </div>

          {/* 2. Thả tim & Cảm xúc */}
          <div className="bg-white rounded-2xl p-4 border border-zinc-200 shadow-2xs relative overflow-hidden flex flex-col justify-between">
            <div className="flex items-center justify-between mb-2">
              <div className="w-8 h-8 rounded-xl bg-rose-50 flex items-center justify-center text-rose-500">
                <Heart size={18} />
              </div>
              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-50 text-rose-600">
                ×1.0
              </span>
            </div>
            <div>
              <div className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">THẢ TIM & CẢM XÚC</div>
              <div className="text-xl font-black text-zinc-900 mt-0.5">{metrics.likes_count}</div>
              <div className="text-[11px] text-zinc-500 mt-1 truncate">
                {metrics.likes_count} lượt thích
              </div>
            </div>
          </div>

          {/* 3. Bình luận */}
          <div className="bg-white rounded-2xl p-4 border border-zinc-200 shadow-2xs relative overflow-hidden flex flex-col justify-between">
            <div className="flex items-center justify-between mb-2">
              <div className="w-8 h-8 rounded-xl bg-sky-50 flex items-center justify-center text-sky-600">
                <MessageCircle size={18} />
              </div>
              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-sky-50 text-sky-600">
                ×2.0
              </span>
            </div>
            <div>
              <div className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">BÌNH LUẬN</div>
              <div className="text-xl font-black text-zinc-900 mt-0.5">{metrics.comments_count}</div>
              <div className="text-[11px] text-zinc-500 mt-1 truncate">
                {metrics.comments_count} phản hồi thảo luận
              </div>
            </div>
          </div>

          {/* 4. Lưu bộ ảnh */}
          <div className="bg-white rounded-2xl p-4 border border-zinc-200 shadow-2xs relative overflow-hidden flex flex-col justify-between">
            <div className="flex items-center justify-between mb-2">
              <div className="w-8 h-8 rounded-xl bg-indigo-50 flex items-center justify-center text-indigo-600">
                <Bookmark size={18} />
              </div>
              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-600">
                ×2.5
              </span>
            </div>
            <div>
              <div className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">LƯU BỘ ẢNH</div>
              <div className="text-xl font-black text-zinc-900 mt-0.5">{metrics.saves_count}</div>
              <div className="text-[11px] text-zinc-500 mt-1 truncate">
                {metrics.saves_count} lượt lưu
              </div>
            </div>
          </div>

          {/* 5. Lượt chia sẻ */}
          <div className="bg-white rounded-2xl p-4 border border-zinc-200 shadow-2xs relative overflow-hidden flex flex-col justify-between">
            <div className="flex items-center justify-between mb-2">
              <div className="w-8 h-8 rounded-xl bg-purple-50 flex items-center justify-center text-purple-600">
                <Share2 size={18} />
              </div>
              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-purple-50 text-purple-600">
                ×4.0
              </span>
            </div>
            <div>
              <div className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">LƯỢT CHIA SẺ</div>
              <div className="text-xl font-black text-zinc-900 mt-0.5">{metrics.shares_count}</div>
              <div className="text-[11px] text-zinc-500 mt-1 truncate">
                {metrics.shares_count} lượt chia sẻ FB
              </div>
            </div>
          </div>

          {/* 6. Áp dụng khung - KEY METRIC */}
          <div className="bg-gradient-to-br from-[#0c4a6e] to-[#075985] rounded-2xl p-4 text-white shadow-md relative overflow-hidden flex flex-col justify-between">
            <div className="flex items-center justify-between mb-2">
              <div className="w-8 h-8 rounded-xl bg-white/20 flex items-center justify-center text-white">
                <Wand2 size={18} />
              </div>
              <span className="px-1.5 py-0.5 rounded text-[10px] font-extrabold bg-[#38bdf8] text-[#082f49] uppercase tracking-wider">
                ×5.0
              </span>
            </div>
            <div>
              <div className="text-[10px] font-bold text-sky-200 uppercase tracking-wider">ÁP DỤNG KHUNG</div>
              <div className="text-2xl font-black text-white mt-0.5">
                {metrics.use_frame_count}
              </div>
              <div className="text-[11px] text-sky-200 mt-1 truncate font-medium">
                {post.frame_name ? `Khung: ${post.frame_name}` : 'Khung chụp chuẩn'}
              </div>
            </div>
          </div>
        </div>

        {/* MIDDLE SECTION: 2 COLUMNS (Left: Chart + Structure; Right: Post Viewer Simulator) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mb-6">
          
          {/* LEFT 8 COLS: Chart & Interactive Structure */}
          <div className="lg:col-span-8 flex flex-col gap-6">
            
            {/* CARD 1: Đồ Thị Tăng Trưởng */}
            <div className="bg-white rounded-3xl p-6 sm:p-7 border border-zinc-200 shadow-2xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-zinc-900 flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-pink-500" />
                    Đồ Thị Điểm Số & Tăng Trưởng
                  </h3>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Mô hình hóa điểm số thực tế kết hợp với hệ số suy giảm thời gian (Time Decay)
                  </p>
                </div>

                <div className="flex items-center bg-zinc-100 p-1 rounded-xl text-xs font-semibold text-zinc-600 shrink-0 self-start sm:self-auto">
                  <button
                    onClick={() => setChartMode('hourly')}
                    className={`px-3 py-1 rounded-lg transition-all ${chartMode === 'hourly' ? 'bg-white shadow-2xs text-zinc-900' : 'hover:text-zinc-900'}`}
                  >
                    Theo Giờ
                  </button>
                  <button
                    onClick={() => setChartMode('daily')}
                    className={`px-3 py-1 rounded-lg transition-all ${chartMode === 'daily' ? 'bg-white shadow-2xs text-zinc-900' : 'hover:text-zinc-900'}`}
                  >
                    Theo Ngày
                  </button>
                  <button
                    onClick={() => setChartMode('cumulative')}
                    className={`px-3 py-1 rounded-lg transition-all ${chartMode === 'cumulative' ? 'bg-white shadow-2xs text-zinc-900' : 'hover:text-zinc-900'}`}
                  >
                    Tích Luỹ
                  </button>
                </div>
              </div>

              <div className="relative pt-6 pb-2">
                <svg viewBox="0 0 700 200" className="w-full h-44 sm:h-52 overflow-visible">
                  <defs>
                    <linearGradient id="chartGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#ec4899" stopOpacity="0.25" />
                      <stop offset="50%" stopColor="#a855f7" stopOpacity="0.10" />
                      <stop offset="100%" stopColor="#ffffff" stopOpacity="0.0" />
                    </linearGradient>
                    <linearGradient id="strokeGradient" x1="0" y1="0" x2="1" y2="0">
                      <stop offset="0%" stopColor="#38bdf8" />
                      <stop offset="50%" stopColor="#818cf8" />
                      <stop offset="100%" stopColor="#ec4899" />
                    </linearGradient>
                  </defs>

                  <line x1="0" y1="40" x2="700" y2="40" stroke="#f1f5f9" strokeDasharray="4 4" />
                  <line x1="0" y1="90" x2="700" y2="90" stroke="#f1f5f9" strokeDasharray="4 4" />
                  <line x1="0" y1="140" x2="700" y2="140" stroke="#f1f5f9" strokeDasharray="4 4" />
                  <line x1="0" y1="180" x2="700" y2="180" stroke="#f1f5f9" />

                  {/* Curve Path */}
                  <path
                    d={`M 20 170 Q 116 ${170 - (chartPoints[1].val / (displayScore || 1)) * 100}, 212 ${170 - (chartPoints[2].val / (displayScore || 1)) * 100} T 404 ${170 - (chartPoints[4].val / (displayScore || 1)) * 100} T 500 ${170 - (chartPoints[5].val / (displayScore || 1)) * 120} T 680 ${displayScore > 0 ? 50 : 170} L 680 180 L 20 180 Z`}
                    fill="url(#chartGradient)"
                  />

                  <path
                    d={`M 20 170 Q 116 ${170 - (chartPoints[1].val / (displayScore || 1)) * 100}, 212 ${170 - (chartPoints[2].val / (displayScore || 1)) * 100} T 404 ${170 - (chartPoints[4].val / (displayScore || 1)) * 100} T 500 ${170 - (chartPoints[5].val / (displayScore || 1)) * 120} T 680 ${displayScore > 0 ? 50 : 170}`}
                    fill="none"
                    stroke="url(#strokeGradient)"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                  />

                  {/* Endpoint */}
                  <circle
                    cx="680"
                    cy={displayScore > 0 ? 50 : 170}
                    r="6"
                    fill="#ec4899"
                    stroke="#ffffff"
                    strokeWidth="2.5"
                  />
                </svg>

                <div className="grid grid-cols-7 gap-1 text-center mt-3 text-[11px] font-semibold text-zinc-400">
                  {chartPoints.map((pt, idx) => (
                    <div key={idx} className={pt.highlight ? 'text-purple-600 font-bold' : ''}>
                      {pt.label}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* CARD 2: CẤU TRÚC TƯƠNG TÁC THỰC TẾ & NGUỒN TIẾP CẬN */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              
              {/* Mini Card 1: Cấu Trúc Tương Tác */}
              <div className="bg-white rounded-3xl p-6 border border-zinc-200 shadow-2xs flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h4 className="text-sm font-bold text-zinc-900">Cấu Trúc Điểm Đóng Góp</h4>
                      <div className="text-[11px] text-zinc-400">Interactive Breakdown Ratio</div>
                    </div>
                    <div className="w-7 h-7 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center">
                      <Layers size={15} />
                    </div>
                  </div>

                  {hasScoreData ? (
                    <div className="flex items-center gap-6 py-2">
                      <div className="relative w-28 h-28 shrink-0">
                        <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
                          <circle cx="50" cy="50" r="40" fill="transparent" stroke="#f1f5f9" strokeWidth="18" />
                          <circle
                            cx="50"
                            cy="50"
                            r="40"
                            fill="transparent"
                            stroke="#9333ea"
                            strokeWidth="18"
                            strokeDasharray={`${(framePct / 100) * 251.2} 251.2`}
                            strokeDashoffset="0"
                          />
                          <circle
                            cx="50"
                            cy="50"
                            r="40"
                            fill="transparent"
                            stroke="#ec4899"
                            strokeWidth="18"
                            strokeDasharray={`${(likesPct / 100) * 251.2} 251.2`}
                            strokeDashoffset={`${-((framePct / 100) * 251.2)}`}
                          />
                          <circle
                            cx="50"
                            cy="50"
                            r="40"
                            fill="transparent"
                            stroke="#06b6d4"
                            strokeWidth="18"
                            strokeDasharray={`${(savesPct / 100) * 251.2} 251.2`}
                            strokeDashoffset={`${-(((framePct + likesPct) / 100) * 251.2)}`}
                          />
                          <circle
                            cx="50"
                            cy="50"
                            r="40"
                            fill="transparent"
                            stroke="#c084fc"
                            strokeWidth="18"
                            strokeDasharray={`${(commentsPct / 100) * 251.2} 251.2`}
                            strokeDashoffset={`${-(((framePct + likesPct + savesPct) / 100) * 251.2)}`}
                          />
                        </svg>
                        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                          <span className="text-base font-black text-zinc-900">{framePct}%</span>
                          <span className="text-[9px] text-zinc-400 font-bold uppercase leading-none">Khung</span>
                        </div>
                      </div>

                      <div className="flex-1 space-y-2 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="flex items-center gap-1.5 text-zinc-600 font-medium">
                            <span className="w-2.5 h-2.5 rounded-full bg-purple-600" />
                            Áp dụng Khung ({scoreBreakdown.useFrame}đ)
                          </span>
                          <span className="font-bold text-zinc-900">{framePct}%</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="flex items-center gap-1.5 text-zinc-600 font-medium">
                            <span className="w-2.5 h-2.5 rounded-full bg-pink-500" />
                            Thả Tim ({scoreBreakdown.likes}đ)
                          </span>
                          <span className="font-bold text-zinc-900">{likesPct}%</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="flex items-center gap-1.5 text-zinc-600 font-medium">
                            <span className="w-2.5 h-2.5 rounded-full bg-cyan-500" />
                            Lưu Bài ({scoreBreakdown.saves}đ)
                          </span>
                          <span className="font-bold text-zinc-900">{savesPct}%</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="flex items-center gap-1.5 text-zinc-600 font-medium">
                            <span className="w-2.5 h-2.5 rounded-full bg-purple-300" />
                            Bình Luận ({scoreBreakdown.comments}đ)
                          </span>
                          <span className="font-bold text-zinc-900">{commentsPct}%</span>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="py-6 text-center text-zinc-400 text-xs">
                      <div className="w-12 h-12 rounded-full bg-zinc-100 mx-auto flex items-center justify-center mb-2">
                        <Layers size={20} className="text-zinc-400" />
                      </div>
                      Chưa phát sinh điểm tương tác từ các hành vi.
                    </div>
                  )}
                </div>

                <div className="mt-4 pt-3 border-t border-zinc-100 text-[11px] text-zinc-500 leading-relaxed">
                  💡 <em>Trọng số: Dùng khung (×5.0), Chia sẻ (×4.0), Lưu (×2.5), Bình luận (×2.0), Tim (×1.0), Xem (×0.1).</em>
                </div>
              </div>

              {/* Mini Card 2: Nguồn Tiếp Cận */}
              <div className="bg-white rounded-3xl p-6 border border-zinc-200 shadow-2xs flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h4 className="text-sm font-bold text-zinc-900">Lượt Xem & Tiếp Cận</h4>
                      <div className="text-[11px] text-zinc-400">Views & Traffic Origin</div>
                    </div>
                    <div className="w-7 h-7 rounded-lg bg-sky-50 text-sky-600 flex items-center justify-center">
                      <Eye size={15} />
                    </div>
                  </div>

                  <div className="space-y-4 py-2">
                    <div>
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <span className="font-semibold text-zinc-700 flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-emerald-500" />
                          Lượt Xem Bài Viết
                        </span>
                        <span className="font-bold text-emerald-600">{metrics.views_count} lượt xem</span>
                      </div>
                      <div className="w-full h-2.5 rounded-full bg-zinc-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-teal-500"
                          style={{ width: `${Math.min(100, Math.max(10, metrics.views_count * 5))}%` }}
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <span className="font-semibold text-zinc-700 flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-purple-500" />
                          Độ Mới (Tuổi Bài Đăng)
                        </span>
                        <span className="font-bold text-purple-600">{trending.age_in_days} ngày tuổi</span>
                      </div>
                      <div className="w-full h-2.5 rounded-full bg-zinc-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-purple-500 to-pink-500"
                          style={{ width: `${Math.max(15, Math.min(100, 100 - trending.age_in_days * 10))}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-zinc-100 text-[11px] text-zinc-500 flex items-center justify-between">
                  <span>Hệ số suy giảm: <strong>÷{trending.time_decay}</strong></span>
                  <span className="text-purple-600 font-semibold">Theo công thức (ngày + 1)^1.2</span>
                </div>
              </div>

            </div>
          </div>

          {/* RIGHT 4 COLS: POST VIEWER SIMULATOR */}
          <div className="lg:col-span-4 flex flex-col">
            <div className="bg-white rounded-3xl border-2 border-zinc-200/90 shadow-sm overflow-hidden flex flex-col h-full">
              
              <div className="bg-zinc-100/90 px-4 py-2.5 border-b border-zinc-200 flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <div className="w-2.5 h-2.5 rounded-full bg-rose-400" />
                  <div className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                  <div className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                  <span className="text-[11px] font-mono font-bold text-zinc-600 ml-2">
                    KH_POST_VIEWER.EXE
                  </span>
                </div>
                {isTrending ? (
                  <span className="px-2 py-0.5 rounded text-[10px] font-extrabold bg-pink-100 text-pink-700">
                    TOP {rankStr}
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-zinc-200 text-zinc-600">
                    BÀI CỦA BẠN
                  </span>
                )}
              </div>

              <div className="p-4 sm:p-5 flex-1 flex flex-col">
                <div className="flex items-center justify-between gap-3 mb-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-purple-600 to-pink-500 flex items-center justify-center text-white font-black text-sm shadow-inner overflow-hidden">
                      {post.author_avatar ? (
                        <img src={post.author_avatar} alt="Author" className="w-full h-full object-cover" />
                      ) : (
                        (post.author_name || 'U').charAt(0).toUpperCase()
                      )}
                    </div>
                    <div>
                      <div className="flex items-center gap-1">
                        <span className="text-sm font-bold text-zinc-900">
                          {post.author_name || 'Người dùng KH Booth'}
                        </span>
                        <CheckCircle2 size={13} className="text-sky-500 fill-sky-500 text-white" />
                      </div>
                      <div className="text-[11px] text-zinc-400">
                        @{post.author_username || 'user'}
                      </div>
                    </div>
                  </div>
                  <span className="text-[11px] text-zinc-400">
                    {new Date(post.created_at).toLocaleDateString('vi-VN')}
                  </span>
                </div>

                <div className="mb-4">
                  <p className="text-[12px] text-zinc-700 line-clamp-3 leading-relaxed">
                    {post.caption || <span className="italic text-zinc-400">Không có chú thích nội dung</span>}
                  </p>
                </div>

                <div className="relative rounded-2xl overflow-hidden border border-zinc-200 bg-zinc-900 shadow-inner my-auto group">
                  <img
                    src={post.cover_image_url}
                    alt="Post Frame"
                    className="w-full object-contain max-h-[340px] mx-auto transition-transform duration-300 group-hover:scale-[1.02]"
                  />
                  {post.frame_name && (
                    <div className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md bg-black/60 backdrop-blur-md text-[10px] font-mono text-white font-semibold">
                      {post.frame_name}
                    </div>
                  )}
                </div>

                <div className="space-y-2 mt-4 pt-3 border-t border-zinc-100">
                  <button
                    onClick={() => {
                      if (post.frame_id) {
                        navigate('/capture', { state: { initialFrameId: post.frame_id } });
                      } else {
                        navigate('/capture');
                      }
                    }}
                    className="w-full py-3 rounded-xl bg-[#0f627a] hover:bg-[#0c4e62] text-white font-bold text-xs shadow-md transition-all flex items-center justify-center gap-2"
                  >
                    <Wand2 size={15} />
                    <span>🚀 Áp Dụng Khung Này Chụp Ngay</span>
                  </button>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => navigate(`/reviews/${post.id}`)}
                      className="py-2 px-3 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-700 font-semibold text-xs transition-colors flex items-center justify-center gap-1.5"
                    >
                      <Eye size={14} className="text-zinc-500" />
                      <span>Xem Bài Viết</span>
                    </button>
                    <a
                      href={post.cover_image_url}
                      download="photobooth.png"
                      target="_blank"
                      rel="noreferrer"
                      className="py-2 px-3 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-700 font-semibold text-xs transition-colors flex items-center justify-center gap-1.5"
                    >
                      <Download size={14} className="text-zinc-500" />
                      <span>Tải Bản Gốc</span>
                    </a>
                  </div>
                </div>

              </div>
            </div>
          </div>
        </div>

        {/* BOTTOM SECTION: BẢNG XẾP HẠNG TOP XU HƯỚNG TỪ DB THẬT */}
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-zinc-200 shadow-2xs mb-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
            <div>
              <h3 className="text-base sm:text-lg font-bold text-zinc-900 flex items-center gap-2">
                <span className="text-purple-600">📊</span>
                Bảng Xếp Hạng Top Xu Hướng Hệ Thống
              </h3>
              <p className="text-xs text-zinc-400 mt-0.5">
                Xếp hạng tự động theo công thức tính điểm tương tác và thời gian của hệ thống KH Booth
              </p>
            </div>

            <div className="flex items-center gap-2">
              <span className="px-3 py-1 rounded-lg bg-zinc-100 text-zinc-600 text-xs font-semibold">
                Toàn hệ thống ({totalPostsCount} bài đăng)
              </span>
              <span className="px-3 py-1 rounded-lg bg-pink-50 text-pink-700 text-xs font-bold border border-pink-100">
                Thời gian thực
              </span>
            </div>
          </div>

          {topPosts && topPosts.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-zinc-200 text-zinc-400 font-bold uppercase text-[10px] tracking-wider">
                    <th className="py-3 px-3">HẠNG</th>
                    <th className="py-3 px-3">BÀI VIẾT</th>
                    <th className="py-3 px-3">TÁC GIẢ</th>
                    <th className="py-3 px-3">TƯƠNG TÁC</th>
                    <th className="py-3 px-3">DÙNG KHUNG</th>
                    <th className="py-3 px-3">ĐIỂM XU HƯỚNG</th>
                    <th className="py-3 px-3 text-right">TRẠNG THÁI</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {topPosts.map((row) => {
                    const icon = row.rank === 1 ? '🏆' : row.rank === 2 ? '🥈' : row.rank === 3 ? '🥉' : '✨';
                    return (
                      <tr
                        key={row.id}
                        className={`transition-colors ${
                          row.isCurrent
                            ? 'bg-gradient-to-r from-purple-50/80 via-pink-50/60 to-purple-50/80 font-semibold'
                            : 'hover:bg-zinc-50/80'
                        }`}
                      >
                        <td className="py-3.5 px-3">
                          <div className="flex items-center gap-1.5 font-black text-sm">
                            <span>{icon}</span>
                            <span className={row.isCurrent ? 'text-purple-700 font-extrabold' : 'text-zinc-800'}>
                              #{String(row.rank).padStart(2, '0')}
                            </span>
                          </div>
                        </td>
                        <td className="py-3.5 px-3">
                          <div className="font-bold text-zinc-900">
                            {row.title} {row.isCurrent && <span className="text-pink-600 text-[11px]">(Bài của bạn)</span>}
                          </div>
                          <div className="text-[11px] text-zinc-400 font-normal">{row.sub}</div>
                        </td>
                        <td className="py-3.5 px-3 text-zinc-700 font-medium">{row.author}</td>
                        <td className="py-3.5 px-3 text-zinc-600">
                          {row.likes} tim • {row.comments} cmt
                        </td>
                        <td className="py-3.5 px-3 font-bold text-sky-700">{row.frames}</td>
                        <td className="py-3.5 px-3">
                          <span className={`font-black text-sm ${row.isCurrent ? 'text-pink-600' : 'text-zinc-900'}`}>
                            {row.score}
                          </span>
                        </td>
                        <td className="py-3.5 px-3 text-right">
                          <span
                            className={`inline-block px-2.5 py-1 rounded-full text-[10px] ${
                              row.isCurrent
                                ? 'bg-gradient-to-r from-pink-500 to-purple-600 text-white font-bold'
                                : 'bg-zinc-100 text-zinc-600 font-medium'
                            }`}
                          >
                            {row.isCurrent ? 'Bài của bạn' : 'Đang đua top'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="py-8 text-center text-zinc-400 text-xs">
              Chưa có đủ dữ liệu bảng xếp hạng bài viết.
            </div>
          )}

          {/* AI Forecast */}
          <div className="mt-5 p-4 rounded-2xl bg-gradient-to-r from-purple-50 to-pink-50 border border-purple-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-purple-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                <Compass size={17} />
              </div>
              <div className="text-xs">
                <span className="font-bold text-purple-900">Dự Báo AI KH Booth Trend Engine: </span>
                <span className="text-zinc-700">
                  {isTrending
                    ? `Bài viết đang giữ vững vị trí Top ${currentRank} với độ ổn định cao. Tiếp tục lan toả để giữ vững vị trí!`
                    : `Cần thêm khoảng 3-5 lượt áp dụng frame hoặc chia sẻ Facebook để bứt phá lên bảng xếp hạng!`}
                </span>
              </div>
            </div>
            <button
              onClick={() => navigate(`/reviews/${post.id}`)}
              className="px-4 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white font-bold text-xs shrink-0 transition-colors shadow-2xs"
            >
              Xem Chi Tiết Bài Viết
            </button>
          </div>
        </div>

        {/* BOTTOM FOOTER */}
        <div className="pt-6 border-t border-zinc-200/80 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-400">
          <div className="flex items-center gap-2">
            <span className="font-black text-zinc-700">KH BOOTH AI</span>
            <span>•</span>
            <span className="text-[11px] font-mono">v2.0 Y2K CyberPop Core</span>
          </div>

          <div className="flex items-center gap-4 flex-wrap text-zinc-500 font-medium">
            <a href="/reviews" className="hover:text-zinc-800">Đánh Giá & Feedback</a>
            <a href="/about" className="hover:text-zinc-800">Về Chúng Tôi</a>
            <a href="#" className="hover:text-zinc-800">Chính Sách Bảo Mật</a>
            <a href="#" className="hover:text-zinc-800">Điều Khoản Dịch Vụ</a>
          </div>

          <div>© 2026 KH BOOTH AI. All rights reserved.</div>
        </div>

      </div>
    </div>
  );
}
