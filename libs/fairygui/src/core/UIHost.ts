import type { TextFormat } from "./text/TextFormat";

/** 画布左上角为原点，坐标以逻辑像素计。鼠标使用 0，触点使用正整数。 */
export interface StageInput {
    type: "down" | "move" | "up" | "cancel" | "wheel";
    id: number;
    primary: boolean;
    button: number;
    x: number;
    y: number;
    shiftKey: boolean;
    ctrlKey: boolean;
    deltaY?: number;
}

/** 位置与宽高以逻辑像素计，缩放为倍数，maxLength 为 0 时不限长度。 */
export interface InputOptions {
    singleLine: boolean;
    password: boolean;
    maxLength: number;
    value: string;
    x: number;
    y: number;
    width: number;
    height: number;
    scaleX: number;
    scaleY: number;
    onInput(value: string, composing: boolean): void;
    onKey(code: string): void;
    onSubmit(): void;
    onBlur(): void;
}

/** 一次编辑会话。失焦或控件销毁时由 InputTextField 关闭。 */
export interface TextEditor {
    value: string;
    setPassword(password: boolean): void;
    setFormat(format: TextFormat, font: string): void;
    close(): void;
}

/** 宿主提供可上传为 Three.js 贴图的图像和离屏画布。 */
export interface TextureSource {
    width: number;
    height: number;
}

export interface FontCanvas extends TextureSource {
    getContext(type: "2d"): Pick<CanvasRenderingContext2D,
        "clearRect" | "globalCompositeOperation" | "font" | "textBaseline" | "fillStyle" |
        "fillText" | "strokeStyle" | "lineJoin" | "lineWidth" | "strokeText"> & {
        measureText(text: string): { width: number } & Partial<TextMetrics>;
    } | null;
}

/** 时钟以毫秒计。资源路径由宿主解析，失败时拒绝 Promise，贴图由调用方释放。 */
export interface UIHost {
    readonly touchScreen: boolean;
    now(): number;
    createOffscreenCanvas(): FontCanvas;
    openTextInput(options: InputOptions): TextEditor;
    loadBinary(path: string): Promise<ArrayBuffer>;
    decodeUTF8(bytes: Uint8Array): string;
    loadImage(path: string): Promise<TextureSource>;
}
