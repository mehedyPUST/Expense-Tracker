import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  images: {
    unoptimized: true,
  },
  serverExternalPackages: ['mongoose'],
  allowedDevOrigins: [
    'ais-dev-dqjxz6hvqoc56ngj6sfhbc-958174414915.asia-east1.run.app',
    'ais-pre-dqjxz6hvqoc56ngj6sfhbc-958174414915.asia-east1.run.app',
  ],
};

export default nextConfig;
