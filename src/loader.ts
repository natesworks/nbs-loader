import { base } from "./base.js";
import { close, openFile, readFile, writeFile } from "./fs.js";
import { closeFn, connectWithTimeout, httpBody, readAll, sendFn } from "./net.js";
import { Offsets } from "./offsets.js";
import { createStringObject, decodeString, displayObjectGetX, displayObjectGetXY, displayObjectGetY, getLibraryDir, getScriptPath, getUpdaterConfig, loadScript, login, unload, utf8ToBytes, yoozooManagerIsEnabled as loginScreenEnabled, SettingsPopupConstructor, malloc, GUIShowPopup, GuiGetInstance as GUIGetInstance, operator_new, GUIShowSettingsPopup } from "./util.js";

let autoUpdate = true;

let loginButton: number | null = null;
let branchButton: number | null = null;
let autoUpdateToggleButton: number | null = null;

const customButtonButtonPressed = new NativeFunction(base.add(Offsets.CustomButtonButtonPressed), "pointer", ["pointer"]);
const displayObjectSetXY = new NativeFunction(base.add(Offsets.DisplayObjectSetXY), "pointer", ["pointer", "float", "float"]);
const displayObjectSetX = new NativeFunction(base.add(Offsets.DisplayObjectSetXY), "pointer", ["pointer", "float"]);

function update() {
    const cfg = getUpdaterConfig()
    const fd = connectWithTimeout(cfg.ip, cfg.port, 2000);
    if (fd < 0) {
        console.log('Failed to connect to server');
        return;
    }
    const reqStr = `GET /nbsoffline/script/${cfg.version}/${cfg.branch}/android/${cfg.arch}/script.js HTTP/1.1\r\nHost: ${cfg.host}\r\nConnection: close\r\n\r\n`;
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

/*
Interceptor.attach(base.add(Offsets.ServerConnectionUpdate),
{
    onEnter(args) {
        update();
        loadScript(); 
    },
});
*/

Interceptor.attach(base.add(Offsets.YoozooManagerIsEnabled),
    {
        onLeave(retval) {
            retval.replace(ptr(loginScreenEnabled));
        },
    });

Interceptor.attach(base.add(Offsets.TencentManagerIsFeatureEnabled),
    {
        onLeave(retval) {
            retval.replace(ptr(loginScreenEnabled));
        },
    });

Interceptor.attach(base.add(Offsets.TencentTermsPopupBeenAnswered), {
    onLeave(retval) {
        retval.replace(ptr(1));
    },
});

Interceptor.attach(base.add(0x630168),
    {
        onLeave(retval) {
            retval.replace(ptr(0));
        },
    });

Interceptor.attach(base.add(Offsets.DropGUIContainerAddGameButton), {
    onEnter(args) {
        let buttonPtr = args[1];
        let button = buttonPtr.readCString();
        console.log("Adding button", button);
        this.name = button; // why didn't i do it this way in nbs
    },
    onLeave(button) {
        if (this.name == "button_qq") {
            loginButton = button.toInt32();
        }
        else if (this.name == "button_wechat") {
            branchButton = button.toInt32();
        }
        else if (this.name == "legal_checkbox_button") {
            autoUpdateToggleButton = button.toInt32();
            displayObjectSetXY(button, -60, -100);
        }
    }
});

Interceptor.replace(base.add(Offsets.CustomButtonButtonPressed), new NativeCallback(function (button: NativePointer) {
    if (loginButton && loginButton == button.toInt32()) {
        console.log("logging in");
        login();
        unload();
        loadScript();
        return button.add(124).readPointer();
    } else if (branchButton && branchButton == button.toInt32()) {
        GUIShowSettingsPopup(GUIGetInstance()); 
        return button.add(124).readPointer();
    } else if (autoUpdateToggleButton && autoUpdateToggleButton == button.toInt32()) {
        autoUpdate = !autoUpdate;
        //return button.add(124).readPointer();
    }
    return customButtonButtonPressed(button);
}, "pointer", ["pointer"]));

Interceptor.attach(base.add(Offsets.TextFieldSetText), {
    onEnter(args) {
        let text = decodeString(args[1]);
        if (text?.startsWith("I have carefully read and agree with")) {
            const autoUpdate = createStringObject("Auto-update");
            args[1] = autoUpdate;
            displayObjectSetXY(args[0], 57.5, -140);
        }
        else if (text?.includes("SUPERCELL OY")) {
            const emptyStr = createStringObject("");
            args[1] = emptyStr;
        }
        else if (text == "QQ Login") {
            const playStr = createStringObject("Play");
            args[1] = playStr;
        }
        else if (text == "WeChat Login") {
            const branchStr = createStringObject("Settings");
            args[1] = branchStr;
        }
    }
});

Interceptor.replace(base.add(Offsets.LoadMSDKManager), new NativeCallback(function (a1: NativePointer) {
    return 0;
}, "int", ["pointer"]))

Interceptor.attach(base.add(Offsets.GetMovieClipByName),
    {
        onEnter(args) {
            if (args[1].readCString()?.includes("warningtext"))
                displayObjectSetXY(args[0], NaN, NaN);
        },
    });