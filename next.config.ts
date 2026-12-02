import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    useCache: true,  // enables "use cache" + cacheTag/cacheLife
    serverActions: { bodySizeLimit: "11mb" },  // artwork uploads go through server actions (images may be 10 MB)
  },
};

export default nextConfig;
