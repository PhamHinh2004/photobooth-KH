import { Injectable, NotFoundException, ForbiddenException, BadRequestException, ConflictException, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, EntityManager, In, Not } from 'typeorm';
import { EventEmitter2, OnEvent } from '@nestjs/event-emitter';
import { Post } from './entities/post.entity';
import { PostLike } from './entities/post-like.entity';
import { PostRepost } from './entities/post-repost.entity';
import { SavedPost } from './entities/saved-post.entity';
import { SavedCollection } from './entities/saved-collection.entity';
import { SessionResult, SessionType } from '../../photobooth/session-results/entities/session-result.entity';
import { Comment } from '../comments/entities/comment.entity';
import { ContentReport, ReportTargetType } from '../moderation/entities/content-report.entity';
import { CreatePostDto } from './dto/create-post.dto';
import { RepostDto } from './dto/repost.dto';
import { UpdatePostDto } from './dto/update-post.dto';
import { PostStatus } from './entities/post.entity';
import { screenContent } from '../moderation/content-screening';
import { RequestLang } from '../../../core/utils/request-lang.util';

@Injectable()
export class PostsService implements OnModuleInit {
  private readonly logger = new Logger(PostsService.name);

  constructor(
    @InjectRepository(Post) private readonly postRepository: Repository<Post>,
    @InjectRepository(PostLike) private readonly postLikeRepository: Repository<PostLike>,
    @InjectRepository(PostRepost) private readonly postRepostRepository: Repository<PostRepost>,
    @InjectRepository(SavedPost) private readonly savedPostRepository: Repository<SavedPost>,
    @InjectRepository(SavedCollection) private readonly savedCollectionRepository: Repository<SavedCollection>,
    @InjectRepository(SessionResult) private readonly sessionRepository: Repository<SessionResult>,
    private readonly eventEmitter: EventEmitter2,
    private readonly dataSource: DataSource,
  ) { }

  /** Chạy tự động khi server khởi động để đảm bảo rank luôn đồng bộ */
  async onModuleInit() {
    try {
      await this.recalculateAllRanks();
      this.logger.log('✅ Trending ranks recalculated on startup');
    } catch (err) {
      this.logger.error('Failed to recalculate ranks on startup', err);
    }
  }

  /** Gán lại trending_rank và is_trending cho TẤT CẢ bài viết published
   *  dùng ROW_NUMBER() OVER để đảm bảo thứ tự nhất quán, không bao giờ bị lệch. */
  async recalculateAllRanks(): Promise<{ updated: number }> {
    await this.dataSource.query(`
      UPDATE posts
      SET trending_rank = NULL, is_trending = false
      WHERE status <> 'published' OR moderation_status IN ('review', 'rejected')
    `);
    const result = await this.dataSource.query(`
      UPDATE posts AS p
      SET
        trending_rank = CASE WHEN ranked.new_rank <= 10 AND ranked.score > 0 THEN ranked.new_rank ELSE NULL END,
        is_trending   = (ranked.new_rank <= 10 AND ranked.score > 0)
      FROM (
        SELECT
          id,
          trending_score AS score,
          ROW_NUMBER() OVER (ORDER BY trending_score DESC, created_at DESC) AS new_rank
        FROM posts
        WHERE status = 'published'
          AND moderation_status NOT IN ('review', 'rejected')
      ) AS ranked
      WHERE p.id = ranked.id
    `);
    return { updated: result[1] ?? 0 };
  }

  calculateTrendingScore(post: Partial<Post>): number {
    const baseScore =
      ((post.use_frame_count || 0) * 5.0) +
      ((post.shares_count || 0) * 4.0) +
      ((post.saves_count || 0) * 2.5) +
      ((post.comments_count || 0) * 2.0) +
      ((post.likes_count || 0) * 1.0) +
      ((post.views_count || 0) * 0.1);

    const createdAt = post.created_at ? new Date(post.created_at).getTime() : Date.now();
    const ageInDays = Math.max(0, (Date.now() - createdAt) / (1000 * 60 * 60 * 24));
    const timeDecay = Math.pow(ageInDays + 1, 1.2);

    return Math.round((baseScore / timeDecay) * 10) / 10;
  }

  async updatePostTrendingScore(postId: string): Promise<Post | null> {
    const post = await this.postRepository.findOne({
      where: { id: postId },
      relations: { account: true, session: { photo: { frame: true }, room: true } },
    });
    if (!post) return null;

    // 1. Cập nhật điểm trending của bài hiện tại
    const newScore = this.calculateTrendingScore(post);
    await this.postRepository.update(postId, { trending_score: newScore });

    // 2. Lấy danh sách các bài viết có khả năng bị ảnh hưởng thứ hạng trước khi bulk update
    const previousTopPosts = await this.postRepository.find({
      where: {
        status: PostStatus.PUBLISHED,
        moderation_status: Not(In(['review', 'rejected'])),
      },
      select: { id: true, trending_rank: true, is_trending: true, account_id: true },
    });
    const prevRankMap = new Map(previousTopPosts.map(p => [p.id, { rank: p.trending_rank, isTrending: p.is_trending }]));

    // Bulk recalculate: gán lại rank cho TẤT CẢ bài viết published
    await this.recalculateAllRanks();

    // 3. Đọc lại danh sách sau khi update để phát hiện các bài viết bị tăng hoặc tụt hạng
    const newTopPosts = await this.postRepository.find({
      where: { status: PostStatus.PUBLISHED, moderation_status: Not('rejected') },
      relations: { account: true, session: { photo: { frame: true }, room: true } },
    });

    for (const p of newTopPosts) {
      const prev = prevRankMap.get(p.id);
      if (!prev) continue;

      const prevRank = prev.rank;
      const currRank = p.trending_rank;
      const prevTrending = prev.isTrending;
      const currTrending = p.is_trending;

      // Trường hợp 1: Lần đầu lọt vào Top 10 xu hướng
      if (!prevTrending && currTrending) {
        this.eventEmitter.emit('post.trending', { post: p, rank: currRank, score: p.trending_score });
      }
      // Trường hợp 2: Bị rớt khỏi Top 10 xu hướng hoàn toàn
      else if (prevTrending && !currTrending) {
        this.eventEmitter.emit('post.rank_decreased', {
          post: p,
          previousRank: prevRank,
          currentRank: null,
        });
      }
      // Trường hợp 3: Vẫn nằm trong Top 10 nhưng có sự thay đổi thứ hạng
      else if (prevTrending && currTrending && prevRank !== null && currRank !== null) {
        if (currRank < prevRank) {
          // Thăng hạng (ví dụ từ #07 lên #06, #03 lên #02)
          this.eventEmitter.emit('post.rank_increased', {
            post: p,
            previousRank: prevRank,
            currentRank: currRank,
            score: p.trending_score,
          });
        } else if (currRank > prevRank) {
          // Tụt hạng (ví dụ từ #02 xuống #03, #06 xuống #07)
          this.eventEmitter.emit('post.rank_decreased', {
            post: p,
            previousRank: prevRank,
            currentRank: currRank,
          });
        }
      }
    }

    const updatedPost = newTopPosts.find(p => p.id === postId) || null;
    return updatedPost;
  }

  @OnEvent('comment.created')
  async onCommentCreated(comment: any) {
    if (comment?.post_id) {
      await this.updatePostTrendingScore(comment.post_id);
    }
  }

  @OnEvent('comment.deleted')
  async onCommentDeleted(payload: any) {
    if (payload?.postId) {
      await this.updatePostTrendingScore(payload.postId);
    }
  }

  @OnEvent('post.moderation.updated')
  async onPostModerationUpdated(postId: string) {
    await this.recalculateAllRanks();
    const post = await this.findOneForAdmin(postId);
    this.eventEmitter.emit('post.updated', post);
  }

  async create(data: CreatePostDto & { account_id: string }) {
    const session = await this.sessionRepository.findOne({
      where: { id: data.session_id },
      relations: { photo: true },
    });

    if (!session) throw new NotFoundException('Không tìm thấy lượt chụp');
    if (session.account_id !== data.account_id) {
      throw new ForbiddenException('Bạn không phải chủ lượt chụp này');
    }

    const frameId = session.photo?.frame_id;
    if (data.rating && !frameId) {
      throw new BadRequestException('Lượt chụp này không dùng frame nên không thể đánh giá');
    }

    return this.dataSource.transaction(async (manager) => {
      const moderationReasons = screenContent(data.caption || '');
      const post = manager.create(Post, {
        ...data,
        moderation_status: moderationReasons.length > 0 ? 'review' : 'clear',
        moderation_reason: moderationReasons.length > 0 ? moderationReasons.join('; ') : null,
      });
      const saved = await manager.save(post);

      if (frameId && data.rating) {
        await this.applyRatingToFrame(manager, frameId, data.rating);
      }

      const postWithRelations = await manager.findOne(Post, {
        where: { id: saved.id },
        relations: { account: true, session: { photo: { frame: true }, room: true } },
      });

      this.eventEmitter.emit('post.created', postWithRelations);
      return postWithRelations;
    });
  }

  private async applyRatingToFrame(manager: EntityManager, frameId: string, newRating: number) {
    await manager.query(
      `UPDATE frame
          SET rating = ((rating * rating_count) + $2) / (rating_count + 1),
              rating_count = rating_count + 1
        WHERE id = $1`,
      [frameId, newRating],
    );
  }

  private async revertRatingFromFrame(manager: EntityManager, frameId: string, oldRating: number) {
    await manager.query(
      `UPDATE frame
          SET rating = CASE
                          WHEN rating_count <= 1 THEN 0
                          ELSE ((rating * rating_count) - $2) / (rating_count - 1)
                        END,
              rating_count = GREATEST(rating_count - 1, 0)
        WHERE id = $1`,
      [frameId, oldRating],
    );
  }

  async toggleLike(postId: string, accountId: string) {
    const post = await this.postRepository.findOne({ where: { id: postId } });
    if (!post) throw new NotFoundException('Post not found');

    const existing = await this.postLikeRepository.findOne({
      where: { post_id: postId, account_id: accountId },
    });

    if (existing) {
      await this.postLikeRepository.delete(existing.id);
      await this.postRepository.decrement({ id: postId }, 'likes_count', 1);
    } else {
      await this.postLikeRepository.save({ post_id: postId, account_id: accountId });
      await this.postRepository.increment({ id: postId }, 'likes_count', 1);
    }

    await this.updatePostTrendingScore(postId);

    const updatedPost = await this.postRepository.findOne({ where: { id: postId } });
    this.eventEmitter.emit('post.liked', {
      postId,
      likesCount: updatedPost!.likes_count,
      accountId,
      isLiked: !existing,
    });
    return updatedPost;
  }

  async findFeed(page = 1, limit = 10, sessionType?: SessionType) {
    const query = this.postRepository
      .createQueryBuilder('post')
      .leftJoinAndSelect('post.account', 'account')
      .leftJoinAndSelect('post.session', 'session')
      .leftJoinAndSelect('session.photo', 'photo')
      .leftJoinAndSelect('photo.frame', 'frame')
      .leftJoinAndSelect('session.room', 'room')
      .where('post.status = :publishedStatus', { publishedStatus: PostStatus.PUBLISHED })
      .andWhere('post.moderation_status <> :rejectedStatus', { rejectedStatus: 'rejected' })
      .orderBy('post.trending_rank', 'ASC', 'NULLS LAST')
      .addOrderBy('post.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    if (sessionType === SessionType.SINGLE || sessionType === SessionType.GROUP) {
      query.andWhere('session.session_type = :sessionType', { sessionType });
    }

    const [data, total] = await query.getManyAndCount();

    return {
      data,
      total,
      page,
      limit,
    };
  }

  async findUserPosts(accountId: string, page = 1, limit = 10) {
    const [data, total] = await this.postRepository.findAndCount({
      where: { account_id: accountId },
      order: { created_at: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
      relations: { account: true, session: { photo: { frame: true }, room: true } },
    });

    return {
      data,
      total,
      page,
      limit,
    };
  }

  async getMetrics() {
    const totalPosts = await this.postRepository.count();
    const hiddenPosts = await this.postRepository
      .createQueryBuilder('post')
      .where('(post.status <> :publishedStatus OR post.moderation_status = :rejectedStatus)', {
        publishedStatus: PostStatus.PUBLISHED,
        rejectedStatus: 'rejected',
      })
      .getCount();
    const { sum, ratedCount } = await this.postRepository
      .createQueryBuilder('post')
      .select('SUM(post.rating)', 'sum')
      .addSelect('COUNT(post.rating)', 'ratedCount')
      .where('post.rating IS NOT NULL')
      .getRawOne();
    
    const count = parseInt(ratedCount || '0', 10);
    const averageRating = count > 0 ? (sum / count).toFixed(1) : '5.0';
    
    const { interactions } = await this.postRepository
      .createQueryBuilder('post')
      .select('SUM(post.likes_count + post.comments_count + post.views_count)', 'interactions')
      .getRawOne();

    return {
      totalPosts,
      hiddenPosts,
      averageRating: parseFloat(averageRating),
      totalInteractions: parseInt(interactions || '0', 10),
    };
  }

  async findTrendingForAdmin(page = 1, limit = 10) {
    const currentPage = Math.max(1, Number(page) || 1);
    const pageSize = Math.min(50, Math.max(1, Number(limit) || 10));
    const [data, total] = await this.postRepository
      .createQueryBuilder('post')
      .leftJoinAndSelect('post.account', 'account')
      .leftJoinAndSelect('post.session', 'session')
      .leftJoinAndSelect('session.photo', 'photo')
      .leftJoinAndSelect('photo.frame', 'frame')
      .where('post.status = :status', { status: PostStatus.PUBLISHED })
      .andWhere('post.moderation_status NOT IN (:...excludedModerationStatuses)', {
        excludedModerationStatuses: ['review', 'rejected'],
      })
      .andWhere('post.is_trending = :isTrending', { isTrending: true })
      .orderBy('post.trending_rank', 'ASC')
      .addOrderBy('post.created_at', 'DESC')
      .skip((currentPage - 1) * pageSize)
      .take(pageSize)
      .getManyAndCount();

    return {
      data,
      total,
      page: currentPage,
      limit: pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  async getPostAnalyticsForAdmin(postId: string) {
    let post = await this.postRepository.findOne({
      where: { id: postId },
      relations: { account: { customer: true }, session: { photo: { frame: true }, room: true } },
    });
    if (!post) throw new NotFoundException('Post not found');

    const calculatedScore = this.calculateTrendingScore(post);
    if (post.trending_score !== calculatedScore) {
      await this.postRepository.update(postId, { trending_score: calculatedScore });
    }
    await this.recalculateAllRanks();

    post = await this.postRepository.findOne({
      where: { id: postId },
      relations: { account: { customer: true }, session: { photo: { frame: true }, room: true } },
    });
    if (!post) throw new NotFoundException('Post not found');

    const scoreBreakdown = [
      { key: 'useFrame', label: 'Áp dụng frame', count: post.use_frame_count || 0, weight: 5 },
      { key: 'shares', label: 'Chia sẻ', count: post.shares_count || 0, weight: 4 },
      { key: 'saves', label: 'Lưu bài', count: post.saves_count || 0, weight: 2.5 },
      { key: 'comments', label: 'Bình luận', count: post.comments_count || 0, weight: 2 },
      { key: 'likes', label: 'Lượt thích', count: post.likes_count || 0, weight: 1 },
      { key: 'views', label: 'Lượt xem', count: post.views_count || 0, weight: 0.1 },
    ].map((signal) => ({
      ...signal,
      points: Math.round(signal.count * signal.weight * 10) / 10,
    }));

    const rawScore = scoreBreakdown.reduce((total, signal) => total + signal.points, 0);
    const weightedScoreBreakdown = scoreBreakdown.map((signal) => ({
      ...signal,
      sharePercent: rawScore > 0 ? Math.round((signal.points / rawScore) * 1000) / 10 : 0,
    }));
    const createdAt = post.created_at ? new Date(post.created_at).getTime() : Date.now();
    const ageInDays = Math.max(0, (Date.now() - createdAt) / (1000 * 60 * 60 * 24));
    const timeDecay = Math.pow(ageInDays + 1, 1.2);
    const verifiedScore = Math.round((rawScore / timeDecay) * 10) / 10;
    const totalPublished = await this.postRepository.count({
      where: { status: PostStatus.PUBLISHED, moderation_status: Not(In(['review', 'rejected'])) },
    });
    const lowerScoreCount = await this.postRepository
      .createQueryBuilder('candidate')
      .where('candidate.status = :status', { status: PostStatus.PUBLISHED })
      .andWhere('candidate.moderation_status NOT IN (:...excludedModerationStatuses)', {
        excludedModerationStatuses: ['review', 'rejected'],
      })
      .andWhere('candidate.id <> :postId', { postId })
      .andWhere(
        '(candidate.trending_score < :score OR (candidate.trending_score = :score AND candidate.created_at < :createdAt))',
        { score: post.trending_score, createdAt: post.created_at },
      )
      .getCount();
    const percentile = totalPublished > 1
      ? Math.round((lowerScoreCount / (totalPublished - 1)) * 100)
      : 100;
    const rankingEligible =
      post.status === PostStatus.PUBLISHED &&
      post.moderation_status !== 'review' &&
      post.moderation_status !== 'rejected';
    const rawTopPosts = await this.postRepository.find({
      where: { status: PostStatus.PUBLISHED, moderation_status: Not(In(['review', 'rejected'])) },
      order: { trending_score: 'DESC', created_at: 'DESC' },
      take: 10,
      relations: { account: { customer: true }, session: { photo: { frame: true } } },
    });
    const topPosts = rawTopPosts.map((item, index) => ({
      id: item.id,
      rank: item.trending_rank || index + 1,
      title: item.caption
        ? item.caption.length > 35 ? `${item.caption.slice(0, 35)}...` : item.caption
        : `Bài viết #${item.id.slice(0, 6).toUpperCase()}`,
      frame_name: item.session?.photo?.frame?.name || 'Không rõ frame',
      author: item.account?.customer?.fullName || item.account?.username || 'Người dùng',
      likes: item.likes_count,
      comments: item.comments_count,
      views: item.views_count,
      score: Math.round((item.trending_score || 0) * 10) / 10,
      isCurrent: item.id === postId,
    }));
    const totalEngagements =
      (post.likes_count || 0) +
      (post.comments_count || 0) +
      (post.saves_count || 0) +
      (post.shares_count || 0) +
      (post.repost_count || 0) +
      (post.use_frame_count || 0);
    const views = post.views_count || 0;
    return {
      post: {
        id: post.id,
        caption: post.caption,
        cover_image_url: post.cover_image_url,
        created_at: post.created_at,
        status: post.status,
        rating: post.rating,
        moderation_status: post.moderation_status,
        moderation_reason: post.moderation_reason,
        frame_id: post.session?.photo?.frame?.id || null,
        frame_name: post.session?.photo?.frame?.name || null,
        author_name: post.account?.customer?.fullName || post.account?.username || 'Người dùng',
        author_username: post.account?.username || 'user',
      },
      metrics: {
        likes_count: post.likes_count || 0,
        comments_count: post.comments_count || 0,
        views_count: post.views_count || 0,
        saves_count: post.saves_count || 0,
        shares_count: post.shares_count || 0,
        use_frame_count: post.use_frame_count || 0,
        repost_count: post.repost_count || 0,
        total_engagements: totalEngagements,
        engagements_per_100_views: views > 0
          ? Math.round((totalEngagements / views) * 10000) / 100
          : null,
      },
      trending: {
        score: post.trending_score || 0,
        calculatedScore: verifiedScore,
        rank: post.is_trending ? post.trending_rank : null,
        is_trending: Boolean(post.is_trending),
        rankingEligible,
        rawScore: Math.round(rawScore * 10) / 10,
        timeDecay: Math.round(timeDecay * 100) / 100,
        ageInDays: Math.round(ageInDays * 10) / 10,
        percentile: rankingEligible ? percentile : null,
        totalPosts: totalPublished,
        calculatedAt: new Date().toISOString(),
      },
      scoreBreakdown: weightedScoreBreakdown,
      topPosts,
    };
  }

  async getFeedStats() {
    const publishedCondition = { status: PostStatus.PUBLISHED };

    // Tổng lượt xem của các bài viết đã published
    const { totalViews } = await this.postRepository
      .createQueryBuilder('post')
      .select('COALESCE(SUM(post.views_count), 0)', 'totalViews')
      .where('post.status = :status', { status: PostStatus.PUBLISHED })
      .andWhere('post.moderation_status <> :rejectedStatus', { rejectedStatus: 'rejected' })
      .getRawOne();

    // Điểm đánh giá trung bình và tỷ lệ khách hài lòng (rating >= 4 sao)
    const { avgRating, ratedCount, satisfiedCount } = await this.postRepository
      .createQueryBuilder('post')
      .select('AVG(post.rating)', 'avgRating')
      .addSelect('COUNT(post.rating)', 'ratedCount')
      .addSelect('COUNT(CASE WHEN post.rating >= 4 THEN 1 END)', 'satisfiedCount')
      .where('post.status = :status', { status: PostStatus.PUBLISHED })
      .andWhere('post.moderation_status <> :rejectedStatus', { rejectedStatus: 'rejected' })
      .andWhere('post.rating IS NOT NULL')
      .getRawOne();

    const countRated = parseInt(ratedCount || '0', 10);
    const countSatisfied = parseInt(satisfiedCount || '0', 10);
    const numericAvg = avgRating ? parseFloat(Number(avgRating).toFixed(1)) : 5.0;
    const satisfactionRate = countRated > 0 
      ? `${((countSatisfied / countRated) * 100).toFixed(1)}%` 
      : '100%';

    const viewsNum = parseInt(totalViews || '0', 10);
    let viewsFormatted = viewsNum.toLocaleString();
    if (viewsNum >= 1000) {
      viewsFormatted = `${(viewsNum / 1000).toFixed(1)}K+`;
    }

    return {
      rating: numericAvg,
      views: viewsFormatted,
      satisfaction: satisfactionRate,
    };
  }

  async findAllForAdmin(query: any) {
    const { page = 1, limit = 10, search, status, rating, sortBy = 'created_at', sortOrder = 'DESC' } = query;
    const pageNumber = Math.max(1, Number(page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(limit) || 10));
    const sortableColumns = new Set([
      'created_at',
      'likes_count',
      'comments_count',
      'views_count',
      'rating',
      'trending_score',
    ]);
    const safeSortBy = sortableColumns.has(sortBy) ? sortBy : 'created_at';
    const safeSortOrder = String(sortOrder).toUpperCase() === 'ASC' ? 'ASC' : 'DESC';
    const qb = this.postRepository
      .createQueryBuilder('post')
      .leftJoinAndSelect('post.account', 'account')
      .leftJoinAndSelect('account.customer', 'customer')
      .leftJoinAndSelect('post.session', 'session')
      .leftJoinAndSelect('session.photo', 'photo')
      .leftJoinAndSelect('photo.frame', 'frame')
      .orderBy(`post.${safeSortBy}`, safeSortOrder)
      .skip((pageNumber - 1) * pageSize)
      .take(pageSize);

    if (status) {
      if (status === PostStatus.HIDDEN) {
        qb.andWhere(
          '(post.status <> :publishedStatus OR post.moderation_status = :rejectedStatus)',
          { publishedStatus: PostStatus.PUBLISHED, rejectedStatus: 'rejected' },
        );
      } else if (status === PostStatus.PUBLISHED) {
        qb.andWhere('post.status = :publishedStatus', { publishedStatus: PostStatus.PUBLISHED })
          .andWhere('post.moderation_status <> :rejectedStatus', { rejectedStatus: 'rejected' });
      } else {
        qb.andWhere('post.status = :status', { status });
      }
    }
    if (rating) {
      qb.andWhere('post.rating = :rating', { rating });
    }
    if (search) {
      qb.andWhere('(post.caption ILIKE :search OR account.username ILIKE :search)', { search: `%${search}%` });
    }

    const [data, total] = await qb.getManyAndCount();
    return { data, total, page: pageNumber, limit: pageSize, totalPages: Math.ceil(total / pageSize) };
  }

  async exportCsv(query: any) {
    const { data } = await this.findAllForAdmin({ ...query, page: 1, limit: 100000 });
    let csv = '\uFEFFID,Tài khoản,Nội dung,Rating,Trạng thái,Ngày tạo\n';
    for (const post of data) {
      csv += `${post.id},"${post.account?.username || ''}","${(post.caption || '').replace(/"/g, '""')}",${post.rating || ''},${post.status},${post.created_at.toISOString()}\n`;
    }
    return csv;
  }

  async findOneForAdmin(id: string) {
    const post = await this.postRepository.findOne({
      where: { id },
      relations: { account: { customer: true }, session: { photo: { frame: true }, room: true } },
    });
    if (!post) throw new NotFoundException('Post not found');
    return post;
  }

  async updateStatus(id: string, status: PostStatus) {
    if (!Object.values(PostStatus).includes(status)) {
      throw new BadRequestException('Trạng thái bài viết không hợp lệ');
    }
    const post = await this.postRepository.findOne({ where: { id } });
    if (!post) throw new NotFoundException('Post not found');

    await this.postRepository.update(id, { status });
    await this.recalculateAllRanks();
    const updatedPost = await this.findOneForAdmin(id);
    this.eventEmitter.emit('post.updated', updatedPost);
    return updatedPost;
  }

  async updatePin(id: string, is_pinned: boolean) {
    const post = await this.postRepository.findOne({ where: { id } });
    if (!post) throw new NotFoundException('Post not found');
    await this.postRepository.update(id, { is_pinned });
    const updatedPost = await this.findOneForAdmin(id);
    this.eventEmitter.emit('post.updated', updatedPost);
    return updatedPost;
  }

  async findOne(id: string) {
    const post = await this.postRepository.findOne({
      where: { id },
      relations: { account: true, session: { photo: { frame: true }, room: true } },
    });
    if (!post) throw new NotFoundException('Post not found');
    if (post.moderation_status === 'rejected') throw new NotFoundException('Post not found');

    // Increment view count và kiểm tra mốc 100 lượt xem
    const prevViews = post.views_count;
    await this.postRepository.increment({ id }, 'views_count', 1);
    const newViews = prevViews + 1;

    // Phát sự kiện mốc 100 lượt xem đầu tiên
    if (prevViews < 100 && newViews >= 100) {
      this.eventEmitter.emit('post.view_milestone', {
        post,
        milestone: 100,
        viewsCount: newViews,
      });
    }

    // Cập nhật trending score theo view
    await this.updatePostTrendingScore(id);

    return post;
  }

  async findSharePreview(id: string) {
    const post = await this.postRepository.findOne({
      where: { id },
      relations: { account: true },
    });
    if (!post) throw new NotFoundException('Post not found');
    if (post.moderation_status === 'rejected') throw new NotFoundException('Post not found');

    return post;
  }

  async toggleHide(id: string, accountId: string) {
    const post = await this.postRepository.findOne({
      where: { id },
      relations: { session: { photo: { frame: true }, room: true }, account: true },
    });
    if (!post) throw new NotFoundException('Post not found');
    if (post.account_id !== accountId) {
      throw new ForbiddenException('Bạn chỉ có thể thao tác trên bài viết của chính mình');
    }
    if (post.moderation_status === 'rejected') {
      throw new ForbiddenException(
        'Bài viết đã bị admin ẩn do vi phạm và không thể tự hiển thị lại',
      );
    }

    const isCurrentlyHidden = post.status === PostStatus.HIDDEN;

    if (isCurrentlyHidden) {
      // Mở ẩn: chuyển về PUBLISHED
      post.status = PostStatus.PUBLISHED;
      // Tính lại trending score theo thời điểm hiện tại
      post.trending_score = this.calculateTrendingScore(post);
      await this.postRepository.save(post);

      // Cập nhật lại toàn bộ thứ hạng bảng xếp hạng
      await this.recalculateAllRanks();

      // Đọc lại post sau recalculate để lấy rank mới
      const updatedPost = await this.postRepository.findOne({
        where: { id },
        relations: { session: { photo: { frame: true }, room: true }, account: true },
      });

      this.eventEmitter.emit('post.updated', updatedPost);
      return {
        message: 'Đã hiển thị lại bài viết trên bảng tin và xếp hạng!',
        post: updatedPost,
      };
    } else {
      // Ẩn bài viết: chuyển về HIDDEN
      post.status = PostStatus.HIDDEN;
      post.trending_rank = null;
      post.is_trending = false;
      await this.postRepository.save(post);

      // Cập nhật lại toàn bộ bảng xếp hạng: các bài xếp sau sẽ tự động được đôn lên
      await this.recalculateAllRanks();

      const updatedPost = await this.postRepository.findOne({
        where: { id },
        relations: { session: { photo: { frame: true }, room: true }, account: true },
      });

      this.eventEmitter.emit('post.updated', updatedPost);
      return {
        message: 'Đã ẩn bài viết khỏi bảng tin và bảng xếp hạng!',
        post: updatedPost,
      };
    }
  }

  async update(id: string, accountId: string, updatePostDto: UpdatePostDto) {
    const post = await this.postRepository.findOne({ where: { id } });
    if (!post) throw new NotFoundException('Post not found');
    if (post.account_id !== accountId) throw new ForbiddenException('You can only update your own posts');

    const previousModerationStatus = post.moderation_status;
    Object.assign(post, updatePostDto);
    const moderationReasons = screenContent(post.caption || '');
    if (moderationReasons.length > 0) {
      post.moderation_status = 'review';
      post.moderation_reason = moderationReasons.join('; ');
      post.moderation_reviewed_at = null;
    }
    const updatedPost = await this.postRepository.save(post);
    if (post.moderation_status !== previousModerationStatus) {
      await this.recalculateAllRanks();
    }

    const postWithRelations = await this.postRepository.findOne({
      where: { id: updatedPost.id },
      relations: { account: true },
    });

    this.eventEmitter.emit('post.updated', postWithRelations);
    return postWithRelations;
  }

  private async deletePostWithRelations(manager: EntityManager, post: Post): Promise<void> {
    if (post.rating && post.session?.photo?.frame_id) {
      await this.revertRatingFromFrame(manager, post.session.photo.frame_id, post.rating);
    }

    const commentRows = await manager.find(Comment, {
      where: { post_id: post.id },
      select: { id: true },
    });
    const commentIds = commentRows.map((comment) => comment.id);

    await manager.delete(Comment, { post_id: post.id });
    await manager.delete(PostLike, { post_id: post.id });
    await manager.delete(PostRepost, { post_id: post.id });
    await manager.delete(SavedPost, { post_id: post.id });
    await manager.delete(ContentReport, {
      target_type: ReportTargetType.POST,
      target_id: post.id,
    });
    if (commentIds.length > 0) {
      await manager.delete(ContentReport, {
        target_type: ReportTargetType.COMMENT,
        target_id: In(commentIds),
      });
    }

    await manager.remove(post);
  }

  async remove(id: string, accountId: string) {
    const post = await this.postRepository.findOne({
      where: { id },
      relations: { session: { photo: true } },
    });
    if (!post) throw new NotFoundException('Post not found');
    if (post.account_id !== accountId) throw new ForbiddenException('You can only delete your own posts');

    await this.dataSource.transaction(async (manager) => {
      await this.deletePostWithRelations(manager, post);
    });

    await this.recalculateAllRanks();
    this.eventEmitter.emit('post.deleted', id);
  }

  async removeForAdmin(id: string) {
    const post = await this.postRepository.findOne({
      where: { id },
      relations: { session: { photo: true } },
    });
    if (!post) throw new NotFoundException('Post not found');

    await this.dataSource.transaction(async (manager) => {
      await this.deletePostWithRelations(manager, post);
    });

    await this.recalculateAllRanks();
    this.eventEmitter.emit('post.deleted', id);
  }

  async toggleRepost(postId: string, accountId: string, dto: RepostDto) {
    const existing = await this.postRepostRepository.findOne({
      where: { post_id: postId, account_id: accountId },
    });

    if (existing) {
      await this.postRepostRepository.delete(existing.id);
      await this.postRepository.decrement({ id: postId }, 'repost_count', 1);
      this.eventEmitter.emit('post.unreposted', { postId, accountId });
      return { reposted: false };
    }

    await this.postRepostRepository.save({
      post_id: postId,
      account_id: accountId,
      quote_caption: dto.quoteCaption ?? null,
    });
    await this.postRepository.increment({ id: postId }, 'repost_count', 1);

    const post = await this.postRepository.findOne({ where: { id: postId } });
    this.eventEmitter.emit('post.reposted', { postId, repostCount: post!.repost_count, accountId });
    return { reposted: true };
  }

  async toggleSave(postId: string, accountId: string) {
    const existing = await this.savedPostRepository.findOne({
      where: { post_id: postId, account_id: accountId },
    });

    if (existing) {
      await this.savedPostRepository.delete(existing.id);
      await this.postRepository.decrement({ id: postId }, 'saves_count', 1);
      await this.updatePostTrendingScore(postId);
      const post = await this.postRepository.findOne({ where: { id: postId } });
      return { saved: false, saves_count: post?.saves_count ?? 0 };
    }

    await this.savedPostRepository.save({ post_id: postId, account_id: accountId });
    await this.postRepository.increment({ id: postId }, 'saves_count', 1);
    await this.updatePostTrendingScore(postId);
    const post = await this.postRepository.findOne({ where: { id: postId } });
    return { saved: true, saves_count: post?.saves_count ?? 0 };
  }

  async recordFrameApplied(postId: string, actorAccountId?: string) {
    const post = await this.postRepository.findOne({ where: { id: postId } });
    if (!post) throw new NotFoundException('Post not found');

    // Nếu người áp dụng chính là chủ bài viết thì không tăng để chống tự buff điểm
    if (actorAccountId && post.account_id === actorAccountId) {
      return { success: false, message: 'Chính chủ áp dụng khung của mình không tính vào lượt áp dụng' };
    }

    await this.postRepository.increment({ id: postId }, 'use_frame_count', 1);
    await this.updatePostTrendingScore(postId);

    const updatedPost = await this.postRepository.findOne({ where: { id: postId } });
    return {
      success: true,
      message: 'Đã ghi nhận 1 lượt áp dụng khung thành công!',
      use_frame_count: updatedPost?.use_frame_count ?? 0,
    };
  }

  async findMyReposts(accountId: string, page = 1, limit = 10) {
    const [data, total] = await this.postRepostRepository.findAndCount({
      where: { account_id: accountId },
      order: { created_at: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
      relations: { post: { account: true, session: { photo: { frame: true }, room: true } } },
    });

    return { data, total, page, limit };
  }

  async findMySavedPosts(accountId: string, page = 1, limit = 10, collectionId?: string) {
    const [data, total] = await this.savedPostRepository.findAndCount({
      where: { account_id: accountId, ...(collectionId ? { collection_id: collectionId } : {}) },
      order: { created_at: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
      relations: { collection: true, post: { account: true, session: { photo: { frame: true }, room: true } } },
    });

    return { data, total, page, limit };
  }

  async findMySavedCollections(accountId: string) {
    return this.savedCollectionRepository.find({
      where: { account_id: accountId },
      order: { created_at: 'ASC' },
    });
  }

  async createSavedCollection(accountId: string, name: string) {
    const normalizedName = name?.trim();
    if (!normalizedName || normalizedName.length > 80) {
      throw new BadRequestException('Tên bộ sưu tập phải có từ 1 đến 80 ký tự');
    }

    const existing = await this.savedCollectionRepository.findOne({
      where: { account_id: accountId, name: normalizedName },
    });
    if (existing) throw new ConflictException('Tên bộ sưu tập đã tồn tại');

    return this.savedCollectionRepository.save({ account_id: accountId, name: normalizedName });
  }

  async deleteSavedCollection(accountId: string, collectionId: string) {
    const collection = await this.savedCollectionRepository.findOne({
      where: { id: collectionId, account_id: accountId },
    });
    if (!collection) throw new NotFoundException('Không tìm thấy bộ sưu tập');
    await this.savedCollectionRepository.remove(collection);
    return { deleted: true };
  }

  async setSavedPostCollection(accountId: string, postId: string, collectionId: string | null) {
    const savedPost = await this.savedPostRepository.findOne({
      where: { account_id: accountId, post_id: postId },
    });
    if (!savedPost) throw new NotFoundException('Bài viết chưa được lưu');

    if (collectionId) {
      const collection = await this.savedCollectionRepository.findOne({
        where: { id: collectionId, account_id: accountId },
      });
      if (!collection) throw new NotFoundException('Không tìm thấy bộ sưu tập');
    }

    savedPost.collection_id = collectionId;
    return this.savedPostRepository.save(savedPost);
  }

  async getUserInteractions(accountId: string) {
    const saved = await this.savedPostRepository.find({ select: { post_id: true }, where: { account_id: accountId } });
    const reposted = await this.postRepostRepository.find({ select: { post_id: true }, where: { account_id: accountId } });
    const liked = await this.postLikeRepository.find({ select: { post_id: true }, where: { account_id: accountId } });
    
    return {
      savedPostIds: saved.map(s => s.post_id),
      repostedPostIds: reposted.map(r => r.post_id),
      likedPostIds: liked.map(l => l.post_id),
    };
  }

  async getPostAnalytics(
    postId: string,
    accountId: string,
    lang: RequestLang = 'vi',
  ) {
    const isEn = lang === 'en';
    const post = await this.postRepository.findOne({
      where: { id: postId },
      relations: { account: { customer: true }, session: { photo: { frame: true }, room: true } },
    });
    if (!post) throw new NotFoundException('Post not found');

    if (post.account_id !== accountId) {
      throw new ForbiddenException(
        isEn
          ? 'You do not have permission to view analytics for this post'
          : 'Bạn không có quyền xem dữ liệu phân tích của bài viết này',
      );
    }

    // Recalculate score to get fresh data
    const freshScore = this.calculateTrendingScore(post);
    if (post.trending_score !== freshScore) {
      await this.postRepository.update(postId, { trending_score: freshScore });
      post.trending_score = freshScore;
    }

    // Individual weighted scores for chart breakdown
    const scoreBreakdown = {
      useFrame: (post.use_frame_count || 0) * 5.0,
      shares: (post.shares_count || 0) * 4.0,
      saves: (post.saves_count || 0) * 2.5,
      comments: (post.comments_count || 0) * 2.0,
      likes: (post.likes_count || 0) * 1.0,
      views: (post.views_count || 0) * 0.1,
    };

    const rawTotal = Object.values(scoreBreakdown).reduce((a, b) => a + b, 0);

    // Time decay info
    const createdAt = post.created_at ? new Date(post.created_at).getTime() : Date.now();
    const ageInDays = Math.max(0, (Date.now() - createdAt) / (1000 * 60 * 60 * 24));
    const timeDecay = Math.pow(ageInDays + 1, 1.2);

    // Get total published posts for comparison
    const totalPublished = await this.postRepository.count({
      where: {
        status: PostStatus.PUBLISHED,
        moderation_status: Not(In(['review', 'rejected'])),
      },
    });

    // Ensure fresh global ranks are computed across all posts
    await this.recalculateAllRanks();

    // Reload the post with fresh rank
    const freshPost = await this.postRepository.findOne({
      where: { id: postId },
      relations: { account: { customer: true }, session: { photo: { frame: true }, room: true } },
    });
    if (freshPost) {
      post.trending_score = freshPost.trending_score;
      post.trending_rank = freshPost.trending_rank;
      post.is_trending = freshPost.is_trending;
    }

    const currentRank = post.trending_rank;
    const isNowTrending = Boolean(post.is_trending);

    const lowerScoreCount = await this.postRepository
      .createQueryBuilder('p')
      .where('p.status = :status', { status: PostStatus.PUBLISHED })
      .andWhere('p.moderation_status NOT IN (:...excludedModerationStatuses)', {
        excludedModerationStatuses: ['review', 'rejected'],
      })
      .andWhere('p.id != :id', { id: postId })
      .andWhere('(p.trending_score < :score OR (p.trending_score = :score AND p.created_at < :createdAt))', {
        score: post.trending_score,
        createdAt: post.created_at,
      })
      .getCount();

    const percentile = totalPublished > 1
      ? Math.round((lowerScoreCount / (totalPublished - 1)) * 100)
      : 100;

    // Get real top trending posts from DB with identical ORDER BY as recalculateAllRanks
    const rawTopPosts = await this.postRepository.find({
      where: {
        status: PostStatus.PUBLISHED,
        moderation_status: Not(In(['review', 'rejected'])),
      },
      order: { trending_score: 'DESC', created_at: 'DESC' },
      take: 10,
      relations: { account: { customer: true }, session: { photo: { frame: true } } },
    });

    const topPosts = rawTopPosts.map((p, idx) => ({
      id: p.id,
      rank: p.trending_rank || (idx + 1),
      title: p.caption
        ? (p.caption.length > 35 ? p.caption.slice(0, 35) + '...' : p.caption)
        : (isEn ? `Post #${p.id.slice(0, 6).toUpperCase()}` : `Bài viết #${p.id.slice(0, 6).toUpperCase()}`),
      sub: p.session?.photo?.frame?.name
        ? `Frame ${p.session.photo.frame.name}`
        : (isEn ? 'Standard Frame' : 'Frame Chuẩn'),
      author: p.account?.customer?.fullName || p.account?.username || (isEn ? 'User' : 'Người dùng'),
      likes: p.likes_count,
      comments: p.comments_count,
      frames: p.use_frame_count,
      score: Math.round((p.trending_score || 0) * 10) / 10,
      isCurrent: p.id === postId,
    }));

    return {
      post: {
        id: post.id,
        caption: post.caption,
        cover_image_url: post.cover_image_url,
        created_at: post.created_at,
        status: post.status,
        frame_id: post.session?.photo?.frame?.id || null,
        frame_name: post.session?.photo?.frame?.name || null,
        author_name:
          post.account?.customer?.fullName ||
          post.account?.username ||
          (isEn ? 'KH Booth User' : 'Người dùng KH Booth'),
        author_username: post.account?.username || 'user',
        author_avatar: post.account?.customer?.image || post.account?.avatarUrl || null,
      },
      metrics: {
        likes_count: post.likes_count || 0,
        comments_count: post.comments_count || 0,
        views_count: post.views_count || 0,
        saves_count: post.saves_count || 0,
        shares_count: post.shares_count || 0,
        use_frame_count: post.use_frame_count || 0,
        repost_count: post.repost_count || 0,
      },
      trending: {
        score: freshScore,
        rank: (freshScore > 0 && currentRank != null && currentRank <= 10) ? currentRank : null,
        is_trending: isNowTrending,
        raw_total: Math.round(rawTotal * 10) / 10,
        time_decay: Math.round(timeDecay * 100) / 100,
        age_in_days: Math.round(ageInDays * 10) / 10,
        percentile,
        total_posts: totalPublished,
      },
      scoreBreakdown,
      topPosts,
    };
  }

  async simulateTrending(postId: string, accountId: string) {
    const post = await this.postRepository.findOne({ where: { id: postId } });
    if (!post) throw new NotFoundException('Post not found');
    if (post.account_id !== accountId) {
      throw new ForbiddenException('Bạn không có quyền chỉnh sửa bài viết này');
    }

    // Tăng các chỉ số để đạt điểm trending cao
    post.likes_count = Math.max(post.likes_count || 0, 128);
    post.comments_count = Math.max(post.comments_count || 0, 34);
    post.saves_count = Math.max(post.saves_count || 0, 45);
    post.shares_count = Math.max(post.shares_count || 0, 28);
    post.use_frame_count = Math.max(post.use_frame_count || 0, 62);
    post.views_count = Math.max(post.views_count || 0, 350);

    const score = this.calculateTrendingScore(post);
    post.trending_score = score;
    await this.postRepository.save(post);

    // Bulk recalculate để rank toàn hệ thống đồng bộ
    await this.recalculateAllRanks();

    const updatedPost = await this.postRepository.findOne({ where: { id: postId } });
    this.eventEmitter.emit('post.trending', { post: updatedPost, rank: updatedPost?.trending_rank, score });

    return {
      success: true,
      message: 'Đã kích hoạt trạng thái Lên Xu Hướng cho bài viết thành công!',
      post: updatedPost,
    };
  }

  async resetTrending(postId: string, accountId: string) {
    const post = await this.postRepository.findOne({ where: { id: postId } });
    if (!post) throw new NotFoundException('Post not found');
    if (post.account_id !== accountId) {
      throw new ForbiddenException('Bạn không có quyền chỉnh sửa bài viết này');
    }

    post.likes_count = 0;
    post.comments_count = 0;
    post.saves_count = 0;
    post.shares_count = 0;
    post.use_frame_count = 0;
    post.views_count = 12;
    post.trending_score = this.calculateTrendingScore(post);
    post.is_trending = false;
    post.trending_rank = null;

    await this.postRepository.save(post);
    return {
      success: true,
      message: 'Đã đưa bài viết về trạng thái chưa lên xu hướng!',
      post,
    };
  }
}
