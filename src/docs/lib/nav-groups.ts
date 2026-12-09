import type { NavGroup } from "@/docs/components/sidebar-nav";
import { docHref, getDoc, loadDocs, loadManual, manualHref, type Doc } from "./content";
import { MANUAL_NAV, NAV, type NavSection } from "./nav";

function groups(sections: NavSection[], docs: Doc[], href: (slug: string[]) => string): NavGroup[] {
  return sections.map((section) => ({
    title: section.title,
    links: section.pages.flatMap((slug) => {
      const doc = getDoc(slug.split("/"), docs);
      return doc ? [{ href: href(doc.slug), title: doc.title }] : [];
    }),
  }));
}

export const buildNavGroups = (docs: Doc[] = loadDocs()): NavGroup[] => groups(NAV, docs, docHref);

export const buildManualNavGroups = (docs: Doc[] = loadManual()): NavGroup[] => groups(MANUAL_NAV, docs, manualHref);
