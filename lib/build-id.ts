/** The id of the build that is currently deployed. Changes on every deploy. */
export function buildId(): string {
  const raw =
    process.env.VERCEL_GIT_COMMIT_SHA ||
    process.env.NEXT_PUBLIC_BUILD_ID ||
    process.env.HADDIR_BUILD_ID ||
    "dev";
  return raw.slice(0, 12);
}
