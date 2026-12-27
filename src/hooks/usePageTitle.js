import { useEffect } from "react";

const SITE = "كشخة";

function setMeta(name, content) {
  if (!content) return;
  let el = document.head.querySelector(`meta[name="${name}"]`);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute("name", name);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

/**
 * Sets the browser tab title (and optionally the meta description) for a page,
 * and restores the site name when the page unmounts.
 *   usePageTitle("سياسة الخصوصية")  →  "سياسة الخصوصية | كشخة"
 */
export function usePageTitle(title, description) {
  useEffect(() => {
    if (!title) return;
    const prev = document.title;
    document.title = `${title} | ${SITE}`;
    if (description) setMeta("description", String(description).slice(0, 160));
    return () => { document.title = prev || SITE; };
  }, [title, description]);
}
