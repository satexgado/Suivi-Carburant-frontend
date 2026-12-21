/** The words of a name, without accents or case; short words (« de », « 12 ») say nothing. */
function mots(texte: string): string[] {
  return texte
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((mot) => mot.length >= 4);
}

/** The articles (at most 3) that share the most words with a free-typed label; « gant » matches « gants ». */
export function suggestionsArticles<T extends { label: string }>(libelle: string, options: T[]): T[] {
  const cherches = mots(libelle).map((mot) => mot.slice(0, 4));
  return options
    .map((option) => {
      const siens = mots(option.label);
      return { option, score: cherches.filter((debut) => siens.some((mot) => mot.startsWith(debut))).length };
    })
    .filter((candidat) => candidat.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((candidat) => candidat.option);
}
