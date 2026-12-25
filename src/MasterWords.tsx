import { useRef, useState } from 'react'
import { ArrowRight, Plus, Shuffle, Trash2 } from 'lucide-react'
import type { View } from '../shared/game'
import { cleanWord, masterListError, MAX_MASTER_WORD, MAX_PAIRS, type Pair } from '../shared/words'
import { readJson, saved } from './storage'
import type { Run } from './useGame'

type Draft = { pairs: Pair[]; entry: Pair }

function readDraft(key: string, near: boolean): Draft {
  const draft = readJson<Draft>(key)
  const pairs = draft && !masterListError(draft.pairs, near) ? draft.pairs : []
  const entry = draft?.entry
  if (
    pairs.length < MAX_PAIRS &&
    Array.isArray(entry) &&
    entry.length === 2 &&
    entry.every((word) => typeof word === 'string' && word.length <= MAX_MASTER_WORD) &&
    (near || !entry[1])
  )
    return { pairs, entry }
  return { pairs, entry: ['', ''] }
}

type Props = { v: View } & ({ run: Run; close?: never } | { close: () => void; run?: never })

export function MasterWords({ v, run, close }: Props) {
  const near = v.settings.near
  const key = 'imposteur.mj.' + v.me + (near ? '.pair' : '.solo')
  const [{ pairs, entry }, setDraft] = useState(() => readDraft(key, near))
  const [error, warn] = useState('')
  const first = useRef<HTMLInputElement>(null)
  const pending = entry.some((word) => word.trim())
  function update(pairs: Pair[], entry: Pair) {
    const draft = { pairs, entry }
    setDraft(draft)
    // L'hôte peut lancer la partie alors que le MJ écrit encore dans le salon.
    saved(key, JSON.stringify(draft))
    warn('')
  }
  function submit(draw: boolean) {
    const pair: Pair = [cleanWord(entry[0]), cleanWord(entry[1])]
    const next = pending ? [pair, ...pairs] : pairs
    const problem = masterListError(next, near)
    if (problem) {
      warn(problem)
      first.current?.focus()
      return
    }
    update(next, ['', ''])
    if (!draw) first.current?.focus()
    else if (run) run({ type: 'choose', pairs: next })
    else close()
  }
  return (
    <div className="stack">
      <section className="custom stack">
        <div className="row">
          <strong>{near ? 'Mes paires' : 'Mes mots'}</strong>
          <small>
            {pairs.length} / {MAX_PAIRS}
          </small>
        </div>
        <p>
          Le tirage se fait uniquement dans ta liste privée.{' '}
          {near
            ? 'Le premier mot va au groupe, le second à l’imposteur.'
            : 'Mister White ne reçoit aucun mot.'}
        </p>
        {pairs.length < MAX_PAIRS && (
          <form
            className="stack tight"
            onSubmit={(e) => {
              e.preventDefault()
              if (pending) submit(false)
            }}
          >
            <div className={near ? 'pairFields' : ''}>
              <label>
                Mot du groupe
                <input
                  ref={first}
                  maxLength={MAX_MASTER_WORD}
                  autoComplete="off"
                  placeholder="Lune"
                  value={entry[0]}
                  onChange={(e) => update(pairs, [e.target.value, entry[1]])}
                />
              </label>
              {near && (
                <>
                  <ArrowRight size={17} aria-hidden />
                  <label>
                    Mot de l’imposteur
                    <input
                      maxLength={MAX_MASTER_WORD}
                      autoComplete="off"
                      placeholder="Soleil"
                      value={entry[1]}
                      onChange={(e) => update(pairs, [entry[0], e.target.value])}
                    />
                  </label>
                </>
              )}
            </div>
            <button type="submit" className="addPair" disabled={!pending}>
              <Plus size={19} /> {near ? 'Ajouter la paire' : 'Ajouter le mot'}
            </button>
          </form>
        )}
        {error && (
          <p role="alert" className="pairError">
            {error}
          </p>
        )}
        {!!pairs.length && (
          <div className="pairList">
            {pairs.map(([word, other], i) => (
              <div
                key={JSON.stringify([word, other])}
                className={near ? 'pairLine' : 'pairLine solo'}
              >
                <b>{word}</b>
                {near && (
                  <>
                    <ArrowRight size={15} aria-hidden />
                    <b>{other}</b>
                  </>
                )}
                <button
                  type="button"
                  aria-label={'Supprimer ' + word + (near ? ' et ' + other : '')}
                  onClick={() =>
                    update(
                      pairs.filter((_, index) => index !== i),
                      entry,
                    )
                  }
                >
                  <Trash2 size={17} />
                </button>
              </div>
            ))}
          </div>
        )}
        <p>
          De 2 à {MAX_MASTER_WORD} caractères par mot. Ta liste reste dans cet onglet pour la
          revanche.
        </p>
      </section>
      <button
        className="primary"
        type="button"
        disabled={!pending && !pairs.length && !!run}
        onClick={() => (!pending && close ? close() : submit(true))}
      >
        {run ? (
          <>
            <Shuffle size={20} /> Tirer au sort et distribuer
          </>
        ) : (
          'Terminer'
        )}
      </button>
    </div>
  )
}
