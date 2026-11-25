module.exports = {
  apps: [
    {
      name: 'photobooth-api',
      cwd: '/var/www/photobooth-backend/current',
      script: 'dist/main.js',
      // Bắt buộc chạy 1 process vì captureSequences, sharedLocks và RoomFrameSelectionStore đang giữ state trong RAM.
      exec_mode: 'fork',
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: '1500M',
      node_args: '--max-old-space-size=1536',
      env: {
        NODE_ENV: 'production',
      },
    },
  ],
};

