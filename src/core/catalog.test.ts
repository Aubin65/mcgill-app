import { describe, expect, it } from 'vitest'
import { EXERCISE_ORDER, VARIANTS } from './catalog.ts'
import { emptyHistory, normalizeVideoLink, setVideoLink } from './history.ts'

describe('catalogue', () => {
  it('chaque variante a 2 ou 3 consignes clés et un identifiant unique', () => {
    const all = EXERCISE_ORDER.flatMap((e) => VARIANTS[e])
    expect(all).toHaveLength(10)
    for (const variant of all) expect(variant.cues.length).toBeGreaterThanOrEqual(2)
    for (const variant of all) expect(variant.cues.length).toBeLessThanOrEqual(3)
    expect(new Set(all.map((v) => v.id)).size).toBe(all.length)
  })
})

describe('liens vidéo', () => {
  it('ajout, modification et suppression par variante', () => {
    let history = setVideoLink(emptyHistory(), 'genoux', ' https://example.com/side-plank ')
    expect(history.videoLinks).toEqual({ genoux: 'https://example.com/side-plank' })

    history = setVideoLink(history, 'genoux', 'https://example.com/autre')
    expect(history.videoLinks).toEqual({ genoux: 'https://example.com/autre' })

    expect(setVideoLink(history, 'genoux', '').videoLinks).toEqual({})
    expect(setVideoLink(history, 'genoux', null).videoLinks).toEqual({})
  })

  it("n'accepte que des adresses http(s)", () => {
    expect(normalizeVideoLink('javascript:alert(1)')).toBeNull()
    expect(normalizeVideoLink('pas une adresse')).toBeNull()
    expect(normalizeVideoLink('http://example.com/v')).toBe('http://example.com/v')
  })
})
