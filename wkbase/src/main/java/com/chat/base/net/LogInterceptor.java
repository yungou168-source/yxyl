package com.chat.base.net;

import android.text.TextUtils;

import com.chat.base.config.WKBinder;
import com.chat.base.utils.DebugLogUtils;
import com.chat.base.utils.WKLogUtils;

import org.jetbrains.annotations.NotNull;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.Closeable;
import java.io.IOException;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;
import java.util.Locale;

import okhttp3.Interceptor;
import okhttp3.MediaType;
import okhttp3.Request;
import okhttp3.RequestBody;
import okhttp3.Response;
import okhttp3.ResponseBody;
import okio.Buffer;
import okio.BufferedSource;
import okio.ByteString;

/**
 * 2020-07-20 11:50
 * 网络请求日志监听
 */
public class LogInterceptor implements Interceptor {

    @NotNull
    @Override
    public Response intercept(@NotNull Chain chain) throws IOException {

        if (WKBinder.isDebug) {
            Request request = chain.request();
            //获取request内容
            RequestBody requestBody = request.body();
            String requestParams = "";

            if (requestBody != null && !requestBody.isOneShot()) {
                boolean oneShort = requestBody.isOneShot();
                WKLogUtils.e("判断执行次数"+oneShort);
                MediaType type = requestBody.contentType();
                Buffer source = new Buffer();
                requestBody.writeTo(source);
                try {
                    Charset charset = type == null ? Charset.defaultCharset() : type.charset(Charset.defaultCharset());
                    readBomAsCharset(source, charset);
//                    Util.readBomAsCharset(source, charset);
//                    Util.readBomAsCharset()
                    requestParams = source.readString(charset);
                } catch (Exception e) {
                    e.printStackTrace();
                } finally {
                    closeQuietly(source);
                }
                // request = request.newBuilder().post(requestBody).build();
            }
            // 请求日志
            StringBuilder reqSb = new StringBuilder();
            reqSb.append(String.format(Locale.getDefault(), "\n请求地址: %s", request.url())).append("\n")
                    .append("\n**************Request***************\n")
                    .append("==============Method==============\n")
                    .append(request.method()).append("\n")
                    .append("==============Headers=============\n")
                    .append(request.headers());
            if (!TextUtils.isEmpty(requestParams)) {
                reqSb.append("==============Body==============\n")
                        .append(formatJson(requestParams)).append("\n");
            }
            reqSb.append("**************Request***************").append("\n");
            WKLogUtils.d("wkHttpLog", reqSb.toString());

            // 响应日志
            DebugLogUtils.logNet("LogInterceptor", "REQUEST url=" + request.url() + " method=" + request.method());
            long t1 = System.nanoTime();
            Response response = chain.proceed(request);
            long t2 = System.nanoTime();
            StringBuilder sb = new StringBuilder();

            if (!TextUtils.isEmpty(requestParams)) {
                sb.append(" \n").append("============Request Body============\n")
                        .append(formatJson(requestParams)).append("\n");
            }
            sb.append("*************Response**************\n")
                    .append(response.request().url()).append("\n")
                    .append(String.format(Locale.getDefault(), "本次请求响应时间: %.1f ms", (t2 - t1) / 1e6d)).append("\n")
                    .append("=============Headers=============\n")
                    .append(response.headers()).append("\n");
            // 【修复】OkHttp ResponseBody.source().request() 读取后 buffer 会被清空，
            // 直接读 body.string() 会消费流导致下游拿不到数据
            // 先将内容完整读入字节数组（不消费流），再从中读取日志内容，同时重建 body 传回下游
            String content;
            try {
                BufferedSource source = response.body().source();
                long contentLength = response.body().contentLength();
                // 最多读取 8MB，避免大文件或 chunked 传输阻塞
                long readLimit = contentLength > 0 && contentLength <= 8 * 1024 * 1024
                        ? contentLength
                        : 8 * 1024 * 1024;
                source.request(readLimit);
                Buffer buffer = source.getBuffer();
                content = buffer.clone().readString(
                        response.body().contentType() != null
                                ? response.body().contentType().charset(StandardCharsets.UTF_8)
                                : StandardCharsets.UTF_8);
            } catch (Exception e) {
                e.printStackTrace();
                content = "";
            }

            sb.append("==============Body==============\n");
            if (!TextUtils.isEmpty(content)) {
                sb.append(formatJson(content)).append("\n");
            } else {
                sb.append("(empty body)\n");
            }
            sb.append("*************Response**************");
            DebugLogUtils.logNet("LogInterceptor", sb.toString().replace("\n", " | "));
            WKLogUtils.d("wkHttpLog", "   " + sb);

            MediaType mediaType = response.body().contentType();
            return response.newBuilder()
                    .body(ResponseBody.create(mediaType, content))
                    .build();
        } else {
            return chain.proceed(chain.request());
        }
    }

    private String formatJson(String json) {
        if (json != null && json.startsWith("{") && json.endsWith("}")) {
            try {
                JSONObject object = new JSONObject(json);
                return object.toString(2);
            } catch (Exception e) {
                return "json格式化错误," + json + ", errorMsg:" + e.getMessage();
            }
        } else if (json != null && json.startsWith("[") && json.endsWith("]")) {
            JSONArray jsonArray;
            try {
                jsonArray = new JSONArray(json);
                return jsonArray.toString(2);
            } catch (JSONException e) {
                e.printStackTrace();
            }

        }
        return "";
    }

    /**
     * 格式化post form
     *
     * @param postParam
     * @return
     */
    private String formatPostFormData(String postParam) {
        StringBuilder builder = new StringBuilder();
        String[] split = postParam.split("&");
        for (String aSplit : split) {
            builder.append(aSplit).append("\n");
        }
        return builder.toString();
    }

    /**
     * 安静地关闭资源，忽略异常
     */
    private void closeQuietly(Closeable closeable) {
        if (closeable != null) {
            try {
                closeable.close();
            } catch (IOException ignored) {
                // 忽略关闭时的异常
            }
        }
    }

    private Charset readBomAsCharset(BufferedSource source, Charset defaultCharset) {
        try {
            // UTF-8 BOM: EF BB BF
            if (source.rangeEquals(0, ByteString.decodeHex("EFBBBF"))) {
                source.skip(3);
                return StandardCharsets.UTF_8;
            }
            // UTF-16 BE BOM: FE FF
            if (source.rangeEquals(0, ByteString.decodeHex("FEFF"))) {
                source.skip(2);
                return StandardCharsets.UTF_16BE;
            }
            // UTF-16 LE BOM: FF FE
            if (source.rangeEquals(0, ByteString.decodeHex("FFFE"))) {
                source.skip(2);
                return StandardCharsets.UTF_16LE;
            }
        } catch (Exception e) {
            // 忽略异常，使用默认字符集
        }
        return defaultCharset != null ? defaultCharset : StandardCharsets.UTF_8;
    }
}
