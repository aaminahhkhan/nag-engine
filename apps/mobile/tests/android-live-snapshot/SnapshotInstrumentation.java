package com.aaminahhkhan.lifequest.qasnapshot;

import android.app.Activity;
import android.app.Instrumentation;
import android.app.UiAutomation;
import android.graphics.Rect;
import android.os.Bundle;
import android.os.SystemClock;
import android.util.Base64;
import android.util.Xml;
import android.view.InputDevice;
import android.view.KeyCharacterMap;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.accessibility.AccessibilityNodeInfo;
import org.xmlpull.v1.XmlSerializer;
import java.io.StringWriter;
import java.nio.charset.StandardCharsets;
import java.util.List;

/** Live accessibility snapshot for isolated QA packages, with a timed
 * real-input probe for the Agenda emulator. Never part of the product APK. */
public final class SnapshotInstrumentation extends Instrumentation {
    private static final String AGENDA_QA = "com.aaminahhkhan.lifequest.agendaqa";
    private static final String AUTH_QA = "com.aaminahhkhan.lifequest.authqa";
    private static final String THROW_PLANE = "Throw folded airplane into room";
    private static final String AIRBORNE_PLANE = "Paper airplane flying across X's room";
    private static final long FLIGHT_MS = 2300L;
    private String targetPackage;
    private String planeTap;
    private int nodes;

    @Override public void onCreate(Bundle args) {
        super.onCreate(args);
        if (args != null) {
            targetPackage = args.getString("lifequest_package");
            planeTap = args.getString("lifequest_plane_tap");
        }
        start();
    }

    @Override public void onStart() {
        Bundle result = new Bundle();
        try {
            if (!AGENDA_QA.equals(targetPackage) && !AUTH_QA.equals(targetPackage)) throw new IllegalArgumentException("Exact isolated QA package required");
            UiAutomation automation = getUiAutomation(UiAutomation.FLAG_DONT_SUPPRESS_ACCESSIBILITY_SERVICES);
            AccessibilityNodeInfo root = null;
            // A native render can be between windows. Refuse any other package,
            // and retry a fresh root briefly instead of returning stale data.
            for (int i = 0; i < 8; i++) {
                root = automation.getRootInActiveWindow();
                if (root != null && targetPackage.contentEquals(root.getPackageName() == null ? "" : root.getPackageName())) break;
                if (root != null) root.recycle(); root = null;
                SystemClock.sleep(120);
            }
            if (root == null) throw new IllegalStateException("Synthetic QA window is not active");
            if (planeTap != null) {
                interruptRoomPlane(automation, root, result);
                finish(Activity.RESULT_OK, result);
                return;
            }
            Rect bounds = new Rect(); root.getBoundsInScreen(bounds);
            if (bounds.isEmpty()) throw new IllegalStateException("Empty QA window");
            StringWriter writer = new StringWriter(); XmlSerializer xml = Xml.newSerializer();
            xml.setOutput(writer); xml.startDocument("UTF-8", true);
            xml.startTag(null, "hierarchy"); xml.attribute(null,"source","qa-live");
            write(xml, root, bounds, 0); root.recycle();
            xml.endTag(null,"hierarchy"); xml.endDocument();
            if (nodes < 2) throw new IllegalStateException("No visible QA views");
            result.putString("lifequest_xml", Base64.encodeToString(writer.toString().getBytes(StandardCharsets.UTF_8), Base64.NO_WRAP));
            finish(Activity.RESULT_OK,result);
        } catch (Throwable error) {
            result.putString("snapshot_error", error.getClass().getSimpleName()+": "+error.getMessage());
            finish(Activity.RESULT_CANCELED,result);
        }
    }
    // Warm up UiAutomation and verify the actual foreground before tapping.
    // Once the exact visible plane is found, send Home before serializing XML
    // or waiting for ActivityManager to finish a separate instrumentation.
    private void interruptRoomPlane(UiAutomation automation, AccessibilityNodeInfo initialRoot,
                                    Bundle result) throws Exception {
        Rect screen = new Rect();
        int x;
        int y;
        try {
            if (!AGENDA_QA.equals(targetPackage)) throw new IllegalArgumentException("Agenda QA package required");
            String[] coordinates = planeTap.split(",", -1);
            if (coordinates.length != 2) throw new IllegalArgumentException("Exact tap coordinates required");
            x = Integer.parseInt(coordinates[0]);
            y = Integer.parseInt(coordinates[1]);
            initialRoot.getBoundsInScreen(screen);
            Rect throwTarget = visibleLabel(initialRoot, screen, THROW_PLANE);
            if (throwTarget == null || !throwTarget.contains(x, y)) {
                throw new IllegalStateException("Tap no longer hits the visible throw control");
            }
        } finally {
            initialRoot.recycle();
        }

        long started = SystemClock.uptimeMillis();
        injectTouch(automation, started, x, y, MotionEvent.ACTION_DOWN);
        injectTouch(automation, started, x, y, MotionEvent.ACTION_UP);

        while (SystemClock.uptimeMillis() - started < FLIGHT_MS) {
            AccessibilityNodeInfo root = automation.getRootInActiveWindow();
            if (root != null) {
                Rect plane;
                try {
                    if (!AGENDA_QA.contentEquals(packageOf(root))) {
                        throw new IllegalStateException("Agenda QA lost the foreground before Home");
                    }
                    plane = visibleLabel(root, screen, AIRBORNE_PLANE);
                } finally {
                    root.recycle();
                }
                if (plane != null) {
                    long observed = SystemClock.uptimeMillis();
                    if (observed - started >= FLIGHT_MS) break;
                    injectHome(automation, observed, KeyEvent.ACTION_DOWN);
                    injectHome(automation, observed, KeyEvent.ACTION_UP);
                    result.putLong("plane_observed_ms", observed - started);
                    result.putLong("plane_home_ms", SystemClock.uptimeMillis() - started);
                    result.putString("lifequest_xml", planeEvidence(plane));
                    return;
                }
            }
            SystemClock.sleep(40);
        }
        throw new IllegalStateException("No visible airborne plane before the flight deadline");
    }

    private static Rect visibleLabel(AccessibilityNodeInfo root, Rect screen, String label) {
        List<AccessibilityNodeInfo> matches = root.findAccessibilityNodeInfosByText(label);
        try {
            for (AccessibilityNodeInfo candidate : matches) {
                CharSequence description = candidate.getContentDescription();
                if (candidate.isVisibleToUser() && AGENDA_QA.contentEquals(packageOf(candidate))
                        && description != null && label.contentEquals(description)) {
                    Rect bounds = new Rect();
                    candidate.getBoundsInScreen(bounds);
                    if (bounds.intersect(screen)) return bounds;
                }
            }
            return null;
        } finally {
            for (AccessibilityNodeInfo candidate : matches) candidate.recycle();
        }
    }

    private static CharSequence packageOf(AccessibilityNodeInfo node) {
        CharSequence name = node.getPackageName();
        return name == null ? "" : name;
    }

    private static void injectTouch(UiAutomation automation, long start, int x, int y, int action) {
        MotionEvent event = MotionEvent.obtain(start, SystemClock.uptimeMillis(), action, x, y, 0);
        event.setSource(InputDevice.SOURCE_TOUCHSCREEN);
        try {
            if (!automation.injectInputEvent(event, true)) throw new IllegalStateException("Agenda QA touch rejected");
        } finally {
            event.recycle();
        }
    }

    private static void injectHome(UiAutomation automation, long start, int action) {
        KeyEvent event = new KeyEvent(start, SystemClock.uptimeMillis(), action, KeyEvent.KEYCODE_HOME,
                0, 0, KeyCharacterMap.VIRTUAL_KEYBOARD, 0, 0, InputDevice.SOURCE_KEYBOARD);
        if (!automation.injectInputEvent(event, true)) throw new IllegalStateException("Android Home input rejected");
    }

    private static String planeEvidence(Rect plane) throws Exception {
        StringWriter writer = new StringWriter();
        XmlSerializer xml = Xml.newSerializer();
        xml.setOutput(writer);
        xml.startDocument("UTF-8", true);
        xml.startTag(null, "hierarchy");
        attr(xml, "source", "qa-live");
        xml.startTag(null, "node");
        attr(xml, "package", AGENDA_QA);
        attr(xml, "content-desc", AIRBORNE_PLANE);
        attr(xml, "bounds", "[" + plane.left + "," + plane.top + "][" + plane.right + "," + plane.bottom + "]");
        xml.endTag(null, "node");
        xml.endTag(null, "hierarchy");
        xml.endDocument();
        return Base64.encodeToString(writer.toString().getBytes(StandardCharsets.UTF_8), Base64.NO_WRAP);
    }

    private static void attr(XmlSerializer xml, String key, CharSequence value) throws Exception {
        // XML 1.0 cannot encode control characters; avoid producing malformed XML.
        String raw=value == null ? "" : value.toString();
        xml.attribute(null,key,raw.replaceAll("[\\x00-\\x08\\x0B\\x0C\\x0E-\\x1F]", ""));
    }
    private void write(XmlSerializer xml, AccessibilityNodeInfo node, Rect screen, int depth) throws Exception {
        if (depth > 80 || ++nodes > 3000) throw new IllegalStateException("QA tree exceeds bound");
        if (!node.isVisibleToUser() || !targetPackage.contentEquals(node.getPackageName() == null ? "" : node.getPackageName())) return;
        Rect rect = new Rect(); node.getBoundsInScreen(rect);
        if (!rect.intersect(screen)) return;
        xml.startTag(null,"node");
        attr(xml,"text",node.getText()); attr(xml,"content-desc",node.getContentDescription());
        attr(xml,"resource-id",node.getViewIdResourceName()); attr(xml,"class",node.getClassName()); attr(xml,"package",node.getPackageName());
        attr(xml,"checkable",String.valueOf(node.isCheckable())); attr(xml,"checked",String.valueOf(node.isChecked()));
        attr(xml,"clickable",String.valueOf(node.isClickable())); attr(xml,"enabled",String.valueOf(node.isEnabled()));
        attr(xml,"focusable",String.valueOf(node.isFocusable())); attr(xml,"focused",String.valueOf(node.isFocused()));
        attr(xml,"scrollable",String.valueOf(node.isScrollable())); attr(xml,"selected",String.valueOf(node.isSelected()));
        attr(xml,"bounds","["+rect.left+","+rect.top+"]["+rect.right+","+rect.bottom+"]");
        for (int i=0;i<node.getChildCount();i++) {
            AccessibilityNodeInfo child=node.getChild(i); if(child==null)continue;
            try {write(xml,child,screen,depth+1);} finally {child.recycle();}
        }
        xml.endTag(null,"node");
    }
}
