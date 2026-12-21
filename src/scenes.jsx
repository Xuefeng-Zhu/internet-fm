import React, { useEffect, useRef } from 'react'

// Low-resolution artwork drawn directly on the receiver's display.
function paint(c, scene, tide, level) {
  let seed = 35
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const pick = (a) => a[Math.floor(rand() * a.length)]
  const box = (x, y, w, h, color) => {
    c.fillStyle = color
    c.fillRect(Math.floor(x), Math.floor(y), Math.ceil(w), Math.ceil(h))
  }
  const line = (x, y, X, Y, color, width = 1) => {
    const n = Math.max(Math.abs(x - X), Math.abs(y - Y), 1)
    for (let i = 0; i <= n; i++) box(x + ((X - x) * i) / n, y + ((Y - y) * i) / n, width, width, color)
  }
  const circle = (x, y, r, color) => {
    for (let i = -r; i <= r; i++) {
      const w = Math.round(Math.sqrt(r * r - i * i))
      box(x - w, y + i, w * 2 + 1, 1, color)
    }
  }
  const grad = (y, h, ...colors) => {
    let g = c.createLinearGradient(0, y, 0, y + h)
    colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v))
    box(0, y, 320, h, g)
  }
  const sea = scene === 'sea',
    alps = scene === 'alps',
    gate = scene === 'gate',
    market = scene === 'market'
  const night = sea || market
  const ratio = level == null ? 0.5 : level / 100
  const palette = sea
    ? ['#051d46', '#0e6a91', '#42c2b0', '#ffcb90']
    : alps
      ? ['#173968', '#5397c6', '#ffde9f', '#ffc271']
      : gate
        ? ['#432855', '#c65957', '#ff9859', '#ffd27d']
        : market
          ? ['#171137', '#452157', '#b03963', '#ff7953']
          : ['#151d49', '#473671', '#ac507c', '#ff8a69', '#ffcc78']
  grad(0, 106, ...palette)
  for (let i = 0; i < 110; i++) {
    let x = rand() * 320,
      y = rand() * 64
    box(x, y, 1, 1, '#fff6d4' + pick(['88', '33', '99', 'cc']))
    if (i % 21 === 0) {
      box(x - 1, y, 3, 1, '#fff6d477')
      box(x, y - 1, 1, 3, '#fff6d477')
    }
  }
  const sx = gate ? 234 : sea ? 256 : 222,
    sy = night ? 35 : alps ? 42 : gate ? 64 : level == null ? 68 : 30 + Math.sin(Math.PI * ratio) * 95
  let glow = c.createRadialGradient(sx, sy, 10, sx, sy, 67)
  glow.addColorStop(0, '#ffae586b')
  glow.addColorStop(1, '#ff8e6900')
  box(0, 0, 320, 140, glow)
  circle(sx, sy, night ? 12 : gate ? 26 : 22, night ? '#fffedf' : '#fff1b2')
  for (let i = 0; i < 32; i++) {
    let x = rand() * 320,
      y = rand() * 62 + 12
    let color = night ? '#ef659030' : pick(['#ff92764d', '#ffb57960', '#813b6870', '#ffb88a55'])
    for (let j = 0; j < 4; j++) box(x - rand() * 18, y + j * 2, rand() * 42 + 2, 1 + rand(), color)
  }
  function ridge(y, amp, color) {
    let drift = 0
    for (let x = 0; x < 320; x++) {
      drift = drift * 0.88 + rand() * 2 - 1
      box(x, y + drift + amp * Math.sin(x * 0.041) + 0.5 * amp * Math.cos(x * 0.12), 85, 100, color)
    }
  }
  if (level != null && scene === 'sea') {
    grad(0, 140, ratio < 0.2 ? '#20cfe2' : ratio < 0.4 ? '#127cac' : '#082450', '#030923')
    for (let i = 0; i < 110; i++)
      box(rand() * 320, (rand() * 200 - level * 2 + 200) % 200, 1, 1, '#afffff99')
    for (let y = 15; y < 140; y += 22) box(140, y, 173, 1, '#37bebb44')
    return
  }
  if (scene === 'space') {
    grad(0, 140, '#110f2b', '#292459', '#6f6587')
    for (let i = 0; i < 200; i++) box(rand() * 320, rand() * 140, 1, 1, '#ffffce')
    for (let i = 0; i < 75; i++) box(192 + rand() * 102, 60 + rand() * 13, 2, 1, '#d4b9b15e')
    if (level == null) {
      circle(237, 64, 34, '#e4aa71')
      for (let y = -31; y < 32; y += 4) {
        const w = Math.sqrt(34 * 34 - y * y)
        box(237 - w, 64 + y, w * 2, rand() * 3, pick(['#bb734f', '#faddae', '#76474b']))
      }
      line(179, 83, 291, 51, '#fbcca2', 3)
    }
    return
  }
  if (scene === 'volcano') {
    grad(0, 140, '#231944', '#a84561', '#ff983b')
    for (let x = 135; x < 320; x++) {
      let y = 48 + Math.max(0, Math.abs(233 - x) - 10) * 0.86 + rand() * 4
      box(x, y, 1, 140, '#251b34')
      box(x, y, 1, rand() * 7, '#e95736')
    }
    for (let i = 0; i < 140 * ratio; i++)
      box(233 + (rand() - 0.5) * 60 * ratio, 50 - rand() * 46 * ratio, 2, 2, '#ffd160')
    return
  }
  if (scene === 'history') {
    grad(0, 140, '#885043', '#f5ac64', '#ffe3aa')
    circle(235, 38, 22, '#ffde94')
    ridge(85, 7, '#905545')
    for (let x = 40; x < 320; x += 17) {
      const h = 15 + rand() * 20 + ratio * 35
      box(x, 114 - h, 15, h, '#4b3540')
      if (ratio < 0.45) {
        for (let i = 0; i < 9; i++) box(x + 7 - i, 105 - h + i, 1 + 2 * i, 1, '#4b3540')
      } else {
        box(x + 2, 103 - h, 3, 13, '#4b3540')
        if (ratio > 0.75)
          for (let j = 0; j < 4; j++) circle(x + 4 + j * 3, 100 - h - j * 4, 2 + j, '#eec29199')
      }
      for (let y = 120 - h; y < 109; y += 8) box(x + 5, y, 4, 4, ratio > 0.75 ? '#ffd885' : '#211b33')
    }
    grad(111, 29, '#d69664', '#583545')
    return
  }
  if (scene === 'aurora') {
    grad(0, 140, '#060e32', '#184065', '#8eb6ba')
    for (let i = 0; i < 185; i++) box(rand() * 320, rand() * 90, 1, 1, '#fffbe2aa')
    for (let layer = 0; layer < 3; layer++) {
      for (let x = 30; x < 338; x++) {
        const y =
          24 + layer * 13 + Math.sin(x * 0.049 + layer * 0.84) * 12 + Math.cos(x * 0.083 + layer) * 6
        const h = (rand() * 30 + 20) * (0.24 + ratio * 1.52)
        for (let j = 0; j < h; j++) {
          const opacity = (1 - j / h) ** 2 * (0.3 + 1.4 * ratio)
          box(
            x - j * 0.29,
            y - j,
            1,
            1,
            'rgba(' + (layer === 0 ? '140,106,254,' : '65,255,171,') + opacity * 0.66 + ')',
          )
        }
      }
    }
    ridge(88, 9, '#172640')
    grad(93, 47, '#449383', '#121f38')
    for (let i = 0; i < 110; i++) box(rand() * 320, 94 + rand() * 44, rand() * 28, 1, '#93ffe54a')
    for (let i = 0; i < 45; i++) {
      const x = rand() * 320,
        h = rand() * 19 + 7
      if (x > 206 && x < 270) continue
      for (let j = 0; j < h; j++) box(x - j * 0.26, 105 - h + j, j * 0.52 + 1, 1, '#0c1829')
    }
  } else if (alps) {
    ridge(73, 11, '#948fa9')
    for (let [x, y, d] of [
      [200, 47, 54],
      [273, 24, 61],
      [248, 36, 70],
    ]) {
      for (let i = -d; i <= d; i++) {
        let top = y + Math.floor(Math.abs(i) * 0.94 + rand() * 3)
        box(x + i, top, 1, 120, i > 0 ? '#34547a' : '#7195af')
        box(
          x + i,
          top,
          1,
          Math.max(0, 22 - Math.abs(i * 0.68) + rand() * 6 + Math.sin(i) * 5),
          i > 0 ? '#b2cee1' : '#fff4d4',
        )
      }
    }
    ridge(94, 8, '#274d52')
    for (let i = 0; i < 170; i++) {
      let x = rand() * 320,
        y = 92 + rand() * 38
      for (let t = 0; t < 9; t++) box(x - t / 2, y + t, t + 1, 3, '#143447')
    }
    box(144, 116, 177, 24, '#17283c')
    for (let x = 170 + (level == null ? 0 : (level * 2.7) % 39); x < 320; x += 39) {
      box(x, 104, 38, 11, '#fa5132')
      box(x, 103, 37, 2, '#ffdb9a')
      for (let j = 1; j < 35; j += 6) box(x + j, 106, 4, 4, '#16243f')
    }
  } else if (gate || sea) {
    ridge(78, 4, sea ? '#0d5573' : '#673652')
    const water = (y) => {
      grad(y, 140 - y, ...(sea ? ['#39a6aa', '#0a5377', '#071835'] : ['#ffa069', '#ae445c', '#3b274f']))
      for (let i = 0; i < 320; i++)
        box(
          rand() * 320,
          y + rand() * (140 - y),
          rand() * 20 + 1,
          1,
          pick(['#ffdd8a55', '#28174555', '#fa7a5533']),
        )
      for (let i = 0; i < 65; i++)
        box(sx + rand() * 32 - 19, y + rand() * (140 - y), rand() * 11 + 2, 1, '#ffe09a88')
    }
    if (gate) {
      for (let x of [210, 254]) {
        box(x, 57, 6, 69, '#952338')
        box(x, 56, 2, 71, '#ff7943')
        for (let t of [-6, 9]) box(x + t, 88, 3, 38, '#892038')
        box(x - 7, 89, 19, 3, '#fb5233')
      }
      box(196, 69, 78, 4, '#fa512e')
      box(201, 54, 68, 7, '#ed4029')
      box(231, 59, 9, 11, '#521e30')
      for (let t = -40; t < 41; t++) box(235 + t, 51 - Math.pow(t / 20, 4) * 0.3, 1, 5, '#261a2c')
      water(121 - tide * 0.35)
    } else {
      water(85)
      const ink = '#071e3c'
      for (let x = -46; x < 44; x++) {
        const thickness = Math.sqrt(1 - (x / 46) ** 2) * 10
        box(231 + x, 83 - thickness + 4 * Math.sin(x / 21), 1, thickness * 1.7, ink)
      }
      for (let x = 0; x < 23; x++) {
        box(266 + x, 79 - x, 5, 10 - x * 0.29, ink)
        box(284 - x, 58 - x * 0.36, 5, 2 + x * 0.25, ink)
        box(286 + x, 57 - x * 0.75, 5, 2 + x * 0.23, ink)
      }
      for (let i = 0; i < 57; i++) box(181 + rand() * 97, 91 + rand() * 9, rand() * 6, 1, '#a6f8e9aa')
    }
  } else {
    if (scene === 'tokyo' && level != null) {
      box(0, 0, 320, 140, 'rgba(0,7,44,' + Math.sin(Math.PI * ratio) * 0.84 + ')')
      circle(234, 29, 9, 'rgba(255,250,203,' + Math.sin(Math.PI * ratio) + ')')
    }
    for (let n = 0; n < 3; n++) {
      let x = 0
      while (x < 320) {
        let w = 4 + rand() * (7 + n * 7),
          y = 72 + 12 * n + rand() * 22 - 11 * Math.cos(x * 0.063)
        if (x > 273) y -= 15
        let ink = ['#774266', '#3f3057', '#1d2042'][n]
        box(x, y, w, 140, ink)
        box(x + 2, y - 2, w * 0.5, 3, ink)
        if (rand() > 0.5) box(x + 3, y - 7, 1, 8, ink)
        for (let j = x + 1; j < x + w - 2; j += 3)
          for (let k = y + 2; k < 138; k += 4)
            if (
              rand() >
              (level != null && scene === 'tokyo' ? 0.84 - 0.58 * Math.sin(Math.PI * ratio) : 0.57)
            )
              box(
                j,
                k,
                n === 2 ? 2 : 1,
                2,
                pick(['#ffcc87', '#ffa55c', '#b97b9a', '#526187', '#fa7265']),
              )
        x += w + 1
      }
    }
    const ink = '#161633'
    if (!market) {
      const x = 250
      for (let y = 14; y <= 110; y++) {
        let w = 1 + Math.floor(Math.max(0, y - 34) ** 2 * 0.0038)
        let color = y < 26 || (y > 39 && y < 46) || (y > 55 && y < 73) ? '#ffebba' : '#ff572e'
        box(x - w, y, 2 * w + 1, 1, '#b43338')
        for (let i = -w; i <= w; i++)
          if (Math.abs(i) === w || y % 5 === 0 || (i + y) % 5 === 0 || (i - y) % 5 === 0)
            box(x + i, y, 1, 1, color)
      }
      for (let y of [43, 72]) {
        let w = y === 43 ? 5 : 11
        box(x - w, y, w * 2 + 1, 6, ink)
        box(x - w, y + 1, w * 2 + 1, 3, '#ff852c')
        for (let j = -w; j < w; j += 3) box(x + j, y + 1, 2, 2, '#fffac0')
      }
      box(x, 9, 1, 10, '#ff8160')
      box(x - 1, 9, 3, 2, '#ffe0bc')
      box(x - 23, 104, 49, 35, ink)
      for (let i = 0; i < 35; i++) box(x - 21 + rand() * 42, 106 + rand() * 27, 2, 2, '#ff9961')
    }
    for (let x of [166, 302]) {
      let y = x === 166 ? 56 : 32
      box(x, y, 3, 110, ink)
      box(x - 7, y + 3, 17, 2, ink)
      box(x - 6, y + 11, 15, 1, ink)
      for (let j = -5; j <= 6; j += 5) box(x + j, y + 1, 1, 5, ink)
    }
    for (let [x1, y1, x2, y2, drop] of [
      [0, 26, 166, 58, 22],
      [0, 41, 166, 65, 12],
      [166, 59, 302, 35, 21],
      [166, 60, 302, 42, 24],
      [302, 36, 320, 26, 1],
    ]) {
      for (let x = x1; x < x2; x++) {
        let f = (x - x1) / (x2 - x1),
          y = y1 + (y2 - y1) * f + drop * 4 * f * (1 - f)
        box(x, y, 1, 1, ink)
        if (market && y2 === 35 && x % 20 === 0) {
          box(x, y, 1, 6, ink)
          circle(x, y + 10, 7, '#ff4323')
          box(x - 3, y + 6, 5, 9, '#ff9935')
          box(x - 2, y + 16, 5, 3, ink)
        }
      }
    }
    for (let x = 0; x < 320; x += 20) box(x, 122 + rand() * 10, 21, 22, ink)
  }
}
export function Scene({ scene, tide = 52, level }) {
  const ref = useRef()
  useEffect(() => paint(ref.current.getContext('2d'), scene, tide, level), [scene, tide, level])
  return <canvas aria-hidden="true" ref={ref} width="320" height="140" />
}
