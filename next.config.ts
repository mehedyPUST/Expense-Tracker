import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  output: 'standalone',
  images: {
    unoptimized: true,
  },
  serverExternalPackages: ['mongoose'],
  allowedDevOrigins: [
    'ais-dev-zjgexkitcg6762s2ax3wmy-522440617345.asia-northeast1.run.app',
    'ais-pre-zjgexkitcg6762s2ax3wmy-522440617345.asia-northeast1.run.app',
    'ais-dev-dqjxz6hvqoc56ngj6sfhbc-958174414915.asia-east1.run.app',
    'ais-pre-dqjxz6hvqoc56ngj6sfhbc-958174414915.asia-east1.run.app',
  ],
};

export default nextConfig;
