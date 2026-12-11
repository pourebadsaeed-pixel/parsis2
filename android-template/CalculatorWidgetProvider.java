package ir.parsis.app.widget;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;
import android.widget.Toast;
import ir.parsis.app.R;
import java.text.DecimalFormat;
import java.text.DecimalFormatSymbols;
import java.util.ArrayList;
import java.util.Locale;

/** ویجت علمی پارسیس؛ موتور محاسبه، حافظه، زاویه و تاریخچه در هر نمونه مستقل است. */
public class CalculatorWidgetProvider extends AppWidgetProvider {
    private static final String ACTION_KEY = "ir.parsis.app.widget.CALC_KEY";
    private static final String PREFS = "parsis_calc_widget";
    private static final int[] BUTTONS = {
        R.id.calc_key_0,R.id.calc_key_1,R.id.calc_key_2,R.id.calc_key_3,
        R.id.calc_key_4,R.id.calc_key_5,R.id.calc_key_6,R.id.calc_key_7,
        R.id.calc_key_8,R.id.calc_key_9,R.id.calc_key_10,R.id.calc_key_11,
        R.id.calc_key_12,R.id.calc_key_13,R.id.calc_key_14,R.id.calc_key_15,
        R.id.calc_key_16,R.id.calc_key_17,R.id.calc_key_18,R.id.calc_key_19,
        R.id.calc_key_20,R.id.calc_key_21,R.id.calc_key_22,
        R.id.calc_mem_0,R.id.calc_mem_1,R.id.calc_mem_2,R.id.calc_mem_3,R.id.calc_angle,
        R.id.calc_sci_0,R.id.calc_sci_1,R.id.calc_sci_2,R.id.calc_sci_3,
        R.id.calc_sci_4,R.id.calc_sci_5,R.id.calc_sci_6,R.id.calc_sci_7,
        R.id.calc_sci_8,R.id.calc_sci_9,R.id.calc_sci_10,R.id.calc_sci_11,
        R.id.calc_sci_12,R.id.calc_sci_13,R.id.calc_sci_14,R.id.calc_sci_15
    };
    private static final String[] KEYS = {
        "C","⌫","(",")","7","8","9","÷","4","5","6","×",
        "1","2","3","−","±","0",".","+","=","%","00",
        "MC","MR","M+","M-","ANGLE",
        "sin(","cos(","tan(","sqrt(","ln(","log(","abs(","^2",
        "^","!","pi","e","asin(","acos(","atan(","1/("
    };

    @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) render(c, m, id);
    }

    @Override public void onReceive(Context c, Intent i) {
        super.onReceive(c, i);
        if (i == null || !ACTION_KEY.equals(i.getAction())) return;
        int id = i.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, -1);
        String key = i.getStringExtra("key");
        if (id < 0 || key == null) return;
        SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String ek = "expr_" + id;
        String expr = p.getString(ek, "");
        double memory = p.getFloat("memory_" + id, 0f);
        boolean rad = p.getBoolean("rad_" + id, false);
        try {
            if ("COPY".equals(key)) {
                String value = expr.isEmpty() ? "" : format(new Parser(expr, rad).parse());
                if (!value.isEmpty()) {
                    ClipboardManager cm = (ClipboardManager)c.getSystemService(Context.CLIPBOARD_SERVICE);
                    if (cm != null) cm.setPrimaryClip(ClipData.newPlainText("Parsis result", value));
                    Toast.makeText(c, "نتیجه کپی شد", Toast.LENGTH_SHORT).show();
                }
            } else if ("PASTE".equals(key)) {
                ClipboardManager cm = (ClipboardManager)c.getSystemService(Context.CLIPBOARD_SERVICE);
                if (cm != null && cm.hasPrimaryClip() && cm.getPrimaryClip().getItemCount() > 0) {
                    CharSequence cs = cm.getPrimaryClip().getItemAt(0).coerceToText(c);
                    String v = cs == null ? "" : cs.toString().trim();
                    v = v.replace("۰","0").replace("۱","1").replace("۲","2").replace("۳","3")
                        .replace("۴","4").replace("۵","5").replace("۶","6").replace("۷","7")
                        .replace("۸","8").replace("۹","9").replace("٬","").replace(",","").replace("٫",".");
                    if (v.matches("[+-]?(?:[0-9]+(?:\\.[0-9]*)?|\\.[0-9]+)")) expr += v;
                    else Toast.makeText(c, "محتوای کلیپ‌بورد عدد معتبر نیست", Toast.LENGTH_SHORT).show();
                }
            } else if ("HIST".equals(key)) {
                String hist = p.getString("history_" + id, "");
                String[] entries = hist.isEmpty() ? new String[0] : hist.split("\\n");
                if (entries.length > 0) {
                    int hi = (p.getInt("historyIndex_" + id, -1) + 1) % entries.length;
                    p.edit().putInt("historyIndex_" + id, hi).apply();
                    int sep = entries[hi].indexOf(" = ");
                    if (sep > 0) expr = entries[hi].substring(0, sep);
                }
            } else if ("C".equals(key)) expr = "";
            else if ("⌫".equals(key)) { if (!expr.isEmpty()) expr = expr.substring(0, expr.length()-1); }
            else if ("±".equals(key)) { if (!expr.isEmpty()) expr = expr.startsWith("-") ? expr.substring(1) : "-(" + expr + ")"; }
            else if ("ANGLE".equals(key)) rad = !rad;
            else if ("MC".equals(key)) memory = 0;
            else if ("MR".equals(key)) expr += format(memory);
            else if ("M+".equals(key) || "M-".equals(key)) {
                if (!expr.trim().isEmpty()) {
                    double val = new Parser(expr, rad).parse();
                    memory += "M+".equals(key) ? val : -val;
                }
            } else if ("=".equals(key)) {
                if (!expr.trim().isEmpty()) {
                    String original = expr;
                    double value = new Parser(expr, rad).parse();
                    String formatted = format(value);
                    String line = fa(original) + " = " + fa(formatted);
                    String hist = p.getString("history_" + id, "");
                    hist = line + (hist.isEmpty() ? "" : "\n" + hist);
                    String[] lines = hist.split("\n");
                    StringBuilder keep = new StringBuilder();
                    for (int n=0; n<Math.min(30,lines.length); n++) {
                        if (n>0) keep.append('\n');
                        keep.append(lines[n]);
                    }
                    p.edit().putString("history_" + id, keep.toString())
                        .putString("lastExpr_" + id, original).putInt("historyIndex_" + id, -1).apply();
                    expr = formatted;
                }
            } else if ("00".equals(key)) expr += "00";
            else if ("%".equals(key)) expr += "%";
            else if (!key.isEmpty()) expr += key;
        } catch (Exception ex) {
            Toast.makeText(c, "عبارت نامعتبر است", Toast.LENGTH_SHORT).show();
        }
        p.edit().putString(ek, expr).putFloat("memory_" + id, (float)memory)
            .putBoolean("rad_" + id, rad).apply();
        render(c, AppWidgetManager.getInstance(c), id);
    }

    private static void render(Context c, AppWidgetManager m, int id) {
        SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String expr = p.getString("expr_" + id, "");
        boolean rad = p.getBoolean("rad_" + id, false);
        float memory = p.getFloat("memory_" + id, 0f);
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_calculator);
        v.setTextViewText(R.id.calc_expression, expr.isEmpty() ? "۰" : fa(expr));
        String result = "";
        if (!expr.isEmpty()) {
            try { result = "＝ " + fa(format(new Parser(expr, rad).parse())); }
            catch (Exception e) { result = ""; }
        }
        v.setTextViewText(R.id.calc_result, result);
        v.setTextViewText(R.id.calc_memory_label, memory == 0 ? "M: —" : "M: " + fa(format(memory)));
        v.setTextViewText(R.id.calc_angle, rad ? "RAD" : "DEG");
        v.setTextViewText(R.id.calc_history, p.getString("history_" + id, "تاریخچه محاسبات"));
        for (int n=0; n<BUTTONS.length; n++) {
            Intent it = new Intent(c, CalculatorWidgetProvider.class);
            it.setAction(ACTION_KEY);
            it.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id);
            it.putExtra("key", KEYS[n]);
            PendingIntent pi = PendingIntent.getBroadcast(c, id*100+n, it,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            v.setOnClickPendingIntent(BUTTONS[n], pi);
        }
        setSpecialIntent(c, v, id, R.id.calc_copy, "COPY", 81);
        setSpecialIntent(c, v, id, R.id.calc_paste, "PASTE", 82);
        setSpecialIntent(c, v, id, R.id.calc_history, "HIST", 83);
        m.updateAppWidget(id, v);
    }

    private static void setSpecialIntent(Context c, RemoteViews v, int id, int viewId, String key, int slot) {
        Intent it = new Intent(c, CalculatorWidgetProvider.class);
        it.setAction(ACTION_KEY);
        it.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id);
        it.putExtra("key", key);
        v.setOnClickPendingIntent(viewId, PendingIntent.getBroadcast(c, id*100+slot, it,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
    }

    private static String fa(String s) {
        return s.replace('0','۰').replace('1','۱').replace('2','۲').replace('3','۳')
            .replace('4','۴').replace('5','۵').replace('6','۶').replace('7','۷')
            .replace('8','۸').replace('9','۹').replace('-', '−');
    }
    private static String format(double x) {
        if (Double.isNaN(x) || Double.isInfinite(x)) throw new IllegalArgumentException("نتیجه نامعتبر");
        DecimalFormat d = new DecimalFormat("#,##0.########", DecimalFormatSymbols.getInstance(Locale.US));
        d.setGroupingUsed(true);
        return d.format(x);
    }

    /** پارسر امن هم‌سطح موتور ماشین‌حساب داخل پارسیس: علمی، توان، فاکتوریل و درصد. */
    private static final class Parser {
        final String s; int p=0; final double toRad, fromRad;
        Parser(String in, boolean rad) {
            s = in.replace("۰","0").replace("۱","1").replace("۲","2").replace("۳","3")
                .replace("۴","4").replace("۵","5").replace("۶","6").replace("۷","7")
                .replace("۸","8").replace("۹","9").replace("٠","0").replace("١","1")
                .replace("٢","2").replace("٣","3").replace("٤","4").replace("٥","5")
                .replace("٦","6").replace("٧","7").replace("٨","8").replace("٩","9")
                .replace("π","pi").replace("×","*").replace("÷","/").replace("−","-")
                .replace("٬","").replace(",","").replace(" ","");
            toRad = rad ? 1.0 : Math.PI/180.0;
            fromRad = rad ? 1.0 : 180.0/Math.PI;
        }
        double parse() {
            double v=expr();
            if (p!=s.length() || Double.isNaN(v) || Double.isInfinite(v)) throw new IllegalArgumentException("عبارت نامعتبر");
            return v;
        }
        boolean eat(char ch) { if (p<s.length() && s.charAt(p)==ch) { p++; return true; } return false; }
        double expr() { double v=term(); while (true) { if(eat('+')) v+=term(); else if(eat('-')) v-=term(); else return v; } }
        double term() { double v=unary(); while (true) { if(eat('*')) v*=unary(); else if(eat('/')) { double r=unary(); if(r==0) throw new ArithmeticException("تقسیم بر صفر"); v/=r; } else return v; } }
        double unary() { if(eat('+')) return unary(); if(eat('-')) return -unary(); return power(); }
        double power() { double b=postfix(); if(eat('^')) return Math.pow(b,unary()); return b; }
        double postfix() {
            double v=primary();
            while (true) {
                if(eat('%')) v/=100.0;
                else if(eat('!')) { if(v<0 || v!=Math.floor(v) || v>170) throw new IllegalArgumentException("فاکتوریل فقط عدد صحیح نامنفی تا ۱۷۰"); double f=1; for(int n=2;n<=((int)v);n++) f*=n; v=f; }
                else return v;
            }
        }
        double primary() {
            if (eat('(')) { double v=expr(); if(!eat(')')) throw new IllegalArgumentException("پرانتز ناقص"); return v; }
            if (p>=s.length()) throw new IllegalArgumentException("عبارت ناقص");
            if (Character.isDigit(s.charAt(p)) || s.charAt(p)=='.') {
                int st=p; boolean dot=false;
                while(p<s.length()) { char ch=s.charAt(p); if(Character.isDigit(ch)) p++; else if(ch=='.'&&!dot){dot=true;p++;} else break; }
                return Double.parseDouble(s.substring(st,p));
            }
            int st=p;
            while(p<s.length() && Character.isLetter(s.charAt(p))) p++;
            if(st==p) throw new IllegalArgumentException("کاراکتر نامعتبر");
            String name=s.substring(st,p).toLowerCase(Locale.US);
            if("pi".equals(name)) return Math.PI;
            if("e".equals(name)) return Math.E;
            double a;
            if(eat('(')) { a=expr(); if(!eat(')')) throw new IllegalArgumentException("پرانتز ناقص"); }
            else a=primary();
            if("sin".equals(name)) return roundFix(Math.sin(a*toRad));
            if("cos".equals(name)) return roundFix(Math.cos(a*toRad));
            if("tan".equals(name)) return roundFix(Math.tan(a*toRad));
            if("asin".equals(name)) return Math.asin(a)*fromRad;
            if("acos".equals(name)) return Math.acos(a)*fromRad;
            if("atan".equals(name)) return Math.atan(a)*fromRad;
            if("ln".equals(name)) return Math.log(a);
            if("log".equals(name)) return Math.log10(a);
            if("sqrt".equals(name)) { if(a<0) throw new IllegalArgumentException("جذر عدد منفی ممکن نیست"); return Math.sqrt(a); }
            if("abs".equals(name)) return Math.abs(a);
            throw new IllegalArgumentException("تابع ناشناخته: "+name);
        }
        double roundFix(double v) { double r=Math.rint(v); return Math.abs(v-r)<1e-12?r:v; }
    }
}
