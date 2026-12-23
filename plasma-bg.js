/*!
 * plasma-bg.js — offline, zero-dependency WebGL plasma ribbon background.
 *
 * Usage on any page:  <script src="plasma-bg.js" defer></script>
 * It mounts (or reuses) a fixed full-screen <canvas id="plasmaBg"> behind the
 * page, then paints dark purple/magenta plasma ribbons with WebGL.
 * No libraries, no network requests, no build step.
 *
 * - Subtle mouse-interactive waves (smoothed pointer parallax + local eddy).
 * - Pauses when the tab is hidden, respects prefers-reduced-motion and the
 *   page's html[data-anim="off" | "calm"] setting.
 * - Falls back to a static dark gradient when WebGL is unavailable.
 */
(function () {
  "use strict";
  if (window.__plasmaBg) return;
  window.__plasmaBg = true;

  var VERT = [
    "attribute vec2 aPos;",
    "void main(){ gl_Position = vec4(aPos, 0.0, 1.0); }"
  ].join("\n");

  var FRAG = [
    "#ifdef GL_FRAGMENT_PRECISION_HIGH",
    "precision highp float;",
    "#else",
    "precision mediump float;",
    "#endif",
    "uniform vec2 uRes;",
    "uniform float uTime;",
    "uniform vec2 uMouse;",
    "const vec3 BASE = vec3(0.0235, 0.0, 0.0627);",
    "float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }",
    "void main(){",
    "  vec2 res = uRes;",
    "  float mn = min(res.x, res.y);",
    "  vec2 uv = gl_FragCoord.xy / res;",
    "  vec2 p = (gl_FragCoord.xy - 0.5 * res) / mn;",
    "  float t = uTime;",
    "  vec2 mo = (uMouse - 0.5) * 2.0;",
    "  vec2 mp = mo * (res / mn) * 0.5;",
    /* slow pointer parallax */
    "  p += mo * vec2(0.11, 0.08);",
    /* smooth domain warp turns sine bands into flowing ribbons */
    "  vec2 w = vec2(",
    "    sin(p.y * 2.2 + t * 0.61) * 0.26 + sin(p.y * 4.1 - t * 0.37 + p.x * 1.3) * 0.10,",
    "    cos(p.x * 1.9 - t * 0.49) * 0.22 + cos(p.x * 3.6 + t * 0.31 - p.y * 1.1) * 0.09",
    "  );",
    "  vec2 q = p + w;",
    /* gentle pointer eddy near the cursor */
    "  vec2 md = q - mp;",
    "  float mf = exp(-dot(md, md) * 3.4);",
    "  q += vec2(-md.y, md.x) * 0.20 * mf;",
    /* three ribbon fields crossing at different angles */
    "  float s1 = sin((q.x * 1.20 + q.y * 0.80) * 3.1 + sin(q.y * 2.7 + t * 0.75) * 1.45 - t * 0.90);",
    "  float s2 = sin((q.x * -0.90 + q.y * 1.10) * 2.8 + sin(q.x * 2.3 - t * 0.62) * 1.30 + t * 0.72);",
    "  float s3 = sin((q.x * 0.95 - q.y * 0.55) * 2.2 + sin(q.x * 1.8 + q.y * 1.25 + t * 0.45) * 1.15 + t * 0.55);",
    "  float b1 = 0.5 + 0.5 * s1;",
    "  float b2 = 0.5 + 0.5 * s2;",
    "  float b3 = 0.5 + 0.5 * s3;",
    "  float r1 = smoothstep(0.52, 0.96, b1);",
    "  float r1c = smoothstep(0.82, 0.995, b1);",
    "  float r2 = smoothstep(0.62, 0.98, b2);",
    "  float r2c = smoothstep(0.88, 0.999, b2);",
    "  float r3 = smoothstep(0.58, 0.97, b3);",
    /* a drifting veil keeps ribbons from filling the whole screen */
    "  float veil = 0.60 + 0.40 * sin(p.x * 1.15 - p.y * 0.85 + t * 0.24);",
    "  vec3 col = BASE;",
    "  col += vec3(0.16, 0.05, 0.36) * (r1 * 0.95 + r2 * 0.72 + r3 * 0.45) * veil;",
    "  col += vec3(0.56, 0.10, 0.60) * (r1c * 0.80 + r2 * 0.30 + r3 * 0.20) * mix(0.55, 1.0, b3);",
    "  col += vec3(1.00, 0.48, 0.86) * (pow(r1c, 2.0) * 0.44 + pow(r2c, 2.0) * 0.32 + pow(r3, 4.0) * 0.10) * veil;",
    "  col += vec3(0.30, 0.22, 0.86) * pow(b3, 3.0) * 0.14;",
    /* soft bloom around the cursor */
    "  vec2 pd = p - mp;",
    "  col += vec3(0.44, 0.13, 0.68) * exp(-dot(pd, pd) * 5.5) * 0.20;",
    /* dark vignette */
    "  float vig = 1.0 - smoothstep(0.32, 0.88, length((uv - 0.5) * vec2(1.12, 1.0)));",
    "  col *= mix(0.22, 1.0, vig);",
    "  col = mix(BASE, col, 0.80);",
    /* grain hides gradient banding on 8-bit screens */
    "  col += (hash(gl_FragCoord.xy + fract(t) * 71.0) - 0.5) * 0.014;",
    "  gl_FragColor = vec4(max(col, 0.0), 1.0);",
    "}"
  ].join("\n");

  var FALLBACK_BG =
    "radial-gradient(120% 90% at 18% 10%, rgba(124,58,237,.46), transparent 58%)," +
    "radial-gradient(110% 90% at 86% 34%, rgba(217,70,239,.32), transparent 60%)," +
    "radial-gradient(100% 85% at 50% 102%, rgba(88,28,135,.46), transparent 64%)," +
    "#060010";

  function mount() {
    var canvas = document.getElementById("plasmaBg");
    if (!canvas) {
      canvas = document.createElement("canvas");
      canvas.id = "plasmaBg";
      var host = document.body || document.documentElement;
      host.insertBefore(canvas, host.firstChild);
    }
    canvas.setAttribute("aria-hidden", "true");
    canvas.style.cssText = "position:fixed;inset:0;width:100%;height:100%;z-index:-1;pointer-events:none;background:#060010;display:block";

    var opts = {alpha:false, antialias:false, depth:false, stencil:false, preserveDrawingBuffer:false, powerPreference:"low-power"};
    var gl = null, prog = null, buf = null, uRes = null, uTime = null, uMouse = null;
    var w = 0, h = 0;

    function fallback() {
      canvas.style.background = FALLBACK_BG;
    }

    function compile(type, src) {
      var sh = gl.createShader(type);
      if (!sh) return null;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) { gl.deleteShader(sh); return null; }
      return sh;
    }

    function resize(force) {
      var cw = Math.max(1, window.innerWidth || document.documentElement.clientWidth || 1);
      var ch = Math.max(1, window.innerHeight || document.documentElement.clientHeight || 1);
      var dpr = Math.min(window.devicePixelRatio || 1, cw < 700 ? 1.5 : 2);
      var nw = Math.max(1, Math.round(cw * dpr));
      var nh = Math.max(1, Math.round(ch * dpr));
      if (!force && nw === w && nh === h) return;
      w = canvas.width = nw;
      h = canvas.height = nh;
      if (gl) gl.viewport(0, 0, w, h);
    }

    function initGL() {
      try {
        gl = canvas.getContext("webgl", opts) || canvas.getContext("experimental-webgl", opts);
      } catch (e) { gl = null; }
      if (!gl) return false;
      var vs = compile(gl.VERTEX_SHADER, VERT);
      var fs = compile(gl.FRAGMENT_SHADER, FRAG);
      if (!vs || !fs) return false;
      prog = gl.createProgram();
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
      gl.useProgram(prog);
      buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      var aPos = gl.getAttribLocation(prog, "aPos");
      gl.enableVertexAttribArray(aPos);
      gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
      uRes = gl.getUniformLocation(prog, "uRes");
      uTime = gl.getUniformLocation(prog, "uTime");
      uMouse = gl.getUniformLocation(prog, "uMouse");
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      w = h = 0;
      resize(true);
      return true;
    }

    if (!initGL()) { fallback(); return; }

    var time = 8.0;
    var mouse = {x: 0.5, y: 0.5}, target = {x: 0.5, y: 0.5};
    var raf = 0, last = 0, running = false, rzRaf = 0, deckPaused = false, deckT = 0;

    var reduce = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;

    function mode() {
      var anim = document.documentElement.getAttribute("data-anim") || "full";
      if ((reduce && reduce.matches) || anim === "off") return "still";
      if (document.hidden) return "hidden";
      return anim === "calm" ? "calm" : "full";
    }

    function render(dt) {
      if (!gl || gl.isContextLost()) return;
      if (dt > 0) {
        time += dt * (mode() === "calm" ? 0.35 : 1);
        var k = 1 - Math.exp(-dt * 3.4);
        mouse.x += (target.x - mouse.x) * k;
        mouse.y += (target.y - mouse.y) * k;
      }
      resize(false);
      gl.uniform2f(uRes, w, h);
      gl.uniform1f(uTime, time);
      gl.uniform2f(uMouse, mouse.x, mouse.y);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    function frame(now) {
      raf = 0;
      if (deckPaused) { running = false; return; }
      var m = mode();
      if (m !== "full" && m !== "calm") { running = false; if (m === "still") render(0); return; }
      var dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      render(dt);
      raf = window.requestAnimationFrame(frame);
    }

    function sync() {
      if (deckPaused) { if (raf) { window.cancelAnimationFrame(raf); raf = 0; } running = false; return; }
      var m = mode();
      if (m === "full" || m === "calm") {
        if (!raf && gl && !gl.isContextLost()) {
          if (!running) { mouse.x = target.x; mouse.y = target.y; }
          running = true;
          last = performance.now();
          raf = window.requestAnimationFrame(frame);
        }
        return;
      }
      if (raf) { window.cancelAnimationFrame(raf); raf = 0; }
      running = false;
      if (m === "still") render(0);
    }

    window.addEventListener("pointermove", function (e) {
      var ww = window.innerWidth || 1, hh = window.innerHeight || 1;
      target.x = Math.min(1, Math.max(0, e.clientX / ww));
      target.y = Math.min(1, Math.max(0, 1 - e.clientY / hh));
    }, {passive: true});
    window.addEventListener("blur", function () { target.x = 0.5; target.y = 0.5; }, {passive: true});

    window.addEventListener("resize", function () {
      if (rzRaf) return;
      rzRaf = window.requestAnimationFrame(function () {
        rzRaf = 0;
        if (!raf && mode() !== "hidden") render(0);
      });
    }, {passive: true});

    document.addEventListener("visibilitychange", sync);
    var deck = document.getElementById("view");
    if (deck) deck.addEventListener("scroll", function () {
      if (!deckPaused) { deckPaused = true; if (raf) { window.cancelAnimationFrame(raf); raf = 0; } running = false; }
      clearTimeout(deckT);
      deckT = setTimeout(function () { deckPaused = false; sync(); }, 200);
    }, {passive: true});
    if (window.MutationObserver) {
      new MutationObserver(sync).observe(document.documentElement, {attributes: true, attributeFilter: ["data-anim"]});
    }
    if (reduce) {
      if (reduce.addEventListener) reduce.addEventListener("change", sync);
      else if (reduce.addListener) reduce.addListener(sync);
    }

    canvas.addEventListener("webglcontextlost", function (e) {
      e.preventDefault();
      if (raf) { window.cancelAnimationFrame(raf); raf = 0; }
      running = false;
    }, false);
    canvas.addEventListener("webglcontextrestored", function () {
      if (initGL()) sync();
      else fallback();
    }, false);

    sync();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount, {once: true});
  else mount();
})();
