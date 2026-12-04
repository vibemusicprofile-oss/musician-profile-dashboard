const bin = Uint8Array.from(
    atob(
      "Z2xURgIAAABsFwAAEAMAAEpTT057ImFzc2V0Ijp7InZlcnNpb24iOiIyLjAiLCJnZW5lcmF0b3IiOiJWaW1icmFsIn0sInNjZW5lIjowLCJzY2VuZXMiOlt7Im5vZGVzIjpbMF19XSwibm9kZXMiOlt7Im1lc2giOjAsIm5hbWUiOiJWTSJ9XSwibWVzaGVzIjpbeyJwcmltaXRpdmVzIjpbeyJhdHRyaWJ1dGVzIjp7IlBPU0lUSU9OIjowLCJOT1JNQUwiOjF9LCJtYXRlcmlhbCI6MH1dfV0sIm1hdGVyaWFscyI6W3sibmFtZSI6IkNvcmFsIiwicGJyTWV0YWxsaWNSb3VnaG5lc3MiOnsiYmFzZUNvbG9yRmFjdG9yIjpbMC45LDAuMTgsMC4xMywxXSwibWV0YWxsaWNGYWN0b3IiOjAuNTMsInJvdWdobmVzc0ZhY3RvciI6MC4zMX19XSwiYnVmZmVycyI6W3siYnl0ZUxlbmd0aCI6NTE4NH1dLCJidWZmZXJWaWV3cyI6W3siYnVmZmVyIjowLCJieXRlT2Zmc2V0IjowLCJieXRlTGVuZ3RoIjoyNTkyLCJ0YXJnZXQiOjM0OTYyfSx7ImJ1ZmZlciI6MCwiYnl0ZU9mZnNldCI6MjU5MiwiYnl0ZUxlbmd0aCI6MjU5MiwidGFyZ2V0IjozNDk2Mn1dLCJhY2Nlc3NvcnMiOlt7ImJ1ZmZlclZpZXciOjAsImNvbXBvbmVudFR5cGUiOjUxMjYsImNvdW50IjoyMTYsInR5cGUiOiJWRUMzIiwibWluIjpbLTAuOTQyMzA3NzEwNjQ3NTgzLC0wLjU3NjkyMzA3MjMzODEwNDIsLTAuMTE5OTk5OTk3MzE3NzkwOTldLCJtYXgiOlswLjk0MjMwNzcxMDY0NzU4MywwLjU3NjkyMzA3MjMzODEwNDIsMC4xMTk5OTk5OTczMTc3OTA5OV19LHsiYnVmZmVyVmlldyI6MSwiY29tcG9uZW50VHlwZSI6NTEyNiwiY291bnQiOjIxNiwidHlwZSI6IlZFQzMifV19QBQAAEJJTgAUO3G/O7ETP4/C9T1iJ/a+O7ETv4/C9T12Yqe+O7ETv4/C9T12Yqe+O7ETv4/C9b1iJ/a+O7ETv4/C9b0UO3G/O7ETP4/C9b12Yqe+O7ETv4/C9T2e2Ak+O7ETP4/C9T2e2Am+O7ETP4/C9T2e2Am+O7ETP4/C9b2e2Ak+O7ETP4/C9b12Yqe+O7ETv4/C9b12Yqe+O7ETv4/C9T2e2Am+O7ETP4/C9T2xE7u+xU7svY/C9T2xE7u+xU7svY/C9b2e2Am+O7ETP4/C9b12Yqe+O7ETv4/C9b0UO3G/O7ETP4/C9T12Yqe+O7ETv4/C9T2xE7u+xU7svY/C9T2xE7u+xU7svY/C9b12Yqe+O7ETv4/C9b0UO3G/O7ETP4/C9b0UO3G/O7ETP4/C9T2xE7u+xU7svY/C9T3FTiy/O7ETP4/C9T3FTiy/O7ETP4/C9b2xE7u+xU7svY/C9b0UO3G/O7ETP4/C9b1iJ/a+O7ETv4/C9T1iJ/a+O7ETv4/C9b12Yqe+O7ETv4/C9b12Yqe+O7ETv4/C9b12Yqe+O7ETv4/C9T1iJ/a+O7ETv4/C9T12Yqe+O7ETv4/C9T12Yqe+O7ETv4/C9b2e2Ak+O7ETP4/C9b2e2Ak+O7ETP4/C9b2e2Ak+O7ETP4/C9T12Yqe+O7ETv4/C9T2e2Ak+O7ETP4/C9T2e2Ak+O7ETP4/C9b2e2Am+O7ETP4/C9b2e2Am+O7ETP4/C9b2e2Am+O7ETP4/C9T2e2Ak+O7ETP4/C9T2e2Am+O7ETP4/C9T2e2Am+O7ETP4/C9b2xE7u+xU7svY/C9b2xE7u+xU7svY/C9b2xE7u+xU7svY/C9T2e2Am+O7ETP4/C9T2xE7u+xU7svY/C9T2xE7u+xU7svY/C9b3FTiy/O7ETP4/C9b3FTiy/O7ETP4/C9b3FTiy/O7ETP4/C9T2xE7u+xU7svY/C9T3FTiy/O7ETP4/C9T3FTiy/O7ETP4/C9b0UO3G/O7ETP4/C9b0UO3G/O7ETP4/C9b0UO3G/O7ETP4/C9T3FTiy/O7ETP4/C9T0UO3G/O7ETP4/C9T0UO3G/O7ETP4/C9b1iJ/a+O7ETv4/C9b1iJ/a+O7ETv4/C9b1iJ/a+O7ETv4/C9T0UO3G/O7ETP4/C9T0AAIC+O7ETv4/C9T2e2Ak+O7ETv4/C9T0AAIA+2YkdPY/C9T0AAIA+2YkdPY/C9b2e2Ak+O7ETv4/C9b0AAIC+O7ETv4/C9b0AAIA+2YkdPY/C9T0nduI+O7GTvo/C9T0AAAA/O7GTvo/C9T0AAAA/O7GTvo/C9b0nduI+O7GTvo/C9b0AAIA+2YkdPY/C9b0AAIA+2YkdPY/C9T0AAAA/O7GTvo/C9T3FTiw/2YkdPY/C9T3FTiw/2YkdPY/C9b0AAAA/O7GTvo/C9b0AAIA+2YkdPY/C9b3FTiw/2YkdPY/C9T3FTiw/O7ETv4/C9T0UO3E/O7ETv4/C9T0UO3E/O7ETv4/C9b3FTiw/O7ETv4/C9b3FTiw/2YkdPY/C9b3FTiw/2YkdPY/C9T0UO3E/O7ETv4/C9T0UO3E/O7ETP4/C9T0UO3E/O7ETP4/C9b0UO3E/O7ETv4/C9b3FTiw/2YkdPY/C9b3FTiw/2YkdPY/C9T0UO3E/O7ETP4/C9T2xEzs/O7ETP4/C9T2xEzs/O7ETP4/C9b0UO3E/O7ETP4/C9b3FTiw/2YkdPY/C9b3FTiw/2YkdPY/C9T2xEzs/O7ETP4/C9T1iJ/Y+xU7sPY/C9T1iJ/Y+xU7sPY/C9b2xEzs/O7ETP4/C9b3FTiw/2YkdPY/C9b0AAIA+2YkdPY/C9T3FTiw/2YkdPY/C9T1iJ/Y+xU7sPY/C9T1iJ/Y+xU7sPY/C9b3FTiw/2YkdPY/C9b0AAIA+2YkdPY/C9b0AAIA+2YkdPY/C9T1iJ/Y+xU7sPY/C9T3FTmw+O7ETP4/C9T3FTmw+O7ETP4/C9b1iJ/Y+xU7sPY/C9b0AAIA+2YkdPY/C9b0AAIC+O7ETv4/C9T0AAIA+2YkdPY/C9T3FTmw+O7ETP4/C9T3FTmw+O7ETP4/C9b0AAIA+2YkdPY/C9b0AAIC+O7ETv4/C9b0AAIC+O7ETv4/C9T3FTmw+O7ETP4/C9T3ZiZ08O7ETP4/C9T3ZiZ08O7ETP4/C9b3FTmw+O7ETP4/C9b0AAIC+O7ETv4/C9b2e2Ak+O7ETv4/C9T2e2Ak+O7ETv4/C9b0AAIA+2YkdPY/C9b0AAIA+2YkdPY/C9b0AAIA+2YkdPY/C9T2e2Ak+O7ETv4/C9T0AAIA+2YkdPY/C9T0AAIA+2YkdPY/C9b0nduI+O7GTvo/C9b0nduI+O7GTvo/C9b0nduI+O7GTvo/C9T0AAIA+2YkdPY/C9T0nduI+O7GTvo/C9T0nduI+O7GTvo/C9b0AAAA/O7GTvo/C9b0AAAA/O7GTvo/C9b0AAAA/O7GTvo/C9T0nduI+O7GTvo/C9T0AAAA/O7GTvo/C9T0AAAA/O7GTvo/C9b3FTiw/2YkdPY/C9b3FTiw/2YkdPY/C9b3FTiw/2YkdPY/C9T0AAAA/O7GTvo/C9T3FTiw/2YkdPY/C9T3FTiw/2YkdPY/C9b3FTiw/O7ETv4/C9b3FTiw/O7ETv4/C9b3FTiw/O7ETv4/C9T3FTiw/2YkdPY/C9T3FTiw/O7ETv4/C9T3FTiw/O7ETv4/C9b0UO3E/O7ETv4/C9b0UO3E/O7ETv4/C9b0UO3E/O7ETv4/C9T3FTiw/O7ETv4/C9T0UO3E/O7ETv4/C9T0UO3E/O7ETv4/C9b0UO3E/O7ETP4/C9b0UO3E/O7ETP4/C9b0UO3E/O7ETP4/C9T0UO3E/O7ETv4/C9T0UO3E/O7ETP4/C9T0UO3E/O7ETP4/C9b2xEzs/O7ETP4/C9b2xEzs/O7ETP4/C9b2xEzs/O7ETP4/C9T0UO3E/O7ETP4/C9T2xEzs/O7ETP4/C9T2xEzs/O7ETP4/C9b1iJ/Y+xU7sPY/C9b1iJ/Y+xU7sPY/C9b1iJ/Y+xU7sPY/C9T2xEzs/O7ETP4/C9T1iJ/Y+xU7sPY/C9T1iJ/Y+xU7sPY/C9b3FTmw+O7ETP4/C9b3FTmw+O7ETP4/C9b3FTmw+O7ETP4/C9T1iJ/Y+xU7sPY/C9T3FTmw+O7ETP4/C9T3FTmw+O7ETP4/C9b3ZiZ08O7ETP4/C9b3ZiZ08O7ETP4/C9b3ZiZ08O7ETP4/C9T3FTmw+O7ETP4/C9T3ZiZ08O7ETP4/C9T3ZiZ08O7ETP4/C9b0AAIC+O7ETv4/C9b0AAIC+O7ETv4/C9b0AAIC+O7ETv4/C9T3ZiZ08O7ETP4/C9T0AAIC+O7ETv4/C9T0AAIC+O7ETv4/C9b2e2Ak+O7ETv4/C9b2e2Ak+O7ETv4/C9b2e2Ak+O7ETv4/C9T0AAIC+O7ETv4/C9T0AAAAAAAAAAAAAgD8AAAAAAAAAAAAAgD8AAAAAAAAAAAAAgD8AAAAAAAAAAAAAgL8AAAAAAAAAAAAAgL8AAAAAAAAAAAAAgL8AAAAAAAAAAAAAgD8AAAAAAAAAAAAAgD8AAAAAAAAAAAAAgD8AAAAAAAAAgAAAgL8AAAAAAAAAgAAAgL8AAAAAAAAAgAAAgL8AAAAAAAAAgAAAgD8AAAAAAAAAgAAAgD8AAAAAAAAAgAAAgD8AAAAAAAAAAAAAgL8AAAAAAAAAAAAAgL8AAAAAAAAAAAAAgL8AAAAAAAAAAAAAgD8AAAAAAAAAAAAAgD8AAAAAAAAAAAAAgD8AAACAAAAAgAAAgL8AAACAAAAAgAAAgL8AAACAAAAAgAAAgL8AAACAAAAAAAAAgD8AAACAAAAAAAAAgD8AAACAAAAAAAAAgD8AAACAAAAAgAAAgL8AAACAAAAAgAAAgL8AAACAAAAAgAAAgL8AAAAAAACAvwAAAAAAAAAAAACAvwAAAAAAAAAAAACAvwAAAAAAAAAAAACAvwAAAAAAAAAAAACAvwAAAAAAAAAAAACAvwAAAACmsG0/6ya+vgAAAACmsG0/6ya+vgAAAACmsG0/6ya+vgAAAACmsG0/6ya+vgAAAACmsG0/6ya+vgAAAACmsG0/6ya+vgAAAAAAAAAAAACAPwAAAAAAAAAAAACAPwAAAAAAAAAAAACAPwAAAAAAAAAAAACAPwAAAAAAAAAAAACAPwAAAAAAAAAAAACAPwAAAADp3HK/m+ihPgAAAADp3HK/m+ihPgAAAADp3HK/m+ihPgAAAADp3HK/m+ihPgAAAADp3HK/m+ihPgAAAADp3HK/m+ihPgAAAACO72k/YvHPPgAAAACO72k/YvHPPgAAAACO72k/YvHPPgAAAACO72k/YvHPPgAAAICO72k/YvHPPgAAAICO72k/YvHPPgAAAIAAAAAAAACAPwAAAAAAAAAAAACAPwAAAAAAAAAAAACAPwAAAAAAAAAAAACAPwAAAAAAAAAAAACAPwAAAAAAAAAAAACAPwAAAACmsG2/6ya+vgAAAICmsG2/6ya+vgAAAICmsG2/6ya+vgAAAICmsG2/6ya+vgAAAACmsG2/6ya+vgAAAACmsG2/6ya+vgAAAAAAAAAAAAAAAAAAgD8AAAAAAAAAAAAAgD8AAAAAAAAAAAAAgD8AAAAAAAAAAAAAgL8AAAAAAAAAAAAAgL8AAAAAAAAAAAAAgL8AAAAAAAAAAAAAgD8AAAAAAAAAAAAAgD8AAAAAAAAAAAAAgD8AAAAAAAAAAAAAgL8AAAAAAAAAAAAAgL8AAAAAAAAAAAAAgL8AAACAAAAAAAAAgD8AAACAAAAAAAAAgD8AAACAAAAAAAAAgD8AAACAAAAAAAAAgL8AAACAAAAAAAAAgL8AAACAAAAAAAAAgL8AAAAAAAAAAAAAgD8AAAAAAAAAAAAAgD8AAAAAAAAAAAAAgD8AAAAAAAAAAAAAgL8AAAAAAAAAAAAAgL8AAAAAAAAAAAAAgL8AAACAAAAAAAAAgD8AAACAAAAAAAAAgD8AAACAAAAAAAAAgD8AAAAAAAAAgAAAgL8AAAAAAAAAgAAAgL8AAAAAAAAAgAAAgL8AAAAAAAAAAAAAgD8AAAAAAAAAAAAAgD8AAAAAAAAAAAAAgD8AAAAAAAAAgAAAgL8AAAAAAAAAgAAAgL8AAAAAAAAAgAAAgL8AAAAAAAAAgAAAgD8AAAAAAAAAgAAAgD8AAAAAAAAAgAAAgD8AAAAAAAAAAAAAgL8AAAAAAAAAAAAAgL8AAAAAAAAAAAAAgL8AAAAAAAAAAAAAgD8AAAAAAAAAAAAAgD8AAAAAAAAAAAAAgD8AAAAAAAAAgAAAgL8AAAAAAAAAgAAAgL8AAAAAAAAAgAAAgL8AAAAAAAAAgAAAgD8AAAAAAAAAgAAAgD8AAAAAAAAAgAAAgD8AAAAAAAAAAAAAgL8AAAAAAAAAAAAAgL8AAAAAAAAAAAAAgL8AAAAAAAAAAAAAgD8AAAAAAAAAAAAAgD8AAAAAAAAAAAAAgD8AAAAAAAAAgAAAgL8AAAAAAAAAgAAAgL8AAAAAAAAAgAAAgL8AAAAAAAAAAAAAgD8AAAAAAAAAAAAAgD8AAAAAAAAAAAAAgD8AAAAAAAAAgAAAgL8AAAAAAAAAgAAAgL8AAAAAAAAAgAAAgL+DnXs/IrY8vgAAAACDnXs/IrY8vgAAAACDnXs/IrY8vgAAAACDnXs/IrY8vgAAAACDnXs/IrY8vgAAAACDnXs/IrY8vgAAAAC5p1y/EswBvwAAAIC5p1y/EswBvwAAAIC5p1y/EswBvwAAAIC5p1y/EswBvwAAAAC5p1y/EswBvwAAAAC5p1y/EswBvwAAAAAAAAAAAACAvwAAAAAAAAAAAACAvwAAAAAAAAAAAACAvwAAAAAAAAAAAACAvwAAAAAAAAAAAACAvwAAAAAAAAAAAACAvwAAAADtP2I/+47vvgAAAADtP2I/+47vvgAAAADtP2I/+47vvgAAAADtP2I/+47vvgAAAADtP2I/+47vvgAAAADtP2I/+47vvgAAAAAAAIC/AAAAAAAAAIAAAIC/AAAAAAAAAIAAAIC/AAAAAAAAAIAAAIC/AAAAAAAAAAAAAIC/AAAAAAAAAAAAAIC/AAAAAAAAAAAAAAAAAACAvwAAAAAAAAAAAACAvwAAAAAAAAAAAACAvwAAAAAAAAAAAACAvwAAAAAAAAAAAACAvwAAAAAAAAAAAACAvwAAAAAAAIA/AAAAAAAAAAAAAIA/AAAAAAAAAAAAAIA/AAAAAAAAAAAAAIA/AAAAAAAAAIAAAIA/AAAAAAAAAIAAAIA/AAAAAAAAAIAAAAAAAACAPwAAAAAAAAAAAACAPwAAAAAAAAAAAACAPwAAAAAAAAAAAACAPwAAAAAAAAAAAACAPwAAAAAAAAAAAACAPwAAAABHGWG/Y9vzPgAAAABHGWG/Y9vzPgAAAABHGWG/Y9vzPgAAAABHGWG/Y9vzPgAAAABHGWG/Y9vzPgAAAABHGWG/Y9vzPgAAAABHGWE/Y9vzPgAAAABHGWE/Y9vzPgAAAABHGWE/Y9vzPgAAAABHGWE/Y9vzPgAAAIBHGWE/Y9vzPgAAAIBHGWE/Y9vzPgAAAIAAAAAAAACAPwAAAAAAAAAAAACAPwAAAAAAAAAAAACAPwAAAAAAAAAAAACAPwAAAAAAAAAAAACAPwAAAAAAAAAAAACAPwAAAACoTXm/4a5oPgAAAACoTXm/4a5oPgAAAACoTXm/4a5oPgAAAACoTXm/4a5oPgAAAACoTXm/4a5oPgAAAACoTXm/4a5oPgAAAAAAAAAAAACAvwAAAAAAAAAAAACAvwAAAAAAAAAAAACAvwAAAAAAAAAAAACAvwAAAAAAAAAAAACAvwAAAAAAAAAAAACAvwAAAAA=",
    ),
    (c) => c.charCodeAt(0),
  ),
  v = new DataView(bin.buffer),
  jl = v.getUint32(12, true);
const doc = JSON.parse(new TextDecoder().decode(bin.subarray(20, 20 + jl))),
  offset = 28 + jl,
  attrs = doc.meshes[0].primitives[0].attributes;
function vertices(key) {
  const a = doc.accessors[attrs[key]],
    b = doc.bufferViews[a.bufferView];
  return new Float32Array(
    bin.buffer,
    offset + (b.byteOffset || 0) + (a.byteOffset || 0),
    a.count * 3,
  );
}
const xyz = vertices("POSITION"),
  normal = vertices("NORMAL"),
  canvas = document.querySelector("canvas"),
  ctx = canvas.getContext("2d"),
  motion = matchMedia("(prefers-reduced-motion: reduce)");
const toggle = document.querySelector("#girar");
let yaw = -0.32,
  pitch = 0.18,
  spin = !motion.matches,
  drag = null,
  frame = 0,
  last = 0,
  dirty = true;
function state() {
  toggle.textContent = spin ? "Pausar giro" : "Iniciar giro";
  toggle.setAttribute("aria-pressed", String(spin));
  dirty = true;
  request();
}
function request() {
  if (!frame) frame = requestAnimationFrame(draw);
}
function draw(t) {
  frame = 0;
  const box = canvas.getBoundingClientRect(),
    w = box.width,
    h = box.height,
    dpr = Math.min(2, devicePixelRatio || 1);
  if (
    canvas.width !== Math.round(w * dpr) ||
    canvas.height !== Math.round(h * dpr)
  ) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    dirty = true;
  }
  if (spin && !drag) {
    yaw += last ? Math.min(t - last, 32) * 0.00016 : 0;
    dirty = true;
  }
  last = t;
  if (dirty) {
    dirty = false;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const size = Math.min(w * 0.37, h * 0.58),
      cx = w / 2,
      cy = h * 0.49,
      cs = Math.cos(yaw),
      sn = Math.sin(yaw),
      cp = Math.cos(pitch),
      sp = Math.sin(pitch);
    function rotate(x, y, z) {
      const X = x * cs + z * sn,
        Z = -x * sn + z * cs;
      return [X, y * cp - Z * sp, y * sp + Z * cp];
    }
    const shadow = ctx.createRadialGradient(
      cx,
      cy + size * 0.71,
      1,
      cx,
      cy + size * 0.71,
      size * 0.82,
    );
    shadow.addColorStop(0, "#060407b0");
    shadow.addColorStop(1, "#08060a00");
    ctx.save();
    ctx.translate(0, cy + size * 0.71);
    ctx.scale(1, 0.16);
    ctx.translate(0, -cy - size * 0.71);
    ctx.fillStyle = shadow;
    ctx.fillRect(cx - size, cy - size * 0.25, size * 2, size * 2);
    ctx.restore();
    const tri = [];
    for (let i = 0; i < xyz.length; i += 9) {
      const n = rotate(normal[i], normal[i + 1], normal[i + 2]);
      const poly = [];
      let z = 0;
      for (let j = i; j < i + 9; j += 3) {
        const r = rotate(xyz[j], xyz[j + 1], xyz[j + 2]);
        const f = 4 / (4 - r[2]);
        poly.push([cx + r[0] * size * f, cy - r[1] * size * f]);
        z += r[2];
      }
      const light = Math.max(0, -n[0] * 0.33 + n[1] * 0.6 + n[2] * 0.72),
        spec = Math.pow(
          Math.max(0, -n[0] * 0.18 + n[1] * 0.27 + n[2] * 0.946),
          22,
        );
      const c = [
        119 + 114 * light + 33 * spec,
        35 + 62 * light + 85 * spec,
        51 + 43 * light + 69 * spec,
      ].map((x) => Math.min(255, Math.round(x)));
      tri.push([z, poly, "rgb(" + c.join(",") + ")"]);
    }
    tri.sort((a, b) => a[0] - b[0]);
    for (const [, p, color] of tri) {
      ctx.beginPath();
      ctx.moveTo(...p[0]);
      ctx.lineTo(...p[1]);
      ctx.lineTo(...p[2]);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
      ctx.lineWidth = 0.65;
      ctx.strokeStyle = color;
      ctx.stroke();
    }
  }
  if (spin && !document.hidden) request();
}
function orient(x, y) {
  yaw += x;
  pitch = Math.max(-1.35, Math.min(1.35, pitch + y));
  dirty = true;
  request();
}
canvas.onpointerdown = (e) => {
  drag = [e.clientX, e.clientY];
  canvas.setPointerCapture(e.pointerId);
};
canvas.onpointermove = (e) => {
  if (!drag) return;
  orient((e.clientX - drag[0]) * 0.008, (e.clientY - drag[1]) * 0.008);
  drag = [e.clientX, e.clientY];
};
canvas.onlostpointercapture = () => {
  drag = null;
  last = 0;
  request();
};
canvas.onkeydown = (e) => {
  const map = {
    ArrowLeft: [-0.12, 0],
    ArrowRight: [0.12, 0],
    ArrowUp: [0, -0.12],
    ArrowDown: [0, 0.12],
  };
  if (map[e.key]) {
    e.preventDefault();
    orient(...map[e.key]);
  }
};
toggle.onclick = () => {
  spin = !spin;
  last = 0;
  state();
};
document.querySelector("#volver").onclick = () => {
  yaw = -0.32;
  pitch = 0.18;
  dirty = true;
  request();
};
motion.onchange = () => {
  spin = !motion.matches;
  last = 0;
  state();
};
document.onvisibilitychange = () => {
  last = 0;
  if (!document.hidden) request();
};
new ResizeObserver(() => {
  dirty = true;
  request();
}).observe(canvas);
state();
