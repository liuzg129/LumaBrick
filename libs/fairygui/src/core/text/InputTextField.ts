import { TextField, GUTTER_X, GUTTER_Y } from "./TextField";
import { Rect } from "../../utils/Rect";
import type { TextEditor } from "../UIHost";
import { Stage } from "../Stage";
import { Vector2 } from "three";
import { defaultParser } from "../../utils/UBBParser";

export class InputTextField extends TextField {
    public maxLength: number;
    public keyboardType: string;
    public restrict: string;
    public editable: boolean;

    private _text2: string;
    private _password: boolean;
    private _promptText: string;
    private _decodedPromptText?: string;
    private _editing: boolean;

    private _element: TextEditor;

    public constructor() {
        super();
        this._touchDisabled = false;
        this.opaque = true;

        this.isInput = true;

        this._text2 = '';
        this.maxLength = 0;
        this.editable = true;

        this.on("focus_in", this.__focusIn, this, true);
        this.on("focus_out", this.__focusOut, this, true);
        this.on("removed_from_stage", this.__removed, this);
    }

    public get text(): string {
        return this._text2;
    }

    public set text(value: string) {
        this._text2 = value;

        this.updateText();
    }

    public get promptText(): string {
        return this._promptText;
    }

    public set promptText(value: string) {
        this._promptText = value;
        this._decodedPromptText = defaultParser.parse(value);

        this.updateText();
    }

    public get password(): boolean {
        return this._password;
    }

    public set password(value: boolean) {
        if (this._password != value) {
            this._password = value;
            this._element?.setPassword(value);
        }
    }

    private updateText() {
        if (this._text2.length == 0 && this._promptText)
            super.htmlText = this._decodedPromptText;
        else if (this._password)
            super.text = "*".repeat(this._text2.length);
        else
            super.text = this._text2;
        if (this._element)
            this._element.value = this._text2;
    }

    protected onSizeChanged() {
        super.onSizeChanged();

        if (!this._clipRect)
            this._clipRect = new Rect();
        this._clipRect.copy(this._contentRect);

        this._clipRect.x += GUTTER_X;
        this._clipRect.y += GUTTER_Y;
        this._clipRect.width -= GUTTER_X * 2;
        this._clipRect.height -= GUTTER_Y * 2;
    }

    public applyFormat() {
        super.applyFormat();

        this._element?.setFormat(this._textFormat, this._font.name);
    }

    public dispose() {
        if (this._editing)
            Stage.setFocus(null);
        super.dispose();
    }

    private __focusIn() {
        if (!this.editable || this._editing)
            return;

        if (!this._font)
            this.applyFormat();

        this.localToGlobal(0, 0, s_pos);
        this.localToGlobal(1, 1, s_scale);
        s_scale.sub(s_pos);
        this._element = Stage.host.openTextInput({
            singleLine: this.singleLine,
            password: this._password,
            maxLength: this.maxLength,
            value: this._text2,
            x: s_pos.x + GUTTER_X,
            y: s_pos.y,
            width: this.width,
            height: this.height,
            scaleX: s_scale.x,
            scaleY: s_scale.y,
            onInput: (value, composing) => {
                this._text2 = value;
                if (!composing)
                    this.dispatchEvent("changed");
            },
            onKey: code => this.dispatchEvent("onkeydown", code),
            onSubmit: () => this.dispatchEvent("submit"),
            onBlur: () => Stage.setFocus(null)
        });
        this._element.setFormat(this._textFormat, this._font.name);
        this._editing = true;
        this._graphics.material.visible = false;
        this.dispatchEvent("focus_in");
    }

    private __focusOut() {
        if (!this._editing)
            return;

        this._editing = false;
        this._element.close();
        this._element = null;
        this.updateText();
        this._graphics.material.visible = true;
        if (this.stage)
            this.dispatchEvent("focus_out");
    }

    private __removed() {
        if (this._editing)
            Stage.setFocus(null);
    }
}

var s_pos: Vector2 = new Vector2();
var s_scale: Vector2 = new Vector2();
