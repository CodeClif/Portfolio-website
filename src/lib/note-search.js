// Finds the passages that answer a question, entirely on the phone.
// Word matching (BM25) with light stemming and a few related-word groups.
const STOP = new Set('a about after all also an and any are as at be because been but by can clif could did do does for from get had has have he how i if in into is it its just like me more my not of on one or our say should so some tell than that the their them then there these they thing things think thoughts this to too us was we what when where which who why will with would you your'.split(' '));

const RELATED = [
  'ai llm model claude agent artificial intelligence',
  'map maps location postgis geospatial geography distance nearby spatial',
  'fuel petrol diesel station pump pumply price driver',
  'crowd crowdsourcing community report contribution volunteer',
  'market markets prediction forecast bet trading probability odds',
  'craft craftsmanship perfectionism perfect detail quality polish',
  'job jobs career work hiring degree school employment',
  'code coding programming software developer typing',
  'data database information dataset postgresql',
  'marketing distribution audience users growth',
  'rule rules regulation law government policy',
  'luck chance opportunity'
].map((group) => group.split(' '));

const stem = (w) => w.length > 4 ? w.replace(/ies$/, 'y').replace(/(?:ing|ed|es|s)$/, '') : w.replace(/(?<=\w\w)s$/, '');
const words = (text) => (text.toLowerCase().match(/[a-z0-9]+/g) || []).filter((w) => !STOP.has(w)).map(stem);

export function buildSearch(passages) {
  const docs = passages.map((p) => {
    const counts = new Map();
    const add = (list, weight) => list.forEach((w) => counts.set(w, (counts.get(w) || 0) + weight));
    add(words(p.text), 1);
    add(words(p.heading), 2);
    add(words(p.title), 1);
    return { ...p, counts, length: words(p.text).length };
  });
  const mean = docs.reduce((sum, d) => sum + d.length, 0) / docs.length;
  const inDocs = new Map();
  docs.forEach((d) => d.counts.forEach((_, w) => inDocs.set(w, (inDocs.get(w) || 0) + 1)));
  const groups = RELATED.map((g) => g.map(stem));

  return (question, limit = 3) => {
    const wanted = new Map();
    const asked = words(question);
    asked.forEach((w) => {
      wanted.set(w, 1);
      groups.filter((g) => g.includes(w)).flat().forEach((other) => { if (!wanted.has(other)) wanted.set(other, 0.3); });
    });
    const scored = docs.map((d) => {
      let score = 0;
      wanted.forEach((weight, w) => {
        const tf = d.counts.get(w);
        if (tf) score += weight * Math.log(1 + (docs.length - inDocs.get(w) + 0.5) / (inDocs.get(w) + 0.5))
          * (tf * 2.2) / (tf + 1.2 * (0.25 + 0.75 * d.length / mean));
      });
      return { d, score };
    }).filter((s) => s.score > 1).sort((a, b) => b.score - a.score);

    const seen = new Set();
    return scored.filter(({ d }) => !seen.has(d.slug) && seen.add(d.slug)).slice(0, limit).map(({ d }) => {
      // the two neighbouring sentences that say the most about the question
      const sentences = d.text.match(/[^.!?]+(?:[.!?]+["”’']?|$)/g) || [d.text];
      const value = (s) => words(s || '').reduce((sum, w) => sum + (wanted.get(w) || 0), 0);
      let best = 0;
      sentences.forEach((s, i) => { if (value(s) + value(sentences[i + 1]) / 2 > value(sentences[best]) + value(sentences[best + 1]) / 2) best = i; });
      let quote = sentences.slice(best, best + 2).join('').trim();
      if (quote.length > 260) quote = `${quote.slice(0, 260).replace(/\s+\S*$/, '')}…`;
      return { title: d.title, heading: d.heading, href: d.href, quote };
    });
  };
}
