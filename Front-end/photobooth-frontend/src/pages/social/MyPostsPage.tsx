import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Table, Button, Space, Popconfirm, message, Tag } from 'antd';
import { socialApi } from '../../api/social.api';
import { useNavigate } from 'react-router-dom';

export default function MyPostsPage() {
  const { t, i18n } = useTranslation();
  const isEn = i18n.language?.startsWith('en');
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
      message.error(t('myPosts.loadError'));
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
      message.success(t('myPosts.deleteSuccess'));
      fetchPosts(pagination.current, pagination.pageSize);
    } catch (error) {
      console.error('Failed to delete post', error);
      message.error(t('myPosts.deleteError'));
    }
  };

  const handleToggleHide = async (post: any) => {
    try {
      const res = await socialApi.toggleHidePost(post.id);
      message.success(res.message || t('myPosts.toggleHideSuccess'));
      fetchPosts(pagination.current, pagination.pageSize);
    } catch (error) {
      console.error('Failed to toggle hide post', error);
      message.error(t('myPosts.toggleHideError'));
    }
  };

  const columns = [
    {
      title: t('myPosts.colImage'),
      dataIndex: 'cover_image_url',
      key: 'cover_image_url',
      render: (url: string) => (
        <img src={url} alt="Cover" className="w-16 h-20 object-cover rounded-md border border-gray-200" />
      ),
    },
    {
      title: t('myPosts.colStatus'),
      key: 'status',
      render: (_: any, record: any) => {
        const isModerationHidden = record.moderation_status === 'rejected';
        const isCustomerHidden = record.status === 'hidden';
        if (isModerationHidden) {
          return (
            <Space direction="vertical" size={4}>
              <Tag color="error" className="font-medium">{t('myPosts.statusAdminHidden')}</Tag>
              {record.moderation_reason && (
                <span className="max-w-56 whitespace-normal text-xs text-red-600">
                  {t('myPosts.moderationReason', { reason: record.moderation_reason })}
                </span>
              )}
            </Space>
          );
        }
        return (
          <Tag color={isCustomerHidden ? 'default' : 'success'} className="font-medium">
            {isCustomerHidden ? t('myPosts.statusSelfHidden') : t('myPosts.statusPublic')}
          </Tag>
        );
      },
    },
    {
      title: t('myPosts.colCaptureType'),
      key: 'capture_type',
      render: (_: any, record: any) => {
        const isGroup = record.session?.session_type === 'group';
        const groupName = record.session?.room?.name || record.session?.room?.room_code;
        return (
          <Space direction="vertical" size={2}>
            <Tag color={isGroup ? 'magenta' : 'cyan'}>{isGroup ? t('myPosts.typeGroup') : t('myPosts.typeSolo')}</Tag>
            {isGroup && <span className="max-w-40 truncate text-xs text-zinc-500">{groupName || t('myPosts.groupRoomFallback')}</span>}
          </Space>
        );
      },
    },
    {
      title: t('myPosts.colCaption'),
      dataIndex: 'caption',
      key: 'caption',
      render: (text: string) => (
        <div className="max-w-xs line-clamp-2" title={text}>
          {text || <span className="text-gray-400 italic">{t('myPosts.noCaption')}</span>}
        </div>
      ),
    },
    {
      title: t('myPosts.colEngagement'),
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
      title: t('myPosts.colDate'),
      dataIndex: 'created_at',
      key: 'created_at',
      render: (date: string) => new Date(date).toLocaleDateString(isEn ? 'en-US' : 'vi-VN'),
    },
    {
      title: t('myPosts.colActions'),
      key: 'action',
      render: (_: any, record: any) => {
        const isAdminHidden = record.moderation_status === 'rejected';
        const isHidden = record.status === 'hidden';
        const isTrending = Boolean(record.is_trending);
        const rank = record.trending_rank;

        const hideTitle = isTrending
          ? t('myPosts.hideTrendingTitle')
          : t('myPosts.hideNormalTitle');

        const hideDescription = isTrending ? (
          <div className="max-w-xs text-sm text-zinc-700 space-y-1.5 py-1">
            <p className="font-semibold text-amber-600 flex items-center gap-1">
              {t('myPosts.hideTrendingBanner', { rank: rank || '' })}
            </p>
            <p className="text-xs text-zinc-600 leading-relaxed">
              {t('myPosts.hideTrendingIfLabel')}
            </p>
            <ul className="list-disc list-inside text-xs text-zinc-500 space-y-0.5">
              <li>{t('myPosts.hideTrendingRule1Prefix')} <b>{t('myPosts.hideTrendingRule1Bold')}</b>.</li>
              <li>{t('myPosts.hideTrendingRule2', { nextRank: rank ? rank + 1 : t('myPosts.nextRankFallback') })}</li>
              <li>{t('myPosts.hideTrendingRule3')}</li>
            </ul>
            <p className="text-xs font-medium text-zinc-800 pt-1">
              {t('myPosts.hideTrendingConfirm')}
            </p>
          </div>
        ) : (
          <div className="max-w-xs text-sm text-zinc-600 py-1">
            <p>{t('myPosts.hideNormalDesc1')}</p>
            <p className="text-xs text-zinc-400 mt-1">{t('myPosts.hideNormalDesc2')}</p>
          </div>
        );

        return (
          <Space size="small">
            {isAdminHidden ? (
              <Button disabled>{t('myPosts.removedBtn')}</Button>
            ) : (
              <Button type="primary" onClick={() => navigate(`/reviews/${record.id}`)}>
                {t('myPosts.viewBtn')}
              </Button>
            )}
            <Button 
              onClick={() => navigate(`/reviews/${record.id}/analytics`)}
              className="border-amber-400 text-amber-700 hover:bg-amber-50"
            >
              {t('myPosts.analyticsBtn')}
            </Button>

            {!isAdminHidden && isHidden ? (
              <Popconfirm
                title={t('myPosts.unhideTitle')}
                description={t('myPosts.unhideDesc')}
                onConfirm={() => handleToggleHide(record)}
                okText={t('myPosts.unhideOk')}
                cancelText={t('myPosts.cancel')}
              >
                <Button className="border-emerald-500 text-emerald-600 hover:bg-emerald-50">
                  {t('myPosts.showBtn')}
                </Button>
              </Popconfirm>
            ) : !isAdminHidden ? (
              <Popconfirm
                title={hideTitle}
                description={hideDescription}
                onConfirm={() => handleToggleHide(record)}
                okText={isTrending ? t('myPosts.hideTrendingOk') : t('myPosts.hideNormalOk')}
                cancelText={t('myPosts.cancel')}
                okButtonProps={{ danger: isTrending }}
              >
                <Button danger={isTrending} className={!isTrending ? "border-zinc-400 text-zinc-600 hover:bg-zinc-100" : ""}>
                  {t('myPosts.hideBtn')}
                </Button>
              </Popconfirm>
            ) : null}

              <Popconfirm
                title={t('myPosts.deleteTitle')}
                description={t('myPosts.deleteDesc')}
                onConfirm={() => handleDelete(record.id)}
                okText={t('myPosts.deleteOk')}
                cancelText={t('myPosts.cancel')}
                okButtonProps={{ danger: true }}
              >
                <Button danger>{t('myPosts.deleteBtn')}</Button>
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
            {t('myPosts.pageTitle')}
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
