/** Effets fugaces de l'arène : des nœuds posés à la main sur un calque, animés par le navigateur puis retirés. */

export type Point = { x: number; y: number }

const between = (min: number, max: number) => min + Math.random() * (max - min)

/** Éclats projetés depuis `at` : le ballon crève, la patate saute. `force` : 1 pour une explosion, moins pour une étincelle. */
export function burst(layer: HTMLElement, at: Point, colors: readonly string[], count: number, force = 1) {
  for (let i = 0; i < count; i += 1) {
    const node = document.createElement('i')
    const size = between(5, 13) * Math.sqrt(force)
    node.style.width = `${size}px`
    node.style.height = `${size}px`
    node.style.background = colors[i % colors.length]
    node.style.borderRadius = i % 3 ? '50%' : '3px'
    const angle = Math.random() * 2 * Math.PI
    const reach = between(40, 190) * force
    const dx = Math.cos(angle) * reach
    const dy = Math.sin(angle) * reach
    layer.append(node)
    const animation = node.animate(
      [
        { transform: `translate(${at.x}px, ${at.y}px) scale(1)`, opacity: 1 },
        { transform: `translate(${at.x + dx * 0.8}px, ${at.y + dy * 0.8}px) scale(.9)`, opacity: 1, offset: 0.5 },
        { transform: `translate(${at.x + dx}px, ${at.y + dy + 46 * force}px) scale(.4)`, opacity: 0 },
      ],
      { duration: between(380, 760), easing: 'cubic-bezier(.1,.7,.4,1)', fill: 'both' }
    )
    animation.onfinish = () => node.remove()
    animation.oncancel = () => node.remove()
  }
}

/** Une bouffée de poussière : un pion qui saute, un tabouret qui tombe. */
export function puff(layer: HTMLElement, at: Point, color: string, count: number, force = 1) {
  for (let i = 0; i < count; i += 1) {
    const node = document.createElement('i')
    const size = between(8, 20) * force
    node.style.width = `${size}px`
    node.style.height = `${size}px`
    node.style.margin = `${-size / 2}px`
    node.style.background = color
    node.style.borderRadius = '50%'
    const dx = between(-34, 34) * force
    const dy = between(-22, 10) * force
    layer.append(node)
    const animation = node.animate(
      [
        { transform: `translate(${at.x}px, ${at.y}px) scale(1)`, opacity: 0.6 },
        { transform: `translate(${at.x + dx}px, ${at.y + dy}px) scale(2.4)`, opacity: 0 },
      ],
      { duration: between(350, 700), easing: 'cubic-bezier(.1,.7,.4,1)', fill: 'both' }
    )
    animation.onfinish = () => node.remove()
    animation.oncancel = () => node.remove()
  }
}
