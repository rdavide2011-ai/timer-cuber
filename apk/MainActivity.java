package com.timercuber.app;

import android.content.Context;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.view.DisplayCutout;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import androidx.activity.OnBackPressedCallback;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    private Vibrator vib;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        Window w = getWindow();
        w.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        WindowCompat.setDecorFitsSystemWindows(w, false);
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams lp = w.getAttributes();
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            w.setAttributes(lp);
        }
        w.setStatusBarColor(0xFF06070B);
        w.setNavigationBarColor(0xFF06070B);
        hideBars();

        if (Build.VERSION.SDK_INT >= 31) {
            VibratorManager vm = (VibratorManager) getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
            vib = vm != null ? vm.getDefaultVibrator() : null;
        } else {
            vib = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
        }

        WebView wv = getBridge().getWebView();
        wv.setBackgroundColor(0xFF06070B);
        wv.setOverScrollMode(View.OVER_SCROLL_NEVER);
        wv.addJavascriptInterface(new NativeBridge(), "AndroidVib");

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                getBridge().getWebView().evaluateJavascript(
                    "(function(){try{return window.__back?window.__back():false}catch(e){return false}})()",
                    value -> {
                        if (!"true".equals(value)) moveTaskToBack(true);
                    });
            }
        });
    }

    private void hideBars() {
        WindowInsetsControllerCompat c = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        c.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        c.hide(WindowInsetsCompat.Type.systemBars());
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideBars();
    }

    public class NativeBridge {
        @JavascriptInterface
        @SuppressWarnings("deprecation")
        public void vibrate(int ms) {
            try {
                if (vib == null || !vib.hasVibrator()) return;
                if (ms < 1) ms = 1;
                if (ms > 400) ms = 400;
                if (Build.VERSION.SDK_INT >= 26) {
                    int amp = VibrationEffect.DEFAULT_AMPLITUDE;
                    if (Build.VERSION.SDK_INT >= 26 && vib.hasAmplitudeControl()) {
                        amp = ms <= 25 ? 120 : (ms <= 45 ? 190 : 255);
                    }
                    vib.vibrate(VibrationEffect.createOneShot(ms, amp));
                } else {
                    vib.vibrate(ms);
                }
            } catch (Exception e) { }
        }

        @JavascriptInterface
        @SuppressWarnings("deprecation")
        public void vibrateAmp(int ms, int amp) {
            try {
                if (vib == null || !vib.hasVibrator()) return;
                if (ms < 1) ms = 1;
                if (ms > 200) ms = 200;
                if (amp < 1) amp = 1;
                if (amp > 255) amp = 255;
                if (Build.VERSION.SDK_INT >= 26) {
                    if (!vib.hasAmplitudeControl()) amp = VibrationEffect.DEFAULT_AMPLITUDE;
                    vib.vibrate(VibrationEffect.createOneShot(ms, amp));
                } else {
                    vib.vibrate(ms);
                }
            } catch (Exception e) { }
        }

        @JavascriptInterface
        public String insets() {
            try {
                float d = getResources().getDisplayMetrics().density;
                int top = 0;
                WindowInsets ri = getWindow().getDecorView().getRootWindowInsets();
                if (ri != null && Build.VERSION.SDK_INT >= 28) {
                    DisplayCutout dc = ri.getDisplayCutout();
                    if (dc != null) top = dc.getSafeInsetTop();
                }
                return Math.round(top / d) + ",0";
            } catch (Exception e) {
                return "0,0";
            }
        }
    }
}
