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

    const tokens = new Map<string, string>();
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
      tokens.set(email, token);

      const res = await fetch(`${base}/sync/pulse`, {
        headers: { Cookie: `${ACCESS_COOKIE_NAME}=${token}` },
      });
      const body = await res.json();
      console.log(
        email,
        "sync/pulse status:",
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

    // Verify staff/overview for Admin, Mentor, and 403 for Student
    for (const [email, expectedStatus] of [
      ["admin@snasquare.local", 200],
      ["mentor@snasquare.local", 200],
      ["student@snasquare.local", 403],
    ] as const) {
      const res = await fetch(`${base}/staff/overview`, {
        headers: { Cookie: `${ACCESS_COOKIE_NAME}=${tokens.get(email)}` },
      });
      console.log(email, "staff/overview status:", res.status);
      if (res.status !== expectedStatus) {
        throw new Error(
          `Expected ${expectedStatus} for ${email}, got ${res.status}`
        );
      }
      if (res.status === 200) {
        const overview = await res.json();
        console.log("overview:", {
          batchCount: overview.batchCount,
          activeStudentsCount: overview.activeStudentsCount,
          pendingGradingCount: overview.pendingGradingCount,
          openDoubtsCount: overview.openDoubtsCount,
          pendingLeavesCount: overview.pendingLeavesCount,
          needHelpCount: overview.needHelpCount,
        });
      }
    }

    // Verify student/live-sessions does NOT mark COMPLETED sessions as todaySession
    const studentLiveRes = await fetch(`${base}/student/live-sessions`, {
      headers: {
        Cookie: `${ACCESS_COOKIE_NAME}=${tokens.get("student@snasquare.local")}`,
      },
    });
    const studentLive = await studentLiveRes.json();
    console.log("student/live-sessions:", {
      status: studentLiveRes.status,
      todaySession: studentLive.todaySession?.title ?? null,
      nextUpcomingSession: studentLive.nextUpcomingSession?.title ?? null,
      recentCompletedSession: studentLive.recentCompletedSession
        ? {
            title: studentLive.recentCompletedSession.title,
            status: studentLive.recentCompletedSession.status,
            recordingUrl: studentLive.recentCompletedSession.recordingUrl,
          }
        : null,
    });
    if (
      studentLiveRes.status !== 200 ||
      studentLive.todaySession?.status === "COMPLETED"
    ) {
      throw new Error("Completed session leaked into todaySession");
    }

    console.log("All workflow & live sync checks PASSED");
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
