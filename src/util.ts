import { base } from "./base.js";
import { readFile, openFile, close, writeFile } from "./fs.js";
import { Offsets } from "./offsets.js";

// too lazy to make a file for native funcs
export const malloc = new NativeFunction(Module.getExportByName("libc.so", "malloc"), "pointer", ["uint"]);
export const operator_new = new NativeFunction(base.add(Offsets.OperatorNew), "pointer", ["uint"]);

export const StringCtor = new NativeFunction(base.add(Offsets.StringConstructor), "pointer", ["pointer", "pointer"]);
export const GuiGetInstance = new NativeFunction(base.add(Offsets.GUIGetInstance), "pointer", []);
export const SettingsPopupConstructor = new NativeFunction(base.add(Offsets.SettingsPopupConstructor), "pointer", ["pointer"]);
export const GUIShowPopup = new NativeFunction(base.add(Offsets.GUIShowPopup), "pointer", ["pointer", "pointer", "int", "int", "int"]);
export const GUIShowSettingsPopup = new NativeFunction(base.add(Offsets.GUIOpenSettingsPopup), "pointer", ["pointer"]);

export let yoozooManagerIsEnabled = 1;

export function unload() {
    Interceptor.detachAll();
    Interceptor.revert(base.add(Offsets.CustomButtonButtonPressed));
    Interceptor.revert(base.add(Offsets.LoadMSDKManager));
}

export function login() {
    yoozooManagerIsEnabled = 0;
    new NativeFunction(base.add(Offsets.GameStateManagerChangeState), "pointer", ["pointer", "int"])(base.add(Offsets.GameStateManagerInstance), 2);
    new NativeFunction(base.add(Offsets.GameMainReloadGame), "pointer", ["pointer"])(base.add(Offsets.GameMainInstance));
}

export function getPackageName(): string {
    return readFile(openFile("/proc/self/cmdline")).split("\0")[0];
}

export function getOriginalConfigPath(): string { // i hate esbuild
    return `/storage/emulated/0/Android/data/${getPackageName()}/files/updater.json`;
}

export function getUpdaterConfigPath(): string {
    return `/storage/emulated/0/Android/data/${getPackageName()}/files/updater.json`;
}

export function getScriptPath(): string {
    return `/storage/emulated/0/Android/data/${getPackageName()}/files/script.js`;
}

export function utf8ByteLength(s: string) {
    let bytes = 0;
    for (let i = 0; i < s.length; i++) {
        const c = s.charCodeAt(i);
        if (c < 0x80) bytes += 1;
        else if (c < 0x800) bytes += 2;
        else if (c >= 0xD800 && c <= 0xDBFF) {
            bytes += 4;
            i++;
        } else bytes += 3;
    }
    return bytes;
}

export function utf8ToBytes(s: string) {
    const len = utf8ByteLength(s);
    const buf = malloc(len);
    let off = 0;
    for (let i = 0; i < s.length; i++) {
        let c = s.charCodeAt(i);
        if (c < 0x80) {
            buf.add(off++).writeU8(c);
        } else if (c < 0x800) {
            buf.add(off++).writeU8(0xC0 | (c >> 6));
            buf.add(off++).writeU8(0x80 | (c & 0x3F));
        } else if (c >= 0xD800 && c <= 0xDBFF) {
            const high = c;
            const low = s.charCodeAt(++i);
            const cp = ((high - 0xD800) << 10) + (low - 0xDC00) + 0x10000;
            buf.add(off++).writeU8(0xF0 | (cp >> 18));
            buf.add(off++).writeU8(0x80 | ((cp >> 12) & 0x3F));
            buf.add(off++).writeU8(0x80 | ((cp >> 6) & 0x3F));
            buf.add(off++).writeU8(0x80 | (cp & 0x3F));
        } else {
            buf.add(off++).writeU8(0xE0 | (c >> 12));
            buf.add(off++).writeU8(0x80 | ((c >> 6) & 0x3F));
            buf.add(off++).writeU8(0x80 | (c & 0x3F));
        }
    }
    return {
        ptr: buf,
        len
    };
}

export function getLibraryDir() {
    const mapsFd = openFile("/proc/self/maps");
    const maps = readFile(mapsFd)
    const lines = maps.split("\n")
    let libName = "libNBS.so"
    for (const line of lines) {
        const parts = line.trim().split(/\s+/)
        if (parts.length >= 6) {
            const path = parts[5]
            if (path.includes(libName)) {
                const lastSlash = path.lastIndexOf("/")
                close(mapsFd);
                return lastSlash !== -1 ? path.slice(0, lastSlash) : path
            }
        }
    }
    throw new Error("libNBS.so not found")
}

export function getUpdaterConfig() {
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

export function loadScript() {
    const scriptFd = openFile(getScriptPath());
    const scriptContent = readFile(scriptFd);
    Interceptor.detachAll();
    Script.evaluate("NBS", scriptContent);
}

export function decodeString(src: NativePointer): string | null {
    const length = src.add(4).readInt();
    if (length >= 8) {
        return src.add(Process.pointerSize * 2).readPointer().readUtf8String(length);
    }
    return src.add(Process.pointerSize * 2).readUtf8String(length);
}

export function strPtr(message: string) {
    const charPtr = malloc(message.length + 1);
    (Memory as any).writeUtf8String(charPtr, message);
    return charPtr;
}

export function createStringObject(text: string) {
    const strptr = strPtr(text);
    const ptr = malloc(128);
    StringCtor(ptr, strptr);
    return ptr;
}

export function displayObjectGetXY(displayobject: NativePointer): number[] {
    let x = displayobject.add(Offsets.PosX).readFloat();
    let y = displayobject.add(Offsets.PosY).readFloat();
    return [x, y];
}

export function displayObjectGetX(displayobject: NativePointer): number {
    let x = displayobject.add(Offsets.PosX).readFloat();
    return x;
}

export function displayObjectGetY(displayobject: NativePointer): number {
    let y = displayobject.add(Offsets.PosY).readFloat();
    return y;
}