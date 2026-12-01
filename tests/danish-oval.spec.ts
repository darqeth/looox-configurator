import { test, expect } from '@playwright/test'
import { danishOvalVorm, danishOvalPath } from '../src/lib/danish-oval'

// Controlewaarden uit "Danish Oval - opbouw en factoren" (model van de spiegelplaat), in mm.
test.describe('Danish Oval vorm', () => {
  const tabel: [number, number, number, number, number, number][] = [
    // B, H, spacing, radius, boog boven/onder, boog links/rechts
    [1200, 800, 56, 84, 3148, 1355],
    [800, 1200, 56, 84, 1355, 3148],
    [1000, 700, 49, 73.5, 2494, 1186],
    [1600, 900, 63, 94.5, 5003, 1519],
    [600, 600, 42, 63, 1026, 1026],
  ]
  for (const [B, H, s, r, boven, zij] of tabel) {
    test(`${B} x ${H}: spacing, radius en boogstralen`, () => {
      const v = danishOvalVorm(B, H)!
      expect(v.spacing).toBeCloseTo(s, 6)
      expect(v.radius).toBeCloseTo(r, 6)
      expect(Math.abs(v.boogBoven - boven)).toBeLessThan(1)
      expect(Math.abs(v.boogZij - zij)).toBeLessThan(1)
    })
  }

  test('controlepunten bij 1200 x 800', () => {
    const v = danishOvalVorm(1200, 800)!
    expect(v.eindBoven.x).toBeCloseTo(101.3, 0)
    expect(v.eindBoven.y).toBeCloseTo(39.7, 0)
    expect(v.eindZij.x).toBeCloseTo(32.7, 0)
    expect(v.eindZij.y).toBeCloseTo(104.3, 0)
    expect(v.hoekMidden.x).toBeCloseTo(114.6, 0)
    expect(v.hoekMidden.y).toBeCloseTo(122.7, 0)
  })

  test('elke maat binnen de grenzen van de configurator geeft een vorm', () => {
    for (let B = 40; B <= 300; B += 13) for (let H = 40; H <= 300; H += 13) {
      const v = danishOvalVorm(B, H)
      expect(v, `${B} x ${H}`).not.toBeNull()
      // De contour blijft binnen de glasmaat
      expect(v!.eindBoven.y).toBeGreaterThan(0)
      expect(v!.eindZij.x).toBeGreaterThan(0)
      expect(v!.eindBoven.x).toBeLessThan(B / 2)
      expect(v!.eindZij.y).toBeLessThan(H / 2)
    }
  })

  test('pad is schaalvast en gesloten', () => {
    expect(danishOvalPath(0, 0, 120, 80)).toMatch(/^M .* Z$/)
    expect(danishOvalPath(0, 0, 0, 0)).toMatch(/Z$/)
  })
})

import { calcTotalPrice, isPrijsOpAanvraag, lightTypesForShape, danishOvalRondomTeKlein, EXTRA_OPTIONS, DIRECT_LIGHT_POSITIONS, INDIRECT_LIGHT_POSITIONS } from '../src/lib/configurator-config'
import { isMmsAllowed } from '../src/lib/mms'
import { projectRegel } from '../src/lib/project'

test.describe('Danish Oval in de configurator', () => {
  const basis = {
    shape: 'danish-oval' as const, width: 120, height: 80, diameter: null, organicSizeKey: null,
    glasKleur: 'helder' as const, directPosition: 'geen', directType: null, indirectPosition: 'geen', indirectType: null,
    selectedOptions: [] as string[],
  }

  test('prijs op aanvraag, net als de vorm op aanvraag', () => {
    expect(isPrijsOpAanvraag('danish-oval')).toBe(true)
    expect(isPrijsOpAanvraag('op-aanvraag')).toBe(true)
    expect(isPrijsOpAanvraag('rechthoek')).toBe(false)
    expect(isPrijsOpAanvraag(undefined)).toBe(false)
    expect(isMmsAllowed('danish-oval')).toBe(false)
  })

  test('glas telt voor 0, opties rekenen als bij rechthoek', () => {
    const kaal = calcTotalPrice(basis)
    expect(kaal).toBe(calcTotalPrice({ ...basis, width: 200, height: 150 })) // geen glasprijs, dus maat maakt niet uit
    const rechthoek = (o: Partial<typeof basis>) => calcTotalPrice({ ...basis, ...o, shape: 'rechthoek' }) - calcTotalPrice({ ...basis, shape: 'rechthoek' })
    const danish = (o: Partial<typeof basis>) => calcTotalPrice({ ...basis, ...o }) - kaal
    const licht = { indirectPosition: 'rondom', indirectType: '3000k' as const }
    expect(danish(licht as never)).toBe(rechthoek(licht as never))
    expect(danish({ selectedOptions: ['verwarming'] })).toBe(rechthoek({ selectedOptions: ['verwarming'] }))
  })

  test('opties van rechthoek, zonder frame, schuine zijden en afgeronde hoeken', () => {
    const ids = EXTRA_OPTIONS.filter((o) => o.shapes.includes('danish-oval')).map((o) => o.id)
    expect(ids).toEqual(expect.arrayContaining(['verwarming', 'makeup-spiegel', 'bluetooth-speaker', 'digitale-klok', 'kraangat']))
    for (const nee of ['frame-in-kleur', 'schuine-zijden', 'afgeronde-hoeken']) expect(ids).not.toContain(nee)
  })

  test('verlichting: alleen indirect rondom, geen RGB+W', () => {
    expect(DIRECT_LIGHT_POSITIONS['danish-oval']).toEqual([])
    expect(INDIRECT_LIGHT_POSITIONS['danish-oval']).toEqual(['geen', 'rondom'])
    expect(lightTypesForShape('danish-oval')).toEqual(['3000k', '4000k', 'cct'])
  })

  test('lichtbaan rondom alleen vanaf 70 x 70 cm', () => {
    expect(danishOvalRondomTeKlein('danish-oval', 70, 70)).toBe(false)
    expect(danishOvalRondomTeKlein('danish-oval', 140, 69)).toBe(true)
    expect(danishOvalRondomTeKlein('danish-oval', 60, 120)).toBe(true)
    expect(danishOvalRondomTeKlein('rechthoek', 40, 40)).toBe(false)
  })

  test('projectregel is op aanvraag en telt niet mee', () => {
    const r = projectRegel({ id: 'x', name: 'n', total_price: 500, status: 'saved', width: 120, height: 80, selected_options: { shape: 'danish-oval', quantity: 2 } } as never)
    expect(r.opAanvraag).toBe(true)
  })
})
