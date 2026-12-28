import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  output: 'standalone',
  images: {
    unoptimized: true,
  },
  serverExternalPackages: ['mongoose'],
  allowedDevOrigins: [
    'ais-dev-kjyvmhbkkcoloznesf2s3c-16409648347.asia-northeast1.run.app',
    'ais-pre-kjyvmhbkkcoloznesf2s3c-16409648347.asia-northeast1.run.app',
    'ais-dev-zjgexkitcg6762s2ax3wmy-522440617345.asia-northeast1.run.app',
    'ais-pre-zjgexkitcg6762s2ax3wmy-522440617345.asia-northeast1.run.app',
    'ais-dev-dqjxz6hvqoc56ngj6sfhbc-958174414915.asia-east1.run.app',
    'ais-pre-dqjxz6hvqoc56ngj6sfhbc-958174414915.asia-east1.run.app',
    'ais-dev-zirs52vgzxbuq3yyckfbqz-906588323194.asia-northeast1.run.app',
    'ais-pre-zirs52vgzxbuq3yyckfbqz-906588323194.asia-northeast1.run.app',
  ],
  async headers() {
    return [
      {
        source: '/sw.js',
        headers: [
          {
            key: 'Cache-Control',
            value: 'no-store, no-cache, must-revalidate, max-age=0',
          },
        ],
      },
    ];
  },
};

export default nextConfig;
