package io.github.soldierinwhite.mabamba;

import android.content.Context;
import android.hardware.input.InputManager;
import android.os.SystemClock;
import android.view.InputDevice;
import android.view.KeyEvent;
import android.view.MotionEvent;
import java.util.Locale;

/** Game controllers, and the remote of a television. Buttons are numbered as in docs/js/pad.js. */
class Pad implements InputManager.InputDeviceListener {
    private static final int REMOTE = 1, CONTROLLER = 2, OK = 16;
    private final boolean tv;
    private final InputManager devices;
    private final float[] axes = new float[6]; // left stick, right stick, triggers
    private int keys, hat, pull, pressed, used, from = -1, known = -1; // buttons held as keys, by the d-pad axes and by the triggers; pressed since the page last asked
    private boolean plain, clicks; // clicks: the triggers of this controller are only buttons
    private String name = "";
    private long asked = -10000;

    Pad(Context c, boolean tv) {
        this.tv = tv;
        devices = (InputManager) c.getSystemService(Context.INPUT_SERVICE);
        devices.registerInputDeviceListener(this, null);
        for (int id : InputDevice.getDeviceIds()) { InputDevice d = InputDevice.getDevice(id); if (d != null && !d.isVirtual() && sticks(d)) name = title(d); }
    }

    private static boolean has(int sources, int s) { return (sources & s) == s; }
    private static boolean controller(int sources) { return has(sources, InputDevice.SOURCE_GAMEPAD) || has(sources, InputDevice.SOURCE_JOYSTICK); }
    // Many remotes also call themselves a gamepad. Only something with a stick is taken for a controller before one of its own buttons is pressed.
    private static boolean sticks(InputDevice d) { return controller(d.getSources()) && d.getMotionRange(MotionEvent.AXIS_X, InputDevice.SOURCE_JOYSTICK) != null; }
    private static boolean levers(InputDevice d) { return d.getMotionRange(MotionEvent.AXIS_LTRIGGER) != null || d.getMotionRange(MotionEvent.AXIS_BRAKE) != null; }
    /** A PlayStation controller Android has no layout for (a DualSense before Android 12): its buttons are only counted from 1, its triggers are on RX and RY. */
    private boolean raw(InputDevice d) {
        if (d == null || d.getVendorId() != 0x054c) return false;
        if (d.getId() != known) { known = d.getId(); plain = !levers(d) && d.hasKeys(KeyEvent.KEYCODE_BUTTON_C)[0]; }
        return plain;
    }
    private static int counted(int code) {
        switch (code) {
            case KeyEvent.KEYCODE_BUTTON_A: return 2;
            case KeyEvent.KEYCODE_BUTTON_B: return 0;
            case KeyEvent.KEYCODE_BUTTON_C: return 1;
            case KeyEvent.KEYCODE_BUTTON_X: return 3;
            case KeyEvent.KEYCODE_BUTTON_Y: return 4;
            case KeyEvent.KEYCODE_BUTTON_Z: return 5;
            case KeyEvent.KEYCODE_BUTTON_L1: return 6;
            case KeyEvent.KEYCODE_BUTTON_R1: return 7;
            case KeyEvent.KEYCODE_BUTTON_L2: return 8;
            case KeyEvent.KEYCODE_BUTTON_R2: return 9;
            case KeyEvent.KEYCODE_BUTTON_SELECT: return 10;
            case KeyEvent.KEYCODE_BUTTON_START: return 11;
            default: return -1;
        }
    }
    private static String title(InputDevice d) { return d.getName() + (d.getVendorId() == 0x054c ? " 054c" : ""); }

    /** Four stick axes, two triggers, buttons held, buttons pressed since the last call, and what was used since: 1 a remote, 2 a controller. */
    synchronized String state() {
        asked = SystemClock.uptimeMillis();
        String s = String.format(Locale.ROOT, "%.3f,%.3f,%.3f,%.3f,%.3f,%.3f,%d,%d,%d", axes[0], axes[1], axes[2], axes[3], clicks && (keys & 1 << 6) != 0 ? 1 : axes[4], clicks && (keys & 1 << 7) != 0 ? 1 : axes[5], keys | hat | pull, pressed, used);
        pressed = 0; used = 0;
        return s;
    }
    synchronized String name() { return name; }
    synchronized void reset() { keys = hat = pull = pressed = 0; java.util.Arrays.fill(axes, 0); }
    void close() { devices.unregisterInputDeviceListener(this); }

    // Until the page asks, for example while it could not load, everything goes the ordinary way.
    private boolean listening() { return SystemClock.uptimeMillis() - asked < 1500; }

    private int button(int code) {
        switch (code) {
            case KeyEvent.KEYCODE_BUTTON_A: return 0;
            case KeyEvent.KEYCODE_BUTTON_B: return 1;
            case KeyEvent.KEYCODE_BUTTON_X: return 2;
            case KeyEvent.KEYCODE_BUTTON_Y: return 3;
            case KeyEvent.KEYCODE_BUTTON_L1: return 4;
            case KeyEvent.KEYCODE_BUTTON_R1: return 5;
            case KeyEvent.KEYCODE_BUTTON_L2: return 6;
            case KeyEvent.KEYCODE_BUTTON_R2: return 7;
            case KeyEvent.KEYCODE_BUTTON_SELECT: return 8;
            case KeyEvent.KEYCODE_BUTTON_START: case KeyEvent.KEYCODE_MENU: case KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE: return 9;
            case KeyEvent.KEYCODE_BUTTON_THUMBL: return 10;
            case KeyEvent.KEYCODE_BUTTON_THUMBR: return 11;
            case KeyEvent.KEYCODE_DPAD_UP: return 12;
            case KeyEvent.KEYCODE_DPAD_DOWN: return 13;
            case KeyEvent.KEYCODE_DPAD_LEFT: return 14;
            case KeyEvent.KEYCODE_DPAD_RIGHT: return 15;
            case KeyEvent.KEYCODE_DPAD_CENTER: case KeyEvent.KEYCODE_ENTER: case KeyEvent.KEYCODE_NUMPAD_ENTER: return OK;
            default: return -1;
        }
    }

    private void use(InputDevice d, boolean controller) { used = controller ? CONTROLLER : REMOTE; if (controller && d != null && d.getId() != from) { from = d.getId(); name = title(d); } }

    synchronized boolean key(KeyEvent e) {
        InputDevice d = e.getDevice();
        boolean own = KeyEvent.isGamepadButton(e.getKeyCode()), c = own || d != null && sticks(d);
        int b = own && raw(d) ? counted(e.getKeyCode()) : button(e.getKeyCode());
        if (b < 0 || !(c || tv || controller(e.getSource()))) return false;
        int bit = 1 << (c && b == OK ? 0 : b);
        if (e.getAction() == KeyEvent.ACTION_UP) { boolean ours = (keys & bit) != 0; keys &= ~bit; return ours; }
        if (!listening()) return false;
        if (e.getAction() == KeyEvent.ACTION_DOWN && e.getRepeatCount() == 0) { if (b == 6 || b == 7) clicks = d == null || !raw(d) && !levers(d) && (d.getMotionRange(MotionEvent.AXIS_RX) == null || d.getMotionRange(MotionEvent.AXIS_Z) == null); keys |= bit; pressed |= bit & ~(hat | pull); use(d, c); }
        return true;
    }

    private static float axis(MotionEvent e, int a) { float v = e.getAxisValue(a); return v != v ? 0 : v; }

    synchronized boolean motion(MotionEvent e) {
        InputDevice d = e.getDevice();
        if (!has(e.getSource(), InputDevice.SOURCE_JOYSTICK) || e.getAction() != MotionEvent.ACTION_MOVE || d == null) return false;
        boolean heard = listening(); // where the sticks are is kept even while the page is busy, or they would stay as they were
        axes[0] = axis(e, MotionEvent.AXIS_X);
        axes[1] = axis(e, MotionEvent.AXIS_Y);
        // The usual layout has the right stick on Z and RZ. A controller Android has no layout for may have its triggers there and the stick on RX and RY.
        boolean named = levers(d), raw = raw(d);
        boolean odd = !named && !raw && d.getMotionRange(MotionEvent.AXIS_RX) != null && d.getMotionRange(MotionEvent.AXIS_RY) != null;
        axes[2] = axis(e, odd ? MotionEvent.AXIS_RX : MotionEvent.AXIS_Z);
        axes[3] = axis(e, odd ? MotionEvent.AXIS_RY : MotionEvent.AXIS_RZ);
        axes[4] = raw ? trigger(e, d, MotionEvent.AXIS_RX) : odd ? trigger(e, d, MotionEvent.AXIS_Z) : Math.max(axis(e, MotionEvent.AXIS_LTRIGGER), axis(e, MotionEvent.AXIS_BRAKE));
        axes[5] = raw ? trigger(e, d, MotionEvent.AXIS_RY) : odd ? trigger(e, d, MotionEvent.AXIS_RZ) : Math.max(axis(e, MotionEvent.AXIS_RTRIGGER), axis(e, MotionEvent.AXIS_GAS));
        float hx = axis(e, MotionEvent.AXIS_HAT_X), hy = axis(e, MotionEvent.AXIS_HAT_Y);
        int h = (hy < -.5f ? 1 << 12 : 0) | (hy > .5f ? 1 << 13 : 0) | (hx < -.5f ? 1 << 14 : 0) | (hx > .5f ? 1 << 15 : 0);
        int p = pulled(axes[4], 6) | pulled(axes[5], 7), was = keys | hat | pull;
        hat = h; pull = p; if (heard) pressed |= (h | p) & ~was;
        boolean moved = h != 0 || p != 0; for (int i = 0; i < 4; i++) moved |= Math.abs(axes[i]) > .4f;
        if (moved && heard) use(d, true);
        return heard;
    }
    private static float trigger(MotionEvent e, InputDevice d, int a) { InputDevice.MotionRange r = d.getMotionRange(a); float v = axis(e, a); return r == null || v == 0 ? 0 : (v - r.getMin()) / Math.max(.001f, r.getRange()); }
    private int pulled(float v, int b) { return v > ((pull & 1 << b) != 0 ? .3f : .5f) ? 1 << b : 0; }

    @Override public void onInputDeviceAdded(int id) { InputDevice d = InputDevice.getDevice(id); if (d != null && !d.isVirtual() && sticks(d)) synchronized (this) { from = id; name = title(d); used = CONTROLLER; } }
    @Override public void onInputDeviceChanged(int id) { }
    @Override public void onInputDeviceRemoved(int id) { if (id == from) { from = -1; reset(); } } // do not paddle on with a controller that went to sleep
}
