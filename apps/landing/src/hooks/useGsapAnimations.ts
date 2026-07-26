import { useEffect, useRef } from 'react'

export function useGsapAnimations() {
  const heroRef = useRef<HTMLElement>(null)
  const cardTopRef = useRef<HTMLDivElement>(null)
  const cardMiddleRef = useRef<HTMLDivElement>(null)
  const cardBottomRef = useRef<HTMLDivElement>(null)
  const bentoRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let cancelled = false
    const pressHandlers = new Map<Element, { down: () => void; up: () => void }>()
    let revertContext: (() => void) | undefined
    let killScrollTriggers: (() => void) | undefined

    void (async () => {
      const [{ default: gsap }, { ScrollTrigger }] = await Promise.all([
        import('gsap'),
        import('gsap/ScrollTrigger'),
      ])

      if (cancelled) return

      gsap.registerPlugin(ScrollTrigger)

      const ctx = gsap.context(() => {
        gsap.from('.gsap-fade', {
          y: -20,
          duration: 0.8,
          ease: 'power2.out',
        })
        gsap.from('.gsap-hero', {
          y: 30,
          duration: 0.8,
          stagger: 0.15,
          ease: 'power3.out',
          delay: 0.2,
        })
        gsap.from('.stack-card', {
          scale: 0.8,
          duration: 0.8,
          stagger: 0.1,
          ease: 'back.out(1.5)',
          delay: 0.4,
        })

        const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

        if (!prefersReducedMotion) {
          gsap.utils.toArray<HTMLElement>('.gsap-reveal').forEach((el) => {
            gsap.from(el, {
              autoAlpha: 0,
              y: 48,
              duration: 0.75,
              ease: 'power3.out',
              immediateRender: false,
              scrollTrigger: {
                trigger: el,
                start: 'top 88%',
                once: true,
              },
            })
          })

          gsap.utils.toArray<HTMLElement>('.gsap-pricing-card').forEach((el) => {
            gsap.from(el, {
              autoAlpha: 0,
              y: 64,
              scale: 0.94,
              duration: 0.9,
              ease: 'back.out(1.25)',
              immediateRender: false,
              scrollTrigger: {
                trigger: el,
                start: 'top 86%',
                once: true,
                onEnter: () => {
                  gsap.from(el.querySelectorAll('.pricing-feature'), {
                    x: -16,
                    autoAlpha: 0,
                    duration: 0.55,
                    stagger: 0.07,
                    delay: 0.25,
                    ease: 'power2.out',
                    overwrite: true,
                  })
                },
              },
            })
          })
        }

        if (heroRef.current && cardTopRef.current && cardMiddleRef.current && cardBottomRef.current) {
          gsap
            .timeline({
              scrollTrigger: {
                trigger: heroRef.current,
                start: 'top top',
                end: 'bottom center',
                scrub: 1,
              },
            })
            .to(cardTopRef.current, { x: 60, y: -30, rotation: 15, ease: 'none' }, 0)
            .to(cardMiddleRef.current, { x: -20, y: 10, rotation: -10, ease: 'none' }, 0)
            .to(cardBottomRef.current, { x: -80, y: 40, rotation: -25, ease: 'none' }, 0)
        }

        gsap.utils.toArray<HTMLElement>('.float-anim').forEach((el, i) => {
          gsap.to(el, {
            y: '-=10',
            x: '+=5',
            rotation: '+=2',
            duration: 2.5 + i,
            repeat: -1,
            yoyo: true,
            ease: 'sine.inOut',
          })
        })

        gsap.utils.toArray<HTMLElement>('.float-anim-alt').forEach((el, i) => {
          gsap.to(el, {
            y: '+=10',
            x: '-=5',
            rotation: '-=2',
            duration: 3 + i,
            repeat: -1,
            yoyo: true,
            ease: 'sine.inOut',
          })
        })

        document.querySelectorAll('.gsap-press-btn').forEach((btn) => {
          const down = () => gsap.to(btn, { scale: 0.9, duration: 0.1 })
          const up = () => gsap.to(btn, { scale: 1, duration: 0.3, ease: 'back.out(2)' })
          btn.addEventListener('mousedown', down)
          btn.addEventListener('mouseup', up)
          pressHandlers.set(btn, { down, up })
        })
      })

      revertContext = () => ctx.revert()
      ScrollTrigger.refresh()
      killScrollTriggers = () => ScrollTrigger.getAll().forEach((trigger) => trigger.kill())
    })()

    return () => {
      cancelled = true
      pressHandlers.forEach(({ down, up }, btn) => {
        btn.removeEventListener('mousedown', down)
        btn.removeEventListener('mouseup', up)
      })
      revertContext?.()
      killScrollTriggers?.()
    }
  }, [])

  return { heroRef, cardTopRef, cardMiddleRef, cardBottomRef, bentoRef }
}
