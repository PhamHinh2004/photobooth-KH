import { useQuery } from '@tanstack/react-query';
import { Alert, Spin, Tag } from 'antd';
import { ArrowLeft, Eye, Heart, MessageCircle, Bookmark, Camera, Share2, TrendingUp } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { reviewsAdminApi } from '@/features/admin/api/reviews.admin.api';
import { ModerationDecisionActions } from '@/features/admin/components/ModerationDecisionActions';

const numberFormat = new Intl.NumberFormat('vi-VN');
const reportLabels: Record<string, string> = {
  spam: 'Spam / quảng cáo',
  abuse: 'Nội dung không phù hợp',
  profanity: 'Tục tĩu / xúc phạm',
  harassment: 'Quấy rối / bắt nạt',
  other: 'Lý do khác',
};

const TrendingPostAnalyticsPage = () => {
  const { id = '' } = useParams<{ id: string }>();
  const { data, isLoading, isError } = useQuery({
    queryKey: ['adminTrendingPostAnalytics', id],
    queryFn: () => reviewsAdminApi.getPostAnalytics(id),
    enabled: Boolean(id),
  });
  const { data: comments, isLoading: commentsLoading } = useQuery({
    queryKey: ['adminModerationPostComments', id],
    queryFn: () => reviewsAdminApi.getPostCommentsForModeration(id),
    enabled: Boolean(id),
  });
  const { data: evidence, isLoading: evidenceLoading } = useQuery({
    queryKey: ['adminPostEvidence', id],
    queryFn: () => reviewsAdminApi.getPostEvidence(id),
    enabled: Boolean(id),
  });

  if (isLoading) {
    return <div className="flex min-h-[50vh] items-center justify-center"><Spin size="large" /></div>;
  }

  if (isError || !data) {
    return (
      <div className="mx-auto max-w-4xl p-6">
        <Alert type="error" showIcon message="Không tải được phân tích bài viết" />
        <Link to="/admin/trending" className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-rose-600">
          <ArrowLeft size={16} /> Quay lại xu hướng
        </Link>
      </div>
    );
  }

  const { post, metrics, trending, scoreBreakdown } = data;
  const scoreDifference = Math.abs(trending.score - trending.calculatedScore);
  const scoreColors: Record<string, string> = {
    useFrame: '#7c3aed',
    shares: '#0f766e',
    saves: '#d97706',
    comments: '#4f46e5',
    likes: '#e11d48',
    views: '#0284c7',
  };
  const retainedScorePercent = Math.min(100, 100 / Math.max(trending.timeDecay, 1));
  const contributionSignals = [...scoreBreakdown].sort((a, b) => b.points - a.points);

  return (
    <div className="min-h-screen bg-[#f8f9fe] p-6 lg:p-8">
      <div className="mx-auto max-w-6xl">
        <Link to="/admin/trending" className="mb-5 inline-flex items-center gap-2 text-sm font-semibold text-gray-600 hover:text-rose-600">
          <ArrowLeft size={16} /> Quay lại bảng xu hướng
        </Link>

        <section className="mb-6 overflow-hidden rounded-3xl border border-gray-100 bg-white shadow-sm">
          <div className="grid gap-6 p-5 md:grid-cols-[180px_1fr] md:p-7">
            <img src={post.cover_image_url} alt="" className="h-64 w-full rounded-2xl object-cover md:h-56" />
            <div className="flex min-w-0 flex-col">
              <div className="mb-3 flex flex-wrap items-center gap-2">
                {trending.rank && <Tag color={trending.rank <= 3 ? 'gold' : 'orange'}>TOP {trending.rank}</Tag>}
                <Tag color={post.moderation_status === 'rejected' ? 'red' : post.status === 'published' ? 'green' : 'default'}>
                  {post.moderation_status === 'rejected'
                    ? 'Ẩn do vi phạm'
                    : post.status === 'published'
                      ? 'Đang hiển thị'
                      : post.status === 'hidden'
                        ? 'Khách hàng đã ẩn'
                        : 'Chưa công khai'}
                </Tag>
                {post.moderation_status === 'review' && <Tag color="volcano">Cần xem xét</Tag>}
                {post.moderation_status === 'rejected' && <Tag color="red">Bị từ chối</Tag>}
                {post.rating != null && <Tag color="gold">Rating frame: {post.rating}/5</Tag>}
              </div>
              <h1 className="text-2xl font-black text-gray-900">Phân tích bài viết xu hướng</h1>
              <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-gray-700">
                {post.caption || 'Bài viết không có caption'}
              </p>
              {post.moderation_reason && (
                <p className="mt-2 text-xs font-medium text-amber-700">{post.moderation_reason}</p>
              )}
              <div className="mt-auto flex flex-wrap items-end justify-between gap-4 pt-6">
                <div className="text-sm text-gray-500">
                  <p className="font-semibold text-gray-800">{post.author_name} <span className="font-normal text-gray-400">@{post.author_username}</span></p>
                  <p className="mt-1">{post.frame_name || 'Không rõ frame'} · Đăng {new Date(post.created_at).toLocaleString('vi-VN')}</p>
                </div>
                <div className="text-right">
                  <p className="text-xs font-bold uppercase tracking-wider text-gray-400">Điểm đang xếp hạng</p>
                  <p className="text-4xl font-black text-rose-600">{Number(trending.score).toFixed(1)}</p>
                  <p className="text-xs text-gray-400">Cập nhật phân tích: {new Date(trending.calculatedAt).toLocaleString('vi-VN')}</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-7">
          {[
            { label: 'Lượt xem', value: metrics.views_count, icon: <Eye size={17} />, color: 'text-sky-600 bg-sky-50' },
            { label: 'Lượt thích', value: metrics.likes_count, icon: <Heart size={17} />, color: 'text-rose-600 bg-rose-50' },
            { label: 'Bình luận', value: metrics.comments_count, icon: <MessageCircle size={17} />, color: 'text-indigo-600 bg-indigo-50' },
            { label: 'Áp dụng frame', value: metrics.use_frame_count, icon: <Camera size={17} />, color: 'text-violet-600 bg-violet-50' },
            { label: 'Lượt lưu', value: metrics.saves_count, icon: <Bookmark size={17} />, color: 'text-amber-600 bg-amber-50' },
            { label: 'Chia sẻ', value: metrics.shares_count, icon: <Share2 size={17} />, color: 'text-teal-600 bg-teal-50' },
            { label: 'Repost', value: metrics.repost_count, icon: <TrendingUp size={17} />, color: 'text-pink-600 bg-pink-50' },
          ].map((item) => (
            <div key={item.label} className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
              <div className={`mb-3 flex h-9 w-9 items-center justify-center rounded-xl ${item.color}`}>{item.icon}</div>
              <p className="text-2xl font-black text-gray-900">{numberFormat.format(item.value || 0)}</p>
              <p className="mt-1 text-xs font-medium text-gray-500">{item.label}</p>
            </div>
          ))}
        </div>
        <section className="mb-6 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-slate-100 px-5 py-5 md:px-7">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-indigo-600">BẢNG ĐIỀU KHIỂN ADMIN</p>
              <h2 className="mt-1 text-xl font-black text-slate-900">Phân rã điểm & hiệu suất hiện tại</h2>
              <p className="mt-1 text-sm text-slate-500">Các sơ đồ phản ánh bộ đếm thật đang lưu, không phải tăng trưởng theo thời gian.</p>
            </div>
            <Tag color="geekblue">Tổng hành động: {numberFormat.format(metrics.total_engagements)}</Tag>
          </div>

          <div className="grid gap-0 lg:grid-cols-[1.25fr_0.75fr]">
            <div className="p-5 md:p-7">
              <div className="mb-4 flex items-center justify-between gap-3">
                <div>
                  <h3 className="font-bold text-slate-800">Cấu trúc điểm thô</h3>
                  <p className="mt-1 text-xs text-slate-500">Tỷ trọng mỗi tín hiệu trước khi áp dụng giảm theo tuổi bài</p>
                </div>
                <div className="text-right">
                  <span className="block text-2xl font-black text-slate-900">{trending.rawScore.toFixed(1)}</span>
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">điểm thô</span>
                </div>
              </div>

              <div
                className="flex h-7 w-full overflow-hidden rounded-lg bg-slate-100 ring-1 ring-inset ring-slate-200"
                role="img"
                aria-label={`Cấu trúc điểm thô gồm ${contributionSignals.map((signal) => `${signal.label} ${signal.sharePercent}%`).join(', ')}`}
              >
                {contributionSignals.map((signal) => signal.sharePercent > 0 && (
                  <div
                    key={signal.key}
                    title={`${signal.label}: ${signal.points.toFixed(1)} điểm (${signal.sharePercent.toFixed(1)}%)`}
                    style={{ width: `${signal.sharePercent}%`, backgroundColor: scoreColors[signal.key] }}
                  />
                ))}
              </div>

              <div className="mt-5 grid gap-2 sm:grid-cols-2">
                {contributionSignals.map((signal) => (
                  <div key={signal.key} className="flex items-center gap-3 rounded-xl border border-slate-100 p-3">
                    <span className="h-3 w-3 shrink-0 rounded-sm" style={{ backgroundColor: scoreColors[signal.key] }} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-semibold text-slate-700">{signal.label}</span>
                        <span className="text-xs font-bold text-slate-500">{signal.sharePercent.toFixed(1)}%</span>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        {numberFormat.format(signal.count)} × {signal.weight} = <b className="text-slate-800">{signal.points.toFixed(1)} điểm</b>
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="border-t border-slate-100 bg-slate-50/70 p-5 md:p-7 lg:border-l lg:border-t-0">
              <h3 className="font-bold text-slate-800">Tác động của tuổi bài</h3>
              <p className="mt-1 text-xs leading-5 text-slate-500">Mô hình hóa cách hệ số giảm chuyển điểm thô thành điểm xếp hạng.</p>

              <div className="mt-5 rounded-2xl border border-slate-200 bg-white p-4">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>Tuổi bài</span>
                  <b className="text-slate-800">{numberFormat.format(trending.ageInDays)} ngày</b>
                </div>
                <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
                  <span>Hệ số giảm</span>
                  <b className="text-indigo-700">÷ {trending.timeDecay.toFixed(2)}</b>
                </div>
                <div className="mt-4 border-t border-dashed border-slate-200 pt-4">
                  <div className="flex items-end justify-between gap-2">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Điểm sau giảm</p>
                      <p className="mt-1 text-3xl font-black text-indigo-700">{trending.calculatedScore.toFixed(1)}</p>
                    </div>
                    <span className="rounded-lg bg-indigo-50 px-2.5 py-1.5 text-xs font-bold text-indigo-700">
                      {retainedScorePercent.toFixed(1)}% điểm thô được giữ
                    </span>
                  </div>
                  <div className="mt-4 h-3 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-cyan-400"
                      style={{ width: `${retainedScorePercent}%` }}
                    />
                  </div>
                  <div className="mt-2 flex justify-between text-[10px] text-slate-400">
                    <span>0%</span><span>100%</span>
                  </div>
                </div>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-white p-3 ring-1 ring-slate-200">
                  <p className="text-[10px] font-semibold uppercase text-slate-400">Tương tác / 100 lượt xem</p>
                  <p className="mt-1 text-lg font-black text-slate-800">
                    {metrics.engagements_per_100_views === null
                      ? '—'
                      : numberFormat.format(metrics.engagements_per_100_views)}
                  </p>
                </div>
                <div className="rounded-xl bg-white p-3 ring-1 ring-slate-200">
                  <p className="text-[10px] font-semibold uppercase text-slate-400">Rating frame</p>
                  <p className="mt-1 text-lg font-black text-amber-600">{post.rating == null ? '—' : `${post.rating}/5`}</p>
                </div>
              </div>

              <p className="mt-3 text-[11px] leading-5 text-slate-500">
                Rating phản ánh chất lượng frame, không cộng vào điểm xu hướng. Tương tác/100 lượt xem là tỷ lệ từ bộ đếm tổng, không phải người xem duy nhất.
              </p>
            </div>
          </div>
        </section>
        <div className="mb-6 flex flex-wrap gap-3">
          <div className="rounded-xl border border-gray-100 bg-white px-4 py-3 text-sm text-gray-600 shadow-sm">
            {trending.rankingEligible ? (
              <>Xếp trên <b className="text-gray-900">{trending.percentile}%</b> bài viết đang hiển thị</>
            ) : (
              <>Chưa tham gia xếp hạng do trạng thái hiển thị/kiểm duyệt</>
            )}
          </div>
          <div className="rounded-xl border border-gray-100 bg-white px-4 py-3 text-sm text-gray-600 shadow-sm">
            So sánh trên <b className="text-gray-900">{numberFormat.format(trending.totalPosts)}</b> bài viết công khai
          </div>
          {scoreDifference <= 0.1 && (
            <div className="rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
              Điểm và thứ hạng đã được đồng bộ lại từ bộ đếm hiện tại
            </div>
          )}
        </div>

        {scoreDifference > 0.1 && (
          <Alert
            className="mb-6"
            type="warning"
            showIcon
            message="Điểm xếp hạng và điểm tính lại đang chênh lệch"
            description={`Đang xếp hạng: ${trending.score.toFixed(1)} · Tính từ bộ đếm hiện tại: ${trending.calculatedScore.toFixed(1)}. Có thể điểm lưu chưa được cập nhật theo tương tác mới nhất.`}
          />
        )}

        <section className="mt-6 rounded-3xl border border-gray-100 bg-white p-5 shadow-sm md:p-6">
          <div className="mb-4">
            <h2 className="text-lg font-black text-gray-900">Tín hiệu kiểm duyệt & báo cáo</h2>
            <p className="mt-1 text-sm text-gray-500">
              Thống kê toàn bộ bình luận và báo cáo trong cơ sở dữ liệu; không chỉ 100 bình luận đang hiển thị bên dưới.
            </p>
          </div>
          {evidenceLoading ? (
            <div className="flex h-24 items-center justify-center"><Spin /></div>
          ) : evidence ? (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-7">
                {[
                  { label: 'Tổng bình luận', value: evidence.comments.total },
                  { label: 'Bình luận cần xem xét', value: evidence.comments.needsReview },
                  { label: 'Bình luận đã ẩn', value: evidence.comments.hidden },
                  { label: 'Báo cáo bài đang mở', value: evidence.postReports.open },
                  { label: 'Báo cáo bài đã xử lý', value: evidence.postReports.resolved },
                  { label: 'Báo cáo bình luận đang mở', value: evidence.commentReports.open },
                  { label: 'Báo cáo bình luận đã xử lý', value: evidence.commentReports.resolved },
                ].map((item) => (
                  <div key={item.label} className="rounded-2xl border border-gray-100 bg-gray-50 p-3">
                    <p className="text-xs text-gray-500">{item.label}</p>
                    <p className="mt-1 text-xl font-black text-gray-900">{numberFormat.format(item.value)}</p>
                  </div>
                ))}
              </div>
              {evidence.postReports.items.length > 0 && (
                <div className="mt-5">
                  <h3 className="mb-2 text-sm font-bold text-gray-800">Lịch sử báo cáo bài viết (100 mới nhất)</h3>
                  <div className="space-y-2">
                    {evidence.postReports.items.map((report) => (
                      <div key={report.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs">
                        <Tag color={report.status === 'open' ? 'volcano' : 'default'}>
                          {report.status === 'open' ? 'Đang mở' : 'Đã xử lý'}
                        </Tag>
                        <b className="text-amber-900">{reportLabels[report.reason] || report.reason}</b>
                        {report.reporter?.username && <span className="text-gray-600">@{report.reporter.username}</span>}
                        {report.details && <span className="text-gray-700">— {report.details}</span>}
                        {report.decision && (
                          <span className="text-gray-500">
                            Kết luận: {report.decision === 'approved' ? 'không vi phạm' : 'xác nhận vi phạm'}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {evidence.commentReports.breakdown.length > 0 && (
                <div className="mt-5">
                  <h3 className="mb-2 text-sm font-bold text-gray-800">Lý do báo cáo bình luận</h3>
                  <div className="flex flex-wrap gap-2">
                    {evidence.commentReports.breakdown.map((item) => (
                      <Tag key={`${item.reason}-${item.status}`} color={item.status === 'open' ? 'orange' : 'default'}>
                        {reportLabels[item.reason] || item.reason}: {item.count} ({item.status === 'open' ? 'đang mở' : 'đã xử lý'})
                      </Tag>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            <Alert type="warning" showIcon message="Chưa tải được thống kê kiểm duyệt và báo cáo" />
          )}
        </section>

        <section className="mt-6 rounded-3xl border border-gray-100 bg-white p-5 shadow-sm md:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-black text-gray-900">Bình luận và báo cáo</h2>
              <p className="mt-1 text-sm text-gray-500">
                Bình luận bị gắn cờ hoặc báo cáo có thể được thông qua hoặc ẩn khỏi bài viết.
              </p>
            </div>
            <Tag color="blue">{comments?.length || 0} bình luận đã tải (tối đa 100 mới nhất)</Tag>
          </div>
          {commentsLoading ? (
            <div className="flex h-32 items-center justify-center"><Spin /></div>
          ) : !comments?.length ? (
            <p className="py-8 text-center text-sm text-gray-400">Bài viết chưa có bình luận.</p>
          ) : (
            <div className="space-y-3">
              {comments.map((comment) => (
                <article key={comment.id} className={`rounded-2xl border p-4 ${
                  comment.moderation_status === 'review' || comment.reports.length > 0
                    ? 'border-amber-200 bg-amber-50/40'
                    : comment.moderation_status === 'rejected'
                      ? 'border-red-200 bg-red-50/40'
                      : 'border-gray-100 bg-gray-50/50'
                }`}>
                  <div className="mb-2 flex flex-wrap items-center gap-2">
                    <b className="text-sm text-gray-800">@{comment.account?.username || 'người dùng'}</b>
                    <span className="text-xs text-gray-400">{new Date(comment.created_at).toLocaleString('vi-VN')}</span>
                    {comment.moderation_status === 'review' && <Tag color="orange">Cần xem xét</Tag>}
                    {comment.moderation_status === 'approved' && <Tag color="green">Đã thông qua</Tag>}
                    {comment.moderation_status === 'rejected' && <Tag color="red">Đã ẩn</Tag>}
                    {comment.reports.length > 0 && <Tag color="volcano">{comment.reports.length} báo cáo đang mở</Tag>}
                  </div>
                  <p className="whitespace-pre-wrap break-words text-sm text-gray-700">{comment.content}</p>
                  {comment.moderation_reason && (
                    <p className="mt-2 text-xs font-medium text-amber-800">{comment.moderation_reason}</p>
                  )}
                  {comment.reports.length > 0 && (
                    <div className="mt-2 space-y-1">
                      {comment.reports.map((report) => (
                        <p key={report.id} className="text-xs text-amber-800">
                          Báo cáo: <b>{reportLabels[report.reason] || report.reason}</b>
                          {report.reporter?.username && ` · @${report.reporter.username}`}
                          {report.details && ` — ${report.details}`}
                        </p>
                      ))}
                    </div>
                  )}
                  <div className="mt-3 flex justify-end">
                    {(comment.moderation_status === 'review' || comment.reports.length > 0 || comment.moderation_status === 'rejected') && (
                      <ModerationDecisionActions
                        targetType="comment"
                        targetId={comment.id}
                        canApprove={comment.moderation_status === 'review' || comment.moderation_status === 'rejected'}
                        canReject={comment.moderation_status !== 'rejected'}
                        approveLabel={comment.moderation_status === 'rejected' ? 'Hiện lại' : 'Không vi phạm – giữ bình luận'}
                        rejectLabel="Xác nhận vi phạm – ẩn bình luận"
                      />
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="mt-6 rounded-3xl border border-gray-100 bg-white p-5 shadow-sm md:p-6">
          <h2 className="mb-4 text-lg font-black text-gray-900">So sánh với Top 10 hiện tại</h2>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-sm">
              <thead className="border-b border-gray-100 text-xs uppercase text-gray-400">
                <tr>
                  <th className="px-3 py-3">Hạng</th>
                  <th className="px-3 py-3">Bài viết / tác giả</th>
                  <th className="px-3 py-3">Frame</th>
                  <th className="px-3 py-3">Tương tác</th>
                  <th className="px-3 py-3 text-right">Điểm</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {data.topPosts.map((item) => (
                  <tr key={item.id} className={item.isCurrent ? 'bg-rose-50/70' : ''}>
                    <td className="px-3 py-3 font-black text-gray-800">#{item.rank}</td>
                    <td className="max-w-xs px-3 py-3">
                      <p className="truncate font-semibold text-gray-800">{item.title}</p>
                      <p className="mt-1 text-xs text-gray-400">{item.author}</p>
                    </td>
                    <td className="px-3 py-3 text-gray-600">{item.frame_name}</td>
                    <td className="px-3 py-3 text-xs text-gray-600">
                      ♥ {item.likes} · 💬 {item.comments} · ◉ {item.views}
                    </td>
                    <td className="px-3 py-3 text-right font-bold text-rose-600">{item.score.toFixed(1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
};

export default TrendingPostAnalyticsPage;
