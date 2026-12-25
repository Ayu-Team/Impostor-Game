import { useLayoutEffect, useRef, useState } from 'react'
import { ArrowLeftRight, Check, Plus, Trash2 } from 'lucide-react'
import { pool, type Player, type Settings } from '../shared/game'
import {
  cleanWord,
  MAX_PAIRS,
  MAX_WORD,
  pairError,
  validPairs,
  type Book,
  type Pair,
} from '../shared/words'
import { Choice, Options } from './ui'

const storageKey = 'imposteur.paires.v1'

function readPairs(book: Book): Pair[] {
  try {
    const value = JSON.parse(localStorage.getItem(storageKey) ?? '[]')
    if (Array.isArray(value)) {
      const retained: Pair[] = []
      for (const pair of value) if (validPairs([...retained, pair], book)) retained.push(pair)
      return retained
    }
  } catch {
    /* Le stockage du navigateur peut être désactivé. */
  }
  return []
}

export function GameOptions({
  initial,
  capacity,
  players,
  book,
  online,
  apply,
}: {
  players?: Player[]
  capacity: number
  initial: Settings
  book: Book
  online: boolean
  apply: (settings: Settings) => void
}) {
  const [draft, change] = useState(initial)
  const [tab, selectTab] = useState(0)
  const [pairs, setPairs] = useState<Pair[]>(() =>
    online ? [] : initial.customPairs.length ? initial.customPairs : readPairs(book),
  )
  const [entry, edit] = useState<Pair>(['', ''])
  const [error, warn] = useState('')
  const footer = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    footer.current?.closest('dialog')?.scrollTo(0, 0)
  }, [tab])
  const first = useRef<HTMLInputElement>(null)
  const all = book.categories.map((c) => c.nom)
  const selected = draft.categories
  const included = !!draft.customPairs.length
  const count = pool(draft, book).length
  const pending = !online && entry.some((w) => w.trim())
  const present = players?.filter((p) => !p.away) ?? []
  const canAssign = present.length >= 4
  const unavailable = !!draft.master && (!canAssign || !present.some((p) => p.id === draft.master))
  const select = (categories: string[]) => change({ ...draft, categories })
  const mixed = included && selected.length > 0
  function add() {
    const pair: Pair = [cleanWord(entry[0]), cleanWord(entry[1])]
    const problem = pairError(pair, pairs, book)
    if (problem) {
      warn(problem)
      return
    }
    const next = [pair, ...pairs]
    setPairs(next)
    change({ ...draft, customPairs: next })
    edit(['', ''])
    warn('')
    first.current?.focus()
    first.current?.scrollIntoView({ block: 'center' })
  }
  function save() {
    if (pending) {
      selectTab(1)
      warn('Ajoute la paire en cours ou vide les champs.')
      return
    }
    if (unavailable || (!count && !draft.master)) return
    if (!online) {
      try {
        localStorage.setItem(storageKey, JSON.stringify(pairs))
      } catch {
        /* La liste reste disponible pour la partie. */
      }
    }
    apply(
      online
        ? {
            ...draft,
            customPairs: [],
            categories: draft.master ? initial.categories : draft.categories,
          }
        : draft,
    )
  }
  return (
    <>
      {!draft.master && (
        <Choice
          options={['Partie', online ? 'Catégories' : 'Mots et catégories']}
          index={tab}
          select={selectTab}
        />
      )}
      {tab === 0 ? (
        <>
          {online && players && (
            <div className="roleOption stack tight">
              <label className="include">
                <input
                  type="checkbox"
                  checked={!!draft.master}
                  disabled={!draft.master && !canAssign}
                  onChange={() =>
                    change({
                      ...draft,
                      master: draft.master ? '' : players[0].id,
                      white: draft.white && (!!draft.master || capacity >= 5),
                    })
                  }
                />
                Maître du jeu
              </label>
              {draft.master && (
                <label>
                  Choisir le MJ
                  <select
                    value={draft.master}
                    onChange={(e) => change({ ...draft, master: e.target.value })}
                  >
                    {players.map((p, i) => (
                      <option key={p.id} disabled={!!p.away} value={p.id}>
                        {p.name}
                        {i === 0 ? ' (toi)' : ''}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <p>
                {!canAssign
                  ? 'Il faut au moins 4 personnes connectées, dont le MJ.'
                  : unavailable
                    ? 'Choisis un MJ connecté.'
                    : draft.master
                      ? 'Seule la liste du MJ sert au tirage. Il voit toutes les cartes et ne joue pas.'
                      : 'Sans MJ, les mots viennent des catégories du jeu. Le MJ peut être l’hôte ou un invité.'}
              </p>
            </div>
          )}
          <Options
            capacity={capacity - Number(!!draft.master)}
            settings={draft}
            change={change}
            online={online}
          />
        </>
      ) : (
        <>
          <div>
            <div className="row">
              <strong>Catégories</strong>
              <button type="button" className="textBtn" onClick={() => select(all)}>
                Tout cocher
              </button>
              <button type="button" className="textBtn" onClick={() => select([])}>
                Tout décocher
              </button>
            </div>
            <div className="chips">
              {all.map((name, index) => {
                const active = selected.includes(name)
                return (
                  <button
                    key={name}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      select(active ? selected.filter((c) => c !== name) : [...selected, name])
                    }
                  >
                    {active && <Check size={14} />}
                    {name} ({book.categories[index].paires.length})
                  </button>
                )
              })}
            </div>
          </div>
          {!online && (
            <section className="custom stack">
              <div className="row">
                <strong>Mes paires</strong>
                <small>
                  {pairs.length} / {MAX_PAIRS}
                </small>
              </div>
              <p>
                Associe deux mots proches. En mode « Mot proche », chacun peut être celui du groupe
                ou de l’imposteur.
              </p>
              {pairs.length < MAX_PAIRS && (
                <form
                  className="stack tight"
                  onSubmit={(e) => {
                    e.preventDefault()
                    add()
                  }}
                >
                  <div className="pairFields">
                    <label>
                      Mot
                      <input
                        ref={first}
                        maxLength={MAX_WORD}
                        autoComplete="off"
                        placeholder="Lune"
                        value={entry[0]}
                        onChange={(e) => {
                          edit([e.target.value, entry[1]])
                          warn('')
                        }}
                      />
                    </label>
                    <ArrowLeftRight size={17} aria-hidden />
                    <label>
                      Mot proche
                      <input
                        maxLength={MAX_WORD}
                        autoComplete="off"
                        placeholder="Soleil"
                        value={entry[1]}
                        onChange={(e) => {
                          edit([entry[0], e.target.value])
                          warn('')
                        }}
                      />
                    </label>
                  </div>
                  <button className="addPair" type="submit">
                    <Plus size={19} />
                    Ajouter la paire
                  </button>
                </form>
              )}
              {error && (
                <p role="alert" className="pairError">
                  {error}
                </p>
              )}
              {!!pairs.length && (
                <>
                  <label className="include">
                    <input
                      type="checkbox"
                      checked={included}
                      onChange={() => change({ ...draft, customPairs: included ? [] : pairs })}
                    />
                    Inclure mes paires dans le tirage
                  </label>
                  <div className="pairList" aria-label="Paires enregistrées">
                    {pairs.map(([a, b], i) => (
                      <div className="pairLine" key={JSON.stringify([a, b])}>
                        <b>{a}</b>
                        <ArrowLeftRight size={15} />
                        <b>{b}</b>
                        <button
                          type="button"
                          aria-label={'Supprimer ' + a + ' et ' + b}
                          onClick={() => {
                            const next = pairs.filter((_, index) => index !== i)
                            setPairs(next)
                            warn('')
                            if (included) change({ ...draft, customPairs: next })
                          }}
                        >
                          <Trash2 size={17} />
                        </button>
                      </div>
                    ))}
                  </div>
                </>
              )}
              <p>« Appliquer » enregistre la liste sur cet appareil.</p>
            </section>
          )}
        </>
      )}
      <div ref={footer} className="optionsFooter">
        {!draft.master && (tab === 1 || !count) && (
          <p role="status">
            {count === 0
              ? online
                ? 'Choisis au moins une catégorie.'
                : 'Choisis au moins une catégorie ou une paire.'
              : count === 1
                ? '1 paire en jeu'
                : count + ' paires en jeu'}
            {mixed ? ' dont ' + pairs.length + ' à toi' : ''}
          </p>
        )}
        <button
          type="button"
          className="primary"
          onClick={save}
          disabled={unavailable || (!count && !draft.master)}
        >
          Appliquer
        </button>
      </div>
    </>
  )
}
