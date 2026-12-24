package com.aaminahhkhan.lifequest.qasnapshot;

import android.app.Activity;
import android.app.Instrumentation;
import android.app.UiAutomation;
import android.graphics.Rect;
import android.os.Bundle;
import android.os.SystemClock;
import android.util.Base64;
import android.util.Xml;
import android.view.accessibility.AccessibilityNodeInfo;
import org.xmlpull.v1.XmlSerializer;
import java.io.StringWriter;
import java.nio.charset.StandardCharsets;

/** QA-only live accessibility snapshot: no Activity, no target process changes,
 * no idle wait. It reads only the explicit synthetic LifeQuest QA package. */
public final class SnapshotInstrumentation extends Instrumentation {
    private static final String AGENDA_QA = "com.aaminahhkhan.lifequest.agendaqa";
    private static final String AUTH_QA = "com.aaminahhkhan.lifequest.authqa";
    private String targetPackage;
    private int nodes;
    @Override public void onCreate(Bundle args) { super.onCreate(args); targetPackage=args==null?null:args.getString("lifequest_package"); start(); }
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
