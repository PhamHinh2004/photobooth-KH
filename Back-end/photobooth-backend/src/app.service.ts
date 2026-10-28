import { Inject, Injectable, Optional } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { Redis } from 'ioredis';

export interface HealthCheckResult {
  status: 'ok' | 'degraded' | 'error';
  timestamp: string;
  uptime: {
    seconds: number;
    formatted: string;
  };
  environment: string;
  database: {
    status: 'connected' | 'disconnected' | 'error';
    responseTimeMs?: number;
    error?: string;
  };
  redis: {
    status: 'connected' | 'disconnected' | 'disabled' | 'error';
    responseTimeMs?: number;
    error?: string;
  };
  memory: {
    rss: string;
    heapTotal: string;
    heapUsed: string;
  };
}

@Injectable()
export class AppService {
  constructor(
    @Optional() private readonly dataSource?: DataSource,
    @Optional() @Inject('REDIS') private readonly redisClient?: Redis,
  ) {}

  private formatUptime(seconds: number): string {
    const days = Math.floor(seconds / (3600 * 24));
    const hours = Math.floor((seconds % (3600 * 24)) / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = Math.floor(seconds % 60);
    return `${days}d ${hours}h ${minutes}m ${secs}s`;
  }

  private formatMemory(bytes: number): string {
    return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
  }

  async getHealth(): Promise<HealthCheckResult> {
    const mem = process.memoryUsage();
    const uptimeSec = process.uptime();

    // Check Database (PostgreSQL)
    let dbStatus: 'connected' | 'disconnected' | 'error' = 'disconnected';
    let dbTimeMs: number | undefined;
    let dbError: string | undefined;

    if (this.dataSource && this.dataSource.isInitialized) {
      const dbStart = Date.now();
      try {
        await this.dataSource.query('SELECT 1');
        dbStatus = 'connected';
        dbTimeMs = Date.now() - dbStart;
      } catch (err: any) {
        dbStatus = 'error';
        dbError = err?.message || 'Database query failed';
      }
    }

    // Check Redis (nếu có cấu hình)
    let redisStatus: 'connected' | 'disconnected' | 'disabled' | 'error' = 'disabled';
    let redisTimeMs: number | undefined;
    let redisError: string | undefined;

    if (this.redisClient) {
      const redisStart = Date.now();
      try {
        const pingRes = await this.redisClient.ping();
        if (pingRes === 'PONG') {
          redisStatus = 'connected';
          redisTimeMs = Date.now() - redisStart;
        } else {
          redisStatus = 'disconnected';
        }
      } catch (err: any) {
        redisStatus = 'error';
        redisError = err?.message || 'Redis ping failed';
      }
    }

    // Determine overall status
    let overallStatus: 'ok' | 'degraded' | 'error' = 'ok';
    if (dbStatus === 'error' || dbStatus === 'disconnected') {
      overallStatus = 'error';
    } else if (redisStatus === 'error' || redisStatus === 'disconnected') {
      overallStatus = 'degraded';
    }

    return {
      status: overallStatus,
      timestamp: new Date().toISOString(),
      uptime: {
        seconds: Math.floor(uptimeSec),
        formatted: this.formatUptime(uptimeSec),
      },
      environment: process.env.NODE_ENV || 'development',
      database: {
        status: dbStatus,
        responseTimeMs: dbTimeMs,
        ...(dbError ? { error: dbError } : {}),
      },
      redis: {
        status: redisStatus,
        responseTimeMs: redisTimeMs,
        ...(redisError ? { error: redisError } : {}),
      },
      memory: {
        rss: this.formatMemory(mem.rss),
        heapTotal: this.formatMemory(mem.heapTotal),
        heapUsed: this.formatMemory(mem.heapUsed),
      },
    };
  }
}

