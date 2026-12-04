// VHSlide 埋め込み用ブリッジ（約束 第1版）。公開仕様: docs/embed-apps.md
// このスクリプトを入れたアプリは、VHSlide のスライドに埋め込まれたとき、
// 1) 親 (VHSlide) からの求めに応じて「自分の画面」を画像にして渡す
//    （サムネイル。全体マップなどではアプリ本体を読み込まずに画像だけを出す）
// 2) VHSlideEmbed.declare / send で、アプリの結果を生徒の回答欄へ保存できる
//    （先生が出力ごとに保存先の回答欄を選んだときだけ保存される）
// 撮影はキャンバス主体のアプリを優先し、無ければ画面 (DOM) を画像化する。
// 二重に読み込まれても、最初の1つだけが働く。
(function () {
  if (window.VHSlideEmbed && window.VHSlideEmbed.bridge) return;
  var framed = window.parent !== window;
  var VERSION = 1;
  var COALESCE_MS = 1000;
  var info = null; // 最後に届いた ready
  var parentOrigin = null; // ready を送ってきた親の origin（以後はここへだけ送る）
  var declaration = null;
  var readyHandlers = [];
  var savedHandlers = [];
  var errorHandlers = [];
  var stateSavedHandlers = [];
  var pending = {}; // key -> 値（まとめて送る）
  var pendingState = null;
  var hasPendingState = false;
  var timer = 0;
  var helloTimer = 0;
  var helloTries = 0;

  function post(message, origin) {
    if (!framed) return;
    try {
      window.parent.postMessage(message, origin);
    } catch (e) {
      /* 送れないときは何もしない */
    }
  }
  function hello() {
    if (!declaration) return;
    post(
      {
        type: "vhslide-embed:hello",
        version: VERSION,
        app: declaration.app,
        outputs: declaration.outputs,
        wantsState: declaration.wantsState,
      },
      "*",
    );
  }
  function retryHello() {
    window.clearTimeout(helloTimer);
    if (info || helloTries >= 6) return;
    helloTries += 1;
    helloTimer = window.setTimeout(function () {
      hello();
      retryHello();
    }, 1500);
  }
  function canSend(key) {
    if (!info || !parentOrigin || !info.writable) return false;
    var o = info.outputs && info.outputs[key];
    return !!(o && o.linked);
  }
  function flush() {
    window.clearTimeout(timer);
    timer = 0;
    if (!info || !parentOrigin) return;
    var keys = Object.keys(pending);
    for (var i = 0; i < keys.length; i++) {
      var key = keys[i];
      if (canSend(key))
        post(
          {
            type: "vhslide-embed:output",
            version: VERSION,
            key: key,
            value: pending[key],
          },
          parentOrigin,
        );
      delete pending[key];
    }
    if (
      hasPendingState &&
      info.writable &&
      info.stateSupported &&
      info.readonly !== true &&
      typeof pendingState === "string"
    ) {
      post(
        { type: "vhslide-embed:state-save", version: VERSION, state: pendingState },
        parentOrigin,
      );
    }
    hasPendingState = false;
    pendingState = null;
  }
  function schedule() {
    if (!timer) timer = window.setTimeout(flush, COALESCE_MS);
  }
  function call(list, value) {
    for (var i = 0; i < list.length; i++) {
      try {
        list[i](value);
      } catch (e) {
        if (window.console) window.console.error(e);
      }
    }
  }

  window.VHSlideEmbed = {
    bridge: true,
    version: VERSION,
    /** 埋め込まれているか（単独で開いたときは false）。 */
    embedded: framed,
    /** 出力を宣言する。{ outputs: [{key,label,type}], wantsState, app: {name} } */
    declare: function (options) {
      options = options || {};
      declaration = {
        app: options.app && typeof options.app === "object" ? options.app : undefined,
        outputs: Array.isArray(options.outputs) ? options.outputs : [],
        wantsState: options.wantsState === true,
      };
      helloTries = 0;
      hello();
      retryHello();
    },
    /** ready（保存できるか・保存済みの値など）を受け取る。届いていればすぐ呼ぶ。 */
    onReady: function (handler) {
      if (typeof handler !== "function") return;
      readyHandlers.push(handler);
      if (info) handler(info);
    },
    onSaved: function (handler) {
      if (typeof handler === "function") savedHandlers.push(handler);
    },
    onError: function (handler) {
      if (typeof handler === "function") errorHandlers.push(handler);
    },
    /** 出力の値を送る（1秒ほどまとめて最後の値を送る）。保存できないときは送らない。 */
    send: function (key, value) {
      pending[key] = value;
      schedule();
    },
    /** 途中状態の保存を受け付けたときに呼ぶ。 */
    onStateSaved: function (handler) {
      if (typeof handler === "function") stateSavedHandlers.push(handler);
    },
    /** 途中状態（文字列。64KBまで）を保存する。VHSlide が約2秒まとめて最後の値を保存する。
     *  ready の stateSupported と writable が true のときだけ送られる。 */
    saveState: function (state) {
      pendingState = state;
      hasPendingState = true;
      schedule();
    },
    /** まとめている値をすぐ送る。 */
    flush: flush,
    /** 最後に届いた ready（まだなら null）。 */
    info: function () {
      return info;
    },
  };

  if (!framed) return;

  window.addEventListener("message", function (event) {
    if (event.source !== window.parent) return;
    var data = event.data;
    if (!data || typeof data !== "object") return;
    if (data.version !== undefined && data.version !== VERSION) return;
    if (data.type === "vhslide-embed:ready") {
      info = data;
      parentOrigin = event.origin;
      window.clearTimeout(helloTimer);
      call(readyHandlers, data);
      if (Object.keys(pending).length || hasPendingState) schedule();
    } else if (data.type === "vhslide-embed:saved") {
      if (event.origin === parentOrigin) call(savedHandlers, data);
    } else if (data.type === "vhslide-embed:state-saved") {
      if (event.origin === parentOrigin) call(stateSavedHandlers, data);
    } else if (data.type === "vhslide-embed:error") {
      if (event.origin === parentOrigin) call(errorHandlers, data);
    }
  });
  var MAX_W = 960;
  var MAX_IMAGE_CHARS = 520000;

  function encode(canvas) {
    if (!canvas) return null;
    var qualities = [0.8, 0.68, 0.55];
    for (var i = 0; i < qualities.length; i++) {
      var url = canvas.toDataURL("image/jpeg", qualities[i]);
      if (url.length <= MAX_IMAGE_CHARS) return url;
    }
    // それでも大きい場合は半分に縮めて再試行する
    if (canvas.width > 160) {
      var small = document.createElement("canvas");
      small.width = Math.round(canvas.width / 2);
      small.height = Math.round(canvas.height / 2);
      var ctx = small.getContext("2d");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, small.width, small.height);
      ctx.drawImage(canvas, 0, 0, small.width, small.height);
      return encode(small);
    }
    return null;
  }

  function isBlank(canvas) {
    try {
      var probe = document.createElement("canvas");
      probe.width = 8;
      probe.height = 8;
      var ctx = probe.getContext("2d");
      ctx.drawImage(canvas, 0, 0, 8, 8);
      var data = ctx.getImageData(0, 0, 8, 8).data;
      var first = [data[0], data[1], data[2], data[3]];
      for (var i = 4; i < data.length; i += 4) {
        if (
          Math.abs(data[i] - first[0]) > 8 ||
          Math.abs(data[i + 1] - first[1]) > 8 ||
          Math.abs(data[i + 2] - first[2]) > 8 ||
          Math.abs(data[i + 3] - first[3]) > 8
        )
          return false;
      }
      return true;
    } catch (e) {
      return false;
    }
  }

  function captureCanvas() {
    var best = null;
    var bestArea = 0;
    var list = document.querySelectorAll("canvas");
    for (var i = 0; i < list.length; i++) {
      var rect = list[i].getBoundingClientRect();
      var area = rect.width * rect.height;
      if (rect.width >= 120 && rect.height >= 80 && area > bestArea) {
        best = list[i];
        bestArea = area;
      }
    }
    if (!best) return null;
    try {
      var rect = best.getBoundingClientRect();
      var scale = Math.min(1, MAX_W / rect.width);
      var out = document.createElement("canvas");
      out.width = Math.max(1, Math.round(rect.width * scale));
      out.height = Math.max(1, Math.round(rect.height * scale));
      var ctx = out.getContext("2d");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, out.width, out.height);
      ctx.drawImage(best, 0, 0, out.width, out.height);
      if (isBlank(out)) return null;
      return out;
    } catch (e) {
      return null;
    }
  }

  function copyStyles(source, target) {
    if (source.nodeType !== 1 || target.nodeType !== 1) return;
    var computed = window.getComputedStyle(source);
    var text = "";
    for (var i = 0; i < computed.length; i++) {
      var name = computed[i];
      text += name + ":" + computed.getPropertyValue(name) + ";";
    }
    target.setAttribute("style", text);
    var s = source.childNodes;
    var t = target.childNodes;
    for (var j = 0; j < s.length && j < t.length; j++) copyStyles(s[j], t[j]);
  }

  function captureDom() {
    return new Promise(function (resolve) {
      try {
        var w = Math.min(document.documentElement.clientWidth || 480, 960);
        var h = Math.min(document.documentElement.clientHeight || 540, 720);
        var clone = document.documentElement.cloneNode(true);
        var scripts = clone.querySelectorAll("script,iframe,object,embed");
        for (var i = scripts.length - 1; i >= 0; i--)
          scripts[i].parentNode.removeChild(scripts[i]);
        copyStyles(document.documentElement, clone);
        var html = new XMLSerializer().serializeToString(clone);
        var svg =
          '<svg xmlns="http://www.w3.org/2000/svg" width="' +
          w +
          '" height="' +
          h +
          '"><foreignObject width="100%" height="100%">' +
          html +
          "</foreignObject></svg>";
        var img = new Image();
        img.onload = function () {
          try {
            var scale = Math.min(1, MAX_W / w);
            var out = document.createElement("canvas");
            out.width = Math.max(1, Math.round(w * scale));
            out.height = Math.max(1, Math.round(h * scale));
            var ctx = out.getContext("2d");
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(0, 0, out.width, out.height);
            ctx.drawImage(img, 0, 0, out.width, out.height);
            resolve(isBlank(out) ? null : out);
          } catch (e) {
            resolve(null);
          }
        };
        img.onerror = function () {
          resolve(null);
        };
        img.src =
          "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
      } catch (e) {
        resolve(null);
      }
    });
  }

  function snapshot() {
    var fromCanvas = captureCanvas();
    if (fromCanvas) return Promise.resolve(encode(fromCanvas));
    return captureDom().then(function (canvas) {
      return canvas ? encode(canvas) : null;
    });
  }

  window.addEventListener("message", function (event) {
    var data = event.data;
    if (!data || data.type !== "vhslide-embed:request-snapshot") return;
    snapshot().then(function (image) {
      if (image)
        event.source.postMessage(
          { type: "vhslide-embed:snapshot", version: 1, image: image },
          event.origin,
        );
    });
  });
})();
