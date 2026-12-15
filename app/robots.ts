import { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://fest.wafycic.com';

  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/gallery', '/student-login', '/login', '/privacy'],
        disallow: [
          '/admin',
          '/admin/',
          '/college',
          '/college/',
          '/convenor',
          '/convenor/',
          '/stage-controller',
          '/stage-controller/',
          '/result-entry',
          '/result-entry/',
          '/student',
          '/student/',
          '/supervisor',
          '/supervisor/',
          '/preview',
          '/preview/',
          '/api/',
        ],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
