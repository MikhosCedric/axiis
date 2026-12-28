import type { ReactNode } from "react";
import { changelogDate } from "@/lib/changelog";
import { CONTACT_EMAIL, LEGAL_EFFECTIVE } from "@/lib/operator";
import { PageTurn, siteWrap } from "./site-chrome";
import { SiteFooter, SiteHeader } from "./site-frame";
import styles from "./legal.module.css";

export function ContactEmail() {
  return <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>;
}

export function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <PageTurn>
      <SiteHeader />
      <main id="main" className={`${siteWrap} pt-8 sm:pt-14`}>
        <article className={styles.article}>
          <header className={styles.head}>
            <h1 className={styles.title}>{title}</h1>
            <p className={styles.meta}>
              Effective <time dateTime={LEGAL_EFFECTIVE}>{changelogDate(LEGAL_EFFECTIVE)}</time>
            </p>
          </header>
          <div className={styles.prose}>{children}</div>
        </article>
      </main>
      <SiteFooter />
    </PageTurn>
  );
}
