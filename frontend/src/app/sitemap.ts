import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: "https://irctc-cancellation.vercel.app/", changeFrequency: "monthly", priority: 1 }];
}
