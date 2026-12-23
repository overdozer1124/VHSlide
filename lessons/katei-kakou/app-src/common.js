var $ = function (id) { return document.getElementById(id); };
function fit() { var s = Math.min(innerWidth / 920, innerHeight / 440), t = $("stage"); t.style.transform = "scale(" + s + ")"; t.style.left = Math.max(0, (innerWidth - 920 * s) / 2) + "px"; t.style.top = Math.max(0, (innerHeight - 440 * s) / 2) + "px"; }
addEventListener("resize", fit); fit();
function show(id) { document.querySelectorAll(".screen").forEach(function (e) { e.classList.toggle("on", e.id === id); }); }
function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
// VHSlide の回答欄への保存（埋め込みアプリの約束 第1版）。単独で開いたときは何もしない
var bridge = window.VHSlideEmbed && window.VHSlideEmbed.embedded ? window.VHSlideEmbed : null;
function declare(name, outputs) { if (bridge) try { bridge.declare({ app: { name: name }, outputs: outputs, wantsState: false }); } catch (e) { bridge = null; } }
function send(k, v) { if (bridge) try { bridge.send(k, v); } catch (e) { /* 保存できなくても続ける */ } }
