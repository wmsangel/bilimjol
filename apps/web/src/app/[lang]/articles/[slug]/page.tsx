import type { Metadata } from "next";
import { Fragment } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { articles, getArticle, getRelatedArticles, tests } from "@izn-study/shared";
import { isLocale } from "@/i18n/config";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { JsonLd } from "@/components/JsonLd";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { Faq } from "@/components/Faq";
import { localizedAlternates, faqJsonLd } from "@/lib/seo";
import { GAME_META, type GameId } from "@/lib/classGames";
import { getDictionary } from "../../dictionaries";

// Перелинковка статья → профильная игра и тест по основному тегу.
const TAG_GAME: Record<string, GameId> = {
  chtenie: "word",
  rech: "word",
  matematika: "sprint",
  logika: "pattern",
  vnimanie: "shadow",
  pamyat: "memory",
  motorika: "trace",
  podgotovka: "pattern",
};
// Тег → тест (id из shared) либо readiness-страница.
const TAG_TEST: Record<string, { testId?: string; readiness?: boolean }> = {
  matematika: { testId: "add" },
  chtenie: { testId: "speech" },
  rech: { testId: "speech" },
  podgotovka: { readiness: true },
  logika: { readiness: true },
  vnimanie: { readiness: true },
};

const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? "https://bilimjol.com";

export function generateStaticParams() {
  return articles.map((a) => ({ slug: a.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: string; slug: string }>;
}): Promise<Metadata> {
  const { lang, slug } = await params;
  const article = getArticle(slug);
  if (!isLocale(lang) || !article) return {};
  return {
    title: article.metaTitle?.[lang] ?? `${article.title[lang]} — Bilimjol`,
    description: article.metaDescription?.[lang] ?? article.excerpt[lang],
    alternates: localizedAlternates(lang, `/articles/${slug}`),
  };
}

export default async function ArticlePage({
  params,
}: {
  params: Promise<{ lang: string; slug: string }>;
}) {
  const { lang, slug } = await params;
  if (!isLocale(lang)) notFound();
  const article = getArticle(slug);
  if (!article) notFound();
  const dict = await getDictionary(lang);
  // Похожие статьи — по тегам (с добором кольцом для покрытия всего корпуса).
  const related = getRelatedArticles(slug, 3);
  // Частые вопросы — видимый блок + FAQPage JSON-LD (только если заполнены).
  const faqItems = (article.faq ?? []).map((f) => ({
    q: f.q[lang],
    a: f.a[lang],
  }));
  const url = `${SITE}/${lang}/articles/${slug}`;

  // Перелинковка на игру/тест по основному тегу статьи.
  const primaryTag = article.tags?.[0];
  const practiceGame = primaryTag
    ? GAME_META[TAG_GAME[primaryTag] ?? "pattern"]
    : undefined;
  const testMap = primaryTag ? TAG_TEST[primaryTag] : undefined;
  const practiceTest = testMap?.testId
    ? tests.find((tt) => tt.id === testMap.testId)
    : undefined;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: article.title[lang],
    description: article.excerpt[lang],
    inLanguage: lang,
    datePublished: article.date,
    dateModified: article.updated ?? article.date,
    mainEntityOfPage: url,
    author: { "@type": "Organization", name: "Bilimjol", url: SITE },
    publisher: { "@type": "Organization", name: "Bilimjol", url: SITE },
  };

  return (
    <div className="flex flex-1 flex-col bg-[#f7f5ff]">
      <JsonLd data={jsonLd} />
      <SiteHeader lang={lang} dict={dict} />

      <main className="mx-auto w-full max-w-2xl flex-1 px-6 py-8 font-sans text-[#191539]">
        <Breadcrumbs
          lang={lang}
          items={[
            [dict.articles.nav, "/articles"],
            [article.title[lang], `/articles/${slug}`],
          ]}
        />
        <Link
          href={`/${lang}/articles`}
          className="text-sm font-extrabold text-[#6d5cf7] hover:underline"
        >
          {dict.articles.back}
        </Link>

        <article className="mt-6">
          <div className="text-6xl" aria-hidden="true">{article.emoji}</div>
          <h1 className="mt-4 font-display text-4xl font-bold leading-tight tracking-tight">
            {article.title[lang]}
          </h1>
          <time className="mt-2 block text-sm font-semibold text-[#5c5880]">
            {new Date(article.date).toLocaleDateString(
              lang === "ky" ? "ky-KG" : "ru-RU",
            )}
          </time>

          {article.sections.map((s, i) => (
            <Fragment key={i}>
              <section className="mt-8">
                <h2 className="font-display text-2xl font-bold">
                  {s.heading[lang]}
                </h2>
                {s.body.map((p, j) => (
                  <p
                    key={j}
                    className="mt-3 text-lg leading-8 text-[#2d2950]"
                  >
                    {p[lang]}
                  </p>
                ))}
              </section>
              {i === 0 && article.sections.length >= 2 && (
                <aside className="mt-8 flex flex-col items-start gap-3 rounded-2xl border-2 border-[#e6c079] bg-[#fbf3e3] p-5 sm:flex-row sm:items-center sm:justify-between sm:gap-5">
                  <p className="text-sm font-bold text-[#7a5a1e]">
                    💡 {dict.cta.inline}
                  </p>
                  <Link
                    href={`/${lang}/play`}
                    className="flex-none rounded-full bg-[#191539] px-5 py-2.5 text-sm font-extrabold text-white shadow transition hover:brightness-125"
                  >
                    {dict.cta.button} →
                  </Link>
                </aside>
              )}
              {article.externalRef && article.externalRef.afterSection === i && (
                <p className="mt-6 text-lg leading-8 text-[#2d2950]">
                  {article.externalRef.before[lang]}
                  <a
                    href={article.externalRef.url}
                    target="_blank"
                    rel="nofollow noopener"
                    className="font-bold text-[#6d5cf7] underline underline-offset-2 transition hover:text-[#4b3cc9]"
                  >
                    {article.externalRef.anchor[lang]}
                  </a>
                  {article.externalRef.after[lang]}
                </p>
              )}
            </Fragment>
          ))}
        </article>

        <div className="mt-12 overflow-hidden rounded-[28px] bg-[#191539] px-6 py-8 text-center text-white">
          <p className="font-display text-xl font-bold">{dict.cta.title}</p>
          <p className="mt-1.5 text-sm text-[#d9d5f5]">{dict.cta.subtitle}</p>
          <Link
            href={`/${lang}/play`}
            className="mt-4 inline-block rounded-full bg-[#6d5cf7] px-6 py-3 font-extrabold text-white shadow-[0_0_0_3px_#e6c079] transition hover:-translate-y-0.5"
          >
            {dict.cta.button}
          </Link>
        </div>

        {slug === "logicheskie-zadachi" && (
          <Link
            href={`/${lang}/matematika/logika-dlya-detej`}
            className="mt-10 flex items-center gap-3 rounded-2xl bg-[#6d5cf7] p-4 font-display font-bold text-white transition hover:brightness-110"
          >
            <span className="text-2xl" aria-hidden="true">🧩</span>
            {lang === "ky"
              ? "5–6 жаштагыларга логикалык оюндар жана тапшырмалар →"
              : "Логические игры и задания для детей 5–6 лет →"}
          </Link>
        )}

        {(practiceGame || practiceTest || testMap?.readiness) && (
          <section className="mt-12">
            <h2 className="font-display text-lg font-bold text-[#5c5880]">
              {lang === "ky" ? "Практикада бекемде" : "Закрепите на практике"}
            </h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {practiceGame && (
                <Link
                  href={`/${lang}${practiceGame.slug}`}
                  className="group flex items-center gap-3 rounded-2xl bg-white p-4 shadow-[0_6px_18px_rgba(25,21,57,.05)] transition hover:-translate-y-0.5 hover:shadow-[0_0_0_2px_#b9b3e6]"
                >
                  <span className="text-2xl">{practiceGame.icon}</span>
                  <span className="min-w-0">
                    <span className="block text-xs font-bold uppercase tracking-wide text-[#c9a04f]">
                      {lang === "ky" ? "Оюн" : "Игра"}
                    </span>
                    <span className="font-display font-bold transition group-hover:text-[#6d5cf7]">
                      {practiceGame.title[lang]}
                    </span>
                  </span>
                </Link>
              )}
              {practiceTest ? (
                <Link
                  href={`/${lang}/tests/${practiceTest.id}`}
                  className="group flex items-center gap-3 rounded-2xl bg-white p-4 shadow-[0_6px_18px_rgba(25,21,57,.05)] transition hover:-translate-y-0.5 hover:shadow-[0_0_0_2px_#b9b3e6]"
                >
                  <span className="text-2xl">{practiceTest.icon}</span>
                  <span className="min-w-0">
                    <span className="block text-xs font-bold uppercase tracking-wide text-[#6d5cf7]">
                      {lang === "ky" ? "Тест" : "Тест"}
                    </span>
                    <span className="font-display font-bold transition group-hover:text-[#6d5cf7]">
                      {practiceTest.title[lang]}
                    </span>
                  </span>
                </Link>
              ) : (
                testMap?.readiness && (
                  <Link
                    href={`/${lang}/gotovnost-k-shkole`}
                    className="group flex items-center gap-3 rounded-2xl bg-white p-4 shadow-[0_6px_18px_rgba(25,21,57,.05)] transition hover:-translate-y-0.5 hover:shadow-[0_0_0_2px_#b9b3e6]"
                  >
                    <span className="text-2xl">🎒</span>
                    <span className="min-w-0">
                      <span className="block text-xs font-bold uppercase tracking-wide text-[#6d5cf7]">
                        {lang === "ky" ? "Тест" : "Тест"}
                      </span>
                      <span className="font-display font-bold transition group-hover:text-[#6d5cf7]">
                        {lang === "ky"
                          ? "Мектепке даярдык тести"
                          : "Тест готовности к школе"}
                      </span>
                    </span>
                  </Link>
                )
              )}
            </div>
          </section>
        )}

        {faqItems.length > 0 && (
          <>
            <JsonLd data={faqJsonLd(faqItems)} />
            <Faq
              title={lang === "ky" ? "Көп берилүүчү суроолор" : "Частые вопросы"}
              items={faqItems}
            />
          </>
        )}

        {related.length > 0 && (
          <section className="mt-12">
            <h2 className="font-display text-lg font-bold text-[#5c5880]">
              {lang === "ky" ? "Дагы окуңуз" : "Читайте также"}
            </h2>
            <ul className="mt-4 space-y-3">
              {related.map((a) => (
                <li key={a.slug}>
                  <Link
                    href={`/${lang}/articles/${a.slug}`}
                    className="group flex items-center gap-3 rounded-2xl bg-white p-4 shadow-[0_6px_18px_rgba(25,21,57,.05)] transition hover:-translate-y-0.5 hover:shadow-[0_0_0_2px_#b9b3e6]"
                  >
                    <span className="text-2xl">{a.emoji}</span>
                    <span className="font-display font-bold transition group-hover:text-[#6d5cf7]">
                      {a.title[lang]}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>

      <SiteFooter lang={lang} />
    </div>
  );
}
