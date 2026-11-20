import * as fs from 'node:fs';
import * as http from 'node:http';
import * as path from 'node:path';
import { auth } from '@googleapis/drive';

function loadEnvFile(envPath: string): Record<string, string> {
  if (!fs.existsSync(envPath)) return {};
  const result: Record<string, string> = {};
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex === -1) continue;
    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    result[key] = value;
  }
  return result;
}

const env = {
  ...loadEnvFile(path.resolve(__dirname, '../.env')),
  ...process.env,
};

const clientId = env.GOOGLE_DRIVE_CLIENT_ID || env.GOOGLE_CLIENT_ID;
const clientSecret = env.GOOGLE_DRIVE_CLIENT_SECRET || env.GOOGLE_CLIENT_SECRET;
const redirectUri =
  env.GOOGLE_DRIVE_REDIRECT_URI ||
  env.GOOGLE_REDIRECT_URI ||
  'http://localhost:3456/oauth2callback';

if (!clientId || !clientSecret) {
  console.error(
    '❌ Thiếu GOOGLE_CLIENT_ID hoặc GOOGLE_CLIENT_SECRET trong Back-end/photobooth-backend/.env',
  );
  process.exit(1);
}

const parsedRedirect = new URL(redirectUri);
const callbackPort = Number(parsedRedirect.port || 80);
const callbackPath = parsedRedirect.pathname || '/oauth2callback';

const oauth2Client = new auth.OAuth2(clientId, clientSecret, redirectUri);

const authUrl = oauth2Client.generateAuthUrl({
  access_type: 'offline',
  prompt: 'consent',
  scope: ['https://www.googleapis.com/auth/drive.file'],
});

const server = http.createServer(async (req, res) => {
  try {
    if (!req.url) return;
    const reqUrl = new URL(req.url, `${parsedRedirect.protocol}//${parsedRedirect.host}`);
    if (reqUrl.pathname !== callbackPath) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }

    const error = reqUrl.searchParams.get('error');
    if (error) {
      res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(`<h3>Google trả về lỗi: ${error}</h3><p>Hãy kiểm tra lại Test users / Audience hoặc Scope.</p>`);
      console.error(`\n❌ Google OAuth trả về lỗi: ${error}`);
      server.close();
      process.exit(1);
    }

    const code = reqUrl.searchParams.get('code');
    if (!code) {
      res.writeHead(400);
      res.end('Missing authorization code');
      return;
    }

    const { tokens } = await oauth2Client.getToken(code);

    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    if (!tokens.refresh_token) {
      res.end(
        '<h3>Đã nhận code nhưng không có refresh_token!</h3><p>Hãy vào myaccount.google.com/permissions, gỡ quyền của app này rồi chạy lại script.</p>',
      );
      console.error(
        '\n⚠️ Không nhận được refresh_token (do tài khoản đã cấp quyền trước đó mà chưa thu hồi). Hãy gỡ quyền app trong https://myaccount.google.com/permissions rồi chạy lại.',
      );
      server.close();
      process.exit(1);
    }

    res.end(
      '<h2>✅ Lấy Google Drive Refresh Token thành công!</h2><p>Bạn có thể đóng tab này và quay lại cửa sổ Terminal để copy token vào .env / Render.</p>',
    );

    console.log('\n✅ Lấy refresh_token thành công! Dán 2 dòng sau vào .env và Render:\n');
    console.log(`GOOGLE_REFRESH_TOKEN=${tokens.refresh_token}`);
    console.log(`GOOGLE_REDIRECT_URI=${redirectUri}\n`);

    server.close();
    process.exit(0);
  } catch (err) {
    console.error('❌ Lỗi khi đổi code lấy token:', err);
    res.writeHead(500);
    res.end('Internal error');
    server.close();
    process.exit(1);
  }
});

server.on('error', (err: NodeJS.ErrnoException) => {
  if (err.code === 'EADDRINUSE') {
    console.error(
      `\n❌ Cổng ${callbackPort} đang bận (có thể backend NestJS đang chạy).\n` +
        `👉 Hãy thêm URI http://localhost:3456/oauth2callback vào Google Cloud Console -> Clients và đổi GOOGLE_REDIRECT_URI thành http://localhost:3456/oauth2callback.\n`,
    );
  } else {
    console.error('❌ Lỗi server callback:', err);
  }
  process.exit(1);
});

server.listen(callbackPort, () => {
  console.log('\n👉 Bước 1: Đảm bảo Redirect URI này đã được thêm vào Client trên Google Cloud Console:');
  console.log(`   ${redirectUri}`);
  console.log('\n👉 Bước 2: Mở URL dưới đây bằng trình duyệt và đăng nhập tài khoản Gmail của STUDIO:\n');
  console.log(authUrl);
  console.log('\n⏳ Đang chờ Google chuyển hướng về callback...\n');
});
