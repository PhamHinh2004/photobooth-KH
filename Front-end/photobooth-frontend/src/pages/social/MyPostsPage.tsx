import { useEffect, useState } from 'react';
import { Table, Button, Space, Popconfirm, message, Tag } from 'antd';
import { socialApi } from '../../api/social.api';
import { useNavigate } from 'react-router-dom';

export default function MyPostsPage() {
  const [posts, setPosts] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [pagination, setPagination] = useState({ current: 1, pageSize: 10, total: 0 });
  const navigate = useNavigate();

  const fetchPosts = async (page = 1, limit = 10) => {
    try {
      setLoading(true);
      const res = await socialApi.getMyPosts(page, limit);
      setPosts(res.data || []);
      setPagination({
        current: page,
        pageSize: limit,
        total: res.total || 0,
      });
    } catch (error) {
      console.error('Failed to load my posts', error);
      message.error('Không thể tải danh sách bài viết');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPosts();
  }, []);

  const handleTableChange = (pagination: any) => {
    fetchPosts(pagination.current, pagination.pageSize);
  };

  const handleDelete = async (id: string) => {
    try {
      await socialApi.deletePost(id);
      message.success('Xóa bài viết thành công');
      fetchPosts(pagination.current, pagination.pageSize);
    } catch (error) {
      console.error('Failed to delete post', error);
      message.error('Có lỗi xảy ra khi xóa bài viết');
    }
  };

  const handleToggleHide = async (post: any) => {
    try {
      const res = await socialApi.toggleHidePost(post.id);
      message.success(res.message || 'Cập nhật trạng thái bài viết thành công');
      fetchPosts(pagination.current, pagination.pageSize);
    } catch (error) {
      console.error('Failed to toggle hide post', error);
      message.error('Có lỗi xảy ra khi cập nhật trạng thái');
    }
  };

  const columns = [
    {
      title: 'Hình ảnh',
      dataIndex: 'cover_image_url',
      key: 'cover_image_url',
      render: (url: string) => (
        <img src={url} alt="Cover" className="w-16 h-20 object-cover rounded-md border border-gray-200" />
      ),
    },
    {
      title: 'Trạng thái',
      key: 'status',
      render: (_: any, record: any) => {
        const isModerationHidden = record.moderation_status === 'rejected';
        const isCustomerHidden = record.status === 'hidden';
        if (isModerationHidden) {
          return (
            <Space direction="vertical" size={4}>
              <Tag color="error" className="font-medium">Đã ẩn bởi admin</Tag>
              {record.moderation_reason && (
                <span className="max-w-56 whitespace-normal text-xs text-red-600">
                  Lý do: {record.moderation_reason}
                </span>
              )}
            </Space>
          );
        }
        return (
          <Tag color={isCustomerHidden ? 'default' : 'success'} className="font-medium">
            {isCustomerHidden ? 'Bạn đã ẩn' : 'Công khai'}
          </Tag>
        );
      },
    },
    {
      title: 'Loại chụp',
      key: 'capture_type',
      render: (_: any, record: any) => {
        const isGroup = record.session?.session_type === 'group';
        const groupName = record.session?.room?.name || record.session?.room?.room_code;
        return (
          <Space direction="vertical" size={2}>
            <Tag color={isGroup ? 'magenta' : 'cyan'}>{isGroup ? 'Chụp Nhóm' : 'Chụp Đơn'}</Tag>
            {isGroup && <span className="max-w-40 truncate text-xs text-zinc-500">{groupName || 'Phòng nhóm'}</span>}
          </Space>
        );
      },
    },
    {
      title: 'Nội dung',
      dataIndex: 'caption',
      key: 'caption',
      render: (text: string) => (
        <div className="max-w-xs line-clamp-2" title={text}>
          {text || <span className="text-gray-400 italic">Không có nội dung</span>}
        </div>
      ),
    },
    {
      title: 'Tương tác',
      key: 'stats',
      render: (_: any, record: any) => (
        <Space size="small" wrap>
          <Tag color="magenta">❤️ {record.likes_count}</Tag>
          <Tag color="blue">💬 {record.comments_count}</Tag>
          {record.is_trending && record.status !== 'hidden' && record.moderation_status !== 'rejected' && (
            <Tag color="orange" className="font-semibold">
              🔥 Top {record.trending_rank || ''}
            </Tag>
          )}
        </Space>
      ),
    },
    {
      title: 'Ngày đăng',
      dataIndex: 'created_at',
      key: 'created_at',
      render: (date: string) => new Date(date).toLocaleDateString('vi-VN'),
    },
    {
      title: 'Hành động',
      key: 'action',
      render: (_: any, record: any) => {
        const isAdminHidden = record.moderation_status === 'rejected';
        const isHidden = record.status === 'hidden';
        const isTrending = Boolean(record.is_trending);
        const rank = record.trending_rank;

        const hideTitle = isTrending
          ? 'CẢNH BÁO: BÀI VIẾT ĐANG TRÊN XU HƯỚNG!'
          : 'Xác nhận ẩn bài viết';

        const hideDescription = isTrending ? (
          <div className="max-w-xs text-sm text-zinc-700 space-y-1.5 py-1">
            <p className="font-semibold text-amber-600 flex items-center gap-1">
              🔥 Bài viết này đang giữ vị trí Top {rank || ''} trên Bảng xếp hạng xu hướng!
            </p>
            <p className="text-xs text-zinc-600 leading-relaxed">
              Nếu bạn ẩn bài viết:
            </p>
            <ul className="list-disc list-inside text-xs text-zinc-500 space-y-0.5">
              <li>Bài viết sẽ bị <b>gỡ khỏi Bảng xếp hạng ngay lập tức</b>.</li>
              <li>Bài viết Top {rank ? rank + 1 : 'kế tiếp'} sẽ được đôn lên thay thế.</li>
              <li>Khi mở ẩn lại, thứ hạng sẽ được tính toán lại theo điểm cạnh tranh thực tế.</li>
            </ul>
            <p className="text-xs font-medium text-zinc-800 pt-1">
              Bạn có chắc chắn vẫn muốn ẩn bài viết này không?
            </p>
          </div>
        ) : (
          <div className="max-w-xs text-sm text-zinc-600 py-1">
            <p>Bài viết sẽ không còn hiển thị công khai trên bảng tin và trang cộng đồng.</p>
            <p className="text-xs text-zinc-400 mt-1">Bạn có thể mở hiển thị lại bài viết bất kỳ lúc nào.</p>
          </div>
        );

        return (
          <Space size="small">
            {isAdminHidden ? (
              <Button disabled>Đã gỡ</Button>
            ) : (
              <Button type="primary" onClick={() => navigate(`/reviews/${record.id}`)}>
                Xem
              </Button>
            )}
            <Button 
              onClick={() => navigate(`/reviews/${record.id}/analytics`)}
              className="border-amber-400 text-amber-700 hover:bg-amber-50"
            >
              Phân tích
            </Button>

            {!isAdminHidden && isHidden ? (
              <Popconfirm
                title="Hiển thị lại bài viết"
                description="Bài viết sẽ xuất hiện trở lại trên bảng tin và được hệ thống tính toán lại thứ hạng xu hướng. Bạn có muốn tiếp tục?"
                onConfirm={() => handleToggleHide(record)}
                okText="Hiện lại"
                cancelText="Hủy"
              >
                <Button className="border-emerald-500 text-emerald-600 hover:bg-emerald-50">
                  Hiện
                </Button>
              </Popconfirm>
            ) : !isAdminHidden ? (
              <Popconfirm
                title={hideTitle}
                description={hideDescription}
                onConfirm={() => handleToggleHide(record)}
                okText={isTrending ? "Vẫn ẩn bài này" : "Đồng ý ẩn"}
                cancelText="Hủy"
                okButtonProps={{ danger: isTrending }}
              >
                <Button danger={isTrending} className={!isTrending ? "border-zinc-400 text-zinc-600 hover:bg-zinc-100" : ""}>
                  Ẩn
                </Button>
              </Popconfirm>
            ) : null}

              <Popconfirm
                title="Xóa bài viết"
                description="Bạn có chắc chắn muốn xóa bài viết này không?"
                onConfirm={() => handleDelete(record.id)}
                okText="Đồng ý"
                cancelText="Hủy"
                okButtonProps={{ danger: true }}
              >
                <Button danger>Xóa</Button>
              </Popconfirm>
            </Space>
          );
        },
      },
    ];

  return (
    <div className="bg-zinc-50 min-h-screen pt-24 pb-16">
      <div className="max-w-6xl mx-auto px-4">
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-zinc-100">
          <h1 className="text-2xl font-bold text-zinc-800 mb-6 flex items-center gap-2">
            <span className="material-symbols-outlined text-pink-500">article</span>
            Quản lý bài viết của bạn
          </h1>
          <Table 
            columns={columns} 
            dataSource={posts} 
            rowKey="id"
            loading={loading}
            pagination={pagination}
            onChange={handleTableChange}
            scroll={{ x: 800 }}
          />
        </div>
      </div>
    </div>
  );
}
