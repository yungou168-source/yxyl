package com.chat.base.utils;

import android.os.Environment;

import com.chat.base.WKBaseApplication;

import java.io.File;
import java.io.FileWriter;
import java.io.PrintWriter;
import java.text.SimpleDateFormat;
import java.util.Date;

/**
 * 通用调试日志工具，写入文件。
 * 文件路径：/storage/emulated/0/Android/data/{package}/files/debug_logs/net_debug.txt
 */
public class DebugLogUtils {

    private static final String LOG_DIR = "debug_logs";
    private static final String NET_LOG_FILE = "net_debug.txt";

    public static void logNet(String tag, String msg) {
        String time = new SimpleDateFormat("yyyy-MM-dd HH:mm:ss.SSS").format(new Date());
        String line = "[" + time + "] [" + tag + "] " + msg;
        writeLine(NET_LOG_FILE, line);
    }

    private static final String RTC_LOG_FILE = "rtc_debug.txt";

    /**
     * RTC 通话诊断日志，写入 rtc_debug.txt
     */
    public static void logRTC(String tag, String msg) {
        String time = new SimpleDateFormat("yyyy-MM-dd HH:mm:ss.SSS").format(new Date());
        String line = "[" + time + "] [" + tag + "] " + msg;
        writeLine(RTC_LOG_FILE, line);
    }

    private static void writeLine(String fileName, String line) {
        try {
            File dir = new File(WKBaseApplication.getInstance().getContext().getExternalFilesDir(null), LOG_DIR);
            if (!dir.exists()) dir.mkdirs();
            File file = new File(dir, fileName);
            PrintWriter pw = new PrintWriter(new FileWriter(file, true));
            pw.println(line);
            pw.close();
        } catch (Exception ignored) {
        }
    }
}
