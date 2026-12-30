import { useQuery } from '@tanstack/react-query';
import { Alert, Empty, Spin, Tag } from 'antd';
import { Link } from 'react-router-dom';
import {
  type AdminContentReport,
  type AdminModerationComment,
  type AdminModerationPost,
  reviewsAdminApi,
} from '@/features/admin/api/reviews.admin.api';
import { ModerationDecisionActions } from '@/features/admin/components/ModerationDecisionActions';

const reportLabel: Record<string, string> = {
  spam: 'Spam / quảng cáo',
  abuse: 'Nội dung không phù hợp',
  profanity: 'Tục tĩu / xúc phạm',
  harassment: 'Quấy rối / bắt nạt',
  other: 'Lý do khác',
};

function ReportDetails({ reports }: { reports: AdminContentReport[] }) {
  if (reports.length === 0) {
    return <p className="text-xs text-amber-700">Hệ thống tự động phát hiện dấu hiệu; chưa có báo cáo từ người dùng.</p>;
  }
  return (
    <div className="mt-2 space-y-1">
      {reports.map((report) => (
        <p key={report.id} className="text-xs text-amber-800">
          <b>{reportLabel[report.reason] || report.reason}</b>
          {report.reporter?.username && ` · @${report.reporter.username}`}
          {report.details && ` — ${report.details}`}
        </p>
      ))}
    </div>
  );
}

const ModerationQueuePage = () => {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['adminModerationQueue'],
    queryFn: reviewsAdminApi.getModerationQueue,
  });
  return (
    <div className="min-h-screen bg-[#f8f9fe] p-6 lg:p-8">
      <div className="mx-auto max-w-6xl">
        <p className="text-xs font-bold uppercase tracking-wider text-rose-600">CỘNG ĐỒNG</p>
        <h1 className="mt-1 text-2xl font-black text-gray-900">Hàng chờ kiểm duyệt</h1>
        <p className="mb-6 mt-2 max-w-3xl text-sm text-gray-500">
          Bài đăng và bình luận vẫn được gửi bình thường. Hệ thống chỉ gắn cờ từ khóa/dấu hiệu spam hoặc báo cáo để admin xem xét; gắn cờ không tự động kết luận vi phạm.
        </p>

        {isError && <Alert className="mb-5" type="error" showIcon message="Không tải được hàng chờ kiểm duyệt" />}
        {isLoading ? (
          <div className="flex h-56 items-center justify-center"><Spin size="large" /></div>
        ) : !data?.total ? (
          <div className="rounded-2xl border border-gray-100 bg-white p-12"><Empty description="Không có nội dung cần xem xét" /></div>
        ) : (
          <div className="space-y-8">
            <section>
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-lg font-bold text-gray-900">Bài viết ({data.posts.length})</h2>
                <Link to="/admin/reviews" className="text-sm font-semibold text-rose-600">Mở danh sách bài viết</Link>
              </div>
              <div className="space-y-3">
                {data.posts.map(({ post, reports }: { post: AdminModerationPost; reports: AdminContentReport[] }) => (
                  <article key={post.id} className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm md:p-5">
                    <div className="flex flex-col gap-4 md:flex-row">
                      <img src={post.cover_image_url} alt="" className="h-36 w-28 rounded-xl object-cover" />
                      <div className="min-w-0 flex-1">
                        <div className="mb-2 flex flex-wrap items-center gap-2">
                          <Tag color="orange">Cần xem xét</Tag>
                          {reports.length > 0 && <Tag color="red">{reports.length} báo cáo</Tag>}
                          <span className="text-xs text-gray-400">
                            @{post.account?.username || 'người dùng'} · {new Date(post.created_at).toLocaleString('vi-VN')}
                          </span>
                        </div>
                        <p className="whitespace-pre-wrap break-words text-sm text-gray-800">
                          {post.caption || 'Bài viết không có caption'}
                        </p>
                        <p className="mt-2 text-xs font-medium text-amber-700">{post.moderation_reason}</p>
                        <ReportDetails reports={reports} />
                        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                          <Link to={`/admin/trending/${post.id}`} className="text-sm font-semibold text-indigo-600">Xem phân tích</Link>
                          <ModerationDecisionActions
                            targetType="post"
                            targetId={post.id}
                            canApprove
                          />
                        </div>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </section>

            <section>
              <h2 className="mb-3 text-lg font-bold text-gray-900">Bình luận ({data.comments.length})</h2>
              <div className="space-y-3">
                {data.comments.map(({ comment, reports }: { comment: AdminModerationComment; reports: AdminContentReport[] }) => (
                  <article key={comment.id} className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
                    <div className="mb-2 flex flex-wrap items-center gap-2">
                      <Tag color="orange">Cần xem xét</Tag>
                      {reports.length > 0 && <Tag color="red">{reports.length} báo cáo</Tag>}
                      <span className="text-xs text-gray-400">
                        @{comment.account?.username || 'người dùng'} · {new Date(comment.created_at).toLocaleString('vi-VN')}
                      </span>
                    </div>
                    <p className="whitespace-pre-wrap break-words text-sm text-gray-800">{comment.content}</p>
                    <p className="mt-2 text-xs font-medium text-amber-700">{comment.moderation_reason}</p>
                    <ReportDetails reports={reports} />
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                      <Link to={`/admin/trending/${comment.post_id}`} className="text-sm font-semibold text-indigo-600">Mở bài viết & phân tích</Link>
                      <ModerationDecisionActions
                        targetType="comment"
                        targetId={comment.id}
                        canApprove
                        approveLabel="Không vi phạm – giữ bình luận"
                        rejectLabel="Xác nhận vi phạm – ẩn bình luận"
                      />
                    </div>
                  </article>
                ))}
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
};

export default ModerationQueuePage;
