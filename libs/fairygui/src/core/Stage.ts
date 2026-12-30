import { FontManager } from "./text/FontManager";
import { OrthographicCamera, Scene, Vector2, AudioListener, Object3D, Camera, PerspectiveCamera, Vector3, Texture } from "three";
import { Timers } from "../utils/Timers";
import { DisplayObject, traverseUpdate, traverseHitTest } from "./DisplayObject";
import { EventPool, lastInput } from "../event/Event";
import { EventDispatcher } from "../event/EventDispatcher";
import type { StageInput, UIHost } from "./UIHost";

export var UILayer: number = 1;

export class Stage {
    public static fontRebuilt?: boolean;
    public static audioListener?: AudioListener;
    public static disableMatrixValidation: boolean;
    public static readonly eventDispatcher = new EventDispatcher();

    public static host: UIHost;

    /** 宿主在创建 UI 前初始化一次，画布布局和方向由平台负责。 */
    public static init(host: UIHost, defaultLayer: number = 1) {
        this.host = host;
        UILayer = defaultLayer;
        _camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1000);
        _camera.layers.set(UILayer);
        _scene = new Scene();
        _touches = Array.from({ length: 5 }, () => new TouchInfo());
        _touchCount = 0;
        _touchPos = new Vector2();
    }

    /** 尺寸为逻辑像素，像素比与渲染器实际设置一致。 */
    public static resize(width: number, height: number, pixelRatio: number) {
        _width = width;
        _height = height;
        if (_devicePixelRatio !== pixelRatio) {
            _devicePixelRatio = pixelRatio;
            FontManager.setPixelRatio(pixelRatio);
        }
        updateCamera();
        this.eventDispatcher.dispatchEvent("size_changed");
    }

    /** 先派发 UI 事件，再将当前命中结果返回给场景。 */
    public static handleInput(input: StageInput): boolean {
        return handleInput(input);
    }

    /** 返回新纹理，由 UI 包或外部图片控件释放。 */
    public static async loadTexture(path: string): Promise<Texture> {
        const image = await Stage.host.loadImage(path);
        const texture = new Texture();
        texture.image = image;
        texture.needsUpdate = true;
        return texture;
    }

    public static set scene(value: Scene) {
        _scene = value;
    }

    public static get scene(): Scene {
        return _scene;
    }

    public static get devicePixelRatio(): number {
        return _devicePixelRatio;
    }

    public static get touchScreen(): boolean {
        return Stage.host.touchScreen;
    }

    public static get camera(): Camera {
        return _camera;
    }

    public static set camera(value: Camera) {
        _camera = value;
    }

    public static get width(): number {
        return _width;
    }

    public static get height(): number {
        return _height;
    }

    public static get touchPos(): Vector2 {
        return _touchPos;
    }

    public static get touchTarget(): DisplayObject {
        return _touchTarget;
    }

    public static get touchCount(): number {
        return _touchCount;
    }

    public static getTouchPos(touchId?: number, ret?: Vector2): Vector2 {
        if (!ret)
            ret = new Vector2();
        if (touchId == null || touchId == -1)
            ret.copy(_touchPos);
        else {
            let touch = getTouch(touchId);
            if (touch)
                ret.set(touch.x, touch.y);
            else
                ret.copy(_touchPos);
        }
        return ret;
    }

    public static addTouchMonitor(touchId: number, target: EventDispatcher) {
        let touch: TouchInfo = getTouch(touchId);
        if (touch.touchMonitors.indexOf(target) == -1)
            touch.touchMonitors.push(target);
    }

    public static removeTouchMonitor(target: EventDispatcher) {
        for (let j = 0; j < 5; j++) {
            let touch = _touches[j];
            let i = touch.touchMonitors.indexOf(target);
            if (i != -1)
                touch.touchMonitors[i] = null;
        }
    }

    public static cancelClick(touchId: number) {
        for (let j = 0; j < 5; j++) {
            let touch = _touches[j];
            if (touch.touchId == touchId)
                touch.clickCancelled = true;
        }
    }

    public static update() {
        this.disableMatrixValidation = true;

        traverseUpdate(_scene, null, 1);

        if (this.fontRebuilt) {
            _scene.traverseVisible(obj => {
                let dobj = (<any>obj)["$owner"];
                if (dobj && ('redraw' in dobj))
                    dobj.redraw();
            });
            this.fontRebuilt = false;
        }

        this.disableMatrixValidation = false;
    }

    public static hitTest(x: number, y: number, forTouch?: boolean): DisplayObject {
        return hitTest(x, y, forTouch);
    }

    public static setFocus(obj: DisplayObject | null) {
        setFocus(obj);
    }
}

type HitTestRay = { origin: Vector3, direction: Vector3 };
var hit_tmp: Vector3 = new Vector3();
var hit_tmp2: Vector2 = new Vector2();

export class HitTestContext {
    public readonly screenPt: Vector3 = new Vector3();
    public forTouch: boolean;

    private _camera: Camera;
    private _ray: HitTestRay;

    public get camera(): Camera {
        return this._camera;
    }

    public set camera(value: Camera) {
        this._camera = value;
        this._ray = (<any>this._camera)["$hitTestRay"];
        if (!this._ray)
            (<any>this._camera)["$hitTestRay"] = this._ray = { origin: new Vector3(), direction: new Vector3() };

        screenToWorld(this._camera, this.screenPt.x, this.screenPt.y, this._ray.origin, this._ray.direction);
    }

    public get ray(): HitTestRay {
        return this._ray;
    }

    public set ray(value: HitTestRay) {
        this._ray = value;
    }

    public getLocal(obj: DisplayObject): Vector2 {
        hit_tmp.copy(this._ray.origin);
        obj.worldToLocal(hit_tmp, this._ray.direction);
        hit_tmp2.set(hit_tmp.x, hit_tmp.y);
        return hit_tmp2;
    }
}

const clickTestThreshold = 10;

var _camera: Camera;
var _scene: Scene;
var _touches: Array<TouchInfo>;
var _touchTarget: DisplayObject;
var _touchPos: Vector2;
var _touchCount: number;
var _rollOverChain: Array<DisplayObject> = [];
var _rollOutChain: Array<DisplayObject> = [];
var _hitTestContext: HitTestContext = new HitTestContext();
var _width: number;
var _height: number;
var _devicePixelRatio: number = 1;

function updateCamera() {
    let aspectRatio = _width / _height;

    if (_camera instanceof OrthographicCamera) {
        let cameraSize = _height / 2;

        _camera.left = -cameraSize * aspectRatio;
        _camera.right = cameraSize * aspectRatio;
        _camera.top = cameraSize;
        _camera.bottom = -cameraSize;

        _camera.position.x = cameraSize * aspectRatio;
        _camera.position.y = -cameraSize;
        _camera.position.z = 0;

        _camera.updateProjectionMatrix();
    }
    else if (_camera instanceof PerspectiveCamera) {
        _camera.aspect = aspectRatio;
        _camera.updateProjectionMatrix();
    }
}

function handleInput(input: StageInput): boolean {
    const { id, type, x, y } = input;
    const mouse = id === 0;
    let touch = getTouch(id);
    if (!touch) {
        if (type !== "down" && !mouse)
            return false;
        touch = _touches.find(item => item.touchId === -1);
        if (!touch)
            return false;
        touch.touchId = id;
    }

    _touchPos.set(x, y);
    touch.shiftKey = input.shiftKey;
    touch.ctrlKey = input.ctrlKey;
    const target = type === "cancel" ? null : hitTest(x, y, true);
    touch.target = _touchTarget = target;

    if (touch.x !== x || touch.y !== y) {
        touch.x = x;
        touch.y = y;
        if (type !== "cancel" && (mouse || touch.began))
            touch.move();
    }
    if (touch.lastRollOver !== target)
        handleRollOver(touch);

    if (type === "wheel" && target) {
        touch.mouseWheelDelta = input.deltaY;
        setLastInput(touch);
        bubbleEvent(target.obj3D, "mouse_wheel");
        touch.mouseWheelDelta = 0;
    }
    else if (type === "down" && !touch.began) {
        _touchCount++;
        touch.begin();
        touch.button = input.button;
        setFocus(target);
        setLastInput(touch);
        if (target)
            bubbleEvent(target.obj3D, "touch_begin");
    }
    else if ((type === "up" || type === "cancel") && touch.began) {
        _touchCount--;
        if (type === "cancel")
            touch.clickCancelled = true;
        touch.end();
        const clickTarget = touch.clickTest();
        if (clickTarget) {
            setLastInput(touch);
            bubbleEvent(clickTarget.obj3D, touch.button === 0 ? "click" : "right_click");
        }

        touch.button = -1;
        if (!mouse) {
            touch.target = null;
            handleRollOver(touch);
            touch.touchId = -1;
        }
    }
    return !!target;
}

function getTouch(touchId: number): TouchInfo {
    for (let j: number = 0; j < 5; j++) {
        let touch: TouchInfo = _touches[j];
        if (touchId == -1 && touch.touchId != -1
            || touchId != -1 && touch.touchId == touchId)
            return touch;
    }

    return null;
}

function handleRollOver(touch: TouchInfo) {
    _rollOverChain.length = 0;
    _rollOutChain.length = 0;

    if (touch.lastRollOver) {
        _rollOutChain.push(touch.lastRollOver);
        touch.lastRollOver.obj3D.traverseAncestors(obj => {
            let dobj = (<any>obj)["$owner"];
            if (dobj)
                _rollOutChain.push(dobj);
        });
    }
    touch.lastRollOver = touch.target;

    if (touch.target) {
        let obj = touch.target.obj3D;
        while (obj) {
            let dobj = (<any>obj)["$owner"];
            if (dobj) {
                let i = _rollOutChain.indexOf(dobj);
                if (i != -1) {
                    _rollOutChain.splice(i, _rollOutChain.length - i);
                    break;
                }

                _rollOverChain.push(dobj);
            }
            obj = obj.parent;
        }
    }

    let cnt: number = _rollOutChain.length;
    if (cnt > 0) {
        for (let i = 0; i < cnt; i++) {
            let element = _rollOutChain[i];
            if (element.stage)
                element.dispatchEvent("roll_out", null);
        }
        _rollOutChain.length = 0;
    }

    cnt = _rollOverChain.length;
    if (cnt > 0) {
        for (let i = 0; i < cnt; i++) {
            let element = _rollOverChain[i];
            if (element.stage)
                element.dispatchEvent("roll_over", null);
        }
        _rollOverChain.length = 0;
    };
}

function hitTest(x: number, y: number, forTouch?: boolean) {
    if (!_hitTestContext) _hitTestContext = new HitTestContext();
    Stage.disableMatrixValidation = true;

    _hitTestContext.screenPt.set(x, y, 0);
    _hitTestContext.camera = _camera;
    _hitTestContext.forTouch = forTouch != null ? forTouch : true;

    let ret = traverseHitTest(_scene, _hitTestContext);

    Stage.disableMatrixValidation = false;

    return ret;
}

var activeTextInput: DisplayObject;
function setFocus(obj: DisplayObject): void {
    if (activeTextInput == obj)
        return;

    if (activeTextInput) {
        let t = activeTextInput;
        activeTextInput = null;
        t.dispatchEvent("focus_out");
    }

    if (!obj || !(<any>obj)["isInput"])
        return;

    activeTextInput = obj;
    activeTextInput.dispatchEvent("focus_in");
}

var s_v3: Vector3 = new Vector3();
export function screenToWorld(camera: Camera, x: number, y: number, outPt: Vector3, outDir: Vector3) {
    outPt.set((x / _width) * 2 - 1, - (y / _height) * 2 + 1, 0);
    outPt.unproject(camera);

    if ((<any>camera)["isPerspectiveCamera"]) {
        s_v3.setFromMatrixPosition(camera.matrixWorld);
        outDir.copy(outPt).sub(s_v3).normalize();
        outDir.multiplyScalar(-1);
    }
    else
        outDir.set(0, 0, 1);
}

export function worldToScreen(camera: Camera, input: Vector3, output: Vector2) {
    s_v3.copy(input);
    s_v3.project(camera);
    output.set((s_v3.x + 1) / 2 * _width, (1 - s_v3.y) / 2 * _height);
}

function setLastInput(touch: TouchInfo) {
    lastInput.touchId = touch.touchId;
    lastInput.x = touch.x;
    lastInput.y = touch.y;
    lastInput.clickCount = touch.clickCount;
    lastInput.mouseWheelDelta = touch.mouseWheelDelta;
    lastInput.button = touch.button;
    lastInput.holdTime = touch.holdTime;
    lastInput.ctrlKey = touch.ctrlKey;
    lastInput.shiftKey = touch.shiftKey;
    lastInput.commandKey = touch.commandKey;
}

class TouchInfo {
    public x: number;
    public y: number;
    public touchId: number;
    public clickCount: number;
    public mouseWheelDelta: number;
    public button: number;
    public shiftKey: boolean;
    public ctrlKey: boolean;
    public commandKey: boolean;

    public downX: number;
    public downY: number;
    public downTime: number;
    public downFrame: number;
    public began: boolean;
    public clickCancelled: boolean;
    public lastClickTime: number;
    public lastClickX: number;
    public lastClickY: number;
    public lastClickButton: number;
    public holdTime: number;
    public target: DisplayObject;
    public downTargets: DisplayObject[];
    public lastRollOver: DisplayObject;
    public touchMonitors: Array<EventDispatcher>;

    public constructor() {
        this.downTargets = new Array<DisplayObject>();
        this.touchMonitors = new Array<EventDispatcher>();
        this.reset();
    }

    public reset() {
        this.touchId = -1;
        this.x = 0;
        this.y = 0;
        this.clickCount = 0;
        this.button = -1;
        this.mouseWheelDelta = 0;
        this.lastClickTime = 0;
        this.began = false;
        this.target = null;
        this.downTargets.length = 0;
        this.lastRollOver = null;
        this.clickCancelled = false;
        this.touchMonitors.length = 0;
    }

    public begin() {
        this.began = true;
        this.clickCancelled = false;
        this.downX = this.x;
        this.downY = this.y;
        // holdTime 和连击间隔以秒计。
        this.downTime = Stage.host.now() / 1000;
        this.downFrame = Timers.frameCount;
        this.holdTime = 0;

        this.downTargets.length = 0;
        if (this.target) {
            this.downTargets.push(this.target);
            this.target.obj3D.traverseAncestors(obj => {
                let dobj = (<any>obj)["$owner"];
                if (dobj)
                    this.downTargets.push(dobj);
            });
        }
    }

    public move() {
        if (this.began)
            this.holdTime = (Timers.frameCount - this.downFrame) == 1 ? (1 / 60) : (Stage.host.now() / 1000 - this.downTime);

        setLastInput(this);

        if (Math.abs(this.x - this.downX) > 50 || Math.abs(this.y - this.downY) > 50) this.clickCancelled = true;

        if (this.touchMonitors.length > 0) {
            let len = this.touchMonitors.length;
            for (let i = 0; i < len; i++) {
                let e = this.touchMonitors[i];
                if ((e instanceof DisplayObject) && !e.stage)
                    this.touchMonitors[i] = null;
            }

            bubbleEvent(null, "touch_move", null, this.touchMonitors);
        }
        else
            Stage.eventDispatcher.dispatchEvent("touch_move");
    }

    public end() {
        this.began = false;
        let now = Stage.host.now() / 1000;

        if (this.downTargets.length == 0
            || this.clickCancelled
            || Math.abs(this.x - this.downX) > clickTestThreshold
            || Math.abs(this.y - this.downY) > clickTestThreshold) {
            this.clickCancelled = true;
            this.lastClickTime = 0;
            this.clickCount = 1;
        }
        else {
            if (now - this.lastClickTime < 0.35
                && Math.abs(this.x - this.lastClickX) < clickTestThreshold
                && Math.abs(this.y - this.lastClickY) < clickTestThreshold
                && this.lastClickButton == this.button) {
                if (this.clickCount == 2)
                    this.clickCount = 1;
                else
                    this.clickCount++;
            }
            else
                this.clickCount = 1;
            this.lastClickTime = now;
            this.lastClickX = this.x;
            this.lastClickY = this.y;
            this.lastClickButton = this.button;
        }

        //当间隔一帧时，使用帧率计算时间，避免掉帧因素
        this.holdTime = (Timers.frameCount - this.downFrame) == 1 ? (1 / 60) : (now - this.downTime);
        setLastInput(this);

        let bubbleFrom = this.target ? this.target.obj3D : Stage.scene;

        if (this.touchMonitors.length > 0) {
            let len = this.touchMonitors.length;
            for (let i = 0; i < len; i++) {
                let e = this.touchMonitors[i];
                if ((e instanceof DisplayObject) && !e.stage)
                    this.touchMonitors[i] = null;
            }
            bubbleEvent(bubbleFrom, "touch_end", null, this.touchMonitors);

            this.touchMonitors.length = 0;
        }
        else
            bubbleEvent(bubbleFrom, "touch_end");
    }

    public clickTest(): DisplayObject {
        if (this.clickCancelled) {
            this.downTargets.length = 0;
            return null;
        }

        let obj: DisplayObject = this.downTargets[0];
        if (obj.stage) {
            this.downTargets.length = 0;
            return obj;
        }

        obj = this.target;
        while (obj) {
            let i = this.downTargets.indexOf(obj);
            if (i != -1 && obj.stage)
                break;

            obj = obj.parent ? (<any>obj.parent)["$owner"] : null;
        }

        this.downTargets.length = 0;

        return obj;
    }
}

export function broadcastEvent(p: Object3D, type: string, data?: any): void {
    p = p || Stage.scene;

    let ev = EventPool.borrow();
    ev._type = type;
    ev.data = data;
    let arr = ev._callChain;

    p.traverseVisible(obj => {
        let dobj = (<any>obj)["$owner"];
        if (dobj)
            arr.push(dobj);
    });

    arr.forEach(obj => {
        let col = obj._listeners[type];
        if (col) {
            if (col.captures.length > 0)
                obj._dispatch(col, ev, true);

            if (col.callbacks.length > 0)
                obj._dispatch(col, ev, false);
        }
    });

    arr.length = 0;
    EventPool.returns(ev);
}

export function bubbleEvent(p: Object3D, type: string, data?: any, addChain?: Array<EventDispatcher>): void {
    p = p || Stage.scene;

    let ev = EventPool.borrow();
    ev._type = type;
    ev.data = data;
    ev._initiator = (<any>p)["$owner"];
    let arr = ev._callChain;

    if (ev.initiator)
        arr.push(ev.initiator);
    p.traverseAncestors(obj => {
        let dobj = (<any>obj)["$owner"];
        if (dobj)
            arr.push(dobj);
    });

    for (let i = arr.length - 1; i >= 0; i--) {
        let obj = arr[i];
        let col = obj._listeners[type];
        if (col && col.captures.length > 0) {
            obj._dispatch(col, ev, true);
            if (ev._touchCapture) {
                ev._touchCapture = false;
                if (type == "touch_begin")
                    Stage.addTouchMonitor(ev.input.touchId, obj);
            }
        }
    }

    if (!ev._stopsPropagation) {
        for (let i = 0; i < arr.length; i++) {
            let obj = arr[i];
            let col = obj._listeners[type];
            if (col && col.callbacks.length > 0) {
                obj._dispatch(col, ev, false);
                if (ev._touchCapture) {
                    ev._touchCapture = false;
                    if (type == "touch_begin")
                        Stage.addTouchMonitor(ev.input.touchId, obj);
                }

                if (ev._stopsPropagation)
                    break;
            }
        }

        if (addChain) {
            for (let i = 0; i < addChain.length; i++) {
                let obj = addChain[i];
                if (obj && arr.indexOf(obj) == -1) {
                    let col = obj._listeners[type];
                    if (col) {
                        if (col.captures.length > 0)
                            obj._dispatch(col, ev, true);

                        if (col.callbacks.length > 0)
                            obj._dispatch(col, ev, false);
                    }
                }
            }
        }
    }

    arr.length = 0;
    EventPool.returns(ev);
}