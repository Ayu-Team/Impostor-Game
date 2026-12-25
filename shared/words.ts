export type Pair = [string, string]
export type Book = { categories: { nom: string; paires: Pair[] }[] }

export const MAX_PAIRS = 50
export const MAX_WORD = 40
export const MAX_MASTER_WORD = 30
export const cleanWord = (text: string) => text.trim().replace(/\s+/gu, ' ').normalize('NFC')
export const normalize = (text: string) =>
  cleanWord(text).toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/’/g, "'")

// Les noms composés peuvent être devinés sans leurs accents, espaces ou ponctuations.
const wordKey = (word: string) =>
  normalize(word)
    .replace(/×/gu, 'x')
    .replace(/[\s\p{P}]/gu, '')
const aliases: Record<string, string> = {
  kiruazoldyck: 'kirua',
  killua: 'kirua',
  kiruazoldik: 'kirua',
  killuazoldyck: 'kirua',
  sasukeuchiwa: 'sasuke',
  sasukeuchiha: 'sasuke',
  songoku: 'goku',
  grandtheftauto: 'gta',
  leagueoflegends: 'lol',
  hunterhunter: 'hunterxhunter',
  shingekinokyojin: 'lattaquedestitans',
  attackontitan: 'lattaquedestitans',
  demonslayer: 'kimetsunoyaiba',
  dragonballz: 'dbz',
}
function answerKey(text: string) {
  const key = wordKey(text)
  return Object.hasOwn(aliases, key) ? aliases[key] : key
}
export const matchesWord = (input: string, target: string) =>
  !!target && answerKey(input) === answerKey(target)

export function pairKey(pair: Pair) {
  return JSON.stringify(pair.map(answerKey).sort())
}

// Le MJ écrit soit une paire orientée (groupe, imposteur), soit un mot et une case vide.
// Les doublons sont recherchés uniquement dans sa liste, indépendamment du dictionnaire.
export function masterListError(value: unknown, near: boolean): string {
  if (!Array.isArray(value) || !value.length) return 'Ajoute au moins un mot avant le tirage.'
  if (value.length > MAX_PAIRS) return 'La liste est pleine.'
  const keys = new Set<string>()
  for (const pair of value) {
    if (!Array.isArray(pair) || pair.length !== 2 || (!near && pair[1] !== ''))
      return 'Vérifie le format de la liste.'
    for (const word of near ? pair : [pair[0]]) {
      if (
        typeof word !== 'string' ||
        word.length < 2 ||
        word.length > MAX_MASTER_WORD ||
        word !== cleanWord(word) ||
        !/[\p{L}\p{N}]/u.test(word) ||
        /[\p{Cc}\p{Cf}]/u.test(word)
      )
        return 'Chaque mot doit contenir de 2 à 30 caractères et au moins une lettre ou un chiffre.'
    }
    if (near && matchesWord(pair[0], pair[1])) return 'Choisis deux mots différents.'
    const key = pairKey([pair[0], pair[1]])
    if (keys.has(key))
      return near ? 'Cette paire est déjà dans ta liste.' : 'Ce mot est déjà dans ta liste.'
    keys.add(key)
  }
  return ''
}

function invalidWord(pair: Pair) {
  if (pair.some((word) => !/[\p{L}\p{N}]/u.test(word)))
    return 'Saisis deux mots contenant chacun une lettre ou un chiffre.'
  if (pair.some((word) => word.length > MAX_WORD || /[\p{Cc}\p{Cf}]/u.test(word)))
    return 'Utilise au maximum ' + MAX_WORD + ' caractères lisibles par mot.'
  if (matchesWord(pair[0], pair[1])) return 'Choisis deux mots différents.'
  return ''
}

export function pairError(pair: Pair, existing: Pair[], book: Book) {
  if (existing.length >= MAX_PAIRS) return 'La liste est pleine.'
  const error = invalidWord(pair)
  if (error) return error
  const key = pairKey(pair)
  if (existing.some((p) => pairKey(p) === key)) return 'Cette paire est déjà dans ta liste.'
  if (book.categories.some((c) => c.paires.some((p) => pairKey(p) === key)))
    return 'Cette paire existe déjà dans le dictionnaire.'
  return ''
}

export function validPairs(value: unknown, book: Book): value is Pair[] {
  if (!Array.isArray(value) || value.length > MAX_PAIRS) return false
  if (!value.length) return true
  const used = new Set(book.categories.flatMap((c) => c.paires.map(pairKey)))
  for (const item of value) {
    if (
      !Array.isArray(item) ||
      item.length !== 2 ||
      !item.every((w) => typeof w === 'string' && w.length <= MAX_WORD && w === cleanWord(w))
    )
      return false
    const pair: Pair = [item[0], item[1]]
    const key = pairKey(pair)
    if (used.has(key) || invalidWord(pair)) return false
    used.add(key)
  }
  return true
}
