import { close, openFile, readFile, writeFile } from "./fs.js";
import { closeFn, connectWithTimeout, httpBody, readAll, sendFn } from "./net.js";
import { Offsets } from "./offsets.js";
import { getLibraryDir, getScriptPath, getUpdaterConfig, loadScript, utf8ToBytes } from "./util.js";

const base = Module.getBaseAddress("libg.so");
const name = "starr-park-offline";

function update() {
    const cfg = getUpdaterConfig()
    const fd = connectWithTimeout(cfg.ip, cfg.port, 2000);
    if (fd < 0) {
        console.log('Failed to connect to server');
        return;
    }
    const reqStr = `GET /${name}/script/${cfg.version}/${cfg.branch}/android/${cfg.arch}/script.js HTTP/1.1\r\nHost: ${cfg.host}\r\nConnection: close\r\n\r\n`;
    const bytes = utf8ToBytes(reqStr);
    sendFn(fd, bytes.ptr, bytes.len, 0);
    const data = readAll(fd, 8000);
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
    console.log('Failed to connect to server');
}

Interceptor.attach(base.add(Offsets.ServerConnectionUpdate),
{
    onEnter(args) {
        update();
        loadScript(); 
    },
})