import type { NextConfig } from "next";

const config: NextConfig = {
  /**
   * The share card reads its fonts from the repo at run time. Without this the
   * bundler has no reason to ship them with the function, and the card would
   * render in a fallback face on the deployed host.
   */
  outputFileTracingIncludes: {
    "/events/[id]/opengraph-image": ["./assets/fonts/**"],
  },
};

export default config;
