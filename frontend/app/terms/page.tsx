import type { Metadata } from "next";
import Link from "next/link";

import { LegalSection, LegalShell } from "@/components/legal/LegalShell";

export const metadata: Metadata = {
  title: "Terms of Service",
  description: "Terms governing access to and use of the ShiftSync scheduling platform.",
};

export default function TermsPage() {
  return (
    <LegalShell
      title="Terms of Service"
      summary="Plain, straightforward terms describing how ShiftSync is provided, what responsibilities apply to account holders, and the limits of our warranty."
      lastUpdated="December 23, 2026"
      active="terms"
    >
      <LegalSection heading="1. Scope and Acceptance">
        <p>
          By creating an account, signing in, or using ShiftSync, you agree to
          these Terms of Service and our{" "}
          <Link href="/privacy" className="font-medium text-foreground underline underline-offset-4">
            Privacy Policy
          </Link>
          . ShiftSync is a constraint-aware academic timetable generation platform
          intended for institutional administrators and authorized faculty or
          student portal users.
        </p>
      </LegalSection>

      <LegalSection heading="2. Accounts and Institution Responsibilities">
        <ul className="list-disc space-y-2 pl-5">
          <li>
            You are responsible for maintaining the confidentiality of your login
            credentials and for activity performed under your account.
          </li>
          <li>
            Institution administrators control onboarding, room inventories, faculty
            settings, workloads, and published schedules inside their workspace.
          </li>
          <li>
            <strong className="font-medium text-foreground">Verify schedules before publication:</strong>{" "}
            ShiftSync optimizes against the constraints and inputs you supply, but
            you remain responsible for reviewing generated timetables (including any
            amber TBD / ghost-room overflow slots) before treating them as official.
          </li>
        </ul>
      </LegalSection>

      <LegalSection heading="3. Acceptable Use">
        <p>You agree not to:</p>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            Attempt to bypass authentication, role-based access controls, or
            row-level tenant isolation to access another institution&apos;s data.
          </li>
          <li>
            Abuse or intentionally overload the backend solver API, export endpoints,
            or email dispatch routes.
          </li>
          <li>
            Upload unlawful content, malicious files, or personal information you do
            not have authority to process for scheduling purposes.
          </li>
        </ul>
      </LegalSection>

      <LegalSection heading="4. Your Data and Open-Source License">
        <p>
          Institutions retain ownership of the schedules, rooms, faculty rosters,
          and workload datasets they upload or generate. The ShiftSync source code
          itself is distributed under the{" "}
          <a
            href="https://github.com/ahmwx/ShiftSync/blob/main/LICENSE"
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-foreground underline underline-offset-4"
          >
            MIT License
          </a>
          . If you self-host ShiftSync, you are responsible for complying with
          applicable laws and securing your own deployment environment.
        </p>
      </LegalSection>

      <LegalSection heading="5. Optional Third-Party Integrations">
        <p>
          Optional features such as Google Calendar sync (via OAuth) and email
          notifications (via configured SMTP) are governed by the respective
          third-party providers&apos; terms. Those features only run when configured
          by the operator and explicitly triggered or connected by a user.
        </p>
      </LegalSection>

      <LegalSection heading="6. Availability, Warranty Disclaimer, and Liability">
        <p>
          ShiftSync is provided <strong className="font-medium text-foreground">&ldquo;as is&rdquo;</strong>{" "}
          and <strong className="font-medium text-foreground">&ldquo;as available&rdquo;</strong>{" "}
          without warranties of any kind, express or implied, including uptime
          guarantees, merchantability, or fitness for a particular purpose. To the
          maximum extent permitted by law, ShiftSync contributors and operators are
          not liable for indirect, incidental, or consequential damages arising from
          the use of the software or scheduling outputs.
        </p>
      </LegalSection>

      <LegalSection heading="7. Account Deletion and Changes to These Terms">
        <p>
          Institution administrators may permanently delete their workspace and
          associated account records from <strong className="font-medium text-foreground">Settings</strong>.
          Access may be suspended or removed in cases of abuse or security risk.
          These terms may be updated over time; the &ldquo;Last updated&rdquo; date
          at the top of this page reflects the most recent revision.
        </p>
      </LegalSection>

      <LegalSection heading="8. Questions and Reporting Issues">
        <p>
          For general questions or software issues, visit the public repository at{" "}
          <a
            href="https://github.com/ahmwx/ShiftSync"
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-foreground underline underline-offset-4"
          >
            github.com/ahmwx/ShiftSync
          </a>
          . Do <strong className="font-medium text-foreground">not</strong> post
          private credentials, personal data, or security exploits in public issues.
        </p>
      </LegalSection>
    </LegalShell>
  );
}
