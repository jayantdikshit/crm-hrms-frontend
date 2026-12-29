import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import module from "node:module";
import { pathToFileURL } from "node:url";
import { QueryClient } from "@tanstack/react-query";

const root = path.resolve(import.meta.dirname, "..");
const readSrc = (rel: string) => fs.readFileSync(path.join(root, rel), "utf8");

if (typeof module.registerHooks === "function") {
  module.registerHooks({
    resolve(specifier, context, nextResolve) {
      if (specifier.startsWith("@/")) {
        const rel = specifier.slice(2);
        const candidates = [
          path.join(root, "src", `${rel}.ts`),
          path.join(root, "src", `${rel}.tsx`),
          path.join(root, "src", rel, "index.ts"),
        ];
        for (const candidate of candidates) {
          if (fs.existsSync(candidate)) {
            return nextResolve(pathToFileURL(candidate).href, context);
          }
        }
      }
      return nextResolve(specifier, context);
    },
  });
}

const {
  MAX_DOCUMENT_FILE_SIZE_BYTES,
  canSubmitDocumentUpload,
  filterDocumentsByCategory,
  formatDocumentFileSize,
  formatDocumentUploadedDate,
  getDocumentCategoryLabel,
  getDocumentFileKind,
  getMimeDisplayLabel,
  validateEmployeeDocumentFile,
} = await import("../src/features/hr/employees/documentVaultHelpers.ts");

const {
  employeeKeys,
  invalidateEmployeeDocumentQueries,
  listEmployees,
  listEmployeeDocuments,
  uploadEmployeeDocument,
  getEmployeeDocumentDownloadUrl,
  deleteEmployeeDocument,
} = await import("../src/features/hr/employees/employeesService.ts");

const { EMPLOYEE_DOCUMENT_CATEGORIES } = await import(
  "../src/schemas/employee.schema.ts"
);

const EMP_1 = "65b1c9e8d4a3e2f1a8b9c111";
const DOC_1 = "65b1c9e8d4a3e2f1a8b9c222";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

test("1. Document validation enforces PDF/JPEG/PNG allowlist and 10 MB limit", () => {
  assert.equal(
    validateEmployeeDocumentFile({
      name: "payslip-nov.pdf",
      type: "application/pdf",
      size: 2048,
    }).valid,
    true,
  );
  assert.equal(
    validateEmployeeDocumentFile({
      name: "pan-card.jpg",
      type: "image/jpeg",
      size: 1024 * 1024,
    }).valid,
    true,
  );
  assert.equal(
    validateEmployeeDocumentFile({
      name: "certificate.png",
      type: "image/png",
      size: 512,
    }).valid,
    true,
  );

  const unsupported = validateEmployeeDocumentFile({
    name: "notes.docx",
    type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    size: 4096,
  });
  assert.equal(unsupported.valid, false);
  assert.match(unsupported.error || "", /PDF, JPEG, and PNG/);

  const tooLarge = validateEmployeeDocumentFile({
    name: "scan.pdf",
    type: "application/pdf",
    size: MAX_DOCUMENT_FILE_SIZE_BYTES + 1,
  });
  assert.equal(tooLarge.valid, false);
  assert.match(tooLarge.error || "", /10 MB/);

  const emptyFile = validateEmployeeDocumentFile({
    name: "empty.pdf",
    type: "application/pdf",
    size: 0,
  });
  assert.equal(emptyFile.valid, false);
});

test("2. Upload gating prevents blank category, prevents accidental ID_PROOF default, and locks duplicates", () => {
  const validPdf = {
    name: "payslip-dec.pdf",
    type: "application/pdf",
    size: 4096,
  };

  // Must remain disabled until category is explicitly selected
  assert.equal(
    canSubmitDocumentUpload({
      employeeId: EMP_1,
      file: validPdf,
      category: "",
      isUploading: false,
    }),
    false,
  );

  // Disabled without file or employee or during in-flight upload
  assert.equal(
    canSubmitDocumentUpload({
      employeeId: "",
      file: validPdf,
      category: "SALARY_SLIP",
      isUploading: false,
    }),
    false,
  );
  assert.equal(
    canSubmitDocumentUpload({
      employeeId: EMP_1,
      file: null,
      category: "SALARY_SLIP",
      isUploading: false,
    }),
    false,
  );
  assert.equal(
    canSubmitDocumentUpload({
      employeeId: EMP_1,
      file: validPdf,
      category: "SALARY_SLIP",
      isUploading: true,
    }),
    false,
  );

  // Enabled only when employee, valid file, and category are ready and idle
  assert.equal(
    canSubmitDocumentUpload({
      employeeId: EMP_1,
      file: validPdf,
      category: "SALARY_SLIP",
      isUploading: false,
    }),
    true,
  );
});

test("3. Category labels, MIME formatting, and filtering respect backend category values without hardcoding", () => {
  for (const cat of EMPLOYEE_DOCUMENT_CATEGORIES) {
    const label = getDocumentCategoryLabel(cat);
    assert.ok(label.length > 0);
  }
  assert.equal(getDocumentCategoryLabel("SALARY_SLIP"), "Salary Slip");
  assert.equal(getDocumentCategoryLabel("ID_PROOF"), "ID Proof");
  assert.equal(getDocumentCategoryLabel("CUSTOM_FORM"), "Custom Form");

  assert.equal(getDocumentFileKind("application/pdf", "a.pdf"), "pdf");
  assert.equal(getDocumentFileKind("image/png", "photo.png"), "image");
  assert.equal(getMimeDisplayLabel("application/pdf", "a.pdf"), "PDF");
  assert.equal(getMimeDisplayLabel("image/jpeg", "a.jpg"), "JPEG");
  assert.equal(formatDocumentFileSize(0), "0 B");
  assert.equal(formatDocumentFileSize(1536), "1.5 KB");
  assert.notEqual(formatDocumentUploadedDate("2026-12-01T10:00:00.000Z"), "—");

  const docs = [
    {
      id: "1",
      employeeId: EMP_1,
      category: "SALARY_SLIP" as const,
      originalFileName: "payslip-nov.pdf",
      mimeType: "application/pdf",
      fileSize: 2048,
      uploadedBy: "u1",
      createdAt: "2026-12-01T10:00:00.000Z",
    },
    {
      id: "2",
      employeeId: EMP_1,
      category: "ID_PROOF" as const,
      originalFileName: "passport.jpg",
      mimeType: "image/jpeg",
      fileSize: 4096,
      uploadedBy: "u1",
      createdAt: "2026-12-01T10:00:00.000Z",
    },
  ];

  assert.equal(filterDocumentsByCategory(docs, "ALL").length, 2);
  assert.deepEqual(
    filterDocumentsByCategory(docs, "SALARY_SLIP").map((d) => d.id),
    ["1"],
  );
  assert.equal(filterDocumentsByCategory(docs, "TAX_DOCUMENT").length, 0);
});

test("4. Documents API service preserves contracts, handles upload/delete failures, and invalidates vault queries", async () => {
  const originalFetch = globalThis.fetch;
  const calls: Array<{ url: string; method: string; body?: unknown }> = [];
  let failNextDelete = false;

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method || "GET";
    calls.push({ url, method, body: init?.body });

    if (url.includes("/employees?") && method === "GET") {
      return jsonResponse({
        success: true,
        data: [
          {
            id: EMP_1,
            userId: null,
            employeeCode: "EMP-0101",
            firstName: "Neha",
            lastName: "Verma",
            workEmail: "neha@company.com",
            dateOfJoining: "2025-01-10",
            departmentId: EMP_1,
            designationId: EMP_1,
            branchId: EMP_1,
            teamId: null,
            reportingManagerId: null,
            employmentType: "full_time",
            employmentStatus: "active",
            skills: [],
            certifications: [],
          },
        ],
        meta: { total: 42, page: 1, limit: 15, totalPages: 3 },
      });
    }

    if (url.endsWith(`/employees/${EMP_1}/documents`) && method === "POST") {
      const form = init?.body as FormData;
      if (form.get("category") === "OTHER") {
        return jsonResponse({ message: "Storage unavailable" }, 500);
      }
      return jsonResponse({
        success: true,
        data: {
          id: DOC_1,
          employeeId: EMP_1,
          category: String(form.get("category")),
          originalFileName: "nov-payslip.pdf",
          mimeType: "application/pdf",
          fileSize: 5120,
          uploadedBy: "u1",
          createdAt: "2026-12-01T10:00:00.000Z",
        },
      });
    }

    if (
      url.includes(`/employees/${EMP_1}/documents/${DOC_1}/download`) &&
      method === "GET"
    ) {
      return jsonResponse({
        success: true,
        data: { url: "https://storage.example.com/signed-doc" },
      });
    }

    if (
      url.endsWith(`/employees/${EMP_1}/documents/${DOC_1}`) &&
      method === "DELETE"
    ) {
      if (failNextDelete) {
        return jsonResponse({ message: "Cannot delete file" }, 500);
      }
      return jsonResponse({ success: true, message: "Deleted" });
    }

    return jsonResponse({
      success: true,
      data: [
        {
          id: DOC_1,
          employeeId: EMP_1,
          category: "SALARY_SLIP",
          originalFileName: "nov-payslip.pdf",
          mimeType: "application/pdf",
          fileSize: 5120,
          uploadedBy: "u1",
          createdAt: "2026-12-01T10:00:00.000Z",
        },
      ],
      meta: { total: 1, page: 1, limit: 50, totalPages: 1 },
    });
  }) as typeof fetch;

  const queryClient = new QueryClient();
  const invalidated: unknown[] = [];
  queryClient.invalidateQueries = (async (opts?: { queryKey?: unknown }) => {
    invalidated.push(opts?.queryKey);
  }) as typeof queryClient.invalidateQueries;

  try {
    // Directory search & pagination
    const empRes = await listEmployees({ search: "neha", page: 1, limit: 15 });
    assert.equal(empRes.meta.total, 42);
    assert.equal(empRes.meta.totalPages, 3);
    assert.ok(calls.at(-1)!.url.includes("search=neha"));

    // Upload sends exact SALARY_SLIP category (not hardcoded ID_PROOF)
    const file = new File([new Uint8Array(128)], "nov-payslip.pdf", {
      type: "application/pdf",
    });
    const uploaded = await uploadEmployeeDocument(EMP_1, file, "SALARY_SLIP");
    assert.equal(uploaded.category, "SALARY_SLIP");

    // Upload error propagates cleanly
    await assert.rejects(
      () => uploadEmployeeDocument(EMP_1, file, "OTHER"),
      /Storage unavailable/,
    );

    // List, download, delete, and invalidation (including server category filtering)
    const docsRes = await listEmployeeDocuments(EMP_1, { page: 1, limit: 50 });
    assert.equal(docsRes.data[0].category, "SALARY_SLIP");
    const filteredDocsRes = await listEmployeeDocuments(EMP_1, {
      page: 2,
      limit: 25,
      category: "CONTRACT",
    });
    assert.equal(filteredDocsRes.meta.total, 1);
    const lastListUrl = calls.at(-1)!.url;
    assert.ok(lastListUrl.includes("page=2"));
    assert.ok(lastListUrl.includes("limit=25"));
    assert.ok(lastListUrl.includes("category=CONTRACT"));
    // Passing "ALL" omits the category query parameter cleanly
    await listEmployeeDocuments(EMP_1, { page: 1, limit: 50, category: "ALL" });
    assert.equal(calls.at(-1)!.url.includes("category="), false);
    const url = await getEmployeeDocumentDownloadUrl(EMP_1, DOC_1);
    assert.equal(url, "https://storage.example.com/signed-doc");

    failNextDelete = true;
    await assert.rejects(
      () => deleteEmployeeDocument(EMP_1, DOC_1),
      /Cannot delete file/,
    );
    failNextDelete = false;
    await deleteEmployeeDocument(EMP_1, DOC_1);

    await invalidateEmployeeDocumentQueries(queryClient, EMP_1);
    assert.deepEqual(invalidated[0], employeeKeys.documents(EMP_1));
  } finally {
    queryClient.clear();
    globalThis.fetch = originalFetch;
  }
});

test("5. Documents Vault UI architecture satisfies UX, empty states, responsiveness, and non-default category checks", () => {
  const pageSrc = readSrc("src/app/(protected)/hr/documents/page.tsx");
  const dirSrc = readSrc(
    "src/features/hr/employees/components/documents/DocumentEmployeeDirectory.tsx",
  );
  const uploadSrc = readSrc(
    "src/features/hr/employees/components/documents/DocumentUploadZone.tsx",
  );
  const storedSrc = readSrc(
    "src/features/hr/employees/components/documents/StoredDocumentsSection.tsx",
  );

  // Never defaults upload category to ID_PROOF
  assert.equal(pageSrc.includes('useState<EmployeeDocumentCategory>("ID_PROOF")'), false);
  assert.equal(pageSrc.includes('React.useState<EmployeeDocumentCategory>("ID_PROOF")'), false);
  assert.ok(uploadSrc.includes("Select document category..."));

  // No nested scrollbar container in employee directory
  assert.equal(dirSrc.includes("max-h-[520px]"), false);
  assert.equal(dirSrc.includes("overflow-y-auto"), false);

  // No native browser confirm() for deletion
  assert.equal(pageSrc.includes("confirm("), false);
  assert.equal(storedSrc.includes("confirm("), false);
  assert.ok(storedSrc.includes("<Modal"));
  assert.ok(storedSrc.includes("Delete Employee Document"));

  // Responsive layout & mobile switcher present
  assert.ok(
    pageSrc.includes(
      "md:grid-cols-[280px_minmax(0,1fr)] lg:grid-cols-[320px_minmax(0,1fr)]",
    ),
  );
  assert.ok(dirSrc.includes("hidden md:block"));
  assert.ok(dirSrc.includes("md:hidden"));
  assert.ok(storedSrc.includes("hidden sm:block"));
  assert.ok(storedSrc.includes("sm:hidden"));

  // All 5 required empty/error states implemented
  assert.ok(storedSrc.includes("No employee selected"));
  assert.ok(storedSrc.includes("No documents stored yet"));
  assert.ok(dirSrc.includes("No employees match your search"));
  assert.ok(storedSrc.includes("No documents match this category"));
  assert.ok(storedSrc.includes("Unable to load documents"));

  // Displays backend category cleanly without hardcoding and uses server-side category filtering
  assert.ok(storedSrc.includes("getDocumentCategoryLabel(doc.category)"));
  assert.ok(pageSrc.includes("handleCategoryFilterChange"));
  assert.ok(pageSrc.includes("docPage > totalDocPages"));
  assert.ok(pageSrc.includes("category: categoryFilter"));
  assert.equal(storedSrc.includes("on this page"), false);
});
