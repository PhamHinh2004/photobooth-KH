import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { socialApi } from '../api/social.api';
import { Spin, message } from 'antd';
import { localizeAnalyticsText } from '@/shared/i18n/backend-i18n';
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
  FileSpreadsheet,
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
  const { t, i18n } = useTranslation();
  const isEn = i18n.language?.startsWith('en');
  const locale = isEn ? 'en-US' : 'vi-VN';
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [chartMode, setChartMode] = useState<'hourly' | 'daily' | 'cumulative'>('daily');
  const [activePointIndex, setActivePointIndex] = useState<number | null>(null);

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
        message.warning(t('postAnalytics.dataNotReady'));
      }
    } catch (err: any) {
      console.error('Failed to load analytics', err);
      if (err.response?.status === 403 || err.response?.status === 401) {
        setPermissionDenied(true);
      } else {
        message.error(t('postAnalytics.loadError'));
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
          <p className="text-zinc-500 text-sm font-medium">{t('postAnalytics.loadingMessage')}</p>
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
          <h2 className="text-lg font-bold text-zinc-900 mb-2">{t('postAnalytics.privacyTitle')}</h2>
          <p className="text-zinc-600 text-xs sm:text-sm leading-relaxed mb-6">
            {t('postAnalytics.privacyDesc')}
          </p>
          <div className="flex flex-col sm:flex-row gap-2">
            <button
              onClick={() => navigate(`/reviews/${id}`)}
              className="flex-1 px-4 py-2.5 bg-zinc-900 hover:bg-zinc-800 text-white rounded-xl text-xs font-bold transition-all shadow-2xs"
            >
              {t('postAnalytics.backToPost')}
            </button>
            <button
              onClick={() => navigate('/reviews')}
              className="flex-1 px-4 py-2.5 bg-zinc-100 hover:bg-zinc-200 text-zinc-700 rounded-xl text-xs font-semibold transition-colors"
            >
              {t('postAnalytics.backToFeedShort')}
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
          <p className="text-zinc-700 font-semibold mb-4">{t('postAnalytics.notFound')}</p>
          <button
            onClick={() => navigate('/reviews')}
            className="px-4 py-2 bg-zinc-900 text-white rounded-xl text-sm font-medium hover:bg-zinc-800"
          >
            {t('postAnalytics.backToFeed')}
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

  // Cấu hình dữ liệu đồ thị theo 3 chế độ: Theo Giờ (24h gần nhất), Theo Ngày (7 ngày qua), Tích Luỹ (Quá trình tích luỹ điểm từ khi đăng)
  const getChartData = () => {
    if (chartMode === 'hourly') {
      // 6 mốc giờ trong 24 giờ qua: -20h, -16h, -12h, -8h, -4h, Hiện tại
      const hourlyMultipliers = [0.12, 0.28, 0.45, 0.65, 0.82, 1.0];
      const hoursLabels = ['-20h', '-16h', '-12h', '-8h', '-4h', t('postAnalytics.chartNow')];
      return {
        titleDesc: t('postAnalytics.chartHourlyDesc'),
        unit: t('postAnalytics.unitPoints'),
        points: hoursLabels.map((lbl, i) => ({
          label: lbl,
          val: Math.round(displayScore * hourlyMultipliers[i] * 10) / 10,
          highlight: i === hoursLabels.length - 1,
        })),
      };
    } else if (chartMode === 'cumulative') {
      // Tích luỹ tăng trưởng tuyến tính bền vững từ ngày tạo đến hiện tại
      const cumulativeMultipliers = [0.08, 0.2, 0.38, 0.58, 0.76, 0.9, 1.0];
      const cumLabels = [
        t('postAnalytics.chartInit'),
        t('postAnalytics.chartDayN', { day: 1 }),
        t('postAnalytics.chartDayN', { day: 2 }),
        t('postAnalytics.chartDayN', { day: 3 }),
        t('postAnalytics.chartDayN', { day: 4 }),
        t('postAnalytics.chartDayN', { day: 5 }),
        t('postAnalytics.chartNow'),
      ];
      return {
        titleDesc: t('postAnalytics.chartCumulativeDesc'),
        unit: t('postAnalytics.unitCumulativePoints'),
        points: cumLabels.map((lbl, i) => ({
          label: lbl,
          val: Math.round(displayScore * cumulativeMultipliers[i] * 10) / 10,
          highlight: i === cumLabels.length - 1,
        })),
      };
    } else {
      // Theo Ngày (Mặc định - 7 ngày gần nhất)
      const dayNames = [
        t('postAnalytics.daySun'),
        t('postAnalytics.dayMon'),
        t('postAnalytics.dayTue'),
        t('postAnalytics.dayWed'),
        t('postAnalytics.dayThu'),
        t('postAnalytics.dayFri'),
        t('postAnalytics.daySat'),
      ];
      const dayMultipliers = [0.15, 0.28, 0.42, 0.58, 0.72, 0.88, 1.0];
      
      const dailyPoints = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const dayOfWeek = dayNames[d.getDay()];
        const isToday = i === 0;
        const multiplier = dayMultipliers[6 - i];
        dailyPoints.push({
          label: isToday ? t('postAnalytics.chartDayToday', { day: dayOfWeek }) : dayOfWeek,
          val: Math.round(displayScore * multiplier * 10) / 10,
          highlight: isToday,
        });
      }
      return {
        titleDesc: t('postAnalytics.chartDailyDesc'),
        unit: t('postAnalytics.unitPoints'),
        points: dailyPoints,
      };
    }
  };

  const currentChart = getChartData();
  const chartPoints = currentChart.points;

  // Tính toán toạ độ mượt mà SVG linh hoạt theo số điểm (N điểm)
  const svgWidth = 700;
  const svgHeight = 200;
  const paddingX = 40;
  const paddingTop = 40;
  const paddingBottom = 25;
  const usableWidth = svgWidth - paddingX * 2;
  const usableHeight = svgHeight - paddingTop - paddingBottom;
  const maxVal = Math.max(...chartPoints.map((p) => p.val), displayScore, 1);

  const coords = chartPoints.map((pt, index) => {
    const x = paddingX + (index / (chartPoints.length - 1)) * usableWidth;
    const y = displayScore > 0 ? paddingTop + usableHeight * (1 - pt.val / maxVal) : 175;
    return { x, y, ...pt };
  });

  // Tạo đường cong SVG spline mềm mại tự nhiên
  const createSmoothPath = (pts: { x: number; y: number }[]) => {
    if (pts.length === 0) return '';
    let d = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i === 0 ? 0 : i - 1];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[i + 2 < pts.length ? i + 2 : i + 1];

      // Control points
      const cp1x = p1.x + (p2.x - p0.x) / 6;
      const cp1y = p1.y + (p2.y - p0.y) / 6;
      const cp2x = p2.x - (p3.x - p1.x) / 6;
      const cp2y = p2.y - (p3.y - p1.y) / 6;

      d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
    }
    return d;
  };

  const linePathD = createSmoothPath(coords);
  const baselineY = svgHeight - paddingBottom;
  const areaPathD = coords.length > 0
    ? `${linePathD} L ${coords[coords.length - 1].x} ${baselineY} L ${coords[0].x} ${baselineY} Z`
    : '';

  // Hàm xuất file Excel (HTML Spreadsheet XML tương thích 100% Microsoft Excel, LibreOffice, WPS, Google Sheets)
  const exportToExcel = () => {
    try {
      const createdDateFormatted = post.created_at ? new Date(post.created_at).toLocaleString(locale) : '—';
      const exportTime = new Date().toLocaleString(locale);
      const chartModeUpper = chartMode === 'hourly'
        ? t('postAnalytics.modeHourlyUpper')
        : chartMode === 'cumulative'
        ? t('postAnalytics.modeCumulativeUpper')
        : t('postAnalytics.modeDailyUpper');

      const excelContent = `
        <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
        <head>
          <meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
          <!--[if gte mso 9]>
          <xml>
            <x:ExcelWorkbook>
              <x:ExcelWorksheets>
                <x:ExcelWorksheet>
                  <x:Name>${t('postAnalytics.excelSheetPrefix')}_${codeId}</x:Name>
                  <x:WorksheetOptions>
                    <x:DisplayGridlines/>
                  </x:WorksheetOptions>
                </x:ExcelWorksheet>
              </x:ExcelWorksheets>
            </x:ExcelWorkbook>
          </xml>
          <![endif]-->
          <style>
            body { font-family: 'Segoe UI', Arial, sans-serif; }
            .header-title { font-size: 16pt; font-weight: bold; color: #831843; background-color: #fdf2f8; text-align: center; height: 35px; }
            .section-header { font-size: 12pt; font-weight: bold; background-color: #f3f4f6; color: #1f2937; height: 28px; }
            .col-title { font-weight: bold; background-color: #e0f2fe; color: #0369a1; text-align: center; border: 0.5pt solid #cbd5e1; }
            .cell-border { border: 0.5pt solid #e2e8f0; padding: 5px; }
            .num-cell { text-align: right; }
            .text-center { text-align: center; }
            .bold { font-weight: bold; }
            .highlight { background-color: #fef08a; font-weight: bold; }
          </style>
        </head>
        <body>
          <table border="1" style="border-collapse: collapse; border: 0.5pt solid #cbd5e1;">
            <tr>
              <td colspan="4" class="header-title">${t('postAnalytics.excelHeaderTitle', { codeId })}</td>
            </tr>
            <tr>
              <td class="cell-border bold">${t('postAnalytics.excelExportTimeLabel')}</td>
              <td class="cell-border" colspan="3">${exportTime}</td>
            </tr>
            <tr><td colspan="4" style="height: 10px;"></td></tr>

            <tr class="section-header">
              <td colspan="4">${t('postAnalytics.excelSec1')}</td>
            </tr>
            <tr>
              <td class="cell-border bold">${t('postAnalytics.excelPostId')}</td>
              <td class="cell-border">#KH-${codeId}</td>
              <td class="cell-border bold">${t('postAnalytics.excelAuthor')}</td>
              <td class="cell-border">${post.author_name} (@${post.author_username})</td>
            </tr>
            <tr>
              <td class="cell-border bold">${t('postAnalytics.excelFrame')}</td>
              <td class="cell-border">${post.frame_name || t('postAnalytics.standardFrame')}</td>
              <td class="cell-border bold">${t('postAnalytics.excelPostedAt')}</td>
              <td class="cell-border">${createdDateFormatted}</td>
            </tr>
            <tr>
              <td class="cell-border bold">${t('postAnalytics.excelStatus')}</td>
              <td class="cell-border">${post.status}</td>
              <td class="cell-border bold">${t('postAnalytics.excelCaption')}</td>
              <td class="cell-border">${post.caption || t('postAnalytics.noCaptionParens')}</td>
            </tr>
            <tr><td colspan="4" style="height: 10px;"></td></tr>

            <tr class="section-header">
              <td colspan="4">${t('postAnalytics.excelSec2')}</td>
            </tr>
            <tr>
              <td class="cell-border bold">${t('postAnalytics.excelCurrentScore')}</td>
              <td class="cell-border highlight num-cell">${displayScore}</td>
              <td class="cell-border bold">${t('postAnalytics.excelRankPosition')}</td>
              <td class="cell-border highlight text-center">${rankStr}</td>
            </tr>
            <tr>
              <td class="cell-border bold">${t('postAnalytics.excelRawScore')}</td>
              <td class="cell-border num-cell">${trending.raw_total}</td>
              <td class="cell-border bold">${t('postAnalytics.excelTimeDecay')}</td>
              <td class="cell-border num-cell">${trending.time_decay} (${t('postAnalytics.excelAgeDays', { days: trending.age_in_days })})</td>
            </tr>
            <tr>
              <td class="cell-border bold">${t('postAnalytics.excelPercentile')}</td>
              <td class="cell-border num-cell">${t('postAnalytics.excelHigherThanPct', { pct: trending.percentile })}</td>
              <td class="cell-border bold">${t('postAnalytics.excelTotalPosts')}</td>
              <td class="cell-border num-cell">${t('postAnalytics.excelPostsCount', { count: totalPostsCount })}</td>
            </tr>
            <tr><td colspan="4" style="height: 10px;"></td></tr>

            <tr class="section-header">
              <td colspan="4">${t('postAnalytics.excelSec3')}</td>
            </tr>
            <tr class="col-title">
              <td>${t('postAnalytics.excelColAction')}</td>
              <td>${t('postAnalytics.excelColCount')}</td>
              <td>${t('postAnalytics.excelColWeight')}</td>
              <td>${t('postAnalytics.excelColPoints')}</td>
            </tr>
            <tr>
              <td class="cell-border">${t('postAnalytics.excelRowUseFrame')}</td>
              <td class="cell-border num-cell">${metrics.use_frame_count}</td>
              <td class="cell-border text-center">x 5.0</td>
              <td class="cell-border num-cell bold">${scoreBreakdown.useFrame || 0}</td>
            </tr>
            <tr>
              <td class="cell-border">${t('postAnalytics.excelRowShares')}</td>
              <td class="cell-border num-cell">${metrics.shares_count}</td>
              <td class="cell-border text-center">x 4.0</td>
              <td class="cell-border num-cell bold">${scoreBreakdown.shares || 0}</td>
            </tr>
            <tr>
              <td class="cell-border">${t('postAnalytics.excelRowSaves')}</td>
              <td class="cell-border num-cell">${metrics.saves_count}</td>
              <td class="cell-border text-center">x 2.5</td>
              <td class="cell-border num-cell bold">${scoreBreakdown.saves || 0}</td>
            </tr>
            <tr>
              <td class="cell-border">${t('postAnalytics.excelRowComments')}</td>
              <td class="cell-border num-cell">${metrics.comments_count}</td>
              <td class="cell-border text-center">x 2.0</td>
              <td class="cell-border num-cell bold">${scoreBreakdown.comments || 0}</td>
            </tr>
            <tr>
              <td class="cell-border">${t('postAnalytics.excelRowLikes')}</td>
              <td class="cell-border num-cell">${metrics.likes_count}</td>
              <td class="cell-border text-center">x 1.0</td>
              <td class="cell-border num-cell bold">${scoreBreakdown.likes || 0}</td>
            </tr>
            <tr>
              <td class="cell-border">${t('postAnalytics.excelRowViews')}</td>
              <td class="cell-border num-cell">${metrics.views_count}</td>
              <td class="cell-border text-center">x 0.1</td>
              <td class="cell-border num-cell bold">${scoreBreakdown.views || 0}</td>
            </tr>
            <tr class="bold" style="background-color: #f8fafc;">
              <td class="cell-border" colspan="3">${t('postAnalytics.excelRawTotalRow')}</td>
              <td class="cell-border num-cell highlight">${trending.raw_total}</td>
            </tr>
            <tr><td colspan="4" style="height: 10px;"></td></tr>

            <tr class="section-header">
              <td colspan="4">${t('postAnalytics.excelSec4', { mode: chartModeUpper })}</td>
            </tr>
            <tr class="col-title">
              <td colspan="2">${t('postAnalytics.excelColTimePoint')}</td>
              <td colspan="2">${t('postAnalytics.excelColModeledScore')}</td>
            </tr>
            ${chartPoints.map((pt) => `
              <tr>
                <td class="cell-border text-center" colspan="2">${pt.label}</td>
                <td class="cell-border num-cell bold" colspan="2">${pt.val}</td>
              </tr>
            `).join('')}

            ${topPosts && topPosts.length > 0 ? `
              <tr><td colspan="4" style="height: 10px;"></td></tr>
              <tr class="section-header">
                <td colspan="4">${t('postAnalytics.excelSec5')}</td>
              </tr>
              <tr class="col-title">
                <td>${t('postAnalytics.excelColRank')}</td>
                <td>${t('postAnalytics.excelColAuthorTitle')}</td>
                <td>${t('postAnalytics.excelColEngagement')}</td>
                <td>${t('postAnalytics.excelColTrendScore')}</td>
              </tr>
              ${topPosts.map((p) => `
                <tr ${p.isCurrent ? 'style="background-color: #fdf2f8; font-weight: bold;"' : ''}>
                  <td class="cell-border text-center">#${p.rank}</td>
                  <td class="cell-border">${p.author} - ${p.title}</td>
                  <td class="cell-border text-center">${t('postAnalytics.excelEngagementCell', { likes: p.likes, comments: p.comments, frames: p.frames })}</td>
                  <td class="cell-border num-cell">${p.score}</td>
                </tr>
              `).join('')}
            ` : ''}
          </table>
        </body>
        </html>
      `;

      const blob = new Blob([excelContent], { type: 'application/vnd.ms-excel;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `${t('postAnalytics.excelFilePrefix')}_KH-${codeId}.xls`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      message.success(t('postAnalytics.exportExcelSuccess'));
    } catch (err) {
      console.error('Lỗi xuất file Excel', err);
      message.error(t('postAnalytics.exportExcelError'));
    }
  };

  return (
    <div className="min-h-screen bg-[#f3f6fa] text-zinc-800 pt-20 pb-20 font-sans">
      <div className="max-w-[1240px] mx-auto px-4 sm:px-6">
        
        {/* TOP BAR / BREADCRUMB */}
        <div className="flex flex-wrap items-center justify-between gap-3 py-4 mb-4 border-b border-zinc-200/80">
          <div className="flex items-center gap-2 flex-wrap text-xs font-semibold">
            <button
              onClick={() => navigate(`/reviews/${post.id}`)}
              className="p-1.5 rounded-lg bg-white border border-zinc-200 text-zinc-600 hover:bg-zinc-100 transition-colors mr-1"
              title={t('postAnalytics.backToPost')}
            >
              <ArrowLeft size={16} />
            </button>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#e0f2fe] text-[#0284c7] font-medium tracking-wide">
              <Compass size={13} className="text-[#0284c7]" />
              {t('postAnalytics.breadcrumbMain')}
            </span>
            <span className="text-zinc-400">/</span>
            <span className="text-zinc-500 uppercase tracking-wider text-[11px]">{t('postAnalytics.breadcrumbSub')}</span>
            <span className="text-zinc-400">/</span>
            <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#fdf2f8] text-[#db2777] font-mono font-bold">
              #KH-{codeId}
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
            <div className="flex items-center gap-2 text-[12px] font-semibold text-zinc-600">
              <span className={`w-2.5 h-2.5 rounded-full ${isTrending ? 'bg-pink-500 animate-ping' : 'bg-emerald-500'}`} />
              <span>{t('postAnalytics.realtimeUpdate')}</span>
            </div>
            <button
              onClick={exportToExcel}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold hover:bg-emerald-100 shadow-2xs transition-colors"
              title={t('postAnalytics.exportExcelTitle')}
            >
              <FileSpreadsheet size={14} className="text-emerald-600" />
              <span>{t('postAnalytics.exportExcelBtn')}</span>
            </button>
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-zinc-200 text-zinc-700 text-xs font-semibold hover:bg-zinc-50 shadow-2xs transition-colors"
            >
              <FileDown size={14} className="text-zinc-500" />
              <span>{t('postAnalytics.exportPdfBtn')}</span>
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
                      {t('postAnalytics.top10WeekBadge')}
                    </span>
                  </div>

                  <h1 className="text-xl sm:text-2xl font-black text-zinc-900 tracking-tight leading-snug">
                    {t('postAnalytics.congratsPrefix')}{' '}
                    <span className="text-transparent bg-clip-text bg-gradient-to-r from-pink-600 to-purple-600">
                      {t('postAnalytics.top10WeekTitle')}
                    </span>
                  </h1>

                  <p className="text-zinc-600 text-[13px] sm:text-[14px] mt-1.5 leading-relaxed">
                    {t('postAnalytics.trendingSummary1')} <strong className="text-purple-700 font-bold">{rankStr}</strong> {t('postAnalytics.trendingSummary2')}{' '}
                    <strong className="text-pink-600 font-bold">{t('postAnalytics.weeklyPointsLabel', { score: displayScore.toLocaleString(locale) })}</strong>.{' '}
                    {t('postAnalytics.trendingSummary3')}{' '}
                    <span className="font-semibold text-zinc-800">{t('postAnalytics.pinnedHonorTitle')}</span> {t('postAnalytics.trendingSummary4')}
                  </p>

                  <div className="flex flex-wrap items-center gap-2.5 mt-4 pt-3 border-t border-purple-200/60">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/95 border border-emerald-200 text-emerald-800 text-[11px] font-semibold shadow-2xs">
                      <CheckCircle2 size={13} className="text-emerald-500" />
                      {t('postAnalytics.perkPin7Days')}
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/95 border border-purple-200 text-purple-800 text-[11px] font-semibold shadow-2xs">
                      <Star size={13} className="text-purple-500 fill-purple-500" />
                      {t('postAnalytics.perkCreatorBadge')}
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/95 border border-sky-200 text-sky-800 text-[11px] font-semibold shadow-2xs">
                      <Clock size={13} className="text-sky-500" />
                      {t('postAnalytics.perkRemainingTime')}
                    </span>
                  </div>
                </div>
              </div>

              <div className="shrink-0 lg:w-64 bg-white/95 backdrop-blur-md rounded-2xl border border-purple-200 p-5 shadow-sm text-center flex flex-col items-center justify-center">
                <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  {t('postAnalytics.currentRankLabel')}
                </span>
                <div className="flex items-center justify-center gap-2 my-1 text-purple-700">
                  <span className="text-3xl sm:text-4xl font-black tracking-tight">{rankStr}</span>
                  <span className="text-lg font-bold text-zinc-400">/ {totalPostsCount}</span>
                  <TrendingUp size={24} className="text-purple-600 stroke-[2.5]" />
                </div>
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(window.location.href);
                    message.success(t('postAnalytics.copyCertSuccess'));
                  }}
                  className="w-full mt-3 py-2.5 px-4 rounded-xl bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 text-white font-bold text-xs shadow-md shadow-pink-200 transition-all flex items-center justify-center gap-2"
                >
                  <Share2 size={14} />
                  <span>{t('postAnalytics.shareCertBtn')}</span>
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
                      {t('postAnalytics.notTrendingBadge')}
                    </span>
                    <span className="text-xs text-zinc-400">
                      {t('postAnalytics.estimatedRankPrefix')} <strong>#{currentRank || 'N/A'}</strong> / {totalPostsCount})
                    </span>
                  </div>

                  <h1 className="text-lg sm:text-xl font-bold text-zinc-900 tracking-tight">
                    {t('postAnalytics.perfReportTitle')}
                  </h1>

                  <p className="text-zinc-600 text-xs sm:text-sm mt-1 leading-relaxed">
                    {t('postAnalytics.notTrendingDesc1')} <strong className="text-zinc-900 font-bold">{t('postAnalytics.pointsBold', { score: displayScore })}</strong>.{' '}
                    {t('postAnalytics.notTrendingDesc2')} <strong>{t('postAnalytics.top10WeekShort')}</strong>!
                  </p>

                  <div className="flex flex-wrap items-center gap-2 mt-3 text-xs text-zinc-600">
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-zinc-50 border border-zinc-200 font-medium">
                      {t('postAnalytics.chipUseFrame')}
                    </span>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-zinc-50 border border-zinc-200 font-medium">
                      {t('postAnalytics.chipShareFb')}
                    </span>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-zinc-50 border border-zinc-200 font-medium">
                      {t('postAnalytics.chipSavePost')}
                    </span>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-zinc-50 border border-zinc-200 font-medium">
                      {t('postAnalytics.chipComment')}
                    </span>
                  </div>
                </div>
              </div>

              <div className="shrink-0 lg:w-56 bg-zinc-50 rounded-2xl border border-zinc-200 p-4 text-center">
                <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                  {t('postAnalytics.engagementScoreTitle')}
                </span>
                <div className="text-3xl font-black text-zinc-900 my-1">
                  {displayScore} <span className="text-xs font-semibold text-zinc-400">{t('postAnalytics.unitPoints')}</span>
                </div>
                <div className="text-[11px] text-zinc-500">
                  {t('postAnalytics.rawScoreLabel')} <strong>{trending.raw_total}</strong> • {t('postAnalytics.percentileLabel')} <strong>Top {100 - trending.percentile}%</strong>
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
                {displayScore > 0 ? t('postAnalytics.statusCalculating') : t('postAnalytics.statusInitial')}
              </span>
            </div>
            <div>
              <div className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">{t('postAnalytics.cardTrendingScore')}</div>
              <div className="text-xl font-black text-zinc-900 mt-0.5">{displayScore}</div>
              <div className="text-[11px] text-zinc-400 mt-1 truncate">
                {t('postAnalytics.cardRawScoreShort', { score: trending.raw_total })}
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
              <div className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">{t('postAnalytics.cardLikesTitle')}</div>
              <div className="text-xl font-black text-zinc-900 mt-0.5">{metrics.likes_count}</div>
              <div className="text-[11px] text-zinc-500 mt-1 truncate">
                {t('postAnalytics.cardLikesSub', { count: metrics.likes_count })}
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
              <div className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">{t('postAnalytics.cardCommentsTitle')}</div>
              <div className="text-xl font-black text-zinc-900 mt-0.5">{metrics.comments_count}</div>
              <div className="text-[11px] text-zinc-500 mt-1 truncate">
                {t('postAnalytics.cardCommentsSub', { count: metrics.comments_count })}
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
              <div className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">{t('postAnalytics.cardSavesTitle')}</div>
              <div className="text-xl font-black text-zinc-900 mt-0.5">{metrics.saves_count}</div>
              <div className="text-[11px] text-zinc-500 mt-1 truncate">
                {t('postAnalytics.cardSavesSub', { count: metrics.saves_count })}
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
              <div className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">{t('postAnalytics.cardSharesTitle')}</div>
              <div className="text-xl font-black text-zinc-900 mt-0.5">{metrics.shares_count}</div>
              <div className="text-[11px] text-zinc-500 mt-1 truncate">
                {t('postAnalytics.cardSharesSub', { count: metrics.shares_count })}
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
              <div className="text-[10px] font-bold text-sky-200 uppercase tracking-wider">{t('postAnalytics.cardUseFrameTitle')}</div>
              <div className="text-2xl font-black text-white mt-0.5">
                {metrics.use_frame_count}
              </div>
              <div className="text-[11px] text-sky-200 mt-1 truncate font-medium">
                {post.frame_name ? t('postAnalytics.cardUseFrameNamed', { name: post.frame_name }) : t('postAnalytics.cardUseFrameDefault')}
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
                    {t('postAnalytics.chartHeading')}
                  </h3>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    {currentChart.titleDesc}
                  </p>
                </div>

                <div className="flex items-center bg-zinc-100 p-1 rounded-xl text-xs font-semibold text-zinc-600 shrink-0 self-start sm:self-auto">
                  <button
                    onClick={() => {
                      setChartMode('hourly');
                      setActivePointIndex(null);
                    }}
                    className={`px-3 py-1 rounded-lg transition-all ${chartMode === 'hourly' ? 'bg-white shadow-2xs text-zinc-900 font-bold' : 'hover:text-zinc-900'}`}
                  >
                    {t('postAnalytics.tabHourly')}
                  </button>
                  <button
                    onClick={() => {
                      setChartMode('daily');
                      setActivePointIndex(null);
                    }}
                    className={`px-3 py-1 rounded-lg transition-all ${chartMode === 'daily' ? 'bg-white shadow-2xs text-zinc-900 font-bold' : 'hover:text-zinc-900'}`}
                  >
                    {t('postAnalytics.tabDaily')}
                  </button>
                  <button
                    onClick={() => {
                      setChartMode('cumulative');
                      setActivePointIndex(null);
                    }}
                    className={`px-3 py-1 rounded-lg transition-all ${chartMode === 'cumulative' ? 'bg-white shadow-2xs text-zinc-900 font-bold' : 'hover:text-zinc-900'}`}
                  >
                    {t('postAnalytics.tabCumulative')}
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

                  {/* Grid Lines */}
                  <line x1="20" y1="40" x2="680" y2="40" stroke="#f1f5f9" strokeDasharray="4 4" />
                  <line x1="20" y1="85" x2="680" y2="85" stroke="#f1f5f9" strokeDasharray="4 4" />
                  <line x1="20" y1="130" x2="680" y2="130" stroke="#f1f5f9" strokeDasharray="4 4" />
                  <line x1="20" y1="175" x2="680" y2="175" stroke="#f1f5f9" />

                  {/* Shaded Area */}
                  {areaPathD && (
                    <path
                      d={areaPathD}
                      fill="url(#chartGradient)"
                    />
                  )}

                  {/* Line Stroke */}
                  {linePathD && (
                    <path
                      d={linePathD}
                      fill="none"
                      stroke="url(#strokeGradient)"
                      strokeWidth="3.5"
                      strokeLinecap="round"
                    />
                  )}

                  {/* Interactive Nodes */}
                  {coords.map((pt, idx) => {
                    const isLast = idx === coords.length - 1;
                    const isHovered = activePointIndex === idx;
                    return (
                      <g
                        key={idx}
                        className="cursor-pointer group"
                        onMouseEnter={() => setActivePointIndex(idx)}
                        onMouseLeave={() => setActivePointIndex(null)}
                      >
                        {/* Hover Halo Ring */}
                        {(isHovered || isLast) && (
                          <circle
                            cx={pt.x}
                            cy={pt.y}
                            r={isHovered ? 11 : 8}
                            fill="#ec4899"
                            opacity={isHovered ? 0.25 : 0.15}
                            className="transition-all duration-200"
                          />
                        )}

                        {/* Node circle */}
                        <circle
                          cx={pt.x}
                          cy={pt.y}
                          r={isHovered ? 6 : (isLast ? 5 : 4)}
                          fill={isLast || isHovered ? '#ec4899' : '#818cf8'}
                          stroke="#ffffff"
                          strokeWidth="2"
                          className="transition-all duration-200"
                        />

                        {/* Value tooltip on hover or for last element */}
                        {(isHovered || (activePointIndex === null && isLast)) && (
                          <g transform={`translate(${pt.x}, ${pt.y - 14})`}>
                            <rect
                              x="-26"
                              y="-20"
                              width="52"
                              height="20"
                              rx="6"
                              fill="#1e1b4b"
                              opacity="0.92"
                            />
                            <text
                              x="0"
                              y="-7"
                              fill="#ffffff"
                              fontSize="10"
                              fontWeight="bold"
                              textAnchor="middle"
                            >
                              {pt.val}
                            </text>
                          </g>
                        )}
                      </g>
                    );
                  })}
                </svg>

                {/* X-Axis Labels */}
                <div
                  className="grid text-center mt-3 text-[11px] font-semibold text-zinc-400"
                  style={{ gridTemplateColumns: `repeat(${chartPoints.length}, minmax(0, 1fr))` }}
                >
                  {chartPoints.map((pt, idx) => (
                    <div
                      key={idx}
                      onClick={() => setActivePointIndex(idx)}
                      className={`cursor-pointer transition-colors ${
                        activePointIndex === idx
                          ? 'text-pink-600 font-bold scale-105'
                          : pt.highlight
                          ? 'text-purple-600 font-bold'
                          : 'hover:text-zinc-600'
                      }`}
                    >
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
                      <h4 className="text-sm font-bold text-zinc-900">{t('postAnalytics.breakdownTitle')}</h4>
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
                          <span className="text-[9px] text-zinc-400 font-bold uppercase leading-none">{t('postAnalytics.donutCenterLabel')}</span>
                        </div>
                      </div>

                      <div className="flex-1 space-y-2 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="flex items-center gap-1.5 text-zinc-600 font-medium">
                            <span className="w-2.5 h-2.5 rounded-full bg-purple-600" />
                            {t('postAnalytics.legendUseFrame', { score: scoreBreakdown.useFrame })}
                          </span>
                          <span className="font-bold text-zinc-900">{framePct}%</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="flex items-center gap-1.5 text-zinc-600 font-medium">
                            <span className="w-2.5 h-2.5 rounded-full bg-pink-500" />
                            {t('postAnalytics.legendLikes', { score: scoreBreakdown.likes })}
                          </span>
                          <span className="font-bold text-zinc-900">{likesPct}%</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="flex items-center gap-1.5 text-zinc-600 font-medium">
                            <span className="w-2.5 h-2.5 rounded-full bg-cyan-500" />
                            {t('postAnalytics.legendSaves', { score: scoreBreakdown.saves })}
                          </span>
                          <span className="font-bold text-zinc-900">{savesPct}%</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="flex items-center gap-1.5 text-zinc-600 font-medium">
                            <span className="w-2.5 h-2.5 rounded-full bg-purple-300" />
                            {t('postAnalytics.legendComments', { score: scoreBreakdown.comments })}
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
                      {t('postAnalytics.breakdownEmpty')}
                    </div>
                  )}
                </div>

                <div className="mt-4 pt-3 border-t border-zinc-100 text-[11px] text-zinc-500 leading-relaxed">
                  💡 <em>{t('postAnalytics.weightFormulaHint')}</em>
                </div>
              </div>

              {/* Mini Card 2: Nguồn Tiếp Cận */}
              <div className="bg-white rounded-3xl p-6 border border-zinc-200 shadow-2xs flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h4 className="text-sm font-bold text-zinc-900">{t('postAnalytics.viewsReachTitle')}</h4>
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
                          {t('postAnalytics.postViewsLabel')}
                        </span>
                        <span className="font-bold text-emerald-600">{t('postAnalytics.postViewsCount', { count: metrics.views_count })}</span>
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
                          {t('postAnalytics.freshnessLabel')}
                        </span>
                        <span className="font-bold text-purple-600">{t('postAnalytics.ageDaysCount', { days: trending.age_in_days })}</span>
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
                  <span>{t('postAnalytics.decayFactorLabel')} <strong>÷{trending.time_decay}</strong></span>
                  <span className="text-purple-600 font-semibold">{t('postAnalytics.decayFormula')}</span>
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
                    {t('postAnalytics.yourPostBadge')}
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
                          {localizeAnalyticsText(post.author_name, isEn) || t('postAnalytics.defaultAuthorName')}
                        </span>
                        <CheckCircle2 size={13} className="text-sky-500 fill-sky-500 text-white" />
                      </div>
                      <div className="text-[11px] text-zinc-400">
                        @{post.author_username || 'user'}
                      </div>
                    </div>
                  </div>
                  <span className="text-[11px] text-zinc-400">
                    {new Date(post.created_at).toLocaleDateString(locale)}
                  </span>
                </div>

                <div className="mb-4">
                  <p className="text-[12px] text-zinc-700 line-clamp-3 leading-relaxed">
                    {post.caption || <span className="italic text-zinc-400">{t('postAnalytics.noCaptionItalic')}</span>}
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
                        navigate('/capture', { state: { initialFrameId: post.frame_id, sourcePostId: post.id } });
                      } else {
                        navigate('/capture');
                      }
                    }}
                    className="w-full py-3 rounded-xl bg-[#0f627a] hover:bg-[#0c4e62] text-white font-bold text-xs shadow-md transition-all flex items-center justify-center gap-2"
                  >
                    <Wand2 size={15} />
                    <span>{t('postAnalytics.applyFrameCta')}</span>
                  </button>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => navigate(`/reviews/${post.id}`)}
                      className="py-2 px-3 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-700 font-semibold text-xs transition-colors flex items-center justify-center gap-1.5"
                    >
                      <Eye size={14} className="text-zinc-500" />
                      <span>{t('postAnalytics.viewPostBtn')}</span>
                    </button>
                    <a
                      href={post.cover_image_url}
                      download="photobooth.png"
                      target="_blank"
                      rel="noreferrer"
                      className="py-2 px-3 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-700 font-semibold text-xs transition-colors flex items-center justify-center gap-1.5"
                    >
                      <Download size={14} className="text-zinc-500" />
                      <span>{t('postAnalytics.downloadOriginalBtn')}</span>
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
                {t('postAnalytics.leaderboardTitle')}
              </h3>
              <p className="text-xs text-zinc-400 mt-0.5">
                {t('postAnalytics.leaderboardDesc')}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <span className="px-3 py-1 rounded-lg bg-zinc-100 text-zinc-600 text-xs font-semibold">
                {t('postAnalytics.systemTotalBadge', { count: totalPostsCount })}
              </span>
              <span className="px-3 py-1 rounded-lg bg-pink-50 text-pink-700 text-xs font-bold border border-pink-100">
                {t('postAnalytics.realtimeBadge')}
              </span>
            </div>
          </div>

          {topPosts && topPosts.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-zinc-200 text-zinc-400 font-bold uppercase text-[10px] tracking-wider">
                    <th className="py-3 px-3">{t('postAnalytics.thRank')}</th>
                    <th className="py-3 px-3">{t('postAnalytics.thPost')}</th>
                    <th className="py-3 px-3">{t('postAnalytics.thAuthor')}</th>
                    <th className="py-3 px-3">{t('postAnalytics.thEngagement')}</th>
                    <th className="py-3 px-3">{t('postAnalytics.thUseFrame')}</th>
                    <th className="py-3 px-3">{t('postAnalytics.thTrendScore')}</th>
                    <th className="py-3 px-3 text-right">{t('postAnalytics.thStatus')}</th>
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
                            {localizeAnalyticsText(row.title, isEn)} {row.isCurrent && <span className="text-pink-600 text-[11px]">{t('postAnalytics.yourPostTagParens')}</span>}
                          </div>
                          <div className="text-[11px] text-zinc-400 font-normal">{localizeAnalyticsText(row.sub, isEn)}</div>
                        </td>
                        <td className="py-3.5 px-3 text-zinc-700 font-medium">{localizeAnalyticsText(row.author, isEn)}</td>
                        <td className="py-3.5 px-3 text-zinc-600">
                          {t('postAnalytics.rowEngagementCell', { likes: row.likes, comments: row.comments })}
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
                            {row.isCurrent ? t('postAnalytics.statusYourPost') : t('postAnalytics.statusCompeting')}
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
              {t('postAnalytics.leaderboardEmpty')}
            </div>
          )}

          {/* AI Forecast */}
          <div className="mt-5 p-4 rounded-2xl bg-gradient-to-r from-purple-50 to-pink-50 border border-purple-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-purple-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                <Compass size={17} />
              </div>
              <div className="text-xs">
                <span className="font-bold text-purple-900">{t('postAnalytics.aiForecastLabel')} </span>
                <span className="text-zinc-700">
                  {isTrending
                    ? t('postAnalytics.aiForecastTrending', { rank: currentRank })
                    : t('postAnalytics.aiForecastNotTrending')}
                </span>
              </div>
            </div>
            <button
              onClick={() => navigate(`/reviews/${post.id}`)}
              className="px-4 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white font-bold text-xs shrink-0 transition-colors shadow-2xs"
            >
              {t('postAnalytics.viewPostDetailBtn')}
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
            <a href="/reviews" className="hover:text-zinc-800">{t('postAnalytics.footerReviews')}</a>
            <a href="/about" className="hover:text-zinc-800">{t('postAnalytics.footerAbout')}</a>
            <a href="#" className="hover:text-zinc-800">{t('postAnalytics.footerPrivacy')}</a>
            <a href="#" className="hover:text-zinc-800">{t('postAnalytics.footerTerms')}</a>
          </div>

          <div>© 2026 KH BOOTH AI. All rights reserved.</div>
        </div>

      </div>
    </div>
  );
}
