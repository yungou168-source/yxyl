package com.chat.base.ui.components;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.util.AttributeSet;
import android.view.View;

import androidx.annotation.Nullable;

/**
 * 用三个红点代替火焰图标（flame_small）
 * 画三个水平排列的圆点，颜色为 #ff2d51（红色）
 */
public class ThreeDotsView extends View {

    private final Paint paint;

    public ThreeDotsView(Context context) {
        this(context, null);
    }

    public ThreeDotsView(Context context, @Nullable AttributeSet attrs) {
        this(context, attrs, 0);
    }

    public ThreeDotsView(Context context, @Nullable AttributeSet attrs, int defStyleAttr) {
        super(context, attrs, defStyleAttr);
        paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        paint.setColor(Color.parseColor("#ff2d51"));
        paint.setStyle(Paint.Style.FILL);
    }

    @Override
    protected void onDraw(Canvas canvas) {
        int w = getWidth();
        int h = getHeight();
        if (w == 0 || h == 0) return;

        float dotRadius = Math.min(w, h) / 6f;
        float spacing = dotRadius * 2.2f;
        float totalWidth = spacing * 2 + dotRadius * 2;
        float startX = (w - totalWidth) / 2f + dotRadius;
        float cy = h / 2f;

        canvas.drawCircle(startX, cy, dotRadius, paint);
        canvas.drawCircle(startX + spacing, cy, dotRadius, paint);
        canvas.drawCircle(startX + spacing * 2, cy, dotRadius, paint);
    }
}
