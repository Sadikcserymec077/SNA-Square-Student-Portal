import fs from "node:fs";
import path from "node:path";
import ExcelJS from "exceljs";

const MASTER_CATALOG = [
  {
    id: "TC-01",
    module: "Public Home & Verification",
    title: "Public home page, local hero image, and certificate lookup work",
    role: "Public",
  },
  {
    id: "TC-02",
    module: "Authentication",
    title:
      "Unauthenticated users redirect to /login and bad password shows generic error",
    role: "Public",
  },
  {
    id: "TC-03",
    module: "Admin Workspace",
    title: "Admin signs in, navigates admin workspace, and signs out",
    role: "ADMIN",
  },
  {
    id: "TC-04",
    module: "Mentor Workspace & RBAC",
    title: "Mentor signs in, views overview, and is blocked from /admin routes",
    role: "MENTOR",
  },
  {
    id: "TC-05",
    module: "Student Workspace & Guard",
    title:
      "Student signs in, role guard blocks staff routes, and OS/Laptop Specs are removed",
    role: "STUDENT",
  },
  {
    id: "TC-06",
    module: "Admin All Screens",
    title:
      "Admin opens Curriculum, Assignments, Capstone, Attendance, Doubts, and Analytics pages",
    role: "ADMIN",
  },
  {
    id: "TC-07",
    module: "Mentor All Screens",
    title:
      "Mentor opens Readiness, Curriculum, Assignments, Capstone, Attendance, Doubts, and Analytics",
    role: "MENTOR",
  },
  {
    id: "TC-08",
    module: "Student All Screens",
    title:
      "Student opens Curriculum, Assignments, Gradebook, Viva & Squad, Attendance, Doubts, Certificate, and Checklist",
    role: "STUDENT",
  },
  {
    id: "TC-09",
    module: "Password Security",
    title:
      "Change Password page renders validation rules cleanly without errors",
    role: "Authenticated",
  },
  {
    id: "TC-10",
    module: "Admin Onboarding",
    title:
      "Create batch, add single student, verify welcome email queued & temporary password copy",
    role: "ADMIN",
  },
  {
    id: "TC-11",
    module: "Admin Bulk Import",
    title:
      "Upload CSV file with valid + duplicate rows and verify created vs skipped summary",
    role: "ADMIN",
  },
  {
    id: "TC-12",
    module: "Student Onboarding & Files",
    title:
      "Complete 3-step onboarding with PDF Resume & College ID upload and reject fake PDF",
    role: "STUDENT",
  },
  {
    id: "TC-13",
    module: "Day-0 Checklist",
    title:
      "Student toggles Done / Need Help note; Mentor sees Need Help badge in Readiness",
    role: "STUDENT / MENTOR",
  },
  {
    id: "TC-14",
    module: "Curriculum & Classes",
    title:
      "Mentor publishes Week module & lessons; Student toggles completion; drafts stay hidden",
    role: "MENTOR / STUDENT",
  },
  {
    id: "TC-15",
    module: "Assignments & PRs",
    title:
      "Mentor creates assignment; Student submits valid GitHub PR URL & checks revision history",
    role: "MENTOR / STUDENT",
  },
  {
    id: "TC-16",
    module: "Rubric Grading",
    title:
      "Mentor grades submission with 4-part rubric; Student sees marks & feedback in Gradebook",
    role: "MENTOR / STUDENT",
  },
  {
    id: "TC-17",
    module: "Attendance & Doubt Desk",
    title:
      "Student applies leave & doubt with screenshot; Mentor approves leave & publishes anonymous FAQ",
    role: "STUDENT / MENTOR",
  },
  {
    id: "TC-18",
    module: "Certificates & Public Verify",
    title:
      "Admin issues eligible certificate; Student downloads PDF; Public verifies credential ID",
    role: "ADMIN / PUBLIC",
  },
];

function formatIstNow() {
  return (
    new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      dateStyle: "medium",
      timeStyle: "medium",
      hour12: true,
    }).format(new Date()) + " IST"
  );
}

function stripAnsi(str) {
  return String(str || "").replace(/\u001b\[[0-9;]*m/g, "");
}

function findCatalogEntry(testTitle, catalog) {
  const idMatch = /\b(TC-\d{2})\b/i.exec(testTitle);
  if (idMatch) {
    const byId = catalog.find(
      (c) => c.id.toUpperCase() === idMatch[1].toUpperCase()
    );
    if (byId) return byId;
  }
  const normalized = testTitle.trim().toLowerCase();
  return catalog.find((c) => c.title.trim().toLowerCase() === normalized);
}

export default class ExcelQaReporter {
  constructor(options = {}) {
    this.outputDir = path.resolve(
      process.cwd(),
      options.outputDir || "reports"
    );
    this.excelPath = path.join(this.outputDir, "SNA-Portal-QA-Report.xlsx");
    this.statePath = path.join(this.outputDir, ".qa-state.json");
    this.baseURL = "";
    this.executedCases = [];
  }

  onBegin(config) {
    this.baseURL =
      config.projects?.[0]?.use?.baseURL ||
      config.use?.baseURL ||
      "https://sna-square-student-portal.vercel.app";
    this.executedCases = [];
  }

  onTestEnd(test, result) {
    const title = test.title;
    const rawError = result.errors?.[0]?.message || result.error?.message || "";
    const status =
      result.status === "passed"
        ? "PASS"
        : result.status === "skipped"
          ? "SKIPPED"
          : "FAIL";

    this.executedCases.push({
      title,
      specFile: test.location?.file
        ? path.relative(process.cwd(), test.location.file).replace(/\\/g, "/")
        : "tests/",
      status,
      durationSec: Number((result.duration / 1000).toFixed(2)),
      executedAt: formatIstNow(),
      notes: status === "FAIL" ? stripAnsi(rawError).slice(0, 400) : "",
    });
  }

  async onEnd(result) {
    fs.mkdirSync(this.outputDir, { recursive: true });

    let prevState = { cases: {}, history: [] };
    if (fs.existsSync(this.statePath)) {
      try {
        prevState = JSON.parse(fs.readFileSync(this.statePath, "utf8"));
      } catch {
        prevState = { cases: {}, history: [] };
      }
    }

    const customCases = Array.isArray(prevState.customCases)
      ? prevState.customCases
      : [];

    for (const executed of this.executedCases) {
      const matched = findCatalogEntry(executed.title, MASTER_CATALOG);
      if (matched) {
        prevState.cases[matched.id] = {
          ...executed,
          id: matched.id,
        };
      } else {
        let custom = findCatalogEntry(executed.title, customCases);
        if (!custom) {
          const nextNum = MASTER_CATALOG.length + customCases.length + 1;
          custom = {
            id: `TC-${String(nextNum).padStart(2, "0")}`,
            module: "Custom E2E",
            title: executed.title,
            role: "Custom",
          };
          customCases.push(custom);
        }
        prevState.cases[custom.id] = {
          ...executed,
          id: custom.id,
        };
      }
    }

    const allCatalog = [...MASTER_CATALOG, ...customCases];
    const rows = allCatalog.map((item) => {
      const rec = prevState.cases[item.id];
      return {
        id: item.id,
        module: item.module,
        title: item.title,
        role: item.role,
        status: rec?.status || "REMAINING",
        durationSec: rec?.durationSec ?? "",
        executedAt: rec?.executedAt || "—",
        specFile: rec?.specFile || "Pending automation",
        notes: rec?.notes || "",
      };
    });

    const totalCount = rows.length;
    const passedCount = rows.filter((r) => r.status === "PASS").length;
    const failedCount = rows.filter((r) => r.status === "FAIL").length;
    const remainingCount = rows.filter(
      (r) => r.status === "REMAINING" || r.status === "SKIPPED"
    ).length;
    const executedCount = passedCount + failedCount;
    const passRate =
      executedCount > 0
        ? `${((passedCount / executedCount) * 100).toFixed(1)}%`
        : "0%";

    const cliCommand = `npx playwright ${process.argv.slice(2).join(" ") || "test"}`;
    const runTimestamp = formatIstNow();

    const history = Array.isArray(prevState.history) ? prevState.history : [];
    history.unshift({
      timestamp: runTimestamp,
      command: cliCommand,
      runPassed: this.executedCases.filter((c) => c.status === "PASS").length,
      runFailed: this.executedCases.filter((c) => c.status === "FAIL").length,
      overallStatus: result.status.toUpperCase(),
      specFiles: Array.from(
        new Set(this.executedCases.map((c) => c.specFile))
      ).join(", "),
    });

    const nextState = {
      cases: prevState.cases,
      customCases,
      history: history.slice(0, 30),
    };
    fs.writeFileSync(this.statePath, JSON.stringify(nextState, null, 2), "utf8");

    const workbook = new ExcelJS.Workbook();
    workbook.creator = "SNA Square QA Automation";
    workbook.created = new Date();

    // Sheet 1: Summary
    const summarySheet = workbook.addWorksheet("Summary");
    summarySheet.columns = [
      { header: "Metric", key: "metric", width: 32 },
      { header: "Value", key: "value", width: 62 },
    ];
    summarySheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    summarySheet.getRow(1).fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF0F172A" },
    };

    const summaryRows = [
      ["Project", "SNA Square Internship Student Portal"],
      ["Target URL", this.baseURL],
      ["Last Executed", runTimestamp],
      ["Command Executed", cliCommand],
      ["Total Test Cases Tracked", totalCount],
      ["Executed", executedCount],
      ["Passed", passedCount],
      ["Failed", failedCount],
      ["Remaining (Not Executed)", remainingCount],
      ["Executed Pass Rate", passRate],
      ["HTML Report", "e2e/playwright-report/index.html (npx playwright show-report)"],
      ["Excel Report", "e2e/reports/SNA-Portal-QA-Report.xlsx"],
    ];
    for (const [metric, value] of summaryRows) {
      summarySheet.addRow({ metric, value });
    }
    summarySheet.eachRow((row, rowNumber) => {
      if (rowNumber > 1) {
        row.getCell(1).font = { bold: true };
        row.border = {
          bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
        };
      }
    });

    // Sheet 2: Test Cases
    const casesSheet = workbook.addWorksheet("Test Cases");
    casesSheet.columns = [
      { header: "ID", key: "id", width: 10 },
      { header: "Module", key: "module", width: 26 },
      { header: "Test Case", key: "title", width: 58 },
      { header: "Role", key: "role", width: 18 },
      { header: "Status", key: "status", width: 14 },
      { header: "Duration (s)", key: "durationSec", width: 14 },
      { header: "Last Executed", key: "executedAt", width: 26 },
      { header: "Spec File", key: "specFile", width: 30 },
      { header: "Failure / Notes", key: "notes", width: 45 },
    ];
    casesSheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    casesSheet.getRow(1).fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF0F172A" },
    };

    for (const r of rows) {
      const added = casesSheet.addRow(r);
      const statusCell = added.getCell("status");
      statusCell.font = { bold: true };
      if (r.status === "PASS") {
        statusCell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FFD1FAE5" },
        };
        statusCell.font = { bold: true, color: { argb: "FF065F46" } };
      } else if (r.status === "FAIL") {
        statusCell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FFFEE2E2" },
        };
        statusCell.font = { bold: true, color: { argb: "FF991B1B" } };
      } else {
        statusCell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FFFEF3C7" },
        };
        statusCell.font = { bold: true, color: { argb: "FF92400E" } };
      }
      added.border = {
        bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
      };
    }

    // Sheet 3: Execution History & Scripts
    const historySheet = workbook.addWorksheet("Execution History");
    historySheet.columns = [
      { header: "Run Timestamp", key: "timestamp", width: 26 },
      { header: "Command Executed", key: "command", width: 42 },
      { header: "Result", key: "overallStatus", width: 12 },
      { header: "Passed", key: "runPassed", width: 10 },
      { header: "Failed", key: "runFailed", width: 10 },
      { header: "Spec Files Run", key: "specFiles", width: 45 },
    ];
    historySheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    historySheet.getRow(1).fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF1D4ED8" },
    };
    for (const entry of nextState.history) {
      historySheet.addRow(entry);
    }

    try {
      await workbook.xlsx.writeFile(this.excelPath);
      console.log(
        `\nExcel QA report updated: ${path.relative(process.cwd(), this.excelPath)} (${passedCount} passed, ${failedCount} failed, ${remainingCount} remaining)`
      );
    } catch (err) {
      const fallbackPath = path.join(
        this.outputDir,
        `SNA-Portal-QA-Report-${Date.now()}.xlsx`
      );
      await workbook.xlsx.writeFile(fallbackPath);
      console.warn(
        `\nCould not overwrite open Excel file (${err.code || "locked"}); saved instead to: ${path.relative(process.cwd(), fallbackPath)}`
      );
    }
  }
}
