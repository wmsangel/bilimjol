import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { legalDocs } from "@izn-study/shared";
import { isLocale } from "@/i18n/config";
import { localizedAlternates, organizationJsonLd, OFFICIAL_PROFILES } from "@/lib/seo";
import { JsonLd } from "@/components/JsonLd";
import { AboutFounder } from "@/components/AboutFounder";
import { getDictionary } from "../dictionaries";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { DocContent } from "@/components/DocContent";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: string }>;
}): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const doc = legalDocs.about;
  return {
    title: `${doc.title[lang]} — Bilimjol`,
    description:
      lang === "ky"
        ? "Bilimjol — Кыргызстандын окуучулары үчүн орус жана кыргыз тилдериндеги акысыз тапшырмалар. Жаратуучу: Игорь Загородный, Бишкек."
        : "Bilimjol — бесплатные задания по математике и другим предметам для школьников Кыргызстана на русском и кыргызском. Создатель: Игорь Загородный (Igor Zagorodnyi), Бишкек.",
    openGraph: { siteName: "Bilimjol", title: `${doc.title[lang]} — Bilimjol` },
    alternates: localizedAlternates(lang, "/about"),
  };
}

export default async function AboutPage({
  params,
}: {
  params: Promise<{ lang: string }>;
}) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <div className="flex flex-1 flex-col bg-[#f7f5ff]">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@graph": [
            organizationJsonLd(dict.meta.description),
            {
              "@type": "AboutPage",
              url: `${process.env.NEXT_PUBLIC_SITE_URL ?? "https://bilimjol.com"}/${lang}/about`,
              name: legalDocs.about.title[lang],
              inLanguage: lang,
              about: { "@id": `${process.env.NEXT_PUBLIC_SITE_URL ?? "https://bilimjol.com"}/#org` },
            },
          ],
        }}
      />
      <SiteHeader lang={lang} dict={dict} />
      <main className="mx-auto w-full max-w-2xl flex-1 px-6 py-12">
        <DocContent slug="about" locale={lang} />
        <AboutFounder lang={lang} instagram={OFFICIAL_PROFILES.instagram} />
      </main>
      <SiteFooter lang={lang} />
    </div>
  );
}
