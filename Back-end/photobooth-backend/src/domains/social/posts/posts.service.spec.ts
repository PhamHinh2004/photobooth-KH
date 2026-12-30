import { NotFoundException } from '@nestjs/common';
import type { EventEmitter2 } from '@nestjs/event-emitter';
import { DataSource, Repository } from 'typeorm';
import { Comment } from '../comments/entities/comment.entity';
import { ContentReport, ReportTargetType } from '../moderation/entities/content-report.entity';
import { SessionResult } from '../../photobooth/session-results/entities/session-result.entity';
import { PostLike } from './entities/post-like.entity';
import { PostRepost } from './entities/post-repost.entity';
import { Post } from './entities/post.entity';
import { SavedCollection } from './entities/saved-collection.entity';
import { SavedPost } from './entities/saved-post.entity';

jest.mock('@nestjs/event-emitter', () => ({
  EventEmitter2: class EventEmitter2 {},
  OnEvent: () => () => undefined,
}));

import { PostsService } from './posts.service';

describe('PostsService deletion cleanup', () => {
  const createService = (
    postRepository: Record<string, any>,
    dataSource: Record<string, any>,
    eventEmitter: Record<string, any> = { emit: jest.fn() },
  ) =>
    new PostsService(
      postRepository as unknown as Repository<Post>,
      {} as unknown as Repository<PostLike>,
      {} as unknown as Repository<PostRepost>,
      {} as unknown as Repository<SavedPost>,
      {} as unknown as Repository<SavedCollection>,
      {} as unknown as Repository<SessionResult>,
      eventEmitter as unknown as EventEmitter2,
      dataSource as unknown as DataSource,
    );

  it('deletes comments and dependent records before removing the post in removeForAdmin', async () => {
    const post = {
      id: 'post-1',
      account_id: 'acc-1',
      rating: null,
      session: null,
    };
    const callOrder: string[] = [];
    const manager = {
      find: jest.fn().mockImplementation(async (entity: unknown) => {
        if (entity === Comment) return [{ id: 'comment-1' }, { id: 'comment-2' }];
        return [];
      }),
      delete: jest.fn().mockImplementation(async (entity: unknown, criteria: unknown) => {
        if (entity === Comment) callOrder.push('delete:Comment');
        if (entity === PostLike) callOrder.push('delete:PostLike');
        if (entity === PostRepost) callOrder.push('delete:PostRepost');
        if (entity === SavedPost) callOrder.push('delete:SavedPost');
        if (entity === ContentReport) {
          const targetType = (criteria as { target_type?: ReportTargetType }).target_type;
          callOrder.push(`delete:ContentReport:${targetType}`);
        }
        return { affected: 1 };
      }),
      remove: jest.fn().mockImplementation(async () => {
        callOrder.push('remove:Post');
        return post;
      }),
    };
    const dataSource = {
      transaction: jest.fn().mockImplementation(async (cb: (m: typeof manager) => Promise<void>) => cb(manager)),
      query: jest.fn().mockResolvedValue([[], 0]),
    };
    const postRepository = {
      findOne: jest.fn().mockResolvedValue(post),
    };
    const eventEmitter = { emit: jest.fn() };

    const service = createService(postRepository, dataSource, eventEmitter);
    await service.removeForAdmin(post.id);

    expect(manager.delete).toHaveBeenCalledWith(Comment, { post_id: 'post-1' });
    expect(manager.delete).toHaveBeenCalledWith(PostLike, { post_id: 'post-1' });
    expect(manager.delete).toHaveBeenCalledWith(PostRepost, { post_id: 'post-1' });
    expect(manager.delete).toHaveBeenCalledWith(SavedPost, { post_id: 'post-1' });
    expect(callOrder.indexOf('delete:Comment')).toBeLessThan(callOrder.indexOf('remove:Post'));
    expect(callOrder).toContain(`delete:ContentReport:${ReportTargetType.POST}`);
    expect(callOrder).toContain(`delete:ContentReport:${ReportTargetType.COMMENT}`);
    expect(dataSource.query).toHaveBeenCalledTimes(2);
    expect(eventEmitter.emit).toHaveBeenCalledWith('post.deleted', 'post-1');
  });

  it('throws NotFoundException when admin deletes a non-existent post', async () => {
    const service = createService(
      { findOne: jest.fn().mockResolvedValue(null) },
      { transaction: jest.fn(), query: jest.fn() },
    );

    await expect(service.removeForAdmin('missing-id')).rejects.toThrow(NotFoundException);
  });
});
