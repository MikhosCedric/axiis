import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BrandHome, PageTurn } from "@/components/public/site-chrome";
import { readCode, writeCode } from "@/lib/auth/sign-in-code";
import styles from "../../login/login.module.css";
import { CopyCode } from "./copy-code";

export const metadata: Metadata = { title: "Finish signing in", robots: { index: false } };

/** Where an emailed link lands when another app or browser asked for it (src/lib/auth/sign-in-code.ts). */
export default async function SignInCodePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { code, flow } = await searchParams;
  const found = readCode([code].flat()[0], [flow].flat()[0]);
  if (!found) redirect("/login?error=link");

  return (
    <PageTurn>
      <main id="main" className={`${styles.page} ${styles.single}`}>
        <div className={styles.column}>
          <div className={`surface ${styles.sheet}`}>
            <header className={styles.header}>
              <BrandHome className="mb-8" />
              <h1 className="font-display text-3xl text-ink">Finish in the app</h1>
              <p className="text-ink-2">
                Copy this code, go back to Axiis on your Home Screen and paste it there. It works for about five minutes.
              </p>
            </header>
            <CopyCode code={writeCode(found)} />
            <p className="text-sm text-ink-2">
              Paste it only into Axiis, and never send it to anyone. Not using the app?{" "}
              <Link href="/login" className="text-accent underline underline-offset-4">
                Get a new link in this browser
              </Link>
              .
            </p>
          </div>
        </div>
      </main>
    </PageTurn>
  );
}
