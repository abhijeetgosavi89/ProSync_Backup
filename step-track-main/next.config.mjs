/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: false,

  // Do not advertise the framework/version. The 2026 cryptojacking worm that
  // compromised this app scanned for `X-Powered-By: Next.js` to pick targets.
  poweredByHeader: false,

  // ================================
  // Performance Optimizations
  // ================================

  // Enable SWC compiler for faster builds
  // swcMinify: true, // Deprecated in Next.js 15+

  // Optimize images
  images: {
    formats: ['image/avif', 'image/webp'],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048],
    imageSizes: [16, 32, 48, 64, 96, 128, 256],
  },

  // Enable experimental features for faster compilation
  experimental: {
    // Optimize imports for faster cold start
    optimizePackageImports: [
      '@heroui/react',
      'lucide-react',
      'react-icons',
      'chart.js',
      'moment',
      'handsontable',
    ],
  },

  // Compiler options
  compiler: {
    // Remove console.log in production
    removeConsole: process.env.NODE_ENV === 'production' ? {
      exclude: ['error', 'warn'],
    } : false,
  },

  // Webpack optimizations
  webpack: (config, { dev, isServer }) => {
    // Optimize bundle in production
    if (!dev && !isServer) {
      config.optimization = {
        ...config.optimization,
        splitChunks: {
          chunks: 'all',
          minSize: 20000,
          maxSize: 244000,
          cacheGroups: {
            commons: {
              name: 'commons',
              chunks: 'initial',
              minChunks: 2,
            },
            vendor: {
              test: /[\\/]node_modules[\\/]/,
              name: 'vendors',
              chunks: 'all',
            },
          },
        },
      };
    }

    // Ignore known library warnings
    config.ignoreWarnings = [
      { module: /node_modules\/react-day-picker/ },
      { module: /node_modules\/encoding/ },
    ];

    return config;
  },

  // Output standalone for better Docker/PM2 deployment
  // output: 'standalone',

  // Enable response caching
  headers: async () => [
    {
      source: '/(.*)',
      headers: [
        {
          key: 'X-DNS-Prefetch-Control',
          value: 'on',
        },
      ],
    },
  ],

  // Reverse Proxy to Backend to solve Mixed Content (HTTPS Frontend -> HTTP Backend)
  // Using afterFiles ensures Next.js API routes are checked first
  async rewrites() {
    return {
      // afterFiles: rewrites are checked after pages/public files and API routes
      afterFiles: [
        {
          source: '/api/:path*',
          destination: 'http://127.0.0.1:8080/:path*', // Proxy to Backend (HTTP for local dev)
        },
      ],
    };
  },
};

export default nextConfig;
