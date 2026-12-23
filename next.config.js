/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  images: {
    domains: ['images.squarespace-cdn.com'],
    // Cover images for Library resources uploaded from the staff room or the
    // content API live in Vercel Blob, and /pay renders them with next/image.
    remotePatterns: [
      { protocol: 'https', hostname: '**.public.blob.vercel-storage.com' },
    ],
  },
  experimental: {
    // Paid PDFs live outside /public; make sure Vercel traces them into the
    // download route's serverless bundle.
    outputFileTracingIncludes: {
      '/api/download': ['./private/downloads/**/*'],
    },
  },
}

module.exports = nextConfig