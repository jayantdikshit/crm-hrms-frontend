import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import module from "node:module";
import { pathToFileURL } from "node:url";

const root = path.resolve(import.meta.dirname, "..");
const readSrc = (rel: string) =>
  fs.readFileSync(path.join(root, rel), "utf8").replace(/\r\n/g, "\n");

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
  LEAD_SOURCE_OPTIONS,
  buildLeadPayload,
  getLeadDisplayName,
  isSafeHttpUrl,
} = await import("../src/features/crm/leads/leadsService.ts");

test("Lead Source includes Naukri and shared URL/display helpers behave safely", () => {
  const naukriOpt = LEAD_SOURCE_OPTIONS.find((opt) => opt.value === "naukri");
  assert.deepEqual(naukriOpt, { value: "naukri", label: "Naukri" });

  assert.equal(isSafeHttpUrl("https://example.com"), true);
  assert.equal(isSafeHttpUrl("http://www.linkedin.com/in/test"), true);
  assert.equal(isSafeHttpUrl("javascript:alert(1)"), false);
  assert.equal(isSafeHttpUrl("not-a-url"), false);

  assert.equal(
    getLeadDisplayName({ firstName: "Rahul", lastName: "Verma" }),
    "Rahul Verma",
  );
  assert.equal(
    getLeadDisplayName({ firstName: null, lastName: null, companyName: "Acme Corp" }),
    "Acme Corp",
  );
  assert.equal(
    getLeadDisplayName({ firstName: null, lastName: null, email: "a@b.com" }),
    "a@b.com",
  );
  assert.equal(getLeadDisplayName({}), "Untitled Lead");
});

test("buildLeadPayload omits empty optional fields on create and clears nullable fields with null on update", () => {
  const createEmpty = buildLeadPayload(
    {
      firstName: "",
      lastName: "   ",
      email: "",
      phone: "",
      websiteUrl: "",
      linkedinUrl: "",
      source: "naukri",
      status: "new",
    },
    "create",
  );
  assert.deepEqual(createEmpty, {
    source: "naukri",
    status: "new",
  });
  assert.equal("email" in createEmpty, false);
  assert.equal("websiteUrl" in createEmpty, false);
  assert.equal("linkedinUrl" in createEmpty, false);

  const createWithUrls = buildLeadPayload(
    {
      source: "naukri",
      websiteUrl: "  https://example.com  ",
      linkedinUrl: "  https://www.linkedin.com/in/candidate  ",
    },
    "create",
  );
  assert.deepEqual(createWithUrls, {
    source: "naukri",
    websiteUrl: "https://example.com",
    linkedinUrl: "https://www.linkedin.com/in/candidate",
  });

  const updateClearing = buildLeadPayload(
    {
      firstName: "",
      email: "",
      phone: "",
      websiteUrl: "",
      linkedinUrl: "",
    },
    "update",
  );
  assert.deepEqual(updateClearing, {
    firstName: null,
    email: null,
    phone: null,
    websiteUrl: null,
    linkedinUrl: null,
  });
});

test("Create/Edit Lead modals remove mandatory required blockers and expose Naukri + Website/LinkedIn URL fields", () => {
  const leadsPageSrc = readSrc("src/app/(protected)/crm/leads/page.tsx");
  assert.ok(leadsPageSrc.includes("LEAD_SOURCE_OPTIONS"));
  assert.ok(leadsPageSrc.includes('label="Website URL"'));
  assert.ok(leadsPageSrc.includes('label="LinkedIn URL"'));
  assert.ok(leadsPageSrc.includes('aria-label="Filter by lead source"'));
  assert.doesNotMatch(
    leadsPageSrc,
    /label="(?:First Name|Last Name|Email Address|Phone Number|Lead Source|Lead Status)"[\s\S]{0,80}\brequired\b/,
  );

  const leadDetailSrc = readSrc("src/app/(protected)/crm/leads/[id]/page.tsx");
  assert.ok(leadDetailSrc.includes("LEAD_SOURCE_OPTIONS"));
  assert.ok(leadDetailSrc.includes('label="Website URL"'));
  assert.ok(leadDetailSrc.includes('label="LinkedIn URL"'));
  assert.doesNotMatch(
    leadDetailSrc,
    /label="(?:First Name|Last Name|Email|Phone)"[\s\S]{0,80}\brequired\b/,
  );
});
