// Turns a post's MDX source into plain sections of paragraphs.
// Shared by the pages, the search index and the share-image script.
const clean = (text) => text
  .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
  .replace(/<[^>]+>/g, '')
  .replace(/\{[^}]*\}/g, '')
  .replace(/[*`]|(?<!\w)_|_(?!\w)/g, '')
  .replace(/^\s*(?:[-+>]|\d+\.)\s+/gm, '')
  .replace(/\s+/g, ' ')
  .trim();

export function noteSections(source) {
  const body = source
    .replace(/^---\s*\n[\s\S]*?\n---/, '')
    .replace(/^(?:import|export)\s.*$/gm, '')
    .replace(/```[\s\S]*?```/g, '')
    .replace(/<Concept\s+term="([^"]*)"[\s\S]*?\/>/g, '$1')
    .replace(/<(aside|figure)\b[\s\S]*?<\/\1>/g, '');
  const sections = [{ heading: '', level: 0, paragraphs: [] }];
  for (const block of body.split(/\n\s*\n/)) {
    const heading = block.trim().match(/^(#{2,3})\s+(.+)$/m);
    if (heading) sections.push({ heading: clean(heading[2]), level: heading[1].length, paragraphs: [] });
    const text = clean(block.replace(/^#{1,6}\s+.*$/gm, ''));
    if (text.length > 40) sections.at(-1).paragraphs.push(text);
  }
  return sections;
}
