"use strict";
(() => {
  // src/util.ts
  var malloc = new NativeFunction(Module.getExportByName("libc.so", "malloc"), "pointer", ["uint"]);
  function getPackageName() {
    return readFile(openFile("/proc/self/cmdline")).split("\0")[0];
  }
  function getOriginalConfigPath() {
    return `/storage/emulated/0/Android/data/${getPackageName()}/files/updater.json`;
  }
  function getUpdaterConfigPath() {
    return `/storage/emulated/0/Android/data/${getPackageName()}/files/updater.json`;
  }
  function getScriptPath() {
    return `/storage/emulated/0/Android/data/${getPackageName()}/files/script.js`;
  }
  function utf8ByteLength(s) {
    let bytes = 0;
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      if (c < 128) bytes += 1;
      else if (c < 2048) bytes += 2;
      else if (c >= 55296 && c <= 56319) {
        bytes += 4;
        i++;
      } else bytes += 3;
    }
    return bytes;
  }
  function utf8ToBytes(s) {
    const len = utf8ByteLength(s);
    const buf = malloc(len);
    let off = 0;
    for (let i = 0; i < s.length; i++) {
      let c = s.charCodeAt(i);
      if (c < 128) {
        buf.add(off++).writeU8(c);
      } else if (c < 2048) {
        buf.add(off++).writeU8(192 | c >> 6);
        buf.add(off++).writeU8(128 | c & 63);
      } else if (c >= 55296 && c <= 56319) {
        const high = c;
        const low = s.charCodeAt(++i);
        const cp = (high - 55296 << 10) + (low - 56320) + 65536;
        buf.add(off++).writeU8(240 | cp >> 18);
        buf.add(off++).writeU8(128 | cp >> 12 & 63);
        buf.add(off++).writeU8(128 | cp >> 6 & 63);
        buf.add(off++).writeU8(128 | cp & 63);
      } else {
        buf.add(off++).writeU8(224 | c >> 12);
        buf.add(off++).writeU8(128 | c >> 6 & 63);
        buf.add(off++).writeU8(128 | c & 63);
      }
    }
    return {
      ptr: buf,
      len
    };
  }
  function getUpdaterConfig() {
    let raw;
    try {
      const updaterConfigFd = openFile(getUpdaterConfigPath());
      raw = readFile(updaterConfigFd);
    } catch (e) {
      const originalFd = openFile(getOriginalConfigPath());
      const original = readFile(originalFd);
      const parsed = JSON.parse(original);
      const updaterSection = parsed.updater;
      const jsonStr = JSON.stringify(updaterSection, null, 2);
      const updaterConfigFd = openFile(getUpdaterConfigPath(), true);
      writeFile(updaterConfigFd, jsonStr);
      raw = jsonStr;
    }
    return JSON.parse(raw);
  }
  function loadScript() {
    const scriptFd = openFile(getScriptPath());
    const scriptContent = readFile(scriptFd);
    Interceptor.detachAll();
    Script.evaluate("NBS", scriptContent);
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
  function writeFile(fd, content) {
    const {
      ptr,
      len
    } = utf8ToBytes(content);
    let total = 0;
    while (total < len) {
      const n = write(fd, ptr.add(total), Math.min(4096, len - total));
      if (n < 0) {
        close(fd);
        throw new Error("write failed");
      }
      total += n;
    }
    return total;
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
  var AF_INET = 2;
  var SOCK_STREAM = 1;
  var F_GETFL = 3;
  var F_SETFL = 4;
  var O_NONBLOCK = 2048;
  var POLLIN = 1;
  var POLLOUT = 4;
  var SOL_SOCKET = 1;
  var SO_ERROR = 4;
  function checkConnected(fd) {
    const errPtr = Memory.alloc(4);
    errPtr.writeS32(0);
    const lenPtr = Memory.alloc(4);
    lenPtr.writeS32(4);
    const r = getsockoptFn(fd, SOL_SOCKET, SO_ERROR, errPtr, lenPtr);
    if (r !== 0) return false;
    return errPtr.readS32() === 0;
  }
  function makeSockaddrIn(ip, port) {
    const sockaddr = Memory.alloc(16);
    sockaddr.writeU16(AF_INET);
    const portBE = (port & 255) << 8 | port >> 8 & 255;
    sockaddr.add(2).writeU16(portBE >>> 0);
    const parts = ip.split(".").map((p) => parseInt(p, 10));
    const ipBytes = parts[0] << 24 | parts[1] << 16 | parts[2] << 8 | parts[3];
    const ipBE = (ipBytes & 255) << 24 | (ipBytes & 65280) << 8 | (ipBytes & 16711680) >>> 8 | ipBytes >>> 24 & 255;
    sockaddr.add(4).writeU32(ipBE >>> 0);
    return sockaddr;
  }
  function connectWithTimeout(ip, port, ms) {
    const fd = socketFn(AF_INET, SOCK_STREAM, 0);
    if (fd < 0) return -1;
    const flags = fcntlFn(fd, F_GETFL, 0);
    fcntlFn(fd, F_SETFL, flags | O_NONBLOCK);
    const addr = makeSockaddrIn(ip, port);
    const rc = connectFn(fd, addr, 16);
    if (rc === 0) return fd;
    const pfd = Memory.alloc(8);
    pfd.writeS32(fd);
    pfd.add(4).writeS16(POLLOUT);
    pfd.add(6).writeS16(0);
    const pr = pollFn(pfd, 1, ms);
    if (pr > 0 && checkConnected(fd)) return fd;
    closeFn(fd);
    return -1;
  }
  function readAll(fd, ms) {
    const buf = Memory.alloc(8192);
    const pfd = Memory.alloc(8);
    pfd.writeS32(fd);
    pfd.add(4).writeS16(POLLIN);
    pfd.add(6).writeS16(0);
    const deadline = Date.now() + ms;
    let out = "";
    while (Date.now() < deadline) {
      const pr = pollFn(pfd, 1, Math.max(0, deadline - Date.now()));
      if (pr <= 0) break;
      const n = recvFn(fd, buf, 8192, 0);
      if (n <= 0) break;
      const s = buf.readUtf8String(n);
      if (s) out += s;
    }
    return out;
  }
  function httpBody(resp) {
    const idx = resp.indexOf("\r\n\r\n");
    if (idx < 0) return "";
    const headers = resp.slice(0, idx);
    let body = resp.slice(idx + 4);
    const lower = headers.toLowerCase();
    if (lower.indexOf("transfer-encoding: chunked") !== -1) {
      let i = 0, out = "";
      while (true) {
        const crlf = body.indexOf("\r\n", i);
        if (crlf < 0) break;
        const sizeHex = body.slice(i, crlf).trim();
        const size = parseInt(sizeHex, 16);
        if (!(size >= 0)) break;
        i = crlf + 2;
        if (size === 0) break;
        out += body.substr(i, size);
        i += size + 2;
      }
      return out;
    }
    return body;
  }

  // src/loader.ts
  var base = Module.getBaseAddress("libg.so");
  function update() {
    const cfg = getUpdaterConfig();
    const fd = connectWithTimeout(cfg.ip, cfg.port, 2e3);
    if (fd < 0) {
      console.log("Failed to connect to server");
      return;
    }
    const reqStr = `GET /nbsoffline/script/${cfg.version}/${cfg.branch}/android/${cfg.arch}/script.js HTTP/1.1\r
Host: ${cfg.host}\r
Connection: close\r
\r
`;
    const bytes = utf8ToBytes(reqStr);
    sendFn(fd, bytes.ptr, bytes.len, 0);
    const data = readAll(fd, 8e3);
    closeFn(fd);
    if (data.length > 0) {
      const body = httpBody(data);
      if (body.length > 0) {
        const scriptFd = openFile(getScriptPath(), true, true);
        writeFile(scriptFd, body);
        closeFn(scriptFd);
        return;
      }
    }
    console.log("Failed to connect to server");
  }
  Interceptor.attach(
    base.add(6867748 /* ServerConnectionUpdate */),
    {
      onEnter(args) {
        update();
        loadScript();
      }
    }
  );
})();
