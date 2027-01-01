// Atlas for lettering on the hulls: the finished sketch on the left, names on the right.
export function drawAtlas(sketch) {
  const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = 2048; c.height = 1024
  const s = document.createElement('canvas'); s.width = s.height = 1024; sketch(s); x.fillStyle = '#000'; x.fillRect(0, 0, 2048, 1024); x.drawImage(s, 0, 0); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'
  ;['TRIAGENT', 'EXPORTREACH', 'HINVOX'].forEach((n, i) => { x.font = '600 122px Jost, sans-serif'; const w = x.measureText(n).width; x.save(); x.translate(1536, i * 128 + 70); x.scale(Math.min(1, 1000 / w), 1); x.fillText(n, 0, 0); x.restore() })
  return c
}
