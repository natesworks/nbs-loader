"use strict";
(() => {
  // src/base.ts
  var base = Module.getBaseAddress("libg.so");

  // src/util.ts
  var malloc = new NativeFunction(Module.getExportByName("libc.so", "malloc"), "pointer", ["uint"]);
  var stringCtor = new NativeFunction(base.add(13271652 /* StringConstructor */), "pointer", ["pointer", "pointer"]);
  var yoozooManagerIsEnabled = 1;
  function unload() {
    Interceptor.detachAll();
    Interceptor.revert(base.add(4886100 /* CustomButtonButtonPressed */));
    Interceptor.revert(base.add(15381200 /* LoadMSDKManager */));
  }
  function login() {
    yoozooManagerIsEnabled = 0;
    new NativeFunction(base.add(3396012 /* GameStateManagerChangeState */), "pointer", ["pointer", "int"])(base.add(23490620 /* GameStateManagerInstance */), 2);
    new NativeFunction(base.add(2792304 /* GameMainReloadGame */), "pointer", ["pointer"])(base.add(23563680 /* GameMainInstance */));
  }
  function getPackageName() {
    return readFile(openFile("/proc/self/cmdline")).split("\0")[0];
  }
  function getScriptPath() {
    return `/storage/emulated/0/Android/data/${getPackageName()}/files/script.js`;
  }
  function loadScript() {
    const scriptFd = openFile(getScriptPath());
    const scriptContent = readFile(scriptFd);
    Interceptor.detachAll();
    Script.evaluate("NBS", scriptContent);
  }
  function decodeString(src) {
    const length = src.add(4).readInt();
    if (length >= 8) {
      return src.add(Process.pointerSize * 2).readPointer().readUtf8String(length);
    }
    return src.add(Process.pointerSize * 2).readUtf8String(length);
  }
  function strPtr(message) {
    const charPtr = malloc(message.length + 1);
    Memory.writeUtf8String(charPtr, message);
    return charPtr;
  }
  function createStringObject(text) {
    const strptr = strPtr(text);
    const ptr2 = malloc(128);
    stringCtor(ptr2, strptr);
    return ptr2;
  }

  // src/fs.ts
  var open = new NativeFunction(Module.getExportByName("libc.so", "open"), "int", ["pointer", "int", "int"]);
  var read = new NativeFunction(Module.getExportByName("libc.so", "read"), "int", ["int", "pointer", "int"]);
  var write = new NativeFunction(Module.getExportByName("libc.so", "write"), "int", ["int", "pointer", "int"]);
  var close = new NativeFunction(Module.getExportByName("libc.so", "close"), "int", ["int"]);
  var mkdir = new NativeFunction(Module.getExportByName("libc.so", "mkdir"), "int", ["pointer", "uint32"]);
  var O_RDONLY = 0;
  var O_RDWR = 2;
  var O_CREAT = 64;
  var O_TRUNC = 512;
  function openFile(path, rw = false, trunc = false) {
    const p = Memory.allocUtf8String(path);
    const flags = rw ? O_CREAT | O_RDWR | (trunc ? O_TRUNC : 0) : O_RDONLY;
    const fd = open(p, flags, 438);
    return fd;
  }
  function readFile(fd) {
    const buf = Memory.alloc(4096);
    let chunks = [];
    while (true) {
      const n = read(fd, buf, 4096);
      if (n <= 0) break;
      const chunk = buf.readByteArray(n);
      if (chunk) chunks.push(chunk);
    }
    let raw = "";
    for (const chunk of chunks) {
      raw += String.fromCharCode(...new Uint8Array(chunk));
    }
    return raw;
  }

  // src/net.ts
  var socketFn = new NativeFunction(Module.getExportByName(null, "socket"), "int", ["int", "int", "int"]);
  var connectFn = new NativeFunction(Module.getExportByName(null, "connect"), "int", ["int", "pointer", "int"]);
  var sendFn = new NativeFunction(Module.getExportByName(null, "send"), "int", ["int", "pointer", "int", "int"]);
  var recvFn = new NativeFunction(Module.getExportByName(null, "recv"), "int", ["int", "pointer", "int", "int"]);
  var closeFn = new NativeFunction(Module.getExportByName(null, "close"), "int", ["int"]);
  var fcntlFn = new NativeFunction(Module.getExportByName(null, "fcntl"), "int", ["int", "int", "int"]);
  var pollFn = new NativeFunction(Module.getExportByName(null, "poll"), "int", ["pointer", "int", "int"]);
  var getsockoptFn = new NativeFunction(Module.getExportByName(null, "getsockopt"), "int", ["int", "int", "int", "pointer", "pointer"]);

  // src/loader.ts
  var autoUpdate = true;
  var loginButton = null;
  var branchButton = null;
  var autoUpdateToggleButton = null;
  var customButtonButtonPressed = new NativeFunction(base.add(4886100 /* CustomButtonButtonPressed */), "pointer", ["pointer"]);
  var displayObjectSetXY = new NativeFunction(base.add(1700200 /* DisplayObjectSetXY */), "pointer", ["pointer", "float", "float"]);
  var displayObjectSetX = new NativeFunction(base.add(1700200 /* DisplayObjectSetXY */), "pointer", ["pointer", "float"]);
  Interceptor.attach(
    base.add(4800096 /* YoozooManagerIsEnabled */),
    {
      onLeave(retval) {
        retval.replace(ptr(yoozooManagerIsEnabled));
      }
    }
  );
  Interceptor.attach(
    base.add(4593116 /* TencentManagerIsFeatureEnabled */),
    {
      onLeave(retval) {
        retval.replace(ptr(yoozooManagerIsEnabled));
      }
    }
  );
  Interceptor.attach(base.add(11626460 /* TencentTermsPopupBeenAnswered */), {
    onLeave(retval) {
      retval.replace(ptr(1));
    }
  });
  Interceptor.attach(
    base.add(6488424),
    {
      onLeave(retval) {
        retval.replace(ptr(0));
      }
    }
  );
  Interceptor.attach(base.add(5908784 /* DropGUIContainerAddGameButton */), {
    onEnter(args) {
      let buttonPtr = args[1];
      let button = buttonPtr.readCString();
      console.log("Adding button", button);
      this.name = button;
    },
    onLeave(button) {
      if (this.name == "button_qq") {
        loginButton = button.toInt32();
      } else if (this.name == "button_wechat") {
        branchButton = button.toInt32();
      } else if (this.name == "legal_checkbox_button") {
        autoUpdateToggleButton = button.toInt32();
        displayObjectSetXY(button, -60, -100);
      }
    }
  });
  Interceptor.replace(base.add(4886100 /* CustomButtonButtonPressed */), new NativeCallback(function(button) {
    console.log(loginButton);
    console.log(button.toInt32());
    if (loginButton && loginButton == button.toInt32()) {
      console.log("logging in");
      login();
      unload();
      loadScript();
      return button.add(124).readPointer();
    } else if (autoUpdateToggleButton && autoUpdateToggleButton == button.toInt32()) {
      autoUpdate = !autoUpdate;
    }
    return customButtonButtonPressed(button);
  }, "pointer", ["pointer"]));
  Interceptor.attach(base.add(13241992 /* TextFieldSetText */), {
    onEnter(args) {
      let text = decodeString(args[1]);
      if (text?.startsWith("I have carefully read and agree with")) {
        const autoUpdate2 = createStringObject("Auto-update");
        args[1] = autoUpdate2;
        displayObjectSetXY(args[0], 57.5, -140);
      } else if (text?.includes("SUPERCELL OY")) {
        const emptyStr = createStringObject("");
        args[1] = emptyStr;
      } else if (text == "QQ Login") {
        const playStr = createStringObject("Play");
        args[1] = playStr;
      } else if (text == "WeChat Login") {
        const branchStr = createStringObject("Branch");
        args[1] = branchStr;
      }
    }
  });
  Interceptor.replace(base.add(15381200 /* LoadMSDKManager */), new NativeCallback(function(a1) {
    return 0;
  }, "int", ["pointer"]));
  Interceptor.attach(
    base.add(9250008 /* GetMovieClipByName */),
    {
      onEnter(args) {
        if (args[1].readCString()?.includes("warningtext"))
          displayObjectSetXY(args[0], NaN, NaN);
      }
    }
  );
})();
