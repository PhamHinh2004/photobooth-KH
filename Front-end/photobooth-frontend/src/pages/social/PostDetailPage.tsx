import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { socialApi } from '../../api/social.api';
import { PostDetailLayout } from '../../components/social/PostDetailLayout';
import { Spin } from 'antd';
import { useTranslation } from 'react-i18next';

export default function PostDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [post, setPost] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const handleCommentDeleted = () => {
    setPost((current: any) => current && ({
      ...current,
      comments_count: Math.max(0, (current.comments_count ?? 0) - 1),
    }));
  };

  useEffect(() => {
    async function loadPost() {
      if (!id) return;
      try {
        setLoading(true);
        const data = await socialApi.getPost(id);
        setPost(data);
      } catch (error) {
        console.error('Failed to load post', error);
      } finally {
        setLoading(false);
      }
    }
    loadPost();
  }, [id]);

  if (loading) {
    return (
      <div className="min-h-screen flex justify-center items-center">
        <Spin size="large" />
      </div>
    );
  }

  if (!post) {
    return (
      <div className="min-h-screen flex flex-col justify-center items-center">
        <h2 className="text-2xl font-bold mb-4">{t('social.postNotFound')}</h2>
        <button onClick={() => navigate('/reviews')} className="text-pink-500 hover:underline">
          {t('social.backToCommunityShort')}
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen pb-16">
      <div className="max-w-6xl mx-auto px-4 py-4">
        <button 
          onClick={() => navigate('/reviews')} 
          className="text-zinc-500 hover:text-zinc-800 font-medium flex items-center gap-2 transition-colors"
        >
          {t('social.backToCommunity')}
        </button>
      </div>
      <PostDetailLayout post={post} onCommentDeleted={handleCommentDeleted} />
    </div>
  );
}
