import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { MessageCircle } from 'lucide-react';
import { LikeButton } from './LikeButton';
import { SaveButton } from './SaveButton';
import { socialApi } from '../../api/social.api';
import { CommentInput } from './CommentInput';
import { CommentThread } from './CommentThread';
import { buildCommentTree } from './commentTree';
import { useSocialStore } from '../../stores/social.store';

interface PostCardProps {
  post: {
    id: string;
    cover_image_url: string;
    caption: string;
    likes_count: number;
    comments_count: number;
    views_count?: number;
    saves_count?: number;
    style_tags?: string[];
    created_at: string;
    trending_rank?: number | null;
    is_trending?: boolean;
    account: { 
      id?: string;
      username?: string; 
      full_name?: string;
      avatarUrl?: string | null;
      avatar_url?: string | null;
      customer?: {
        fullName?: string | null;
        full_name?: string | null;
        image?: string | null;
      } | null;
    };
    session?: {
      session_type?: string; 
      room?: { name?: string | null; room_code?: string } | null;
      photo?: { 
        frame?: { 
          id: string;
          name: string;
        } 
      } 
    };
  };
  hideApplyButton?: boolean;
}

interface CommentData {
  id: string;
  content: string;
  created_at: string;
  account?: {
    id?: string;
    username?: string;
    full_name?: string;
    avatarUrl?: string | null;
    avatar_url?: string | null;
    customer?: { fullName?: string | null; full_name?: string | null; image?: string | null } | null;
  } | null;
}

/** Cấu hình badge theo hạng */
const TOP_BADGES: Record<number, { emoji: string; labelKey: string; gradient: string; glow: string; border: string; textColor: string }> = {
  1: {
    emoji: '👑',
    labelKey: 'socialFull.trendingRank1',
    gradient: 'linear-gradient(135deg, #f59e0b 0%, #fbbf24 40%, #f59e0b 100%)',
    glow: '0 0 20px rgba(251,191,36,0.6), 0 0 40px rgba(251,191,36,0.3)',
    border: 'border-amber-400',
    textColor: '#92400e',
  },
  2: {
    emoji: '🥈',
    labelKey: 'socialFull.trendingRank2',
    gradient: 'linear-gradient(135deg, #94a3b8 0%, #cbd5e1 40%, #94a3b8 100%)',
    glow: '0 0 18px rgba(148,163,184,0.55), 0 0 36px rgba(148,163,184,0.25)',
    border: 'border-slate-400',
    textColor: '#334155',
  },
  3: {
    emoji: '🥉',
    labelKey: 'socialFull.trendingRank3',
    gradient: 'linear-gradient(135deg, #cd7c3a 0%, #e8a96a 40%, #cd7c3a 100%)',
    glow: '0 0 18px rgba(205,124,58,0.55), 0 0 36px rgba(205,124,58,0.25)',
    border: 'border-orange-400',
    textColor: '#7c2d12',
  },
};

function TrendingBadgeTop3({ rank }: { rank: 1 | 2 | 3 }) {
  const { t } = useTranslation();
  const cfg = TOP_BADGES[rank];
  return (
    <div
      style={{ background: cfg.gradient }}
      className="absolute top-2 left-2 z-10 flex items-center gap-1.5 rounded-full px-3 py-1 shadow-lg"
    >
      <span className="text-base leading-none">{cfg.emoji}</span>
      <span className="text-[11px] font-black tracking-wider" style={{ color: cfg.textColor }}>
        {t(cfg.labelKey)}
      </span>
    </div>
  );
}

function TrendingBadgeTop10({ rank }: { rank: number }) {
  return (
    <div className="absolute top-2 left-2 z-10 flex items-center gap-1.5 rounded-full bg-gradient-to-r from-violet-600 to-purple-500 px-3 py-1 shadow-lg">
      <span className="text-sm leading-none">🔥</span>
      <span className="text-[11px] font-black tracking-wider text-white">TOP {rank}</span>
    </div>
  );
}

/** Wrapper card — thêm glow border nếu là Top 1-3 */
function CardWrapper({ rank, children }: { rank?: number | null; children: React.ReactNode }) {
  if (rank === 1) {
    return (
      <div
        style={{ boxShadow: TOP_BADGES[1].glow }}
        className="bg-white rounded-2xl border-2 border-amber-400 overflow-hidden hover:shadow-xl transition-all flex flex-col font-sans relative"
      >
        {children}
      </div>
    );
  }
  if (rank === 2) {
    return (
      <div
        style={{ boxShadow: TOP_BADGES[2].glow }}
        className="bg-white rounded-2xl border-2 border-slate-400 overflow-hidden hover:shadow-xl transition-all flex flex-col font-sans relative"
      >
        {children}
      </div>
    );
  }
  if (rank === 3) {
    return (
      <div
        style={{ boxShadow: TOP_BADGES[3].glow }}
        className="bg-white rounded-2xl border-2 border-orange-400 overflow-hidden hover:shadow-xl transition-all flex flex-col font-sans relative"
      >
        {children}
      </div>
    );
  }
  if (rank && rank <= 10) {
    return (
      <div className="bg-white rounded-2xl border-2 border-violet-300 overflow-hidden hover:shadow-lg transition-all flex flex-col font-sans relative">
        {children}
      </div>
    );
  }
  return (
    <div className="bg-white rounded-2xl border border-zinc-200 overflow-hidden hover:shadow-lg transition-all flex flex-col font-sans">
      {children}
    </div>
  );
}

export function PostCard({ post, hideApplyButton }: PostCardProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { savedPostIds } = useSocialStore();
  
  const isSaved = savedPostIds.includes(post.id);
  const rank = post.trending_rank && post.is_trending ? post.trending_rank : null;

  const [showComments, setShowComments] = useState(false);
  const [comments, setComments] = useState<CommentData[]>([]);
  const [loadingComments, setLoadingComments] = useState(false);

  const [applying, setApplying] = useState(false);

  const handleApplyFrame = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (applying) return;
    
    setApplying(true);
    try {
      const fullPost = await socialApi.getPost(post.id);
      const frame = fullPost?.session?.photo?.frame;
      
      if (frame?.id) {
        navigate(`/capture`, { state: { initialFrameId: frame.id, initialFrame: frame, sourcePostId: post.id } });
      } else {
        navigate(`/capture`);
      }
    } catch (error) {
      console.error('Failed to load post details', error);
      navigate(`/capture`);
    } finally {
      setApplying(false);
    }
  };

  // Fetch comments when dropdown opens
  useEffect(() => {
    if (!showComments) return;
    let cancelled = false;
    async function load() {
      setLoadingComments(true);
      try {
        const data = await socialApi.getComments(post.id);
        if (!cancelled) setComments(Array.isArray(data) ? data : []);
      } catch (err) {
        console.error('Failed to load comments', err);
      } finally {
        if (!cancelled) setLoadingComments(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, [showComments, post.id]);

  const formatRelativeTime = (dateString: string) => {
    if (!dateString) return '';
    const date = new Date(dateString);
    const now = new Date();
    
    const dateJustDay = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    const nowJustDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    
    const diffTime = now.getTime() - date.getTime();
    const diffDays = Math.round((nowJustDay.getTime() - dateJustDay.getTime()) / (1000 * 60 * 60 * 24));
    
    if (diffDays === 0) {
      const diffMinutes = Math.floor(diffTime / (1000 * 60));
      if (diffMinutes < 1) return t('socialFull.timeJustNow');
      if (diffMinutes < 60) return t('socialFull.timeMinutesAgo', { count: diffMinutes });
      const diffHours = Math.floor(diffMinutes / 60);
      return t('socialFull.timeHoursAgo', { count: diffHours });
    }
    
    return t('socialFull.timeDaysAgo', { count: diffDays });
  };

  const fullName = post.account?.customer?.fullName || post.account?.customer?.full_name || post.account?.full_name || post.account?.username || t('socialFull.anonymousUser');
  const avatarUrl = post.account?.customer?.image || post.account?.avatarUrl || post.account?.avatar_url;
  const frameName = post.session?.photo?.frame?.name;
  const isGroupCapture = post.session?.session_type === 'group';
  const groupName = post.session?.room?.name || post.session?.room?.room_code;
  const commentTree = buildCommentTree(comments);

  const reloadComments = async () => {
    const data = await socialApi.getComments(post.id);
    setComments(Array.isArray(data) ? data : []);
  };

  return (
    <CardWrapper rank={rank}>
      {/* Trending badge overlay on image */}
      {rank === 1 && <TrendingBadgeTop3 rank={1} />}
      {rank === 2 && <TrendingBadgeTop3 rank={2} />}
      {rank === 3 && <TrendingBadgeTop3 rank={3} />}
      {rank && rank >= 4 && rank <= 10 && <TrendingBadgeTop10 rank={rank} />}

      {/* Top Bar */}
      <div className="px-4 py-3 flex items-center justify-between border-b border-zinc-100 bg-zinc-50/50">
        <div className="flex items-center gap-2">
          <div className="flex gap-1">
            <div className="w-2.5 h-2.5 rounded-full bg-red-400"></div>
            <div className="w-2.5 h-2.5 rounded-full bg-amber-400"></div>
            <div className="w-2.5 h-2.5 rounded-full bg-blue-400"></div>
          </div>
        </div>
        <span className="text-[12px] font-medium text-blue-500">{formatRelativeTime(post.created_at)}</span>
      </div>

      {/* User Info & Frame Name */}
      <div className="px-4 py-3 flex flex-col gap-3">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            {avatarUrl ? (
              <img src={avatarUrl} alt={fullName} className="w-10 h-10 rounded-full object-cover shadow-inner" />
            ) : (
              <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-blue-400 to-teal-400 flex items-center justify-center text-white font-bold text-lg shadow-inner">
                {fullName.charAt(0).toUpperCase()}
              </div>
            )}
            <div>
              {frameName && (
                <div className="font-bold text-[15px] text-zinc-800">
                  {frameName}
                </div>
              )}
              <div className={`text-zinc-500 font-medium ${frameName ? 'text-[12px]' : 'font-bold text-[15px] text-zinc-800'}`}>
                {fullName}
              </div>
            </div>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1">
            <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${isGroupCapture ? 'bg-pink-100 text-pink-700' : 'bg-sky-100 text-sky-700'}`}>
              {isGroupCapture ? t('socialFull.groupCapture') : t('socialFull.soloCapture')}
            </span>
            {isGroupCapture && (
              <span className="max-w-32 truncate text-[11px] font-medium text-zinc-500" title={groupName || t('socialFull.groupRoomFallback')}>
                {groupName || t('socialFull.groupRoomFallback')}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Image */}
      <Link to={`/reviews/${post.id}`} className="block relative aspect-[4/5] overflow-hidden group bg-zinc-100 mx-4 rounded-xl">
        <img 
          src={post.cover_image_url || 'https://via.placeholder.com/400x500'} 
          alt={post.caption || t('socialFull.photoAltFallback')} 
          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" 
        />
        {/* Ranking ribbon trên ảnh (bổ sung dải bottom nếu Top 1-3) */}
        {rank && rank <= 3 && (
          <div
            className="absolute bottom-0 left-0 right-0 py-2 text-center text-[11px] font-black tracking-widest"
            style={{
              background: rank === 1
                ? 'linear-gradient(90deg,rgba(245,158,11,0.9),rgba(251,191,36,0.9))'
                : rank === 2
                ? 'linear-gradient(90deg,rgba(100,116,139,0.85),rgba(203,213,225,0.85))'
                : 'linear-gradient(90deg,rgba(180,83,9,0.85),rgba(234,88,12,0.85))',
              color: rank === 2 ? '#1e293b' : '#fff',
            }}
          >
            {rank === 1 ? t('socialFull.ribbonRank1') : rank === 2 ? t('socialFull.ribbonRank2') : t('socialFull.ribbonRank3')}
          </div>
        )}
      </Link>

      {/* Content */}
      <div className="p-4 flex flex-col">
        <p className="text-[14px] text-zinc-800 font-medium line-clamp-2 mb-4 leading-relaxed mt-2">
          {post.caption || ''}
        </p>

        {/* Action Bar */}
        <div className="flex items-center justify-between pt-4 border-t border-zinc-100">
          <div className="flex gap-2">
            <LikeButton postId={post.id} initialCount={post.likes_count ?? 0} />
            <button className="flex items-center gap-1 text-[12px] font-bold text-zinc-600 bg-zinc-50 px-2 py-1 rounded hover:bg-zinc-100">
              <span>👁️</span> {post.views_count ?? 0}
            </button>
          </div>
          <div className="flex gap-2">

            <button 
              onClick={(e) => { e.preventDefault(); e.stopPropagation(); setShowComments(!showComments); }}
              className={`flex items-center gap-1 text-[12px] font-bold px-3 py-1.5 rounded transition-colors ${showComments ? 'bg-blue-100 text-blue-700' : 'bg-blue-50 text-blue-600 hover:bg-blue-100'}`}
            >
              <MessageCircle size={14} /> {t('socialFull.commentsCountLabel', { count: post.comments_count ?? 0 })}
            </button>
            <SaveButton postId={post.id} initialSaved={isSaved} initialCount={post.saves_count ?? 0} />
          </div>
        </div>
        
        {/* Comments Dropdown */}
        {showComments && (
          <div className="mt-4 pt-4 border-t border-zinc-100">
            {loadingComments ? (
              <div className="text-[13px] text-zinc-400 text-center py-3">{t('socialFull.loadingComments')}</div>
            ) : comments.length === 0 ? (
              <div className="text-[13px] text-zinc-500 text-center py-2 italic bg-zinc-50 rounded-lg">
                {t('socialFull.noCommentsYet')}
              </div>
            ) : (
              <div className="space-y-3">
                {commentTree.slice(0, 2).map((comment) => (
                  <CommentThread key={comment.id} comment={comment} onReplySuccess={reloadComments} />
                ))}
                {commentTree.length > 2 && (
                  <Link 
                    to={`/reviews/${post.id}`} 
                    className="block text-center text-blue-500 text-[13px] hover:underline py-2 bg-blue-50/50 rounded-lg transition-colors hover:bg-blue-50"
                  >
                    {t('socialFull.viewAllComments', { count: post.comments_count })}
                  </Link>
                )}
              </div>
            )}
            <div className="mt-3">
              <CommentInput postId={post.id} compact onSuccess={reloadComments} />
            </div>
          </div>
        )}

        {/* Action Button */}
        {!hideApplyButton && (
          <button
            onClick={handleApplyFrame}
            disabled={applying}
            className="w-full mt-4 py-3 rounded-xl bg-[#0f627a] hover:bg-[#0c4e62] disabled:opacity-70 disabled:cursor-wait text-white text-[14px] font-bold shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-2"
          >
            {applying ? t('socialFull.applyingFrame') : t('socialFull.applyFrameNow')}
            {!applying && (
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 5l7 7m0 0l-7 7m7-7H3" />
              </svg>
            )}
          </button>
        )}
      </div>
    </CardWrapper>
  );
}
