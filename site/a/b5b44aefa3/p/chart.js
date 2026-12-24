// The star chart for the toolkit, drawn once on a canvas and hung on the sky, so the black hole bends it like any other light.
// Red holds stars and lines, green holds names. Each constellation keeps to its own cell of a 2 x 3 grid.
export const KIT = [
  ['Agents', ['LangGraph', 'LangChain', 'MCP', 'FastMCP', 'Ollama', 'Claude Code']],
  ['Models', ['Gemini', 'OpenAI', 'Anthropic', 'Groq', 'NVIDIA NIM', 'Sarvam', 'LiveKit']],
  ['Retrieval', ['Hybrid search', 'Reranking', 'Qdrant', 'Pinecone', 'ChromaDB', 'FAISS']],
  ['Evals', ['DeepEval', 'LangSmith', 'LLM-as-judge', 'Golden sets']],
  ['Backend', ['Python', 'FastAPI', 'Pydantic', 'SQLAlchemy', 'Alembic', 'PostgreSQL', 'Redis']],
  ['Cloud', ['AWS', 'Docker', 'Nginx', 'GitHub Actions']],
]
// Star positions inside a cell, 0..1, and the lines between them.
const SHAPES = {
  4: [[[.06, .72], [.30, .30], [.55, .62], [.72, .16]], [[0, 1], [1, 2], [2, 3]]],
  6: [[[.04, .50], [.20, .14], [.36, .74], [.52, .34], [.70, .80], [.76, .12]], [[0, 1], [1, 3], [3, 2], [2, 0], [3, 5], [2, 4]]],
  7: [[[.03, .20], [.16, .58], [.34, .26], [.38, .88], [.55, .56], [.74, .20], [.76, .84]], [[0, 1], [1, 2], [2, 4], [4, 3], [4, 5], [4, 6]]],
}
export function drawChart(tall) {
  const W = tall ? 912 : 1536, H = tall ? 1232 : 1272, c = document.createElement('canvas'), x = c.getContext('2d'); c.width = W; c.height = H
  x.fillStyle = '#000'; x.fillRect(0, 0, W, H); x.globalCompositeOperation = 'lighter'; x.lineCap = 'round'
  const cols = 2, cw = W / cols * .94, ch = H / 3 * .76, fs = tall ? 25 : 24
  KIT.forEach(([name, tools], g) => {
    const X = (g % cols) * W / cols + W * .015 + (g % 2 ? W * .018 : 0), Y = Math.floor(g / cols) * H / 3 + H * .055 + (g % 2 ? H * .03 : 0), [pts, lines] = SHAPES[tools.length], at = i => [X + pts[i][0] * cw, Y + pts[i][1] * ch]
    x.lineWidth = 1.6; x.strokeStyle = 'rgb(118,0,0)'; for (const [i, j] of lines) { const [ax, ay] = at(i), [bx, by] = at(j), l = Math.hypot(bx - ax, by - ay), k = 15 / l; x.beginPath(); x.moveTo(ax + (bx - ax) * k, ay + (by - ay) * k); x.lineTo(bx - (bx - ax) * k, by - (by - ay) * k); x.stroke() }
    tools.forEach((n, i) => {
      const [px, py] = at(i), r = [6.2, 4.4, 5.2, 3.9, 5.6, 4.6, 4.2][i], G = x.createRadialGradient(px, py, 0, px, py, r * 3.4); G.addColorStop(0, 'rgba(255,0,0,1)'); G.addColorStop(.26, 'rgba(255,0,0,.9)'); G.addColorStop(.42, 'rgba(120,0,0,.22)'); G.addColorStop(1, 'rgba(0,0,0,0)')
      x.fillStyle = G; x.beginPath(); x.arc(px, py, r * 3.4, 0, 7); x.fill(); x.fillStyle = 'rgb(0,235,0)'; x.font = `400 ${fs}px Jost, sans-serif`; x.textBaseline = 'middle'; x.fillText(n, px + 17, py + (pts[i][1] > .5 ? 14 : -12))
    })
  })
  return c
}

// Atlas for lettering on the hulls: the finished sketch on the left, names on the right.
export function drawAtlas(sketch) {
  const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = 2048; c.height = 1024
  const s = document.createElement('canvas'); s.width = s.height = 1024; sketch(s); x.fillStyle = '#000'; x.fillRect(0, 0, 2048, 1024); x.drawImage(s, 0, 0); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'
  ;['TRIAGENT', 'EXPORTREACH', 'HINVOX'].forEach((n, i) => { x.font = '600 122px Jost, sans-serif'; const w = x.measureText(n).width; x.save(); x.translate(1536, i * 128 + 70); x.scale(Math.min(1, 1000 / w), 1); x.fillText(n, 0, 0); x.restore() })
  return c
}
