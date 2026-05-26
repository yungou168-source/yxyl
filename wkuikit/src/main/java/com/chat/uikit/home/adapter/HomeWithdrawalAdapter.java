package com.chat.uikit.home.adapter;

import android.animation.Animator;
import android.animation.AnimatorListenerAdapter;
import android.animation.ValueAnimator;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Rect;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.view.animation.LinearInterpolator;

import androidx.annotation.NonNull;
import androidx.recyclerview.widget.DiffUtil;
import androidx.recyclerview.widget.LinearLayoutManager;
import androidx.recyclerview.widget.RecyclerView;

import com.chat.uikit.databinding.ItemHomeWithdrawalBinding;
import com.chat.uikit.home.entity.HomeContentRsp;

import java.util.ArrayList;
import java.util.List;

public class HomeWithdrawalAdapter extends RecyclerView.Adapter<HomeWithdrawalAdapter.WithdrawalViewHolder> {

    private final List<HomeContentRsp.WithdrawalRecord> records = new ArrayList<>();
    private static final int SCROLL_DELAY_MS = 16;
    private static final int STEPS_PER_ITEM = 20;
    private boolean isAutoScrolling = false;
    private final RecyclerView recyclerView;
    private final Runnable scrollRunnable;
    private List<HomeContentRsp.WithdrawalRecord> previousRecords = new ArrayList<>();

    private final Paint dividerPaint;
    private List<HomeContentRsp.WithdrawalRecord> originalRecords = new ArrayList<>();
    private int scrollStep = 0;

    public HomeWithdrawalAdapter(RecyclerView recyclerView) {
        this.recyclerView = recyclerView;
        this.scrollRunnable = new Runnable() {
            @Override
            public void run() {
                if (!isAutoScrolling) return;
                if (recyclerView == null) return;

                RecyclerView.LayoutManager lm = recyclerView.getLayoutManager();
                if (!(lm instanceof LinearLayoutManager)) return;
                LinearLayoutManager llm = (LinearLayoutManager) lm;

                int total = getItemCount();
                if (total <= 0) {
                    isAutoScrolling = false;
                    return;
                }

                int firstVisible = llm.findFirstVisibleItemPosition();
                if (firstVisible == RecyclerView.NO_POSITION) {
                    recyclerView.postOnAnimationDelayed(this, SCROLL_DELAY_MS);
                    return;
                }

                int lastVisible = llm.findLastVisibleItemPosition();
                if (lastVisible == RecyclerView.NO_POSITION) {
                    recyclerView.postOnAnimationDelayed(this, SCROLL_DELAY_MS);
                    return;
                }

                int originalSize = originalRecords.size();
                if (originalSize <= 0) {
                    recyclerView.postOnAnimationDelayed(this, SCROLL_DELAY_MS);
                    return;
                }

                int lastOriginalIndex = originalSize - 1;

                // Step 1: Advance the smooth-step counter.
                scrollStep++;
                if (scrollStep >= STEPS_PER_ITEM) {
                    scrollStep = 0;

                    // Step 2: Check if we need to jump (when last visible item
                    // approaches the end of the original data range).
                    if (lastVisible >= lastOriginalIndex) {
                        // Jump: send first visible back by originalSize so the
                        // list looks like it never paused — seamless loop.
                        int jumpTo = firstVisible - originalSize;
                        llm.scrollToPositionWithOffset(Math.max(0, jumpTo), 0);
                        recyclerView.postOnAnimationDelayed(this, SCROLL_DELAY_MS);
                        return;
                    }

                    // Step 3: Normal advance — scroll one item height at a time.
                    if (lastVisible + 1 < total) {
                        int offset = llm.findViewByPosition(firstVisible) == null
                                ? 0 : llm.findViewByPosition(firstVisible).getTop();
                        llm.scrollToPositionWithOffset(firstVisible + 1, 0);
                    }
                }

                recyclerView.postOnAnimationDelayed(this, SCROLL_DELAY_MS);
            }
        };

        dividerPaint = new Paint();
        dividerPaint.setColor(0x1AFFFFFF);
    }

    private int getItemHeight() {
        if (recyclerView == null) return 0;
        View child = recyclerView.getChildAt(0);
        if (child != null) return child.getHeight();
        return (int) (48 * recyclerView.getContext().getResources().getDisplayMetrics().density);
    }

    public void setData(List<HomeContentRsp.WithdrawalRecord> newRecords) {
        List<HomeContentRsp.WithdrawalRecord> oldRecords = new ArrayList<>(records);
        if (recyclerView != null && recyclerView.isComputingLayout()) {
            recyclerView.postOnAnimation(() -> {
                if (recyclerView != null) {
                    setDataInternal(newRecords, oldRecords);
                }
            });
            return;
        }
        setDataInternal(newRecords, oldRecords);
    }

    private void setDataInternal(List<HomeContentRsp.WithdrawalRecord> newRecords, List<HomeContentRsp.WithdrawalRecord> oldRecords) {
        originalRecords = newRecords != null ? new ArrayList<>(newRecords) : new ArrayList<>();

        List<HomeContentRsp.WithdrawalRecord> doubled = new ArrayList<>();
        for (HomeContentRsp.WithdrawalRecord r : originalRecords) {
            doubled.add(r);
        }
        for (HomeContentRsp.WithdrawalRecord r : originalRecords) {
            doubled.add(r);
        }

        scrollStep = 0;

        DiffUtil.DiffResult diffResult = DiffUtil.calculateDiff(new DiffUtil.Callback() {
            @Override
            public int getOldListSize() {
                return oldRecords.size();
            }

            @Override
            public int getNewListSize() {
                return doubled.size();
            }

            @Override
            public boolean areItemsTheSame(int oldItemPosition, int newItemPosition) {
                if (oldItemPosition >= oldRecords.size() || newItemPosition >= doubled.size()) return false;
                HomeContentRsp.WithdrawalRecord oldItem = oldRecords.get(oldItemPosition);
                HomeContentRsp.WithdrawalRecord newItem = doubled.get(newItemPosition);
                return areRecordsEqual(oldItem, newItem);
            }

            @Override
            public boolean areContentsTheSame(int oldItemPosition, int newItemPosition) {
                if (oldItemPosition >= oldRecords.size() || newItemPosition >= doubled.size()) return false;
                return areRecordsEqual(oldRecords.get(oldItemPosition), doubled.get(newItemPosition));
            }
        }, true);

        previousRecords = new ArrayList<>(oldRecords);
        records.clear();
        records.addAll(doubled);
        diffResult.dispatchUpdatesTo(this);
    }

    private boolean areRecordsEqual(HomeContentRsp.WithdrawalRecord a, HomeContentRsp.WithdrawalRecord b) {
        if (a == b) return true;
        if (a == null || b == null) return false;
        String dateA = a.getDate() != null ? a.getDate() : "";
        String dateB = b.getDate() != null ? b.getDate() : "";
        String amountA = a.getAmount() != null ? a.getAmount() : "";
        String amountB = b.getAmount() != null ? b.getAmount() : "";
        return dateA.equals(dateB) && amountA.equals(amountB);
    }

    public void startAutoScroll() {
        if (isAutoScrolling) return;
        isAutoScrolling = true;

        RecyclerView.LayoutManager lm = recyclerView.getLayoutManager();
        if (lm instanceof LinearLayoutManager) {
            int originalSize = originalRecords.size();
            if (originalSize > 0) {
                ((LinearLayoutManager) lm).scrollToPositionWithOffset(originalSize, 0);
            }
        }

        recyclerView.postOnAnimation(scrollRunnable);
    }

    public void stopAutoScroll() {
        isAutoScrolling = false;
        if (recyclerView != null) {
            recyclerView.removeCallbacks(scrollRunnable);
        }
    }

    private void flashItem(View itemView) {
        if (itemView == null) return;
        ValueAnimator animator = ValueAnimator.ofFloat(1f, 0.3f, 1f);
        animator.setDuration(600);
        animator.setInterpolator(new LinearInterpolator());
        animator.addUpdateListener(animation -> {
            float alpha = (float) animation.getAnimatedValue();
            itemView.setAlpha(alpha);
        });
        animator.addListener(new AnimatorListenerAdapter() {
            @Override
            public void onAnimationEnd(Animator animation) {
                itemView.setAlpha(1f);
            }
        });
        animator.start();
    }

    @NonNull
    @Override
    public WithdrawalViewHolder onCreateViewHolder(@NonNull ViewGroup parent, int viewType) {
        ItemHomeWithdrawalBinding binding = ItemHomeWithdrawalBinding.inflate(
                LayoutInflater.from(parent.getContext()), parent, false);
        return new WithdrawalViewHolder(binding);
    }

    @Override
    public void onBindViewHolder(@NonNull WithdrawalViewHolder holder, int position) {
        HomeContentRsp.WithdrawalRecord record = records.get(position);
        holder.binding.dateTv.setText(record.getDate() != null ? record.getDate() : "");
        holder.binding.nameTv.setText((record.getName() != null ? record.getName() : "") + "*");
        holder.binding.genderTv.setText(record.getGender() != null ? record.getGender() : "");
        holder.binding.accountTv.setText(record.getAccount() != null ? record.getAccount() : "");
        holder.binding.amountTv.setText(record.getAmount() != null ? record.getAmount() : "");
    }

    @Override
    public void onViewRecycled(@NonNull WithdrawalViewHolder holder) {
        super.onViewRecycled(holder);
    }

    @Override
    public int getItemCount() {
        return records.size();
    }

    public static class WithdrawalViewHolder extends RecyclerView.ViewHolder {
        final ItemHomeWithdrawalBinding binding;

        WithdrawalViewHolder(@NonNull ItemHomeWithdrawalBinding binding) {
            super(binding.getRoot());
            this.binding = binding;
        }
    }

    public static class WithdrawalItemDecoration extends RecyclerView.ItemDecoration {
        private final Paint dividerPaint;
        private final int dividerHeight;

        public WithdrawalItemDecoration() {
            dividerPaint = new Paint();
            dividerPaint.setColor(0x1AFFFFFF);
            dividerHeight = (int) (1 * android.content.res.Resources.getSystem().getDisplayMetrics().density);
        }

        @Override
        public void onDraw(@NonNull Canvas c, @NonNull RecyclerView parent, @NonNull RecyclerView.State state) {
            int left = parent.getPaddingLeft();
            int right = parent.getWidth() - parent.getPaddingRight();
            int childCount = parent.getChildCount();
            for (int i = 0; i < childCount - 1; i++) {
                View child = parent.getChildAt(i);
                int top = child.getBottom();
                int bottom = top + dividerHeight;
                c.drawRect(left, top, right, bottom, dividerPaint);
            }
        }

        @Override
        public void getItemOffsets(@NonNull Rect outRect, @NonNull View view, @NonNull RecyclerView parent, @NonNull RecyclerView.State state) {
        }
    }
}
