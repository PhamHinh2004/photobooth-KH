import { useQuery } from '@tanstack/react-query';
import { Alert, Spin, Tag } from 'antd';
import { Link } from 'react-router-dom';
import { reviewsAdminApi } from '@/features/admin/api/reviews.admin.api';

const TrendingPostsPage = () => {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['adminTrendingPosts'],
    queryFn: () => reviewsAdminApi.getTrendingPosts(1, 10),
  });
  const posts = data?.data ?? [];

  return (
    <div className="min-h-screen bg-[#f8f9fe] p-6 lg:p-8 font-sans">
      <div className="mx-auto max-w-7xl">
        <div className="mb-6">
          <p className="text-xs font-bold uppercase tracking-wider text-[#e94560]">CỘNG ĐỒNG</p>
          <h1 className="mt-1 text-2xl font-black tracking-tight text-gray-900">Bảng xu hướng</h1>
          <p className="mt-2 max-w-3xl text-sm text-gray-500">
            Thứ hạng do hệ thống tính tự động. Admin có thể xem dữ liệu giải thích thứ hạng,
            nhưng không chỉnh điểm hoặc sắp xếp thủ công.
          </p>
        </div>

        {isError && (
          <Alert
            className="mb-5"
            type="error"
            showIcon
            message="Không tải được bảng xu hướng"
            description="Vui lòng thử tải lại trang."
          />
        )}

        <div className="mb-5 grid grid-cols-1 gap-4 md:grid-cols-3">
          {[0, 1, 2].map((index) => {
            const post = posts[index];
            return (
              <div key={index} className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-gray-500">
                    Top {index + 1}
                  </span>
                  {post && <Tag color={index === 0 ? 'gold' : index === 1 ? 'default' : 'orange'}>#{post.trending_rank}</Tag>}
                </div>
                {isLoading ? (
                  <div className="flex h-24 items-center justify-center"><Spin /></div>
                ) : post ? (
                  <div className="flex gap-3">
                    <img
                      src={post.cover_image_url}
                      alt=""
                      className="h-20 w-16 shrink-0 rounded-lg border border-gray-100 object-cover"
                    />
                    <div className="min-w-0">
                      <p className="line-clamp-2 text-sm font-bold text-gray-900">
                        {post.caption || 'Bài viết không có caption'}
                      </p>
                      <p className="mt-1 truncate text-xs text-gray-500">
                        @{post.account?.username || 'người dùng'}
                      </p>
                      <p className="mt-2 text-sm font-black text-[#e94560]">
                        {Number(post.trending_score || 0).toFixed(1)} điểm
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="py-6 text-center text-sm text-gray-400">Chưa có bài ở vị trí này</p>
                )}
              </div>
            );
          })}
        </div>

        <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
          <div className="border-b border-gray-100 px-5 py-4">
            <h2 className="font-bold text-gray-900">Các bài đang thịnh hành</h2>
            <p className="mt-1 text-xs text-gray-500">
              Xếp theo điểm xu hướng đã lưu trong hệ thống; hiện bảng xếp hạng tối đa 10 bài.
            </p>
          </div>
          {isLoading ? (
            <div className="flex h-48 items-center justify-center"><Spin size="large" /></div>
          ) : posts.length === 0 ? (
            <div className="p-12 text-center text-sm text-gray-500">Chưa có bài viết nào đủ điều kiện xu hướng.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[850px] text-left">
                <thead className="bg-gray-50 text-[10px] uppercase tracking-wider text-gray-500">
                  <tr>
                    <th className="px-5 py-3">Hạng</th>
                    <th className="px-5 py-3">Bài viết</th>
                    <th className="px-5 py-3">Tác giả / Frame</th>
                    <th className="px-5 py-3 text-center">Tương tác</th>
                    <th className="px-5 py-3 text-right">Điểm</th>
                    <th className="px-5 py-3 text-right">Chi tiết</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {posts.map((post) => (
                    <tr key={post.id} className="hover:bg-gray-50/70">
                      <td className="px-5 py-4">
                        <span className={`inline-flex h-9 w-9 items-center justify-center rounded-full text-sm font-black ${
                          (post.trending_rank || 0) <= 3 ? 'bg-amber-50 text-amber-700' : 'bg-gray-100 text-gray-600'
                        }`}>
                          #{post.trending_rank ?? '—'}
                        </span>
                      </td>
                      <td className="max-w-sm px-5 py-4">
                        <div className="flex items-center gap-3">
                          <img src={post.cover_image_url} alt="" className="h-14 w-11 rounded-md object-cover" />
                          <div className="min-w-0">
                            <p className="line-clamp-2 text-sm font-semibold text-gray-800">
                              {post.caption || 'Bài viết không có caption'}
                            </p>
                            <p className="mt-1 text-xs text-gray-400">
                              {new Date(post.created_at).toLocaleDateString('vi-VN')}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-4 text-sm">
                        <p className="font-semibold text-gray-700">@{post.account?.username || 'người dùng'}</p>
                        <p className="mt-1 text-xs text-gray-500">{post.session?.photo?.frame?.name || 'Không rõ frame'}</p>
                      </td>
                      <td className="px-5 py-4 text-center text-xs text-gray-600">
                        <span className="font-semibold text-rose-600">♥ {post.likes_count || 0}</span>
                        <span className="mx-2 text-gray-300">·</span>
                        <span>💬 {post.comments_count || 0}</span>
                        <span className="mx-2 text-gray-300">·</span>
                        <span>◉ {post.views_count || 0}</span>
                      </td>
                      <td className="px-5 py-4 text-right font-black text-[#e94560]">
                        {Number(post.trending_score || 0).toFixed(1)}
                      </td>
                      <td className="px-5 py-4 text-right">
                        <Link className="text-sm font-semibold text-rose-600 hover:text-rose-700" to={`/admin/trending/${post.id}`}>
                          Xem phân tích
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default TrendingPostsPage;
