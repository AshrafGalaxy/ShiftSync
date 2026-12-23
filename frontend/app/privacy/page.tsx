import type { Metadata } from "next";
import Link from "next/link";

import { LegalSection, LegalShell } from "@/components/legal/LegalShell";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "How ShiftSync collects, stores, uses, and deletes institutional and account data.",
};

export default function PrivacyPage() {
  return (
    <LegalShell
      title="Privacy Policy"
      summary="An accurate summary of the data ShiftSync actually stores, how it is isolated and used, and how you can remove it. We do not run ads, sell data, or embed third-party marketing trackers."
      lastUpdated="December 23, 2026"
      active="privacy"
    >
      <LegalSection heading="1. Data We Collect and Store">
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <strong className="font-medium text-foreground">Account information:</strong>{" "}
            email address, display name, assigned role (admin, faculty, or student),
            and institution name.
          </li>
          <li>
            <strong className="font-medium text-foreground">Scheduling records:</strong>{" "}
            institutional hours, rooms (capacities and tags), faculty names, shift
            windows, load caps, blocked slots, workloads, student batch groups,
            generated timetables, constraint templates, substitute requests, and
            in-app notifications.
          </li>
          <li>
            <strong className="font-medium text-foreground">Optional Google Calendar tokens:</strong>{" "}
            only if you explicitly connect Google Calendar via OAuth in Settings,
            server-side access/refresh tokens are stored so ShiftSync can push and
            update your schedule events.
          </li>
        </ul>
      </LegalSection>

      <LegalSection heading="2. Browser Storage and Cookies">
        <p>ShiftSync uses strictly functional browser storage only:</p>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <strong className="font-medium text-foreground">Session cookies:</strong>{" "}
            maintain your signed-in authentication session across pages.
          </li>
          <li>
            <strong className="font-medium text-foreground">Local and session storage:</strong>{" "}
            save your theme/layout preferences and temporary timetable caches to
            reduce redundant database reads. Cached timetable and pin entries are
            cleared when you sign out.
          </li>
        </ul>
        <p>
          ShiftSync does not use advertising cookies or third-party behavioral
          analytics scripts.
        </p>
      </LegalSection>

      <LegalSection heading="3. How Data Is Used">
        <ul className="list-disc space-y-2 pl-5">
          <li>Authenticate users and enforce role-based portal access.</li>
          <li>
            Send structured scheduling payloads to the CP-SAT solver service to
            compute timetables and conflict diagnostics.
          </li>
          <li>
            Power resource heatmaps, substitute requests, and user-initiated exports
            (Excel, PDF, and iCal).
          </li>
          <li>
            Sync events to Google Calendar or send SMTP email notifications strictly
            when configured and explicitly opted in or triggered by a user.
          </li>
        </ul>
      </LegalSection>

      <LegalSection heading="4. Tenant Isolation and Security Controls">
        <p>
          Database access is scoped per institution using PostgreSQL Row Level
          Security (RLS). Privileged operations — such as institution signup
          bootstrap, solver execution, email dispatch, OAuth token handling, and
          account deletion — run inside server-side route handlers rather than in
          browser code. No software system can guarantee absolute security; overall
          protection also depends on how each deployment manages credentials, HTTPS,
          and access controls.
        </p>
      </LegalSection>

      <LegalSection heading="5. Third-Party Services">
        <p>Depending on how an instance is configured, data may pass through:</p>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            The PostgreSQL database and authentication provider configured by the
            deployment operator.
          </li>
          <li>
            The FastAPI / Google OR-Tools solver backend processing timetable
            generation requests (statelessly, without separate persistent storage).
          </li>
          <li>
            Google Calendar API (only when a user connects their Google account via
            OAuth).
          </li>
          <li>
            An SMTP email provider (only when configured by the operator and
            triggered by substitute or opt-in notification actions).
          </li>
        </ul>
      </LegalSection>

      <LegalSection heading="6. Retention, Export, and Deletion">
        <p>
          Data remains in your institution&apos;s workspace until updated or deleted
          by an authorized administrator. You can:
        </p>
        <ul className="list-disc space-y-2 pl-5">
          <li>Export schedules at any time as Excel (.xlsx), PDF, or iCal (.ics).</li>
          <li>
            Disconnect Google Calendar directly in{" "}
            <strong className="font-medium text-foreground">Settings</strong> to
            remove stored integration tokens.
          </li>
          <li>
            Permanently delete your institution workspace and associated accounts in{" "}
            <strong className="font-medium text-foreground">Settings → Delete Account</strong>.
          </li>
        </ul>
      </LegalSection>

      <LegalSection heading="7. Self-Hosted Deployments">
        <p>
          Because ShiftSync is MIT-licensed open-source software, any institution or
          operator running its own copy acts as the controller of the data stored in
          that deployment and should publish its own contact email, hosting region,
          and jurisdiction details if serving external users.
        </p>
      </LegalSection>

      <LegalSection heading="8. Policy Updates and Contact">
        <p>
          Updates to this policy will appear here with a revised &ldquo;Last
          updated&rdquo; date. You can also review our{" "}
          <Link href="/terms" className="font-medium text-foreground underline underline-offset-4">
            Terms of Service
          </Link>{" "}
          or open a non-sensitive question at{" "}
          <a
            href="https://github.com/ahmwx/ShiftSync"
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-foreground underline underline-offset-4"
          >
            github.com/ahmwx/ShiftSync
          </a>
          . Never include private keys, student records, or account details in
          public issues.
        </p>
      </LegalSection>
    </LegalShell>
  );
}
