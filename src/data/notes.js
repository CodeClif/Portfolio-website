// Every post and project, as text, for the cloth and the search.
// Reads the raw source only: importing the compiled posts here would loop back
// through the layout that uses this file.
import { noteSections } from '../lib/note-text.js';
import { clothSpec } from '../lib/kente.js';

const sources = import.meta.glob(['../pages/posts/*.mdx', '../pages/projects/*.mdx'], { eager: true, query: '?raw', import: 'default' });

// the same anchor Astro gives a heading
const anchor = (heading) => heading.toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-');

export const notes = Object.entries(sources).map(([path, source]) => {
  const [, folder, slug] = path.match(/(posts|projects)\/(.+)\.mdx$/);
  const title = source.match(/^title:\s*(.+)$/m)[1].trim().replace(/^["']|["']$/g, '');
  const sections = noteSections(source);
  return { slug, folder, title, sections, spec: clothSpec(title, sections) };
});

export const passages = () => notes.flatMap((n) => n.sections.flatMap((s) => s.paragraphs.map((text) => ({
  slug: n.slug, title: n.title, heading: s.heading, text,
  href: `${n.folder}/${n.slug}/${s.heading ? '#' + anchor(s.heading) : ''}`
}))));
