// Illustrations schématiques des variantes : un personnage en traits, dessiné en SVG
// directement dans l'app (donc disponibles hors ligne).

type Point = [number, number]

const BODY = '#e2e8f0'
const ACCENT = '#22c55e'
const GROUND = '#334155'

function Limb({ points, color = BODY }: { points: Point[]; color?: string }) {
  return (
    <polyline
      points={points.map((p) => p.join(',')).join(' ')}
      fill="none"
      stroke={color}
      stroke-width="6"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
  )
}

/** La tête, dans le prolongement du tronc (de la hanche vers l'épaule). */
function Head({ shoulder, hip, lift = 0 }: { shoulder: Point; hip: Point; lift?: number }) {
  const dx = shoulder[0] - hip[0]
  const dy = shoulder[1] - hip[1]
  const length = Math.hypot(dx, dy)
  const cx = shoulder[0] + (dx / length) * 15
  const cy = shoulder[1] + (dy / length) * 15 - lift
  return (
    <>
      <Limb points={[shoulder, [cx, cy]]} />
      <circle cx={cx} cy={cy} r="9" fill={BODY} />
    </>
  )
}

function CurlUp({ elbowsUp, breath }: { elbowsUp: boolean; breath: boolean }) {
  const shoulder: Point = [64, 86]
  const hip: Point = [130, 98]
  return (
    <>
      <Head shoulder={shoulder} hip={hip} lift={8} />
      <Limb points={[shoulder, hip]} />
      <Limb points={[hip, [158, 70], [182, 101]]} />
      <Limb points={[hip, [208, 101]]} />
      <Limb points={[shoulder, elbowsUp ? [84, 76] : [86, 101], [116, 100]]} color={elbowsUp ? ACCENT : BODY} />
      {breath ? (
        <path d="M84 60 q6 -8 12 0 t12 0 t12 0" fill="none" stroke={ACCENT} stroke-width="3" stroke-linecap="round" />
      ) : null}
    </>
  )
}

function SidePlank({ variant }: { variant: 'genoux' | 'pieds-decales' | 'pieds-empiles' | 'rotation' }) {
  const shoulder: Point = [56, 60]
  const elbow: Point = [52, 104]
  if (variant === 'genoux') {
    const hip: Point = [112, 86]
    return (
      <>
        <Head shoulder={shoulder} hip={hip} />
        <Limb points={[elbow, shoulder]} />
        <Limb points={[elbow, [84, 104]]} />
        <Limb points={[shoulder, hip]} />
        <Limb points={[hip, [162, 102], [190, 90]]} />
        <Limb points={[shoulder, [88, 80]]} />
      </>
    )
  }
  const hip: Point = [128, 86]
  const stacked = variant !== 'pieds-decales'
  return (
    <>
      <Head shoulder={shoulder} hip={hip} />
      <Limb points={[elbow, shoulder]} />
      <Limb points={[elbow, [84, 104]]} />
      <Limb points={[shoulder, hip]} />
      {stacked ? (
        <>
          <Limb points={[hip, [210, 103]]} />
          <Limb points={[hip, [210, 96]]} color={variant === 'pieds-empiles' ? ACCENT : BODY} />
        </>
      ) : (
        <>
          <Limb points={[hip, [198, 104]]} />
          <Limb points={[hip, [218, 104]]} color={ACCENT} />
        </>
      )}
      {stacked ? <Limb points={[shoulder, [74, 54], [62, 60]]} /> : <Limb points={[shoulder, [92, 78]]} />}
      {variant === 'rotation' ? (
        <path
          d="M96 36 a34 18 0 1 1 -2 40"
          fill="none"
          stroke={ACCENT}
          stroke-width="3"
          stroke-linecap="round"
          marker-end="url(#arrow)"
        />
      ) : null}
    </>
  )
}

function BirdDog({ variant }: { variant: 'bras-jambe-tendus' | 'poing-serre' | 'petits-carres' }) {
  const shoulder: Point = [64, 70]
  const hip: Point = [140, 72]
  const hand: Point = [12, 66]
  const foot: Point = [222, 66]
  return (
    <>
      <Head shoulder={shoulder} hip={hip} lift={4} />
      <Limb points={[shoulder, hip]} />
      <Limb points={[shoulder, [64, 104]]} />
      <Limb points={[hip, [140, 104], [176, 104]]} />
      <Limb points={[shoulder, hand]} />
      <Limb points={[hip, foot]} />
      {variant === 'poing-serre' ? (
        <>
          <circle cx={hand[0]} cy={hand[1]} r="7" fill={ACCENT} />
          <Limb points={[foot, [224, 52]]} color={ACCENT} />
        </>
      ) : null}
      {variant === 'petits-carres' ? (
        <>
          <rect x={hand[0] - 9} y={hand[1] - 22} width="16" height="16" fill="none" stroke={ACCENT} stroke-width="3" />
          <rect x={foot[0] - 8} y={foot[1] - 22} width="16" height="16" fill="none" stroke={ACCENT} stroke-width="3" />
        </>
      ) : null}
    </>
  )
}

function Figure({ variantId }: { variantId: string }) {
  switch (variantId) {
    case 'coudes-au-sol':
      return <CurlUp elbowsUp={false} breath={false} />
    case 'coudes-leves':
      return <CurlUp elbowsUp breath={false} />
    case 'respiration-profonde':
      return <CurlUp elbowsUp breath />
    case 'genoux':
    case 'pieds-decales':
    case 'pieds-empiles':
    case 'rotation':
      return <SidePlank variant={variantId} />
    case 'bras-jambe-tendus':
    case 'poing-serre':
    case 'petits-carres':
      return <BirdDog variant={variantId} />
    default:
      return null
  }
}

interface Props {
  variantId: string
  label: string
  small?: boolean
}

export function VariantIllustration({ variantId, label, small = false }: Props) {
  return (
    <svg
      class={`illustration${small ? ' small' : ''}`}
      viewBox="0 0 240 116"
      role="img"
      aria-label={label}
    >
      <defs>
        <marker id="arrow" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M0 0 L10 5 L0 10 z" fill={ACCENT} />
        </marker>
      </defs>
      <line x1="0" y1="110" x2="240" y2="110" stroke={GROUND} stroke-width="3" />
      <Figure variantId={variantId} />
    </svg>
  )
}
