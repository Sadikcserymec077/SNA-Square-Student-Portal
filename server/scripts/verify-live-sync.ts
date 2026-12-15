import { createApp } from "../src/app";
import { prisma } from "../src/config/prisma";
import { ACCESS_COOKIE_NAME } from "../src/utils/cookies";
import { signAccessToken } from "../src/utils/crypto";

async function main() {
  const app = createApp();
  const server = app.listen(0);
  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("Failed to bind ephemeral port");
  }

  const base = `http://127.0.0.1:${address.port}/api`;

  try {
    const unauth = await fetch(`${base}/sync/pulse`);
    console.log("unauth /api/sync/pulse:", unauth.status);
    if (unauth.status !== 401) {
      throw new Error(`Expected 401, got ${unauth.status}`);
    }

    for (const email of [
      "admin@snasquare.local",
      "mentor@snasquare.local",
      "student@snasquare.local",
    ]) {
      const user = await prisma.user.findUniqueOrThrow({ where: { email } });
      const token = signAccessToken({
        sub: user.id,
        role: user.role,
      });
      const res = await fetch(`${base}/sync/pulse`, {
        headers: { Cookie: `${ACCESS_COOKIE_NAME}=${token}` },
      });
      const body = await res.json();
      console.log(
        email,
        "status:",
        res.status,
        "revision:",
        body.revision,
        "domains:",
        Object.keys(body.domains ?? {}).length,
        "highlight:",
        body.liveClassHighlight?.title ?? null
      );
      if (res.status !== 200 || !body.revision) {
        throw new Error(`Sync failed for ${email}: ${JSON.stringify(body)}`);
      }
    }

    console.log("Live Sync verification PASSED");
  } finally {
    server.closeAllConnections();
    server.close();
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
