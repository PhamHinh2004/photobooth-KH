import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Comment, CommentType } from '../comments/entities/comment.entity';
import { Post, PostStatus } from '../posts/entities/post.entity';
import {
  ContentReport,
  ReportStatus,
  ReportTargetType,
} from './entities/content-report.entity';
import { CreateContentReportDto } from './dto/create-content-report.dto';
import { ReviewContentDto } from './dto/review-content.dto';

@Injectable()
export class ModerationService {
  constructor(
    @InjectRepository(ContentReport)
    private readonly reportRepository: Repository<ContentReport>,
    @InjectRepository(Post) private readonly postRepository: Repository<Post>,
    @InjectRepository(Comment)
    private readonly commentRepository: Repository<Comment>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async reportContent(dto: CreateContentReportDto, reporterAccountId: string) {
    let ownerAccountId: string | null = null;
    if (dto.target_type === ReportTargetType.POST) {
      const post = await this.postRepository.findOne({
        where: { id: dto.target_id, status: PostStatus.PUBLISHED },
      });
      if (!post) throw new NotFoundException('Không tìm thấy bài viết');
      if (post.moderation_status === 'rejected') {
        throw new NotFoundException('Không tìm thấy bài viết');
      }
      ownerAccountId = post.account_id;
    } else {
      const comment = await this.commentRepository.findOne({
        where: { id: dto.target_id, type: CommentType.COMMENT },
      });
      if (!comment) throw new NotFoundException('Không tìm thấy bình luận');
      if (comment.moderation_status === 'rejected') {
        throw new NotFoundException('Không tìm thấy bình luận');
      }
      ownerAccountId = comment.account_id;
    }

    if (ownerAccountId === reporterAccountId) {
      throw new ConflictException('Bạn không thể báo cáo nội dung của chính mình');
    }

    const report = this.reportRepository.create({
      ...dto,
      reporter_account_id: reporterAccountId,
    });
    try {
      await this.reportRepository.save(report);
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'driverError' in error &&
        typeof error.driverError === 'object' &&
        error.driverError !== null &&
        'code' in error.driverError &&
        error.driverError.code === '23505'
      ) {
        throw new ConflictException('Bạn đã báo cáo nội dung này');
      }
      throw error;
    }

    const reason = `Người dùng báo cáo: ${dto.reason}${dto.details ? ` — ${dto.details}` : ''}`;
    if (dto.target_type === ReportTargetType.POST) {
      if (ownerAccountId && ownerAccountId !== reporterAccountId) {
        const post = await this.postRepository.findOne({ where: { id: dto.target_id } });
        if (post?.moderation_status !== 'rejected') {
          await this.postRepository.update(dto.target_id, {
            moderation_status: 'review',
            moderation_reason: reason,
            moderation_reviewed_at: null,
          });
          await this.eventEmitter.emitAsync('post.moderation.updated', dto.target_id);
        }
      }
    } else {
      const comment = await this.commentRepository.findOne({ where: { id: dto.target_id } });
      if (comment?.moderation_status !== 'rejected') {
        await this.commentRepository.update(dto.target_id, {
          moderation_status: 'review',
          moderation_reason: reason,
          moderation_reviewed_at: null,
        });
      }
    }

    return { message: 'Đã gửi báo cáo để admin xem xét' };
  }

  async listQueue() {
    const [posts, comments] = await Promise.all([
      this.postRepository
        .createQueryBuilder('post')
        .leftJoinAndSelect('post.account', 'account')
        .leftJoinAndSelect('account.customer', 'customer')
        .where('post.moderation_status = :review', { review: 'review' })
        .orderBy('post.created_at', 'DESC')
        .take(100)
        .getMany(),
      this.commentRepository
        .createQueryBuilder('comment')
        .leftJoinAndSelect('comment.account', 'account')
        .leftJoinAndSelect('comment.post', 'post')
        .where('comment.type = :type', { type: CommentType.COMMENT })
        .andWhere('comment.moderation_status = :review', { review: 'review' })
        .orderBy('comment.created_at', 'DESC')
        .take(100)
        .getMany(),
    ]);

    const postReports = await this.getOpenReports(ReportTargetType.POST, posts.map((post) => post.id));
    const commentReports = await this.getOpenReports(ReportTargetType.COMMENT, comments.map((comment) => comment.id));
    return {
      posts: posts.map((post) => ({ post, reports: postReports.get(post.id) || [] })),
      comments: comments.map((comment) => ({ comment, reports: commentReports.get(comment.id) || [] })),
      total: posts.length + comments.length,
    };
  }

  async listCommentsForPost(postId: string) {
    const post = await this.postRepository.findOne({ where: { id: postId } });
    if (!post) throw new NotFoundException('Không tìm thấy bài viết');

    const comments = await this.commentRepository.find({
      where: { post_id: postId, type: CommentType.COMMENT },
      relations: { account: true },
      order: { created_at: 'DESC' },
      take: 100,
    });
    const reports = await this.getOpenReports(
      ReportTargetType.COMMENT,
      comments.map((comment) => comment.id),
    );
    return comments.map((comment) => ({
      ...comment,
      reports: reports.get(comment.id) || [],
    }));
  }

  async getPostEvidence(postId: string) {
    const post = await this.postRepository.findOne({ where: { id: postId } });
    if (!post) throw new NotFoundException('Không tìm thấy bài viết');

    const [commentCounts, postReportCounts, commentReportCounts, postReports] = await Promise.all([
      this.commentRepository
        .createQueryBuilder('comment')
        .select('COUNT(*)', 'total')
        .addSelect("COUNT(*) FILTER (WHERE comment.moderation_status = 'review')", 'needsReview')
        .addSelect("COUNT(*) FILTER (WHERE comment.moderation_status = 'rejected')", 'hidden')
        .where('comment.post_id = :postId', { postId })
        .andWhere('comment.type = :type', { type: CommentType.COMMENT })
        .getRawOne(),
      this.reportRepository
        .createQueryBuilder('report')
        .select('report.status', 'status')
        .addSelect('COUNT(*)', 'count')
        .where('report.target_type = :targetType', { targetType: ReportTargetType.POST })
        .andWhere('report.target_id = :postId', { postId })
        .groupBy('report.status')
        .getRawMany(),
      this.reportRepository
        .createQueryBuilder('report')
        .innerJoin(Comment, 'comment', 'comment.id = report.target_id')
        .select('report.reason', 'reason')
        .addSelect('report.status', 'status')
        .addSelect('COUNT(*)', 'count')
        .where('report.target_type = :targetType', { targetType: ReportTargetType.COMMENT })
        .andWhere('comment.post_id = :postId', { postId })
        .andWhere('comment.type = :commentType', { commentType: CommentType.COMMENT })
        .groupBy('report.reason')
        .addGroupBy('report.status')
        .getRawMany(),
      this.reportRepository.find({
        where: { target_type: ReportTargetType.POST, target_id: postId },
        relations: { reporter: true },
        order: { created_at: 'DESC' },
        take: 100,
      }),
    ]);

    const postReportCountsByStatus = Object.fromEntries(
      postReportCounts.map((row: { status: ReportStatus; count: string }) => [
        row.status,
        Number(row.count),
      ]),
    );
    const commentReportBreakdown = commentReportCounts.map(
      (row: { reason: string; status: ReportStatus; count: string }) => ({
        reason: row.reason,
        status: row.status,
        count: Number(row.count),
      }),
    );

    return {
      comments: {
        total: Number(commentCounts?.total || 0),
        needsReview: Number(commentCounts?.needsReview || 0),
        hidden: Number(commentCounts?.hidden || 0),
      },
      postReports: {
        open: postReportCountsByStatus[ReportStatus.OPEN] || 0,
        resolved: postReportCountsByStatus[ReportStatus.RESOLVED] || 0,
        items: postReports,
      },
      commentReports: {
        open: commentReportBreakdown
          .filter((report) => report.status === ReportStatus.OPEN)
          .reduce((sum, report) => sum + report.count, 0),
        resolved: commentReportBreakdown
          .filter((report) => report.status === ReportStatus.RESOLVED)
          .reduce((sum, report) => sum + report.count, 0),
        breakdown: commentReportBreakdown,
      },
    };
  }

  async reviewContent(
    targetType: ReportTargetType,
    targetId: string,
    dto: ReviewContentDto,
  ) {
    if (targetType === ReportTargetType.POST) {
      const post = await this.postRepository.findOne({ where: { id: targetId } });
      if (!post) throw new NotFoundException('Không tìm thấy bài viết');
      await this.postRepository.update(targetId, {
        moderation_status: dto.decision,
        moderation_reason: dto.reason?.trim() || (dto.decision === 'rejected' ? post.moderation_reason : null),
        moderation_reviewed_at: new Date(),
      });
      await this.eventEmitter.emitAsync('post.moderation.updated', targetId);
    } else {
      const comment = await this.commentRepository.findOne({
        where: { id: targetId, type: CommentType.COMMENT },
      });
      if (!comment) throw new NotFoundException('Không tìm thấy bình luận');

      const wasRejected = comment.moderation_status === 'rejected';
      const willBeRejected = dto.decision === 'rejected';
      await this.commentRepository.update(targetId, {
        moderation_status: dto.decision,
        moderation_reason: dto.reason?.trim() || (dto.decision === 'rejected' ? comment.moderation_reason : null),
        moderation_reviewed_at: new Date(),
      });

      if (!wasRejected && willBeRejected) {
        await this.postRepository.decrement({ id: comment.post_id }, 'comments_count', 1);
        await this.eventEmitter.emitAsync('comment.deleted', { id: comment.id, postId: comment.post_id });
      } else if (wasRejected && !willBeRejected) {
        await this.postRepository.increment({ id: comment.post_id }, 'comments_count', 1);
        const restoredComment = await this.commentRepository.findOne({
          where: { id: targetId },
          relations: { account: true },
        });
        if (restoredComment) await this.eventEmitter.emitAsync('comment.created', restoredComment);
      }
    }

    await this.reportRepository.update(
      {
        target_type: targetType,
        target_id: targetId,
        status: ReportStatus.OPEN,
      },
      {
        status: ReportStatus.RESOLVED,
        decision: dto.decision,
      },
    );

    return {
      message: dto.decision === 'approved'
        ? 'Đã xác định nội dung không vi phạm; nội dung vẫn hiển thị'
        : 'Đã xác nhận vi phạm; nội dung đã được ẩn',
    };
  }

  private async getOpenReports(targetType: ReportTargetType, ids: string[]) {
    if (ids.length === 0) return new Map<string, ContentReport[]>();
    const reports = await this.reportRepository.find({
      where: {
        target_type: targetType,
        target_id: In(ids),
        status: ReportStatus.OPEN,
      },
      relations: { reporter: true },
      order: { created_at: 'DESC' },
    });

    const grouped = new Map<string, ContentReport[]>();
    for (const report of reports) {
      const targetReports = grouped.get(report.target_id) || [];
      targetReports.push(report);
      grouped.set(report.target_id, targetReports);
    }
    return grouped;
  }

}
