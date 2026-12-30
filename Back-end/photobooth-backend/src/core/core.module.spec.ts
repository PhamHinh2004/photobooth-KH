import {
  Body,
  Controller,
  ExecutionContext,
  Get,
  Injectable,
  Logger,
  Post,
  UnauthorizedException,
  INestApplication,
} from '@nestjs/common';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule, PassportStrategy } from '@nestjs/passport';
import { Test } from '@nestjs/testing';
import { Exclude } from 'class-transformer';
import { IsInt, IsString } from 'class-validator';
import { ExtractJwt, Strategy } from 'passport-jwt';
import request from 'supertest';
import { CoreModule } from './core.module';
import { CurrentUser } from './decorators/current-user.decorator';
import { Public } from './decorators/public.decorator';
import { Roles } from './decorators/roles.decorator';
import { Role } from './enums/role.enum';
import { AllExceptionsFilter } from './filters/all-exceptions.filter';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { RolesGuard } from './guards/roles.guard';
import { Reflector } from '@nestjs/core';

const TEST_JWT_SECRET = 'core-lifecycle-test-secret';

interface JwtPayload {
  sub: string;
  role: Role;
}

interface AuthUser {
  id: string;
  role: Role;
}

class CreateSampleDto {
  @IsString()
  name!: string;

  @IsInt()
  count!: number;
}

class SampleResponseEntity {
  id: string;

  @Exclude()
  secret: string;

  constructor(partial: Partial<SampleResponseEntity>) {
    this.id = partial.id ?? '';
    this.secret = partial.secret ?? '';
  }
}

@Injectable()
class TestJwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor() {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: TEST_JWT_SECRET,
    });
  }

  validate(payload: JwtPayload): AuthUser {
    if (!payload?.sub) {
      throw new UnauthorizedException();
    }
    return { id: payload.sub, role: payload.role };
  }
}

@Controller('lifecycle-test')
class LifecycleTestController {
  @Public()
  @Get('public')
  getPublic() {
    return new SampleResponseEntity({
      id: 'pub-1',
      secret: 'must-be-excluded',
    });
  }

  @Get('private')
  getPrivate(@CurrentUser() user: AuthUser) {
    return { id: user.id, role: user.role };
  }

  @Roles(Role.ADMIN)
  @Get('admin')
  getAdmin(@CurrentUser() user: AuthUser) {
    return { adminId: user.id };
  }

  @Public()
  @Post('validate')
  validateBody(@Body() dto: CreateSampleDto) {
    return {
      name: dto.name,
      count: dto.count,
      countType: typeof dto.count,
    };
  }

  @Public()
  @Get('boom')
  throwUnhandled(): never {
    throw new Error('Sensitive database details');
  }
}

describe('CoreModule NestJS request lifecycle', () => {
  let app: INestApplication;
  let httpServer: Parameters<typeof request>[0];
  let jwtService: JwtService;
  let logSpy: jest.SpyInstance;
  let errorSpy: jest.SpyInstance;

  beforeAll(async () => {
    logSpy = jest
      .spyOn(Logger.prototype, 'log')
      .mockImplementation(() => undefined);
    errorSpy = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);

    const moduleRef = await Test.createTestingModule({
      imports: [
        CoreModule,
        PassportModule.register({ defaultStrategy: 'jwt' }),
        JwtModule.register({ secret: TEST_JWT_SECRET }),
      ],
      controllers: [LifecycleTestController],
      providers: [TestJwtStrategy],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
    httpServer = app.getHttpServer() as Parameters<typeof request>[0];
    jwtService = moduleRef.get(JwtService);
  });

  afterAll(async () => {
    await app.close();
    logSpy.mockRestore();
    errorSpy.mockRestore();
  });

  it('allows @Public() routes, strips @Exclude() fields via ClassSerializerInterceptor, and logs via LoggerMiddleware', async () => {
    logSpy.mockClear();

    const res = await request(httpServer)
      .get('/lifecycle-test/public')
      .expect(200);

    expect(res.body).toEqual({ id: 'pub-1' });
    expect(res.body).not.toHaveProperty('secret');
    expect(logSpy).toHaveBeenCalledWith(
      expect.stringContaining('GET /lifecycle-test/public 200'),
    );
  });

  it('denies non-public routes by default (401) with AllExceptionsFilter envelope', async () => {
    const res = await request(httpServer)
      .get('/lifecycle-test/private')
      .expect(401);

    expect(res.body).toMatchObject({
      success: false,
      statusCode: 401,
      path: '/lifecycle-test/private',
    });
  });

  it('enforces JwtAuthGuard then RolesGuard for CUSTOMER vs ADMIN tokens', async () => {
    const customerToken = jwtService.sign({
      sub: 'user-1',
      role: Role.CUSTOMER,
    });
    const adminToken = jwtService.sign({
      sub: 'admin-1',
      role: Role.ADMIN,
    });

    await request(httpServer)
      .get('/lifecycle-test/private')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200)
      .expect({ id: 'user-1', role: Role.CUSTOMER });

    const forbidden = await request(httpServer)
      .get('/lifecycle-test/admin')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(403);
    expect(forbidden.body).toMatchObject({
      success: false,
      statusCode: 403,
      path: '/lifecycle-test/admin',
    });

    await request(httpServer)
      .get('/lifecycle-test/admin')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200)
      .expect({ adminId: 'admin-1' });
  });

  it('validates DTOs strictly via global ValidationPipe (forbidNonWhitelisted + implicit conversion)', async () => {
    const rejected = await request(httpServer)
      .post('/lifecycle-test/validate')
      .send({ name: 'Booth', count: '3', extraField: 'nope' })
      .expect(400);

    expect(rejected.body).toMatchObject({
      success: false,
      statusCode: 400,
      path: '/lifecycle-test/validate',
    });

    const ok = await request(httpServer)
      .post('/lifecycle-test/validate')
      .send({ name: 'Booth', count: '3' })
      .expect(201);

    expect(ok.body).toEqual({
      name: 'Booth',
      count: 3,
      countType: 'number',
    });
  });

  it('masks unexpected errors as 500 via AllExceptionsFilter', async () => {
    const res = await request(httpServer)
      .get('/lifecycle-test/boom')
      .expect(500);

    expect(res.body).toMatchObject({
      success: false,
      statusCode: 500,
      message: 'Lỗi hệ thống, vui lòng thử lại sau',
      path: '/lifecycle-test/boom',
    });
  });

  it('skips non-HTTP contexts in global guards and rethrows non-HTTP exceptions in AllExceptionsFilter', () => {
    const wsContext = {
      getType: () => 'ws',
    } as unknown as ExecutionContext;

    const reflector = new Reflector();
    const jwtGuard = new JwtAuthGuard(reflector);
    const rolesGuard = new RolesGuard(reflector);
    const filter = new AllExceptionsFilter();

    expect(jwtGuard.canActivate(wsContext)).toBe(true);
    expect(rolesGuard.canActivate(wsContext)).toBe(true);

    const boom = new Error('ws failure');
    expect(() => filter.catch(boom, wsContext)).toThrow(boom);
  });
});
