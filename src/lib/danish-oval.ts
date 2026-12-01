// Danish Oval: rechthoek met vier bolle zijden en afgeronde hoeken.
// Opbouw volgens het model van de spiegelplaat (DriveWorks):
//   spacing s    = 7 %   van de kortste zijde
//   hoekradius r = 10,5 % van de kortste zijde
// Elke bolle zijde raakt de buitenrand in het midden van die zijde. Aan het
// uiteinde wijst de raaklijn van de boog naar het spacingpunt op de ANDERE rand
// van die hoek (op s van de hoek). De hoekafronding met radius r sluit aan beide
// bogen aan, precies in die uiteinden. De boogstralen volgen daaruit.
// De glasmaat B x H is de buitenmaat. Eenheid maakt niet uit (mm, cm of pixels).

export const DANISH_OVAL_SPACING_FACTOR = 0.07
export const DANISH_OVAL_RADIUS_FACTOR = 0.105

export interface DanishOvalVorm {
  spacing: number
  radius: number
  /** Boogstraal van de boven- en onderzijde */
  boogBoven: number
  /** Boogstraal van de linker- en rechterzijde */
  boogZij: number
  /** Einde van de bovenboog in de hoek linksboven (x naar rechts, y naar beneden) */
  eindBoven: { x: number; y: number }
  /** Einde van de zijboog in de hoek linksboven */
  eindZij: { x: number; y: number }
  /** Middelpunt van de hoekafronding linksboven */
  hoekMidden: { x: number; y: number }
}

type Punt = { x: number; y: number }

/** Raakpunt vanuit punt p aan de cirkel (m, R); kant kiest welke van de twee. */
function raakpunt(p: Punt, m: Punt, R: number, kant: 1 | -1): Punt | null {
  const dx = p.x - m.x
  const dy = p.y - m.y
  const d = Math.hypot(dx, dy)
  if (!(d > R)) return null
  const ux = dx / d
  const uy = dy / d
  const a = R / d
  const b = Math.sqrt(1 - a * a) * kant
  return { x: m.x + R * (a * ux - b * uy), y: m.y + R * (a * uy + b * ux) }
}

/** Verschil tussen de twee middelpunten van de hoekafronding; nul = de vorm sluit. */
function hoek(B: number, H: number, s: number, r: number, R1: number, R2: number) {
  const m1 = { x: B / 2, y: R1 }
  const m2 = { x: R2, y: H / 2 }
  const t1 = raakpunt({ x: 0, y: s }, m1, R1, 1)
  const t2 = raakpunt({ x: s, y: 0 }, m2, R2, -1)
  if (!t1 || !t2) return null
  const f1 = { x: t1.x + (r * (m1.x - t1.x)) / R1, y: t1.y + (r * (m1.y - t1.y)) / R1 }
  const f2 = { x: t2.x + (r * (m2.x - t2.x)) / R2, y: t2.y + (r * (m2.y - t2.y)) / R2 }
  return { t1, t2, f1, fx: f1.x - f2.x, fy: f1.y - f2.y }
}

/**
 * Rekent de vorm uit voor een glasmaat. Geeft null als de maat geen geldige
 * vorm oplevert; de aanroeper valt dan terug op een gewone afgeronde rechthoek.
 */
export function danishOvalVorm(B: number, H: number): DanishOvalVorm | null {
  if (!(B > 0) || !(H > 0)) return null
  const kort = Math.min(B, H)
  const s = kort * DANISH_OVAL_SPACING_FACTOR
  const r = kort * DANISH_OVAL_RADIUS_FACTOR

  // Startwaarde: iets krapper dan de boog door het midden van de zijde en het spacingpunt
  let R1 = 0.9 * (B / 2) ** 2 / (2 * s)
  let R2 = 0.9 * (H / 2) ** 2 / (2 * s)

  for (let i = 0; i < 60; i++) {
    const f = hoek(B, H, s, r, R1, R2)
    if (!f) return null
    if (Math.hypot(f.fx, f.fy) < kort * 1e-10) {
      return { spacing: s, radius: r, boogBoven: R1, boogZij: R2, eindBoven: f.t1, eindZij: f.t2, hoekMidden: f.f1 }
    }
    // Newton met een numerieke afgeleide
    const h1 = R1 * 1e-6
    const h2 = R2 * 1e-6
    const a = hoek(B, H, s, r, R1 + h1, R2)
    const b = hoek(B, H, s, r, R1, R2 + h2)
    if (!a || !b) return null
    const j11 = (a.fx - f.fx) / h1
    const j21 = (a.fy - f.fy) / h1
    const j12 = (b.fx - f.fx) / h2
    const j22 = (b.fy - f.fy) / h2
    const det = j11 * j22 - j12 * j21
    if (!Number.isFinite(det) || det === 0) return null
    const d1 = (f.fx * j22 - f.fy * j12) / det
    const d2 = (f.fy * j11 - f.fx * j21) / det
    // Stap halveren tot de vorm geldig blijft en de fout kleiner wordt
    const fout = Math.hypot(f.fx, f.fy)
    let stap = 1
    let gevonden = false
    for (let k = 0; k < 40; k++, stap /= 2) {
      const n1 = R1 - d1 * stap
      const n2 = R2 - d2 * stap
      if (!(n1 > 0) || !(n2 > 0)) continue
      const g = hoek(B, H, s, r, n1, n2)
      if (g && Math.hypot(g.fx, g.fy) < fout) { R1 = n1; R2 = n2; gevonden = true; break }
    }
    if (!gevonden) return null
  }
  return null
}

const n = (v: number) => Number(v.toFixed(3))

/**
 * SVG-pad van de contour, met de linkerbovenhoek van de omhullende rechthoek
 * op (x, y). Werkt in elke eenheid, dus ook direct in schermpixels.
 */
export function danishOvalPath(x: number, y: number, B: number, H: number): string {
  const v = danishOvalVorm(B, H)
  if (!v) {
    // Vangnet: afgeronde rechthoek met dezelfde hoekradius
    const r = Math.max(0, Math.min(B, H) * DANISH_OVAL_RADIUS_FACTOR)
    return `M ${n(x + r)},${n(y)} H ${n(x + B - r)} A ${n(r)},${n(r)} 0 0 1 ${n(x + B)},${n(y + r)} V ${n(y + H - r)} A ${n(r)},${n(r)} 0 0 1 ${n(x + B - r)},${n(y + H)} H ${n(x + r)} A ${n(r)},${n(r)} 0 0 1 ${n(x)},${n(y + H - r)} V ${n(y + r)} A ${n(r)},${n(r)} 0 0 1 ${n(x + r)},${n(y)} Z`
  }
  const { boogBoven: R1, boogZij: R2, radius: r, eindBoven: a, eindZij: b } = v
  const boog = (R: number, px: number, py: number) => `A ${n(R)},${n(R)} 0 0 1 ${n(x + px)},${n(y + py)}`
  return [
    `M ${n(x + a.x)},${n(y + a.y)}`,
    boog(R1, B - a.x, a.y),
    boog(r, B - b.x, b.y),
    boog(R2, B - b.x, H - b.y),
    boog(r, B - a.x, H - a.y),
    boog(R1, a.x, H - a.y),
    boog(r, b.x, H - b.y),
    boog(R2, b.x, b.y),
    boog(r, a.x, a.y),
    'Z',
  ].join(' ')
}
