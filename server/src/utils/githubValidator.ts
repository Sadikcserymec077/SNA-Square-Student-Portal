import { AppError } from "./errors";

const GITHUB_PR_PATH_REGEX =
  /^\/([A-Za-z0-9](?:[A-Za-z0-9-]{0,38}))\/([A-Za-z0-9._-]+)\/pull\/([1-9][0-9]*)\/?$/;

export function validateGithubPrUrl(
  rawUrl: string,
  requiredGithubOrg?: string | null
): string {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new AppError(
      400,
      "Please enter a valid GitHub Pull Request URL (e.g. https://github.com/org/repo/pull/1).",
      "INVALID_GITHUB_PR_URL"
    );
  }

  const host = parsed.hostname.toLowerCase();
  if (
    parsed.protocol !== "https:" ||
    (host !== "github.com" && host !== "www.github.com") ||
    parsed.port !== "" ||
    parsed.username !== "" ||
    parsed.password !== "" ||
    parsed.search !== "" ||
    parsed.hash !== ""
  ) {
    throw new AppError(
      400,
      "Please enter a direct GitHub Pull Request URL without query parameters (https://github.com/owner/repo/pull/123).",
      "INVALID_GITHUB_PR_URL"
    );
  }

  const match = parsed.pathname.match(GITHUB_PR_PATH_REGEX);
  if (!match) {
    throw new AppError(
      400,
      "Please submit a GitHub Pull Request URL ending in /pull/<number>.",
      "INVALID_GITHUB_PR_URL"
    );
  }

  const [, owner, repo, prNumber] = match;
  if (repo === "." || repo === ".." || repo.includes("..")) {
    throw new AppError(
      400,
      "Invalid GitHub repository name in Pull Request URL.",
      "INVALID_GITHUB_PR_URL"
    );
  }

  if (
    requiredGithubOrg &&
    owner.toLowerCase() !== requiredGithubOrg.trim().toLowerCase()
  ) {
    throw new AppError(
      400,
      "Please submit a Pull Request from the assigned GitHub organization.",
      "INVALID_GITHUB_ORG"
    );
  }

  return `https://github.com/${owner}/${repo}/pull/${prNumber}`;
}
