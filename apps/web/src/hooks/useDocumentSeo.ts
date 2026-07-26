import { useEffect } from "react";
import {
  OG_IMAGE,
  OG_IMAGE_ALT,
  SITE_URL,
  type SeoPage,
} from "../lib/seo";

function upsertMeta(
  attr: "name" | "property",
  key: string,
  content: string,
): void {
  const selector = `meta[${attr}="${key}"]`;
  let el = document.head.querySelector<HTMLMetaElement>(selector);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
  // Keep dual name+property attributes for crawlers that look at either.
  if (attr === "property" && key.startsWith("og:")) {
    el.setAttribute("name", key);
  }
}

function upsertLink(rel: string, href: string): void {
  let el = document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
  if (!el) {
    el = document.createElement("link");
    el.setAttribute("rel", rel);
    document.head.appendChild(el);
  }
  el.setAttribute("href", href);
}

/** Apply title / description / Open Graph tags for the current screen. */
export function applyDocumentSeo(page: SeoPage): void {
  const url = `${SITE_URL}${page.path === "/" ? "/" : page.path}`;
  const ogTitle = page.ogTitle ?? page.title;
  const ogDescription = page.ogDescription ?? page.description;

  document.title = page.title;

  upsertMeta("name", "description", page.description);
  if (page.keywords) {
    upsertMeta("name", "keywords", page.keywords);
  } else {
    document.head.querySelector('meta[name="keywords"]')?.remove();
  }
  upsertMeta(
    "name",
    "robots",
    page.robots ?? "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1",
  );

  upsertLink("canonical", url);

  upsertMeta("property", "og:title", ogTitle);
  upsertMeta("property", "og:description", ogDescription);
  upsertMeta("property", "og:url", url);
  upsertMeta("property", "og:type", "website");
  upsertMeta("property", "og:image", OG_IMAGE);
  upsertMeta("property", "og:image:alt", OG_IMAGE_ALT);
  upsertMeta("name", "twitter:title", ogTitle);
  upsertMeta("name", "twitter:description", ogDescription);
  upsertMeta("name", "twitter:image", OG_IMAGE);
  upsertMeta("name", "twitter:image:alt", OG_IMAGE_ALT);
}

export function useDocumentSeo(page: SeoPage): void {
  useEffect(() => {
    applyDocumentSeo(page);
  }, [
    page.title,
    page.description,
    page.keywords,
    page.ogTitle,
    page.ogDescription,
    page.path,
    page.robots,
  ]);
}
